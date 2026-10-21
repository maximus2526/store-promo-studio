// Playwright renderer for Prom product images: downloads the source photo,
// trims the white catalog margins, and screenshots the HTML template at 1280².
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderHtml } from './template.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const FONT_FAMILIES = { oswald: [500, 700], manrope: [400, 600, 700, 800] };

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
};

export const safeName = (value) =>
  String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90) || 'item';

export function mimeFor(file) {
  return MIME[path.extname(String(file)).toLowerCase()] || 'image/jpeg';
}

export async function buildFontCss(root) {
  const families = [];
  for (const [family, weights] of Object.entries(FONT_FAMILIES)) {
    const dir = path.join(root, 'node_modules', '@fontsource', family);
    for (const weight of weights) {
      const css = await readFile(path.join(dir, `${weight}.css`), 'utf8');
      for (const block of css.split('@font-face').slice(1)) {
        const comment = block.slice(0, block.indexOf('*/') + 2);
        if (!/cyrillic|latin-/.test(comment)) continue;
        if (/latin-ext|vietnamese|greek/.test(comment)) continue;
        const file = (block.match(/url\(\.\/files\/([^)]+\.woff2)\)/) || [])[1];
        if (!file) continue;
        const data = (await readFile(path.join(dir, 'files', file))).toString('base64');
        const range = (block.match(/unicode-range:\s*([^;]+);/) || [])[1];
        families.push(
          `@font-face{font-family:'${family[0].toUpperCase() + family.slice(1)}';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2');${range ? `unicode-range:${range};` : ''}}`,
        );
      }
    }
  }
  return families.join('\n');
}

export async function createPages({ workers = 4, width = 1280, height = 1280 } = {}) {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--force-color-profile=srgb',
      '--font-render-hinting=none',
      '--disable-lcd-text',
      '--hide-scrollbars',
      ...(process.env.PLAYWRIGHT_NO_SANDBOX ? ['--no-sandbox'] : []),
    ],
  });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const pages = await Promise.all(Array.from({ length: Math.max(1, workers) }, () => context.newPage()));
  return {
    browser,
    context,
    pages,
    async close() {
      await browser.close().catch(() => {});
    },
  };
}

export async function loadSourceImage(product, cacheDir, { force = false } = {}) {
  const url = product.images?.[0]?.src || product.image;
  if (!url) throw new Error('no source image');

  if (!/^https?:/i.test(url)) {
    const file = url.startsWith('file://') ? fileURLToPath(url) : path.resolve(url);
    return { buffer: await readFile(file), mime: mimeFor(file), file, url, cached: true };
  }

  const hash = createHash('sha1').update(url).digest('hex');
  await mkdir(cacheDir, { recursive: true });
  let ext = 'jpg';
  try {
    const meta = JSON.parse(await readFile(path.join(cacheDir, `${hash}.json`), 'utf8'));
    if (meta.ext) ext = meta.ext;
  } catch {}
  const file = path.join(cacheDir, `${hash}.${ext}`);
  if (!force) {
    try {
      return { buffer: await readFile(file), mime: mimeFor(file), file, url, cached: true };
    } catch {}
  }
  const res = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'image/avif,image/webp,image/png,image/jpeg,*/*' },
  });
  if (!res.ok) throw new Error(`image ${res.status} ${res.statusText}: ${url}`);
  const type = (res.headers.get('content-type') || '').split(';')[0].toLowerCase();
  ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('avif') ? 'avif' : 'jpg';
  const buffer = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buffer);
  await writeFile(path.join(cacheDir, `${hash}.json`), JSON.stringify({ url, type, ext, at: new Date().toISOString() }));
  return { buffer, mime: type || mimeFor(file), file, url, cached: false };
}

export async function trimImage(page, dataUrl) {
  const result = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let white = 0;
    let content = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const i = (y * width + x) * 4;
        const a = data[i + 3];
        const nearWhite = a < 10 || (data[i] >= 244 && data[i + 1] >= 244 && data[i + 2] >= 244);
        if (nearWhite) white++;
        else {
          content++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (!content) return { dataUrl: src, width, height, whiteRatio: 1, contentRatio: 1, trimmed: false };
    const pad = Math.round(Math.max(width, height) * 0.015);
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d').drawImage(c, minX, minY, w, h, 0, 0, w, h);
    return {
      dataUrl: out.toDataURL('image/png'),
      width: w,
      height: h,
      whiteRatio: white / (white + content),
      contentRatio: (w * h) / (width * height),
      trimmed: true,
    };
  }, dataUrl);
  return result;
}

export async function renderProduct(page, { product, labels, config, outDir, variants, fontsCss, cacheDir, baseName }) {
  const source = await loadSourceImage(product, cacheDir);
  const mime = source.mime || 'image/jpeg';
  const dataUrl = `data:${mime};base64,${source.buffer.toString('base64')}`;
  const featuredOnly = variants.length === 1 && variants[0] === 'featured';
  const trim = featuredOnly ? null : await trimImage(page, dataUrl);
  const heroLen = labels.hero ? `${labels.hero.value || ''}${labels.hero.unit || ''}`.length : 99;
  const portrait = !featuredOnly && trim.width / trim.height < 0.92 && heroLen <= 4 && labels.hero?.key !== 'material';
  const layout = featuredOnly ? 'featured' : portrait ? 'portrait' : 'wide';
  const photoCard = !featuredOnly && trim.whiteRatio < 0.35;
  const name = baseName || `${product.id}-${safeName(product.sku || product.title)}`;
  const files = {};

  for (const variant of variants) {
    const html = renderHtml({ product, labels, variant, config, image: variant === 'featured' ? dataUrl : trim.dataUrl, layout, photoCard, fontsCss });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
    });
    const file = path.join(outDir, `${name}-${variant}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: config.quality ?? 92 });
    const info = await stat(file);
    files[variant] = { file, bytes: info.size };
  }

  return { source, trim, layout, photoCard, files };
}

export async function pool(items, workers, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, workers) }, async (_, worker) => {
      for (;;) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await fn(items[index], index, worker);
      }
    }),
  );
  return results;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(stderr.split('\n').slice(-6).join('\n')))));
  });
}

export async function makeContactSheet(files, out, columns = 5) {
  if (!files.length) return null;
  const rows = Math.ceil(files.length / columns);
  const listFile = out.replace(/\.jpg$/i, '.txt');
  const lines = files.flatMap((file) => {
    const posix = path.resolve(file).replace(/\\/g, '/').replace(/'/g, "'\\''");
    return [`file '${posix}'`, 'duration 1'];
  });
  await writeFile(listFile, lines.join('\n') + '\n');
  const filter = `scale=256:256:force_original_aspect_ratio=decrease,pad=256:256:(ow-iw)/2:(oh-ih)/2:color=white,tile=${columns}x${rows}:padding=4:color=white`;
  await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile, '-vf', filter, '-frames:v', '1', out]);
  return out;
}
