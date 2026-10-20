import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveProjectCopy, isPlausibleBrand } from '../src/site-data.js';

const walkStrings = (value, out = []) => {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((item) => walkStrings(item, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => walkStrings(item, out));
  return out;
};

const noVendorName = (copy) => assert.doesNotMatch(JSON.stringify(copy), /woodmart/i);

test('Trailgear title yields the real store brand, not the demo vendor', () => {
  const copy = deriveProjectCopy(
    { language: 'uk', sites: [{ url: 'https://example-store.com/' }], product: {} },
    [
      {
        brandName: '',
        brand: '',
        title: 'Інтернет магазин тактичного спорядження » Trailgear',
        description: 'Тактичне спорядження...',
        url: 'https://example-store.com/',
      },
    ],
  );
  assert.equal(copy.brand.name, 'Trailgear');
  assert.equal(copy.brand.watermark, 'TRAILGEAR');
  assert.equal(copy.lockup.title, 'Trailgear');
  noVendorName(copy);
});

test('hostname is a readable brand fallback when the page has none', () => {
  const copy = deriveProjectCopy(
    { language: 'en', sites: [{ url: 'https://my-cool-store.com/' }], product: {} },
    [{ brandName: '', brand: '', title: '', description: '' }],
  );
  assert.match(copy.brand.name, /^My Cool(?: Store)?$/);
  assert.ok(copy.brand.name.trim().length > 0);
  assert.equal(copy.lockup.title, copy.brand.name);
  noVendorName(copy);
});

test('product mode uses the product title and includes its price in the caption', () => {
  const copy = deriveProjectCopy(
    { mode: 'product', language: 'en', sites: [{ url: 'https://kuro.com/' }], product: {} },
    [{ product: { title: 'Kuro Forged Shears', price: '€89.00' } }],
  );
  assert.equal(copy.lockup.title, 'Kuro Forged Shears');
  assert.match(copy.social.caption, /Kuro Forged Shears/);
  assert.ok(copy.social.caption.includes('€89.00'));
  noVendorName(copy);
});

test('a page title separator does not leak into the brand', () => {
  const copy = deriveProjectCopy(
    { language: 'en', sites: [{ url: 'https://mystore.com/' }], product: {} },
    [{ title: 'My Store — Official' }],
  );
  assert.notEqual(copy.brand.name, 'My Store — Official');
  assert.equal(copy.brand.name, 'My Store');
  assert.equal(copy.lockup.title, 'My Store');
});

test('output has only the documented keys and every string is trimmed', () => {
  const copy = deriveProjectCopy(
    { language: 'uk', sites: [{ url: 'https://example-store.com/' }], product: {} },
    [
      {
        title: ' Інтернет магазин тактичного спорядження » Trailgear ',
        description: '  Тактичне   спорядження...  ',
        nav: ['  Головна  ', '  Каталог  '],
        heroHeading: '  Новий сезон  ',
      },
    ],
  );
  assert.deepEqual(Object.keys(copy).sort(), ['brand', 'headline', 'lockup', 'social']);
  assert.deepEqual(Object.keys(copy.brand).sort(), ['name', 'tabSuffix', 'watermark']);
  assert.deepEqual(Object.keys(copy.lockup).sort(), ['tagline', 'title']);
  assert.deepEqual(Object.keys(copy.headline).sort(), ['kicker', 'lines']);
  assert.deepEqual(Object.keys(copy.social).sort(), ['caption', 'hashtags']);
  for (const value of walkStrings(copy)) {
    assert.equal(value, value.trim(), `untrimmed string: ${JSON.stringify(value)}`);
  }
});

test('header link texts never become the brand (falls back to the page title)', () => {
  for (const junk of ['Вхід / Реєстрація', '+38 067 123 45 67', 'Free shipping on all orders over $50', 'Logo', 'Login / Register']) {
    const copy = deriveProjectCopy(
      { language: 'uk', sites: [{ url: 'https://example-store.com/' }], product: {} },
      [{ brandName: junk, brand: '', title: 'Інтернет магазин тактичного спорядження » Trailgear', description: '' }],
    );
    assert.equal(copy.brand.name, 'Trailgear', `brandName "${junk}" leaked into the brand`);
  }
});

test('brand plausibility and extra title separators', () => {
  assert.equal(isPlausibleBrand('Trailgear'), true);
  assert.equal(isPlausibleBrand('Fail Scissors'), true);
  assert.equal(isPlausibleBrand('Вхід / Реєстрація'), false);
  assert.equal(isPlausibleBrand('+38 067 123 45 67'), false);
  const copy = deriveProjectCopy(
    { language: 'en', sites: [{ url: 'https://x.com/' }], product: {} },
    [{ brandName: '', brand: '', title: 'Leafline · Plants and pots for every windowsill', description: '' }],
  );
  assert.equal(copy.brand.name, 'Leafline');
});

test('IDN hosts give a readable brand, never punycode', () => {
  const brand = (url) => deriveProjectCopy({ language: 'uk', sites: [{ url }], product: {} }, [{ brandName: '', brand: '', title: '', description: '' }]).brand.name;
  assert.equal(brand('https://квіти.укр/'), 'Квіти');
  assert.equal(brand('https://xn--b1ame7a1g.xn--j1amh/'), 'Квіти');
  assert.doesNotMatch(brand('https://магазин.укр/'), /xn--/i);
});
