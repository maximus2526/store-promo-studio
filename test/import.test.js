import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, readdir, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { importMedia } from '../src/media/import.js';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
const ff = (...a) => assert.equal(spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...a]).status, 0);

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'sps-import-'));
  const src = path.join(root, 'src');
  await mkdir(src);
  ff('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=30', '-t', '1', '-pix_fmt', 'yuv420p', path.join(src, '02-clip.mp4'));
  ff('-f', 'lavfi', '-i', 'color=c=orange:size=800x600', '-frames:v', '1', path.join(src, '01-photo.png'));
  await writeFile(path.join(src, '03-broken.jpg'), 'not an image');
  await symlink(src, path.join(src, 'loop')); // a symlinked folder must not recurse forever
  return { root, src, work: path.join(root, 'work', 'demo') };
}

test('import skips a broken file, records sources and swaps the media folder in atomically', { skip: !hasFfmpeg }, async () => {
  const { src, work } = await fixture();
  const r = await importMedia({ inputs: [src], workDir: work, name: 'demo', log: () => {} });
  assert.equal(r.manifest.items.length, 2);
  assert.deepEqual(r.manifest.skipped, ['03-broken.jpg']);
  assert.deepEqual(r.manifest.sources, [src]);
  const files = await readdir(path.join(work, 'media'));
  assert.ok(files.includes('manifest.json') && files.includes('clip-02.webm'));
  assert.ok(!(await readdir(path.dirname(work))).some((f) => f.includes('.tmp-')), 'staging folder left behind');
  const m = JSON.parse(await readFile(path.join(work, 'media', 'manifest.json'), 'utf8'));
  assert.equal(m.items[0].file, 'img-01.png');
});

test('import accepts single files and refuses to mix a different source into the same project', { skip: !hasFfmpeg }, async () => {
  const { src, work } = await fixture();
  await importMedia({ inputs: [path.join(src, '01-photo.png')], workDir: work, name: 'demo', log: () => {} });
  await assert.rejects(importMedia({ inputs: [src], workDir: work, name: 'demo', log: () => {} }), /already holds media imported from/);
  const r = await importMedia({ inputs: [src], workDir: work, name: 'demo', force: true, log: () => {} });
  assert.equal(r.manifest.items.length, 2);
});
