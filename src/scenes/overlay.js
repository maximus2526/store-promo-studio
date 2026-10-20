// Global finishing layers: transition flashes, vignette, animated film grain.
import { T, PRESETS, WIDTH, HEIGHT } from '../timeline.js';
import { el, css, decay, rng } from './lib.js';

export function build(stage) {
  const MO = PRESETS.motion;
  const flash = el('div', 'fx-flash', null, stage);
  const vignette = el('div', 'fx-vignette', null, stage);
  const grain = el('div', 'fx-grain', null, stage);
  css(vignette, { '--vig': String(MO.vignette) });
  css(grain, { opacity: String(MO.grain) });
  // cinematic letterbox (landscape only: a 9:16 reel has no room for bars)
  const bars = MO.letterbox && WIDTH > HEIGHT ? [el('div', 'fx-bar top', null, stage), el('div', 'fx-bar bottom', null, stage)] : [];

  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(256, 256);
  const r = rng(42);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(r() * 255);
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  grain.style.backgroundImage = `url(${c.toDataURL()})`;

  return {
    update(t) {
      const flashes = T.m?.flashes || [T.s2.drop, T.s3.hit];
      const f = flashes.reduce((sum, at, i) => sum + (i ? 0.3 : 0.8) * decay(t, at, 6), 0);
      css(flash, { opacity: String(Math.min(1, f * MO.flash)) });
      // the stage clock drives CSS-only background motion (aurora drift etc.)
      stage.style.setProperty('--t', t.toFixed(3));
      bars.forEach((b) => css(b, { transform: `scaleY(${Math.min(1, t / 0.6).toFixed(3)})` }));
      const fr = Math.floor(t * 60);
      const rr = rng(fr + 1);
      css(grain, { backgroundPosition: `${Math.floor(rr() * 256)}px ${Math.floor(rr() * 256)}px` });
    },
  };
}
