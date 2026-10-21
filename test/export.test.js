import test from 'node:test';
import assert from 'node:assert/strict';
import { exportArgs, EXPORTS } from '../src/render/export.js';
import { pickVariants, bundleLook, BUNDLES } from '../src/presets/index.js';

test('gif export scales to an even width with a one-pass palette', () => {
  const a = exportArgs('gif', { input: 'in.mp4', output: 'o.gif', width: 481, fps: 12, from: 2, to: 5 });
  assert.deepEqual(a.slice(0, 4), ['-ss', '2', '-t', '3']);
  const f = a[a.indexOf('-filter_complex') + 1];
  assert.match(f, /fps=12,scale=482:-2/);
  assert.match(f, /palettegen.*paletteuse/);
  assert.equal(a.at(-1), 'o.gif');
});

test('webm export uses VP9 constant quality and Opus', () => {
  const a = exportArgs('webm', { input: 'in.mp4', output: 'o.webm' });
  assert.ok(a.includes('libvpx-vp9') && a.includes('libopus'));
  assert.equal(a[a.indexOf('-b:v') + 1], '0');
  assert.ok(!a.includes('-vf'), 'no scaling unless asked');
  assert.ok(!a.includes('-ss'), 'whole video by default');
});

test('poster export grabs one frame at the given time', () => {
  const a = exportArgs('poster', { input: 'in.mp4', output: 'o.jpg', at: 12.5, width: 1280 });
  assert.deepEqual(a.slice(0, 2), ['-ss', '12.5']);
  assert.equal(a[a.indexOf('-frames:v') + 1], '1');
  assert.ok(EXPORTS.poster.ext === 'jpg');
});

test('unknown export kind and missing paths fail', () => {
  assert.throws(() => exportArgs('avi', { input: 'a', output: 'b' }), /unknown kind/);
  assert.throws(() => exportArgs('gif', { input: 'a' }), /required/);
});

test('variants are stable per project, unique, and spread over styles and music', () => {
  const a = pickVariants(5, { seed: 'shop' });
  assert.deepEqual(pickVariants(5, { seed: 'shop' }), a);
  assert.equal(new Set(a).size, 5);
  assert.ok(!a.includes('default'));
  assert.equal(new Set(a.map((k) => BUNDLES[k].style)).size, 5);
  assert.equal(new Set(a.map((k) => BUNDLES[k].music)).size, 5);
  assert.ok(!pickVariants(10, { seed: 'shop', exclude: ['luxury'] }).includes('luxury'));
  // asking for more than there are distinct musics still fills the list
  assert.equal(pickVariants(20, { seed: 'x' }).length, 20);
});

test('bundleLook spells out every look key', () => {
  assert.deepEqual(bundleLook('luxury'), { preset: 'luxury', style: 'luxe', music: 'cinematic', motion: 'smooth', transition: 'burn', textFx: 'tracking' });
  assert.equal(bundleLook('food').transition, 'flash');
  assert.throws(() => bundleLook('nope'), /unknown preset/);
});
