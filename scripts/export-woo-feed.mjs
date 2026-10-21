#!/usr/bin/env node
// Export WooCommerce products into a JSON feed for `node cli.js promo`.
// Uses the WordPress/Woo REST API with Basic Auth. Some Cloudflare setups
// rejects `per_page`/`fields`, so paginate with `category` + `page` (10/page).
//
//   WP_API_URL=https://example-store.com WP_API_USERNAME=… WP_API_PASSWORD=… \
//   node scripts/export-woo-feed.mjs --categories 15,16 --limit 30 --out work/promo-pilot/feed.json
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const arg = (name, fallback = '') => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const base = (process.env.WP_API_URL || 'https://example-store.com').replace(/\/$/, '');
const user = process.env.WP_API_USERNAME;
const pass = process.env.WP_API_PASSWORD;
if (!user || !pass) throw new Error('Set WP_API_USERNAME and WP_API_PASSWORD (application password)');
const auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
const categories = arg('categories', '15,16').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(arg('limit', '30'));
const perCategory = Number(arg('per-category', '6'));
const out = path.resolve(arg('out', 'work/promo-pilot/feed.json'));
const maxPages = Number(arg('max-pages', '40'));

// Prom forbids weapons, ammo and magazines in photos; keep the pilot clean.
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

async function page(category, number) {
  const url = `${base}/wp-json/wc/v3/products?category=${encodeURIComponent(category)}&page=${number}`;
  const res = await fetch(url, { headers: { Authorization: auth, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`GET ${url} → ${res.status} ${res.statusText}`);
  const totalPages = Number(res.headers.get('x-wp-totalpages') || 0);
  return { products: await res.json(), totalPages };
}

const all = [];
const seen = new Set();
for (const category of categories) {
  let totalPages = maxPages;
  for (let p = 1; p <= Math.min(totalPages, maxPages); p++) {
    const { products, totalPages: tp } = await page(category, p);
    if (tp) totalPages = tp;
    if (!products.length) break;
    for (const product of products) {
      if (seen.has(product.id)) continue;
      seen.add(product.id);
      if (!product.images?.length) continue;
      if (!product.attributes?.length) continue;
      const attrs = (product.attributes || []).map((a) => `${a.name}: ${(a.options || []).join(', ')}`).join(' ');
      if (RISK_RE.test(plain(`${product.name} ${product.description} ${product.short_description} ${attrs}`))) continue;
      all.push({ ...product, _categories: [category] });
    }
    process.stdout.write(`\r  category ${category}: page ${p}/${Math.min(totalPages, maxPages)} · ${all.length} candidates`);
  }
  process.stdout.write('\n');
}

all.sort((a, b) => score(b) - score(a) || String(b.date_created).localeCompare(String(a.date_created)));
const selected = [];
const perCat = new Map();
for (const product of all) {
  const cat = product._categories[0];
  if ((perCat.get(cat) || 0) >= perCategory) continue;
  selected.push(product);
  perCat.set(cat, (perCat.get(cat) || 0) + 1);
  if (selected.length >= limit) break;
}
for (const product of all) {
  if (selected.length >= limit) break;
  if (!selected.includes(product)) selected.push(product);
}
await mkdir(path.dirname(out), { recursive: true });
await writeFile(out, JSON.stringify({ generatedAt: new Date().toISOString(), source: base, categories, products: selected }, null, 2) + '\n');
console.log(`✓ ${selected.length} products → ${path.relative(process.cwd(), out)}`);
for (const p of selected.slice(0, 12)) {
  const attrs = (p.attributes || []).map((a) => `${a.name}: ${(a.options || []).join('/')}`).join(' · ');
  console.log(`  ${p.id} · ${p.name} · ${attrs || 'no attrs'}`);
}
