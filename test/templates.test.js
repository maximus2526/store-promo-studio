import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, applyTemplate, fillTemplateCopy } from '../src/templates/index.js';
import { BUNDLES, STYLES, MUSIC, MOTION, TRANSITIONS, TEXT_FX, resolvePresets } from '../src/presets/index.js';
import { resolveConfig } from '../src/config.js';

const tables = { preset: BUNDLES, style: STYLES, music: MUSIC, motion: MOTION, transition: TRANSITIONS, textFx: TEXT_FX };

for (const [name, t] of Object.entries(TEMPLATES)) {
  test(`template "${name}" is complete and resolves`, () => {
    assert.ok(['store', 'product', 'media'].includes(t.mode), 'mode');
    assert.ok(!t.format || ['landscape', 'reels'].includes(t.format), 'format');
    for (const [k, table] of Object.entries(tables)) if (t[k] != null) assert.ok(table[t[k]], `${k} "${t[k]}" does not exist`);
    for (const lang of ['uk', 'en']) {
      const c = t.copy[lang];
      assert.ok(c?.prompt && c.tagline, `${lang} copy`);
      assert.ok(Array.isArray(c.headline) && c.headline.length >= 1 && c.headline.length <= 3, `${lang} headline`);
      assert.ok(Array.isArray(c.features) && c.features.length <= 4, `${lang} features`);
      if (t.mode !== 'media') assert.equal(c.features.length, 4, `${lang}: store/product templates show 4 feature badges`);
    }
    const raw = t.mode === 'media'
      ? { template: name, media: { title: 'Acme' }, language: 'uk' }
      : { template: name, sites: [{ url: 'https://acme.com' }], language: 'en' };
    const cfg = resolveConfig(raw);
    assert.equal(cfg.mode, t.mode);
    resolvePresets(applyTemplate(raw));
    const filled = fillTemplateCopy(applyTemplate(raw), { brand: 'Acme', product: 'Widget', price: '$9' });
    assert.doesNotMatch(JSON.stringify([filled.headline, filled.lockup, filled.features]), /\{(brand|product|price)\}/);
  });
}

test('templates have unique labels', () => {
  const labels = Object.values(TEMPLATES).map((t) => t.label);
  assert.equal(new Set(labels).size, labels.length);
});
