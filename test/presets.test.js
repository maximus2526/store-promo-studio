import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STYLES, FONTS, BACKGROUNDS, MUSIC, MOTION, TRANSITIONS, TEXT_FX, BUNDLES, QUALITY, resolvePresets, styleVars, parseColor, catalog } from '../src/presets/index.js';
import * as timeline from '../src/timeline.js';
import { resolveConfig } from '../src/config.js';
import { synthesize } from '../src/audio/synth.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = (f) => readFileSync(path.join(ROOT, f), 'utf8');

test('every style has valid colours, known fonts and a known background', () => {
  for (const [name, st] of Object.entries(STYLES)) {
    if (st.auto) continue;
    for (const k of ['accent', 'accent2', 'ink']) assert.ok(parseColor(st[k]), `${name}.${k}`);
    for (const k of ['sans', 'display']) assert.ok(st[k] == null || FONTS[st[k]], `${name}.${k} = ${st[k]}`);
    assert.ok(BACKGROUNDS[st.background], `${name}.background = ${st.background}`);
    const vars = styleVars(st);
    assert.match(vars['--accent'], /^#[0-9a-f]{6}$/);
    assert.ok(['#111111', '#ffffff'].includes(vars['--on-accent']));
  }
});

test('every bundled font weight is installed with Cyrillic', () => {
  for (const [key, f] of Object.entries(FONTS)) {
    for (const w of f.weights) {
      const css = path.join(ROOT, 'node_modules/@fontsource', f.pkg, `${w}.css`);
      assert.ok(existsSync(css), `${key} ${w}: ${css} missing — npm install`);
      assert.match(readFileSync(css, 'utf8'), /cyrillic/, `${key} ${w} has no Cyrillic subset`);
    }
  }
});

test('every bundle resolves and points at existing presets', () => {
  for (const [name, b] of Object.entries(BUNDLES)) {
    const r = resolvePresets({ preset: name });
    assert.equal(r.style.name, b.style, name);
    assert.equal(r.music.name, b.music, name);
    assert.equal(r.motion.name, b.motion, name);
    if (b.transition) assert.equal(r.transition.name, b.transition);
    if (b.textFx) assert.equal(r.textFx.name, b.textFx);
  }
});

test('auto style follows the site theme colour, and falls back to Woodmart', () => {
  const r = resolvePresets({ style: 'auto' }, { themeColor: '#1e40af' });
  assert.equal(r.style.source, 'themeColor');
  assert.notEqual(r.style.accent, STYLES.woodmart.accent);
  const d = resolvePresets({ style: 'auto' }, {});
  assert.equal(d.style.source, 'default');
  assert.equal(d.style.accent, STYLES.woodmart.accent);
});

test('unknown preset names fail with the list of valid ones', () => {
  assert.throws(() => resolvePresets({ style: 'nope' }), /unknown style preset "nope"/);
  assert.throws(() => resolvePresets({ transition: 'nope' }), /unknown transition/);
});

test('every background, transition and text animation has an implementation', () => {
  const css = src('src/scenes/styles.css');
  for (const bg of Object.keys(BACKGROUNDS)) if (bg !== 'dots') assert.ok(css.includes(`bg-${bg}`), `background ${bg} has no CSS`);
  const overlay = src('src/scenes/overlay.js');
  for (const tr of Object.keys(TRANSITIONS)) if (!['flash', 'none'].includes(tr)) assert.ok(overlay.includes(`'${tr}'`), `transition ${tr} not handled in overlay.js`);
  const fx = src('src/scenes/textfx.js');
  for (const name of Object.keys(TEXT_FX)) if (name !== 'rise') assert.ok(fx.includes(`case '${name}'`), `textFx ${name} not handled in textfx.js`);
  const synth = src('src/audio/synth.js');
  for (const [name, m] of Object.entries(MUSIC)) {
    if (!['none'].includes(m.kick)) assert.ok(synth.includes(`MU.kick === '${m.kick}'`), `${name}: kick ${m.kick}`);
    if (m.hats !== 'none') assert.ok(synth.includes(`case '${m.hats}'`), `${name}: hats ${m.hats}`);
    assert.ok(synth.includes(`case '${m.bass}'`), `${name}: bass ${m.bass}`);
  }
  for (const [name, m] of Object.entries(MOTION)) for (const k of ['shake', 'particles', 'flash', 'grain', 'vignette']) assert.equal(typeof m[k], 'number', `${name}.${k}`);
  assert.ok(Object.keys(QUALITY).length >= 4);
});

test('catalog lists every section', () => {
  const titles = catalog().map((s) => s.title);
  assert.equal(titles.length, 8);
  assert.ok(catalog().every((s) => s.items.length > 0));
});

const baseSite = { width: 1480, height: 6000, cards: [], header: { x: 0, y: 0, w: 1480, h: 120 } };
for (const [name, mu] of Object.entries(MUSIC)) {
  test(`music "${name}" synthesizes cleanly at ${mu.bpm} BPM`, () => {
    timeline.configure(resolveConfig({ prompt: 'Store', sites: [{ url: 'https://my-store.com' }], music: name }), [baseSite]);
    assert.ok(Math.abs(timeline.BEAT - 60 / mu.bpm) < 1e-9, 'beat grid follows the BPM');
    const { L, R } = synthesize({ sampleRate: 22050 });
    let peak = 0;
    let energy = 0;
    for (const ch of [L, R]) {
      for (let i = 0; i < ch.length; i++) {
        const v = ch[i];
        if (!Number.isFinite(v)) assert.fail(`${name}: NaN/Infinity at sample ${i}`);
        const a = Math.abs(v);
        if (a > peak) peak = a;
        energy += v * v;
      }
    }
    assert.ok(peak <= 1, `${name}: clips (peak ${peak.toFixed(3)})`);
    assert.ok(peak > 0.2, `${name}: too quiet (peak ${peak.toFixed(3)})`);
    assert.ok(energy / (2 * L.length) > 1e-4, `${name}: almost silent`);
  });
}
