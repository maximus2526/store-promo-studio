// Syntax-check every JavaScript file without adding a linter dependency.
import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const roots = ['cli.js', 'src', 'test'];
const files = [];
async function walk(entry) {
  if (entry.endsWith('.js')) return files.push(entry);
  for (const name of await readdir(entry)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const next = path.join(entry, name);
    const isDir = await readdir(next).then(() => true, () => false);
    if (isDir) await walk(next);
    else if (next.endsWith('.js')) files.push(next);
  }
}
for (const root of roots) {
  const isDir = await readdir(root).then(() => true, () => false);
  if (isDir) await walk(root);
  else files.push(root);
}
let failed = 0;
for (const file of files.sort()) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (r.status !== 0) {
    failed++;
    console.error(`✕ ${file}\n${r.stderr.trim()}`);
  }
}
if (failed) {
  console.error(`\n${failed} file(s) failed`);
  process.exit(1);
}
console.log(`✓ ${files.length} files okay`);
