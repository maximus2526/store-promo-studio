import test from 'node:test';
import assert from 'node:assert/strict';
import { configure, OFF, WIDTH, HEIGHT, LAYOUT, FPS } from '../src/timeline.js';
import { resolveConfig } from '../src/config.js';

const config = (over = {}) => resolveConfig({ prompt: 'Build a store from this design', sites: [{ url: 'https://my-store.com' }], ...over });
const baseSite = { width: 1480, height: 6000, cards: [], header: { x: 0, y: 0, w: 1480, h: 120 } };
const flowSite = {
  ...baseSite,
  target: 0,
  hover: { x: 0, y: 0, w: 260, h: 400 },
  quickview: { x: 100, y: 100, w: 900, h: 600, add: { x: 400, y: 500, w: 200, h: 50 }, close: { x: 900, y: 100, w: 40, h: 40 } },
  sidecart: { x: 980, y: 0, w: 500, h: 828, close: { x: 1430, y: 10, w: 40, h: 40 } },
  shopNav: { x: 100, y: 40, w: 80, h: 30 },
  shop: { height: 5000, grid: { x: 100, y: 500, w: 1200, h: 800 }, filter: { x: 100, y: 300, w: 120, h: 30 }, filteredHeight: 4200 },
};

test('landscape store timeline is deterministic and skips missing segments', () => {
  const a = configure(config(), [baseSite]);
  const first = { duration: a.DURATION, t: JSON.stringify(a.T) };
  const b = configure(config(), [baseSite]);
  assert.equal(b.DURATION, a.DURATION);
  assert.equal(JSON.stringify(b.T), first.t);
  assert.equal(WIDTH, 1920);
  assert.equal(HEIGHT, 1080);
  assert.equal(FPS, 60);
  assert.equal(LAYOUT.compact, false);
  assert.equal(a.T.s3.hover, OFF);
  assert.equal(a.T.s3.shopClick, OFF);
  assert.ok(a.DURATION > 8);
});

test('full flow extends the timeline', () => {
  const plain = configure(config(), [baseSite]).DURATION;
  const full = configure(config(), [flowSite]).DURATION;
  assert.ok(full > plain, `${full} should be longer than ${plain}`);
});

test('reels layout uses 1080x1920 and adapts the browser', () => {
  const { T, DURATION } = configure(config({ format: 'reels' }), [flowSite]);
  assert.equal(WIDTH, 1080);
  assert.equal(HEIGHT, 1920);
  assert.equal(LAYOUT.compact, true);
  assert.equal(LAYOUT.browser.cx, 540);
  assert.ok(LAYOUT.browser.scale < 1);
  assert.ok(LAYOUT.handoff.scale > 0);
  assert.ok(DURATION > 8);
  assert.ok(T.s3.lockup[0] > T.s3.start);
});

test('product mode builds its own schedule and lockup', () => {
  const { T, DURATION } = configure(config({ mode: 'product', format: 'reels' }), [baseSite]);
  assert.ok(T.p);
  assert.equal(DURATION, T.p.end);
  assert.ok(T.p.pageIn[0] > T.p.start);
  assert.ok(T.p.lockup[0] > T.p.pageIn[0]);
  assert.equal(T.s3.lockup, T.p.lockup);
  assert.equal(T.s2.drop, T.p.start);
});

test('media mode builds a montage schedule and an end card', () => {
  const c = config({
    mode: 'media',
    format: 'reels',
    media: { assets: { items: [
      { kind: 'image', file: 'media/img-01.jpg' },
      { kind: 'video', file: 'media/clip-02.webm', duration: 2 },
    ] } },
  });
  const { T, DURATION, LAYOUT } = configure(c, []);
  assert.ok(T.m);
  assert.equal(T.m.items.length, 2);
  assert.equal(DURATION, T.m.end);
  assert.ok(T.m.items[0].end <= T.m.items[1].start);
  assert.ok(T.m.endCard[0] > T.m.items[1].end);
  assert.equal(T.m.start, 0);
  assert.equal(LAYOUT.compact, true);
});

test('feed formats (4:5, 1:1) keep pins, browser, plate and score card inside the frame', () => {
  for (const format of ['portrait', 'square']) {
    const { T } = configure(config({ format }), [flowSite]);
    assert.equal(LAYOUT.feed, true, format);
    assert.equal(LAYOUT.compact, true, format);
    const b = LAYOUT.browser;
    assert.ok(b.top >= 0 && b.top + b.h <= HEIGHT, `${format}: browser ${b.top}…${b.top + b.h} of ${HEIGHT}`);
    for (const p of LAYOUT.pins) assert.ok(p.y >= 0 && p.y + 80 <= b.top + 40 && p.ty > b.top && p.ty < b.top + b.h, `${format}: pin ${p.key} sits above the browser and points into it`);
    assert.ok(LAYOUT.psi.y + 260 <= HEIGHT, `${format}: score card fits`);
    assert.ok(LAYOUT.plate.y >= 0 && LAYOUT.plate.scale < 0.96, `${format}: assembly plate shrinks`);
    assert.ok(T.s3.lockup[0] > T.s3.start);
  }
  configure(config({ format: 'reels' }), [flowSite]);
  assert.equal(LAYOUT.feed, false);
});
