import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLabels, normalizeAttributes, formatSize, discountPercent } from '../src/promo/labels.js';
import { normalizeProduct, resolveVariants, DEFAULT_CONFIG } from '../src/promo/index.js';
import { esc } from '../src/promo/template.js';

const ranger = {
  id: 67018,
  sku: 'Ranger_821',
  title: 'Сумка-баул Ranger 120л мультикам',
  description: '<p>Баул 120 л. Матеріал: посилена тканина Oxford 600D із водонепроникним просоченням. Система MOLLE. Стропи прошиті посиленими швами.</p>',
  short_description: 'Великий баул для спорядження',
  price: '1677.00',
  regular_price: '1677.00',
  sale_price: '',
  categories: [{ name: 'Сумки та баули' }],
  attributes: [
    { name: 'Колір', options: ['Multicam'] },
    { name: 'Об’єм', options: ['120'] },
    { name: 'Країна виробник', options: ['Україна'] },
    { name: 'Виробник', options: ['Ranger'] },
    { name: 'Довжина', options: ['82см'] },
  ],
  images: [{ id: 67019, src: 'https://example.com/bag.jpg' }],
};

const config = { ...DEFAULT_CONFIG, brand: { name: 'TRAILGEAR', tagline: 'ТАКТИЧНЕ СПОРЯДЖЕННЯ' } };

test('attribute aliases work in uk/ru/en', () => {
  const a = normalizeAttributes([
    { name: 'Об’єм', options: ['120'] },
    { name: 'Материал', options: ['Cordura 1000D'] },
    { name: 'color', options: ['Olive'] },
    { name: 'Невідомий', options: ['x'] },
  ]);
  assert.equal(a.volume, '120');
  assert.equal(a.material, 'Cordura 1000D');
  assert.equal(a.color, 'Olive');
  assert.equal(Object.keys(a).length, 3);
});

test('size and discount parsing', () => {
  assert.equal(formatSize('S/M/L/XL/XXL'), 'S–XXL');
  assert.equal(formatSize('S - XXL'), 'S–XXL');
  assert.equal(formatSize('40-46'), '40–46');
  assert.equal(formatSize('L (LONG)/L (REGULAR)/M (REGULAR)/S (REGULAR)/XXXL (LONG)'), 'S–XXXL');
  assert.equal(discountPercent('3462', '1729.50'), 50);
  assert.equal(discountPercent('1000', ''), 0);
});

test('Ranger bag gets a volume hero, factual chips and a UA flag', () => {
  const product = normalizeProduct(ranger);
  const labels = buildLabels(product, config);
  assert.equal(labels.hero.key, 'volume');
  assert.equal(labels.hero.value, '120');
  assert.equal(labels.hero.unit, 'Л');
  assert.equal(labels.topRight.type, 'ua');
  assert.ok(labels.chips.some((c) => c.value === 'OXFORD 600D'));
  assert.ok(labels.chips.some((c) => c.value === 'MOLLE'));
  assert.ok(labels.chips.some((c) => c.value === 'ВОДОНЕПРОНИКНИЙ'));
  assert.equal(labels.chips.length, 3);
  assert.deepEqual(labels.warnings, []);
});

test('discount is a hero only when there is no stronger spec', () => {
  const product = normalizeProduct({
    ...ranger,
    attributes: [{ name: 'Колір', options: ['Olive'] }],
    description: '<p>Простий товар</p>',
    regular_price: '1000',
    sale_price: '700',
    price: '700',
  });
  const labels = buildLabels(product, config);
  assert.equal(labels.hero.key, 'discount');
  assert.equal(labels.hero.value, '-30%');
});

test('volume hero plus discount puts the discount in the corner', () => {
  const product = normalizeProduct({ ...ranger, regular_price: '2000', sale_price: '1500', price: '1500' });
  const labels = buildLabels(product, config);
  assert.equal(labels.hero.key, 'volume');
  assert.equal(labels.corner.value, '-25%');
});

test('weapon/ammo risk is flagged from the description', () => {
  const product = normalizeProduct({
    ...ranger,
    description: '<p>Підсумок має кишеню під магазини та набої.</p>',
  });
  const labels = buildLabels(product, config);
  assert.ok(labels.warnings.includes('weapon_or_ammo_risk'));
});

test('featured is the default and variants are validated', () => {
  assert.deepEqual(DEFAULT_CONFIG.variants, ['featured']);
  assert.deepEqual(resolveVariants('featured'), ['featured']);
  assert.deepEqual(resolveVariants('clean,badge'), ['clean', 'badge']);
  assert.throws(() => resolveVariants('clean,hero'), /unknown variant/);
});

test('HTML escaping keeps the template safe', () => {
  assert.equal(esc('<b>"x" & y</b>'), '&lt;b&gt;&quot;x&quot; &amp; y&lt;/b&gt;');
});
