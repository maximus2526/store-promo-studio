// Title animations (textFx preset). prepare() splits text into characters when
// the effect needs it; animate(el, k, i) draws the state for progress k ∈ [0,1]
// of line i. Pure functions of k, like everything else on the stage.
import { css, ease, clamp, rng } from './lib.js';

const SPLIT = new Set(['split', 'typewriter', 'wave', 'scramble', 'bounce']);
// glyphs a scrambled letter cycles through (Latin + Cyrillic + digits)
const GLYPHS = 'ABCDEFGHJKLMNPRSTUVXYZЖЗИЛПФЦШЮЯ0123456789#%&$@';

export function prepare(node, fx) {
  if (!SPLIT.has(fx) || node.__chars) return node;
  const text = node.textContent;
  node.textContent = '';
  // letters of a word sit in a no-wrap box, so a title only breaks between words
  node.__chars = [];
  for (const part of text.split(/(\s+)/)) {
    if (!part) continue;
    const box = /^\s+$/.test(part) ? node : node.appendChild(Object.assign(document.createElement('i'), { className: 'tfx-w' }));
    for (const ch of part) {
      const s = document.createElement('i');
      s.className = 'ch';
      s.textContent = ch;
      s.__ch = ch;
      box.appendChild(s);
      node.__chars.push(s);
    }
  }
  if (fx === 'typewriter') {
    node.__caret = document.createElement('i');
    node.__caret.className = 'tfx-caret';
    node.appendChild(node.__caret);
  }
  return node;
}

export function animate(node, k, i, fx, t = 0) {
  k = clamp(k);
  switch (fx) {
    case 'split': {
      const n = node.__chars.length;
      node.__chars.forEach((c, j) => {
        const kk = ease.outBack(clamp(k * (1 + n * 0.06) - j * 0.06));
        css(c, { transform: `translateY(${((1 - kk) * -0.7).toFixed(3)}em) rotate(${((1 - kk) * -12).toFixed(1)}deg)`, opacity: String(clamp(kk * 1.4)) });
      });
      css(node, { transform: 'none' });
      break;
    }
    case 'typewriter': {
      const n = node.__chars.length;
      const shown = Math.floor(k * n + 0.001);
      node.__chars.forEach((c, j) => css(c, { opacity: j < shown ? '1' : '0' }));
      // caret blinks after typing, hidden once the line is old
      const blink = k >= 1 ? (Math.floor(t * 2.4) % 2 ? '0' : '1') : '1';
      css(node.__caret, { opacity: k > 0 ? blink : '0', display: k >= 1 && i === 0 ? 'none' : '' });
      css(node, { transform: 'none' });
      break;
    }
    case 'blur':
      css(node, { transform: `translateY(${((1 - k) * 12).toFixed(1)}px)`, filter: k < 0.999 ? `blur(${((1 - k) * 22).toFixed(1)}px)` : 'none', opacity: String(clamp(k * 1.3)) });
      break;
    case 'pop':
      css(node, { transform: `scale(${Math.max(0, ease.outBack(k, 2.2)).toFixed(3)})`, transformOrigin: '0 60%', opacity: String(clamp(k * 3)) });
      break;
    case 'tracking':
      css(node, { transform: 'none', letterSpacing: `${((1 - ease.outCubic(k)) * 0.45 - 0.04).toFixed(3)}em`, opacity: String(clamp(k * 1.5)) });
      break;
    case 'slide':
      css(node, { transform: `translateX(${((1 - k) * (i % 2 ? 60 : -60)).toFixed(1)}%)`, opacity: String(clamp(k * 1.6)) });
      break;
    case 'wave': {
      // letters rise in a wave, then keep a small ripple while on screen
      node.__chars.forEach((c, j) => {
        const kk = ease.outCubic(clamp(k * 1.6 - j * 0.04));
        const ripple = kk >= 1 ? Math.sin(t * 4 - j * 0.55) * 0.035 : 0;
        css(c, { transform: `translateY(${((1 - kk) * 0.9 + ripple).toFixed(3)}em)`, opacity: String(clamp(kk * 1.5)) });
      });
      css(node, { transform: 'none' });
      break;
    }
    case 'bounce': {
      const n = node.__chars.length;
      node.__chars.forEach((c, j) => {
        const kk = ease.outBounce(clamp(k * (1 + n * 0.035) - j * 0.035));
        css(c, { transform: `translateY(${((1 - kk) * -1.3).toFixed(3)}em)`, opacity: String(clamp(kk * 4)) });
      });
      css(node, { transform: 'none' });
      break;
    }
    case 'scramble': {
      // each letter shows random glyphs until the reveal sweep reaches it
      const n = node.__chars.length;
      const r = rng(Math.floor(t * 24) * 131 + i * 7 + 1);
      node.__chars.forEach((c, j) => {
        const settled = k >= 1 || j < Math.floor(k * 1.25 * n) - 2;
        const blank = /\s/.test(c.__ch);
        c.textContent = settled || blank ? c.__ch : GLYPHS[Math.floor(r() * GLYPHS.length)];
        css(c, { opacity: settled ? '1' : k > 0 && j < k * 1.25 * n + 3 ? '0.55' : '0', color: settled ? '' : 'var(--accent)' });
      });
      css(node, { transform: 'none' });
      break;
    }
    case 'flip':
      css(node, { transform: `perspective(900px) rotateX(${((1 - ease.outBack(k, 1.4)) * -95).toFixed(1)}deg)`, transformOrigin: '50% 0', opacity: String(clamp(k * 2.2)) });
      break;
    case 'glitch': {
      const r = rng(Math.floor(t * 30) * 17 + i + 3);
      const amp = k < 1 ? (1 - k) : 0;
      css(node, {
        transform: amp ? `translate(${((r() - 0.5) * 70 * amp).toFixed(1)}px, ${((r() - 0.5) * 14 * amp).toFixed(1)}px) skewX(${((r() - 0.5) * 18 * amp).toFixed(1)}deg)` : 'none',
        textShadow: amp > 0.02 ? `${(9 * amp).toFixed(1)}px 0 rgba(255,0,70,.8), ${(-9 * amp).toFixed(1)}px 0 rgba(0,230,255,.8)` : '',
        opacity: k <= 0 ? '0' : amp > 0.6 && r() < 0.3 ? '0.35' : '1',
      });
      break;
    }
    default: // rise: out of a mask (the original)
      css(node, { transform: `translateY(${((1 - k) * 110).toFixed(1)}%)` });
  }
}
