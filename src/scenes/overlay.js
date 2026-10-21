// Global finishing layers: scene-cut transitions (transition preset), flashes,
// vignette, film grain, and motion-preset overlays (letterbox, scanlines,
// chromatic split, light leaks, glow, beat pulses). Everything is a pure
// function of t, like the scenes.
import { T, PRESETS, WIDTH, HEIGHT, OFF, beats } from '../timeline.js';
import { el, css, decay, hits, rng, ease, lerp, clamp } from './lib.js';

const SVG = 'http://www.w3.org/2000/svg';

export function build(stage) {
  const MO = PRESETS.motion;
  const TR = PRESETS.transition?.name || 'flash';
  const scenes = [...stage.querySelectorAll('.scene')];

  const flash = el('div', 'fx-flash', null, stage);
  const vignette = el('div', 'fx-vignette', null, stage);
  const grain = el('div', 'fx-grain', null, stage);
  css(vignette, { '--vig': String(MO.vignette) });
  css(grain, { opacity: String(MO.grain) });
  // cinematic letterbox (landscape only: a 9:16 reel has no room for bars)
  const bars = MO.letterbox && WIDTH > HEIGHT ? [el('div', 'fx-bar top', null, stage), el('div', 'fx-bar bottom', null, stage)] : [];
  const scan = MO.scanlines ? el('div', 'fx-scan', null, stage) : null;
  const leak = MO.leaks ? el('div', 'fx-leak', null, stage) : null;
  const glow = MO.glow ? el('div', 'fx-glow', null, stage) : null;

  // transition layers (only the one in use is built)
  const wipe = TR === 'wipe' ? el('div', 'tx-wipe', null, stage) : null;
  const iris = TR === 'iris' ? el('div', 'tx-iris', null, stage) : null;
  const burn = TR === 'burn' ? el('div', 'tx-burn', null, stage) : null;
  const slices = TR === 'slice' ? el('div', 'tx-slices', '<i></i>'.repeat(6), stage) : null;
  const sliceBars = slices ? [...slices.children] : [];
  const glitch = TR === 'glitch' ? el('div', 'tx-glitch', '<i></i>'.repeat(7), stage) : null;
  const glitchBars = glitch ? [...glitch.children] : [];
  const blinds = TR === 'blinds' ? el('div', 'tx-blinds', '<i></i>'.repeat(10), stage) : null;
  const blindBars = blinds ? [...blinds.children] : [];
  const bubble = TR === 'bubble' ? el('div', 'tx-bubble', null, stage) : null;
  // horizontal-only blur for the whip pan
  let whipBlur = null;
  if (TR === 'whip') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = '<filter id="sps-whip" x="-20%" y="0" width="140%" height="100%"><feGaussianBlur stdDeviation="0 0"/></filter>';
    stage.appendChild(svg);
    whipBlur = svg.querySelector('feGaussianBlur');
  }
  // pixelate: sample one pixel per block (flood + tile) and grow it back
  let pixel = null;
  if (TR === 'pixel') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = '<filter id="sps-pixel" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood x="0" y="0" width="1" height="1"/><feComposite width="8" height="8"/><feTile result="a"/><feComposite in="SourceGraphic" in2="a" operator="in"/><feMorphology operator="dilate" radius="4"/></filter>';
    stage.appendChild(svg);
    pixel = { flood: svg.querySelector('feFlood'), comp: svg.querySelector('feComposite'), morph: svg.querySelector('feMorphology') };
  }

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

  const diag = Math.hypot(WIDTH, HEIGHT) / 2;

  return {
    update(t) {
      const flashes = (T.m?.flashes || [T.s2.drop, T.s3.hit]).filter((x) => x < OFF);
      // cuts that get the transition: the big scene changes (+ media montage cuts)
      const cuts = [...flashes, ...(T.m ? T.m.items.slice(1).map((s) => s.start) : [])];
      const f = flashes.reduce((sum, at, i) => sum + (i ? 0.3 : 0.8) * decay(t, at, 6), 0);
      css(flash, { opacity: String(Math.min(1, f * MO.flash * (TR === 'flash' ? 1 : TR === 'none' ? 0 : 0.35))) });
      // the stage clock drives CSS-only background motion (aurora drift etc.)
      stage.style.setProperty('--t', t.toFixed(3));
      bars.forEach((b) => css(b, { transform: `scaleY(${Math.min(1, t / 0.6).toFixed(3)})` }));
      const fr = Math.floor(t * 60);
      const rr = rng(fr + 1);
      css(grain, { backgroundPosition: `${Math.floor(rr() * 256)}px ${Math.floor(rr() * 256)}px` });

      // ── motion overlays
      if (scan) css(scan, { opacity: String(0.6 * MO.scanlines), '--roll': `${((t * 22) % 120) - 20}%` });
      if (leak) css(leak, { opacity: String(0.5 * MO.leaks * (0.7 + 0.3 * Math.sin(t * 0.9))), '--lx': `${10 + 25 * (0.5 + 0.5 * Math.sin(t * 0.35))}%`, '--ly': `${15 + 20 * (0.5 + 0.5 * Math.cos(t * 0.27))}%` });
      if (glow) css(glow, { opacity: String(0.8 * MO.glow) });

      // ── transitions: p ∈ [-1, 1] around each cut, `into` peaks at the cut
      const W = ['wipe', 'iris', 'slice', 'burn', 'blinds', 'bubble'].includes(TR) ? 0.3 : 0.22;
      let tx = 0;
      let ty = 0;
      let rot = 0;
      let px = 0;
      let sc = 1;
      let blur = 0;
      let whip = 0;
      let chroma = MO.chromatic ? 1.5 * MO.chromatic : 0;
      let ov = null; // the overlay transition in progress
      for (const cut of cuts) {
        const p = (t - cut) / W;
        if (p < -1 || p > 1) continue;
        const into = p < 0 ? ease.inCubic(1 + p) : 1 - ease.outCubic(p);
        ov = { p, into };
        if (TR === 'whip') {
          tx += (p < 0 ? -1 : 1) * into * WIDTH * 0.28;
          whip = Math.max(whip, into * 60);
        } else if (TR === 'zoom') {
          sc *= 1 + into * 0.3;
          blur += into * 9;
        } else if (TR === 'blur') {
          blur += into * 18;
        } else if (TR === 'push') {
          ty += (p < 0 ? -1 : 1) * into * HEIGHT * 0.4;
          blur += into * 4;
        } else if (TR === 'spin') {
          rot += (p < 0 ? 1 : -1) * into * 28;
          sc *= 1 + into * 0.45;
          blur += into * 10;
        } else if (TR === 'pixel') {
          px = Math.max(px, Math.round(into * 56));
        } else if (TR === 'glitch') {
          chroma = Math.max(chroma, into * 9);
          tx += (rr() - 0.5) * 60 * into;
        }
      }
      if (MO.pulse) sc *= 1 + 0.014 * MO.pulse * hits(t, beats(), 10);
      if (MO.handheld) {
        // layered slow sines: never repeats visibly, still a pure function of t
        const h = MO.handheld;
        tx += (Math.sin(t * 0.83) * 0.6 + Math.sin(t * 2.17 + 1.3) * 0.4) * WIDTH * 0.0045 * h;
        ty += (Math.sin(t * 0.71 + 2.1) * 0.6 + Math.sin(t * 1.93 + 0.4) * 0.4) * HEIGHT * 0.0045 * h;
        rot += (Math.sin(t * 0.57 + 0.7) * 0.6 + Math.sin(t * 1.61) * 0.4) * 0.35 * h;
        sc *= 1 + 0.02 * h; // hide the moving edges
      }

      const filters = [];
      if (blur > 0.05) filters.push(`blur(${blur.toFixed(2)}px)`);
      if (whip > 0.05) filters.push('url(#sps-whip)');
      if (px >= 3) {
        const half = Math.floor(px / 2);
        pixel.flood.setAttribute('x', String(half));
        pixel.flood.setAttribute('y', String(half));
        pixel.comp.setAttribute('width', String(px));
        pixel.comp.setAttribute('height', String(px));
        pixel.morph.setAttribute('radius', String(half));
        filters.push('url(#sps-pixel)');
      }
      if (chroma > 0.05) filters.push(`drop-shadow(${chroma.toFixed(2)}px 0 rgba(255,0,60,.55)) drop-shadow(${(-chroma).toFixed(2)}px 0 rgba(0,220,255,.55))`);
      const transform = tx || ty || rot || sc !== 1 ? `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${rot.toFixed(3)}deg) scale(${sc.toFixed(4)})` : 'none';
      const filter = filters.length ? filters.join(' ') : 'none';
      scenes.forEach((s) => css(s, { transform, filter }));
      if (whipBlur) whipBlur.setAttribute('stdDeviation', `${whip.toFixed(1)} 0`);

      const k = ov ? ov.into : 0;
      const p = ov ? ov.p : -1;
      if (wipe) css(wipe, { opacity: ov ? '1' : '0', transform: `translateX(${lerp(-175, 110, (p + 1) / 2).toFixed(1)}%) skewX(-18deg)` });
      if (iris) {
        const rad = diag * Math.abs(p);
        css(iris, { opacity: ov ? '1' : '0', background: `radial-gradient(circle at 50% 50%, transparent ${rad.toFixed(0)}px, #000 ${(rad + 2).toFixed(0)}px)` });
      }
      if (burn) css(burn, { opacity: (k * 0.95).toFixed(3), '--bx': `${lerp(-20, 120, (p + 1) / 2).toFixed(1)}%` });
      sliceBars.forEach((b, i) => {
        const side = i % 2 ? 1 : -1;
        let x = 101;
        if (ov && p < 0) x = side * (1 - ease.outCubic(clamp((p + 1) * 1.5 - i * 0.08))) * 101;
        else if (ov) x = -side * ease.inCubic(clamp(p * 1.5 - i * 0.08)) * 101;
        css(b, { transform: `translateX(${x.toFixed(1)}%)` });
      });
      blindBars.forEach((b, i) => {
        // close left→right before the cut, open from the other side after it
        const d = i * 0.06;
        const s2 = ov && p < 0 ? ease.outCubic(clamp((p + 1) * 1.6 - d)) : ov ? 1 - ease.inCubic(clamp(p * 1.6 - d)) : 0;
        css(b, { transform: `scaleX(${s2.toFixed(3)})`, transformOrigin: ov && p >= 0 ? (i % 2 ? '0 50%' : '100% 50%') : '' });
      });
      if (bubble) {
        const grow = ov ? (p < 0 ? ease.inCubic(1 + p) : 1 + ease.outCubic(p) * 0.4) : 0;
        css(bubble, { opacity: ov ? (p < 0 ? '1' : (1 - ease.outCubic(p)).toFixed(3)) : '0', transform: `scale(${(grow * diag / 5 * 1.05).toFixed(1)})` });
      }
      if (glitch) {
        css(glitch, { opacity: (k > 0.05 ? 1 : 0).toFixed(0) });
        glitchBars.forEach((b, i) => {
          const top = rr() * 100;
          css(b, {
            top: `${top.toFixed(1)}%`,
            height: `${(1 + rr() * 7).toFixed(1)}%`,
            transform: `translateX(${((rr() - 0.5) * 40 * k).toFixed(1)}%)`,
            background: ['var(--accent)', 'var(--accent2)', '#fff', '#00e5ff', '#ff2bd6', 'var(--ink)', '#fff'][i],
            opacity: (k * (0.4 + rr() * 0.6)).toFixed(2),
          });
        });
      }
    },
  };
}
