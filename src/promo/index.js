// `node cli.js promo` — batch Prom / marketplace images from a Woo JSON feed.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from '../render/browser.js';
import { buildLabels, pickLanguage, stripHtml } from './labels.js';
import { buildFontCss, createPages, makeContactSheet, pool, renderProduct, safeName } from './render.js';
import { organizePromo } from './organize.js';

export const DEFAULT_CONFIG = {
  brand: { name: '', tagline: '' },
  theme: {
    ink: '#14170f',
    olive: '#3f4a2e',
    accent: '#d96b2b',
    paper: '#f2f3ee',
    muted: '#6b735c',
  },
  size: 1280,
  quality: 92,
  variants: ['featured'],
  language: 'uk',
  labels: { maxChips: 3, showDiscount: true },
  claims: {
    banned: ['найкращ', 'наилучш', '100%', 'топ', 'хіт', 'хит', '№1', 'prom рекомендує', 'краща пропозиція'],
  },
};

const VARIANTS = ['featured', 'clean', 'badge', 'info'];

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

export async function loadConfig(file) {
  let raw = {};
  if (file) {
    raw = await readJson(path.resolve(ROOT, file));
  } else {
    try {
      raw = await readJson(path.join(ROOT, 'promo-images.config.json'));
    } catch {}
  }
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    brand: { ...DEFAULT_CONFIG.brand, ...(raw.brand || {}) },
    theme: { ...DEFAULT_CONFIG.theme, ...(raw.theme || {}) },
    labels: { ...DEFAULT_CONFIG.labels, ...(raw.labels || {}) },
    claims: { ...DEFAULT_CONFIG.claims, ...(raw.claims || {}) },
  };
}

export function resolveVariants(value) {
  const list = Array.isArray(value) ? value : String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
  const final = list.length ? list : DEFAULT_CONFIG.variants;
  const bad = final.filter((v) => !VARIANTS.includes(v));
  if (bad.length) throw new Error(`promo: unknown variant(s) ${bad.join(', ')} — use ${VARIANTS.join(' | ')}`);
  return [...new Set(final)];
}

export function normalizeProduct(raw) {
  const categories = (raw.categories || [])
    .map((c) => (typeof c === 'string' ? c : c?.name))
    .filter(Boolean);
  const attributes = (raw.attributes || [])
    .map((a) => ({
      name: a?.name ?? a?.label ?? '',
      options: Array.isArray(a?.options) ? a.options.filter((v) => v != null && v !== '') : a?.value ? [a.value] : [],
    }))
    .filter((a) => a.name && a.options.length);
  const images = (raw.images || [])
    .map((img) => (typeof img === 'string' ? { src: img, alt: '' } : { id: img?.id, src: img?.src || img?.url, alt: img?.alt || '' }))
    .filter((img) => img.src);
  if (raw.image && typeof raw.image === 'string') images.unshift({ src: raw.image, alt: '' });
  return {
    id: raw.id ?? raw.product_id ?? raw.ID ?? raw.sku ?? '',
    sku: String(raw.sku ?? raw.SKU ?? '').trim(),
    title: stripHtml(pickLanguage(raw.name ?? raw.title ?? '', 'uk')),
    permalink: raw.permalink ?? '',
    description: raw.description ?? '',
    shortDescription: raw.short_description ?? raw.shortDescription ?? '',
    price: raw.price ?? '',
    regularPrice: raw.regular_price ?? raw.regularPrice ?? '',
    salePrice: raw.sale_price ?? raw.salePrice ?? '',
    stock: raw.stock_status ?? raw.stock ?? '',
    categories,
    attributes,
    images,
    totalSales: Number(raw.total_sales ?? raw.totalSales ?? 0) || 0,
    createdAt: raw.date_created ?? raw.createdAt ?? '',
  };
}

export async function loadProducts(file, opts = {}) {
  const data = await readJson(path.resolve(ROOT, file));
  const list = Array.isArray(data) ? data : data.products || data.items || [];
  if (!list.length) throw new Error(`promo: no products in ${file}`);
  let products = list.map(normalizeProduct);
  if (opts.productId) products = products.filter((p) => String(p.id) === String(opts.productId));
  if (opts.sku) products = products.filter((p) => p.sku.toLowerCase() === String(opts.sku).toLowerCase());
  if (opts.category) {
    const needle = String(opts.category).toLowerCase();
    products = products.filter((p) => p.categories.some((c) => c.toLowerCase().includes(needle)));
  }
  const offset = Math.max(0, Number(opts.offset) || 0);
  const limit = Number(opts.limit) || 0;
  products = products.slice(offset, limit > 0 ? offset + limit : undefined);
  if (!products.length) throw new Error('promo: no products match the filters');
  return { products, source: data.source || file, generatedAt: data.generatedAt || null };
}

const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

function writeCsv(rows, file) {
  const header = ['sku', 'name', 'main_image', 'badge_image', 'info_image', 'source_image'];
  const body = rows.map((row) => header.map((key) => csvCell(row[key])).join(',')).join('\r\n');
  return writeFile(file, '\uFEFF' + header.join(',') + '\r\n' + body + '\r\n');
}

const bar = (done, total, started) => {
  const width = 28;
  const k = total ? done / total : 0;
  const rate = done / Math.max(0.001, (Date.now() - started) / 1000);
  process.stdout.write(`\r  [${'█'.repeat(Math.round(k * width)).padEnd(width, '░')}] ${done}/${total} · ${rate.toFixed(1)} img/s`);
};

export async function runPromo(opts = {}) {
  const config = await loadConfig(opts.configFile);
  if (opts.language) config.language = opts.language;
  if (!['uk', 'ru'].includes(config.language)) throw new Error('promo: language must be "uk" or "ru"');
  const variants = resolveVariants(opts.variants || config.variants);
  if (Number(config.size) !== 1280) throw new Error('promo: config.size must be 1280 (Prom maximum)');
  const feedFile = opts.feed || 'work/promo-pilot/feed.json';
  const { products, source } = await loadProducts(feedFile, opts);
  const outDir = path.resolve(ROOT, opts.outDir || 'out/promo/trailgear');
  const cacheDir = path.join(ROOT, 'work/promo/cache');
  const workers = Math.max(1, Math.min(8, Number(opts.workers) || 4));

  console.log(`▶ Prom images: ${products.length} product(s) · ${variants.join(',')} · 1280×1280`);
  console.log(`  feed: ${path.relative(ROOT, path.resolve(ROOT, feedFile))}`);

  if (opts.dryRun) {
    for (const product of products.slice(0, 20)) {
      const labels = buildLabels(product, config);
      const hero = labels.hero ? `${labels.hero.value}${labels.hero.unit ? ` ${labels.hero.unit}` : ''}` : '—';
      console.log(`  ${String(product.id).padEnd(8)} ${labels.kind.padEnd(14)} hero=${hero.padEnd(10)} chips=${labels.chips.map((c) => c.value).join(' / ') || '—'}${labels.warnings.length ? `  ⚠ ${labels.warnings.join(',')}` : ''}`);
    }
    if (products.length > 20) console.log(`  … and ${products.length - 20} more`);
    console.log('  dry run — nothing rendered');
    return { products: products.length, dryRun: true };
  }

  await mkdir(outDir, { recursive: true });
  await mkdir(cacheDir, { recursive: true });
  const fontsCss = await buildFontCss(ROOT);
  const renderer = await createPages({ workers, width: 1280, height: 1280 });
  const started = Date.now();
  let done = 0;

  const results = await pool(products, renderer.pages.length, async (product, index, worker) => {
    const labels = buildLabels(product, config);
    const baseName = `${product.id}-${safeName(product.sku || product.title)}`;
    try {
      const expected = await Promise.all(
        variants.map(async (variant) => {
          try {
            const info = await stat(path.join(outDir, `${baseName}-${variant}.jpg`));
            return info.isFile() ? info : null;
          } catch {
            return null;
          }
        }),
      );
      if (!opts.force && expected.every(Boolean)) {
        const files = Object.fromEntries(variants.map((variant, i) => [variant, { file: path.join(outDir, `${baseName}-${variant}.jpg`), bytes: expected[i].size }]));
        done++;
        if (process.stdout.isTTY) bar(done, products.length, started);
        else if (done % 10 === 0 || done === products.length) console.log(`  ${done}/${products.length}`);
        return { product, labels, files, trim: null, layout: null, photoCard: false, cached: true };
      }
      const rendered = await renderProduct(renderer.pages[worker], {
        product, labels, config, outDir, variants, fontsCss, cacheDir, force: !!opts.force, baseName,
      });
      if (variants.includes('clean') && rendered.trim.whiteRatio < 0.5 && !labels.warnings.includes('non_white_bg')) {
        labels.warnings.push('non_white_bg');
      }
      done++;
      if (process.stdout.isTTY) bar(done, products.length, started);
      else if (done % 10 === 0 || done === products.length) console.log(`  ${done}/${products.length}`);
      return { product, labels, ...rendered };
    } catch (error) {
      done++;
      if (process.stdout.isTTY) process.stdout.write('\n');
      console.log(`  ✕ ${product.id} ${product.sku || product.title}: ${error.message.split('\n')[0]}`);
      return { product, labels, error: error.message };
    }
  });
  await renderer.close();
  if (process.stdout.isTTY) process.stdout.write('\n');

  const relative = (file) => path.relative(outDir, file).replace(/\\/g, '/');
  const manifest = {
    generatedAt: new Date().toISOString(),
    source,
    feed: path.relative(ROOT, path.resolve(ROOT, feedFile)),
    config: {
      brand: config.brand,
      theme: config.theme,
      size: config.size,
      quality: config.quality,
      language: config.language,
      variants,
    },
    products: results.map((r) => {
      const base = {
        id: r.product.id,
        sku: r.product.sku,
        title: r.product.title,
        permalink: r.product.permalink,
        categories: r.product.categories,
        sourceImage: r.product.images?.[0]?.src || '',
        labels: {
          hero: r.labels.hero,
          corner: r.labels.corner,
          chips: r.labels.chips,
          kind: r.labels.kind,
          model: r.labels.model,
          headline: r.labels.headline,
          topRight: r.labels.topRight,
        },
        warnings: r.labels.warnings,
      };
      if (r.error) return { ...base, error: r.error };
      return {
        ...base,
        layout: r.layout || 'cached',
        photoCard: !!r.photoCard,
        cached: !!r.cached,
        trim: r.trim
          ? {
              width: r.trim.width,
              height: r.trim.height,
              whiteRatio: Number(r.trim.whiteRatio.toFixed(3)),
              contentRatio: Number(r.trim.contentRatio.toFixed(3)),
            }
          : null,
        files: Object.fromEntries(Object.entries(r.files).map(([variant, info]) => [variant, { file: relative(info.file), bytes: info.bytes }])),
      };
    }),
  };
  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

  const baseUrl = String(opts.baseUrl || '').replace(/\/$/, '');
  const csvRows = results
    .filter((r) => !r.error && r.files)
    .map((r) => {
      const file = (variant) => (r.files[variant] ? `${baseUrl ? `${baseUrl}/` : ''}${relative(r.files[variant].file)}` : '');
      return {
        sku: r.product.sku || r.product.id,
        name: r.product.title,
        main_image: file('featured') || file('clean'),
        badge_image: file('badge'),
        info_image: file('info'),
        source_image: r.product.images?.[0]?.src || '',
      };
    });
  const csvFile = path.join(outDir, 'prom-images.csv');
  await writeCsv(csvRows, csvFile);

  let organized = null;
  if (opts.organize) {
    organized = await organizePromo({ outDir, manifest, batchSize: Number(opts.batchSize) || 500 });
  }

  if (opts.sheet !== false) {
    try {
      for (const variant of variants) {
        const files = results.filter((r) => !r.error && r.files?.[variant]).map((r) => r.files[variant].file);
        for (let i = 0; i < files.length; i += 100) {
          const chunk = files.slice(i, i + 100);
          const name = `sheet-${variant}${files.length > 100 ? `-${i / 100 + 1}` : ''}.jpg`;
          await makeContactSheet(chunk, path.join(outDir, name), 5);
        }
      }
    } catch (error) {
      console.log(`  ! contact sheet skipped: ${error.message.split('\n')[0]}`);
    }
  }

  const warnings = new Map();
  for (const r of results) {
    for (const warning of r.labels?.warnings || []) warnings.set(warning, (warnings.get(warning) || 0) + 1);
  }
  const failures = results.filter((r) => r.error).length;
  console.log(`✓ ${results.length - failures}/${results.length} products → ${path.relative(ROOT, outDir)}`);
  console.log(`  manifest: ${path.relative(ROOT, path.join(outDir, 'manifest.json'))}`);
  console.log(`  csv:      ${path.relative(ROOT, csvFile)}`);
  if (warnings.size) console.log(`  warnings: ${[...warnings.entries()].map(([k, v]) => `${k}×${v}`).join(', ')}`);
  if (failures) console.log(`  failures: ${failures} (see manifest.json)`);
  return { products: products.length, failures, outDir, manifest, csvFile, organized };
}
