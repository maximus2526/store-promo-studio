import test from 'node:test';
import assert from 'node:assert/strict';
import { slug, resolveFormat, resolveConfig, configFromPrompt, FORMATS } from '../src/config.js';
import { resolvePresets } from '../src/presets/index.js';

test('slug keeps a readable store name', () => {
  assert.equal(slug('https://my-store.com/'), 'my-store');
  assert.equal(slug('https://www.my-store.com/shop/page'), 'my-store');
  assert.equal(slug('https://leafline.example.com/'), 'leafline');
  assert.equal(slug('https://shop.example.co.uk/'), 'shop-example');
  assert.equal(slug('https://fail-scissors.example.com/'), 'failscissors');
  assert.equal(slug(''), 'promo');
});

test('format presets', () => {
  assert.deepEqual(resolveFormat('landscape'), { ...FORMATS.landscape });
  assert.equal(resolveFormat('reels').width, 1080);
  assert.equal(resolveFormat('reels').height, 1920);
  assert.equal(resolveFormat({ width: 1080, height: 1920 }).name, 'reels');
  assert.throws(() => resolveFormat('tv'), /unknown format/);
});

test('minimal config gets defaults', () => {
  const cfg = resolveConfig({ prompt: 'Зроби магазин', sites: [{ url: 'https://my-store.com' }] });
  assert.equal(cfg.name, 'my-store');
  assert.equal(cfg.mode, 'store');
  assert.equal(cfg.format.name, 'landscape');
  assert.equal(cfg.language, 'uk');
  assert.equal(cfg.social.enabled, true);
  assert.equal(cfg.social.platforms.youtube.enabled, true);
  assert.equal(resolvePresets({}).quality.frameFormat, 'jpeg'); // render settings come from the quality preset
});

test('explicit product mode and reels format', () => {
  const cfg = resolveConfig({ prompt: 'Product', sites: [{ url: 'https://a.myshopify.com/products/x' }], mode: 'product', format: 'reels' });
  assert.equal(cfg.mode, 'product');
  assert.equal(cfg.format.name, 'reels');
  assert.equal(cfg.social.enabled, true);
});

test('configFromPrompt extracts and removes URLs', () => {
  const p = configFromPrompt('Build me a store with the design of https://a.com/ and https://b.com/');
  assert.deepEqual(p.sites.map((s) => s.url), ['https://a.com/', 'https://b.com/']);
  assert.equal(p.prompt, 'Build me a store with the design of this site');
  assert.equal(p.name, 'a');
});

test('Cyrillic names and IDN hosts give distinct readable slugs, not "promo"', async () => {
  const { slug } = await import('../src/config.js');
  assert.equal(slug('Мій магазин'), 'mii-mahazyn');
  assert.equal(slug('Квіти весна'), 'kvity-vesna');
  assert.equal(slug('https://квіти.укр/'), 'kvity');
  assert.equal(slug('https://xn--b1ame7a1g.xn--j1amh/'), 'kvity');
  assert.notEqual(slug('Мій магазин'), slug('Квіти весна'));
  assert.equal(slug('https://leafline.example.com/'), 'leafline');
});

test('only the preset canvases are accepted as custom sizes', async () => {
  const { resolveFormat } = await import('../src/config.js');
  assert.equal(resolveFormat({ width: 1080, height: 1920 }).name, 'reels');
  assert.throws(() => resolveFormat({ width: 1280, height: 720 }), /not supported/);
  assert.equal(resolveFormat('square').height, 1080);
  assert.equal(resolveFormat({ width: 1080, height: 1350 }).name, 'portrait');
  assert.throws(() => resolveFormat('cinema'), /unknown format/);
});
