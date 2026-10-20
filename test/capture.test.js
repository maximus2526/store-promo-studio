import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupeGallery, isTracker } from '../src/capture/site.js';

test('product gallery drops size variants, webp twins, query strings and SVG icons', () => {
  const g = dedupeGallery([
    'https://s.test/wp-content/uploads/shirt.png',
    'https://s.test/wp-content/uploads/shirt.png.webp',
    'https://s.test/wp-content/uploads/shirt-300x300.png',
    'https://s.test/wp-content/uploads/lb-icon-trophy.svg',
    'https://s.test/wp-content/uploads/back.jpg?ver=2',
    'https://s.test/wp-content/uploads/back-150x150.jpg',
    'https://s.test/wp-content/uploads/side-scaled.jpg',
    'https://s.test/wp-content/uploads/side.jpg',
  ]);
  assert.deepEqual(g, [
    'https://s.test/wp-content/uploads/shirt.png',
    'https://s.test/wp-content/uploads/back.jpg?ver=2',
    'https://s.test/wp-content/uploads/side-scaled.jpg',
  ]);
});

test('analytics and ad pixels are recognised, the store itself is not', () => {
  assert.equal(isTracker('https://www.googletagmanager.com/gtag/js?id=G-1'), true);
  assert.equal(isTracker('https://www.google-analytics.com/g/collect'), true);
  assert.equal(isTracker('https://connect.facebook.net/en_US/fbevents.js'), true);
  assert.equal(isTracker('https://www.facebook.com/tr?id=1&ev=AddToCart'), true);
  assert.equal(isTracker('https://www.facebook.com/somepage'), false);
  assert.equal(isTracker('https://example-store.com/?wc-ajax=add_to_cart'), false);
});
