// After a batch render, lay the featured images out for import:
//   import/<sku>.jpg              flat, one file per product
//   by-category/<slug>/<sku>.jpg  browse / category uploads
//   batches/batch-001/<sku>.jpg   500-file chunks for bulk uploads
// Hard links are used when the filesystem supports them; otherwise a copy.
import { copyFile, link, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { slug } from '../config.js';
import { safeName } from './render.js';

const csvCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;

async function linkOrCopy(src, dest) {
  await mkdir(path.dirname(dest), { recursive: true });
  await rm(dest, { force: true });
  try {
    await link(src, dest);
  } catch {
    await copyFile(src, dest);
  }
}

export async function organizePromo({ outDir, manifest, batchSize = 500 }) {
  const products = (manifest.products || []).filter((product) => product.files?.featured);
  if (!products.length) throw new Error('organize: the manifest has no featured files');
  const size = Math.max(1, Number(batchSize) || 500);
  const importDir = path.join(outDir, 'import');
  const categoryDir = path.join(outDir, 'by-category');
  const batchDir = path.join(outDir, 'batches');
  const reviewDir = path.join(outDir, 'review', 'weapon-risk');
  for (const dir of [importDir, categoryDir, batchDir, reviewDir]) await rm(dir, { recursive: true, force: true });
  for (const dir of [importDir, categoryDir, batchDir, reviewDir]) await mkdir(dir, { recursive: true });

  const used = new Set();
  const rows = [];
  const reviewRows = [];
  let index = 0;
  for (const product of products) {
    const src = path.join(outDir, product.files.featured.file);
    const sku = product.sku || String(product.id);
    let base = safeName(sku) || String(product.id);
    if (used.has(base)) base = `${base}-${product.id}`;
    used.add(base);
    const file = `${base}.jpg`;
    const category = product.categories?.[0] || 'Без категорії';
    const categorySlug = slug(category) || 'uncategorized';
    const batch = `batch-${String(Math.floor(index / size) + 1).padStart(3, '0')}`;
    await linkOrCopy(src, path.join(importDir, file));
    await linkOrCopy(src, path.join(categoryDir, categorySlug, file));
    await linkOrCopy(src, path.join(batchDir, batch, file));
    if (product.warnings?.includes('weapon_or_ammo_risk')) {
      await linkOrCopy(src, path.join(reviewDir, file));
      reviewRows.push({ sku, name: product.title, category, file: `review/weapon-risk/${file}`, source_image: product.sourceImage || '' });
    }
    rows.push({
      sku,
      name: product.title,
      category,
      file: `import/${file}`,
      category_file: `by-category/${categorySlug}/${file}`,
      batch_file: `batches/${batch}/${file}`,
      source_image: product.sourceImage || '',
    });
    index++;
  }

  const header = ['sku', 'name', 'category', 'file', 'category_file', 'batch_file', 'source_image'];
  const body = rows.map((row) => header.map((key) => csvCell(row[key])).join(',')).join('\r\n');
  await writeFile(path.join(outDir, 'import-map.csv'), '\uFEFF' + header.join(',') + '\r\n' + body + '\r\n');

  const reviewHeader = ['sku', 'name', 'category', 'file', 'source_image'];
  const reviewBody = reviewRows.map((row) => reviewHeader.map((key) => csvCell(row[key])).join(',')).join('\r\n');
  await writeFile(path.join(outDir, 'review-weapon.csv'), '\uFEFF' + reviewHeader.join(',') + '\r\n' + reviewBody + '\r\n');

  const categories = new Set(rows.map((row) => row.category));
  const batches = Math.ceil(rows.length / size);
  console.log(`  organized: import/ ${rows.length} · by-category/ ${categories.size} folders · batches/ ${batches} · review/weapon-risk/ ${reviewRows.length}`);
  return { importDir, categoryDir, batchDir, reviewDir, rows: rows.length, categories: categories.size, batches, review: reviewRows.length };
}
