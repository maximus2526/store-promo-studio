// Title animations (textFx preset). prepare() splits text into characters when
// the effect needs it; animate(el, k, i) draws the state for progress k ∈ [0,1]
// of line i. Pure functions of k, like everything else on the stage.
import { css, ease, clamp } from './lib.js';

const SPLIT = new Set(['split', 'typewriter']);

export function prepare(node, fx) {
  if (!SPLIT.has(fx) || node.__chars) return node;
  const text = node.textContent;
  node.textContent = '';
  node.__chars = [...text].map((ch) => {
    const s = document.createElement('i');
    s.className = 'ch';
    s.textContent = ch;
    node.appendChild(s);
    return s;
  });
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
    default: // rise: out of a mask (the original)
      css(node, { transform: `translateY(${((1 - k) * 110).toFixed(1)}%)` });
  }
}
