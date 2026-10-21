#!/usr/bin/env node
// Export WooCommerce products into a JSON feed for `node cli.js promo`.
// Uses the WordPress/Woo REST API with Basic Auth. Some Cloudflare setups
// rejects `per_page`/`fields`, so paginate with `page` (10 products/page).
//
//   WP_API_URL=https://example-store.com WP_API_USERNAME=… WP_API_PASSWORD=… \
//   node scripts/export-woo-feed.mjs --all --out work/promo-all/feed.json
//   node scripts/export-woo-feed.mjs --categories 15,16 --limit 30 --out work/promo-pilot/feed.json
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, fallback = '') => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const has = (name) => args.includes(`--${name}`);
const base = (process.env.WP_API_URL || 'https://example-store.com').replace(/\/$/, '');
const user = process.env.WP_API_USERNAME;
const pass = process.env.WP_API_PASSWORD;
if (!user || !pass) throw new Error('Set WP_API_USERNAME and WP_API_PASSWORD (application password)');

const auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const allMode = has('all');
const categories = allMode ? [] : arg('categories', '15,16').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(arg('limit', allMode ? '0' : '30'));
const perCategory = Number(arg('per-category', '6'));
const out = path.resolve(arg('out', allMode ? 'work/promo-all/feed.json' : 'work/promo-pilot/feed.json'));
const maxPages = Number(arg('max-pages', '0'));
const concurrency = Math.max(1, Math.min(8, Number(arg('concurrency', '4'))));
const excludeRisk = has('exclude-risk');
const skipNoAttrs = has('skip-no-attrs');
const includeNoImage = has('include-no-image');

const RISK_RE = /(під магазин|для магазин|набо[їи]|патрон|збро[яі]|гранат|снаряд|боєприпас|кобур|ремен[ьі] для зброї|магазин(и)? для зброї|ножі|ніж\b)/i;
const plain = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const score = (product) => {
  const options = (product.attributes || []).flatMap((a) => a.options || []);
  const text = options.join(' ').toLowerCase();
  let s = 0;
  if (/\b\d{2,3}\s*(л|l)\b/.test(text)) s += 4;
  if (/cordura|oxford|nylon|нейлон|поліестер|polyester/i.test(text)) s += 4;
  if (/s|m|l|xl|xxl|\d{2}\s*[-–]\s*\d{2}/i.test(text)) s += 2;
  if (/україн|ukraine/i.test(text)) s += 2;
  if (/molle/i.test(text)) s += 1;
  s += Math.min((product.attributes || []).length, 5);
  return s;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url, attempt = 1) {
  const res = await fetch(url, { headers: { Authorization: auth, Accept: 'application/json', 'User-Agent': UA } });
  if (res.ok) return res;
  if ([403, 408, 425, 429, 500, 502, 503, 504].includes(res.status) && attempt < 4) {
    await sleep(800 * attempt * attempt);
    return request(url, attempt + 1);
  }
  throw new Error(`GET ${url} → ${res.status} ${res.statusText}`);
}

async function fetchPage(number, category) {
  const query = category ? `category=${encodeURIComponent(category)}&page=${number}` : `page=${number}`;
  const url = `${base}/wp-json/wc/v3/products?${query}`;
  const res = await request(url);
  return {
    products: await res.json(),
    totalPages: Number(res.headers.get('x-wp-totalpages') || 0),
    total: Number(res.headers.get('x-wp-total') || 0),
  };
}

async function pool(items, workers, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, items.length) }, async () => {
      for (;;) {
        const index = next++;
        if (index >= items.length) return;
        results[index] = await fn(items[index], index);
      }
    }),
  );
  return results;
}

function keep(product) {
  if (!includeNoImage && !product.images?.length) return false;
  if (skipNoAttrs && !product.attributes?.length) return false;
  if (excludeRisk) {
    const attrs = (product.attributes || []).map((a) => `${a.name}: ${(a.options || []).join(', ')}`).join(' ');
    if (RISK_RE.test(plain(`${product.name} ${product.description} ${product.short_description} ${attrs}`))) return false;
  }
  return true;
}

const collected = [];
if (allMode) {
  const first = await fetchPage(1);
  const pages = maxPages ? Math.min(maxPages, first.totalPages) : first.totalPages;
  console.log(`▶ ${first.total} products · ${pages} pages · concurrency ${concurrency}`);
  const numbers = Array.from({ length: pages }, (_, i) => i + 1);
  let done = 0;
  await pool(numbers, concurrency, async (n) => {
    const data = n === 1 ? first : await fetchPage(n);
    for (const product of data.products) if (keep(product)) collected.push(product);
    done++;
    if (done % 10 === 0 || done === pages) process.stdout.write(`\r  page ${done}/${pages} · ${collected.length} products`);
  });
  process.stdout.write('\n');
} else {
  for (const category of categories) {
    const first = await fetchPage(1, category);
    const pages = maxPages ? Math.min(maxPages, first.totalPages) : first.totalPages;
    console.log(`▶ category ${category} · ${first.total} products · ${pages} pages`);
    const numbers = Array.from({ length: pages }, (_, i) => i + 1);
    let done = 0;
    await pool(numbers, concurrency, async (n) => {
      const data = n === 1 ? first : await fetchPage(n, category);
      for (const product of data.products) if (keep(product)) collected.push({ ...product, _categories: [category] });
      done++;
      if (done % 10 === 0 || done === pages) process.stdout.write(`\r  page ${done}/${pages} · ${collected.length} products`);
    });
    process.stdout.write('\n');
  }
}

const byId = new Map();
for (const product of collected) if (!byId.has(product.id)) byId.set(product.id, product);
let selected = [...byId.values()];

if (allMode) {
  selected.sort((a, b) => String(a.name).localeCompare(String(b.name), 'uk'));
} else {
  selected.sort((a, b) => score(b) - score(a) || String(b.date_created).localeCompare(String(a.date_created)));
  const picked = [];
  const perCat = new Map();
  for (const product of selected) {
    const cat = product._categories[0];
    if ((perCat.get(cat) || 0) >= perCategory) continue;
    picked.push(product);
    perCat.set(cat, (perCat.get(cat) || 0) + 1);
    if (limit && picked.length >= limit) break;
  }
  for (const product of selected) {
    if (limit && picked.length >= limit) break;
    if (!picked.includes(product)) picked.push(product);
  }
  selected = picked;
}

if (limit && selected.length > limit) selected = selected.slice(0, limit);
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: base, mode: allMode ? 'all' : 'categories', categories, total: selected.length, products: selected }, null, 2) + '\n');
console.log(`✓ ${selected.length} products → ${path.relative(process.cwd(), out)}`);
for (const p of selected.slice(0, 8)) {
  const attrs = (p.attributes || []).map((a) => `${a.name}: ${(a.options || []).join('/')}`).join(' · ');
  console.log(`  ${p.id} · ${p.name} · ${attrs || 'no attrs'}`);
}
