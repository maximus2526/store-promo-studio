// Reels toolkit (config.reels): a progress bar, a hook line over the first
// seconds, a creator-handle chip and a "link in bio" sticker, all kept out of
// the areas the platform UI covers. `safe: true` draws those areas as guides
// (also ?safe=1 on the preview URL). Pure functions of t, like the scenes.
import { CONFIG, DURATION, FORMAT, PRESETS } from '../timeline.js';
import { safeZones } from '../config.js';
import { el, css, ease, prog, clamp } from './lib.js';
import { prepare, animate } from './textfx.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ICON = { arrow: '↗', bag: '🛍', pill: '' };

export function build(stage) {
  const R = CONFIG.reels;
  const forced = new URLSearchParams(location.search).has('safe');
  if (!R && !forced) return { update() {} };
  const cfg = { progress: null, hook: null, handle: null, cta: null, price: null, ...R, safe: forced || !!R?.safe };
  const Z = safeZones(FORMAT);
  const FX = PRESETS.textFx?.name || 'rise';
  const root = el('div', 'rl', null, stage);
  css(root, { '--rl-top': `${Z.top}px`, '--rl-bottom': `${Z.bottom}px`, '--rl-side': `${Z.side}px`, '--rl-right': `${Z.right}px` });

  const bar = cfg.progress ? el('div', `rl-progress is-${cfg.progress}`, cfg.progress === 'segments' ? '<i></i>'.repeat(5) : '<i></i>', root) : null;
  const fills = bar ? [...bar.children] : [];

  const hook = cfg.hook?.text ? el('div', 'rl-hook', `<span>${esc(cfg.hook.text)}</span>`, root) : null;
  const hookText = hook ? prepare(hook.firstChild, FX) : null;

  const handle = cfg.handle ? el('div', 'rl-handle', `<b></b><span>${esc(cfg.handle)}</span>`, root) : null;

  const cta = cfg.cta?.text ? el('div', `rl-cta is-${cfg.cta.style}`, `<span>${esc(cfg.cta.text)}</span>${ICON[cfg.cta.style] ? `<i>${ICON[cfg.cta.style]}</i>` : ''}`, root) : null;
  const ctaAt = cfg.cta ? (cfg.cta.at ?? DURATION - cfg.cta.for - 0.15) : 0;

  const price = cfg.price ? el('div', 'rl-price', `${cfg.price.old ? `<s>${esc(cfg.price.old)}</s>` : ''}<b>${esc(cfg.price.text)}</b>`, root) : null;
  const priceAt = cfg.price ? (cfg.price.at ?? DURATION * 0.4) : 0;

  if (cfg.safe) {
    const g = el('div', 'rl-safe', '<i class="t"></i><i class="b"></i><i class="r"></i>', root);
    g.dataset.zones = `${Z.top}/${Z.bottom}/${Z.right}`;
  }

  // segments: the bar is split in equal parts, one per slide-ish beat
  const SEG = fills.length;

  return {
    update(t) {
      const k = clamp(t / DURATION);
      fills.forEach((f, i) => (SEG > 1 ? css(f, { '--p': clamp(k * SEG - i).toFixed(4) }) : css(f, { transform: `scaleX(${k.toFixed(4)})` })));

      if (hook) {
        const a = 0.15;
        const inK = ease.outCubic(prog(t, a, a + 0.55));
        const out = 1 - ease.inCubic(prog(t, cfg.hook.until, cfg.hook.until + 0.35));
        animate(hookText, inK, 0, FX, t);
        css(hook, { opacity: String(clamp(out * (FX === 'rise' ? clamp(inK * 2) : 1))), transform: `translateY(${((1 - inK) * 30 - (1 - out) * 24).toFixed(1)}px)` });
      }
      if (handle) {
        const s = ease.outCubic(prog(t, 0.2, 0.7));
        css(handle, { opacity: String(s), transform: `translateX(${((1 - s) * 40).toFixed(1)}px)` });
      }
      if (price) {
        const on = ease.outBack(prog(t, priceAt, priceAt + 0.45), 2.2);
        css(price, { opacity: String(clamp(on * 2)), transform: `scale(${on.toFixed(4)}) rotate(${(-6 + (1 - on) * 14).toFixed(2)}deg)` });
      }
      if (cta) {
        const on = ease.outBack(prog(t, ctaAt, ctaAt + 0.5), 1.8);
        const pulse = t > ctaAt + 0.5 ? 0.04 * Math.sin((t - ctaAt) * 6) : 0;
        css(cta, { opacity: String(clamp(on * 2)), transform: `translateX(-50%) scale(${(on * (1 + pulse)).toFixed(4)}) rotate(${(-2 + (1 - on) * -6).toFixed(2)}deg)` });
      }
    },
  };
}
