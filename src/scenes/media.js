// Media mode: a beat-cut montage built from the user's own photos and clips,
// then an end card. Files are normalized by `cli.js import`; videos are seeked
// frame-accurately so every render worker sees the same frame for a given t.
import { T, CONFIG } from '../timeline.js';
import { el, css, show, prog, ease, lerp, $ } from './lib.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const host = (u) => String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '');

// Fill the frame when the asset is close to a screen ratio; keep the whole
// asset for extreme panoramas and full-page captures, where cover would crop
// away most of the content. Clips always fill.
function fitFor(it) {
  if (it?.kind === 'video') return 'cover';
  const w = Number(it?.width);
  const h = Number(it?.height);
  if (!(w > 0) || !(h > 0)) return 'cover';
  const ratio = w / h;
  return ratio >= 0.55 && ratio <= 1.8 ? 'cover' : 'contain';
}

// Frame-accurate seek. Never "gives up" silently: a frame grabbed before the
// decoder delivered the new position would differ between render workers.
const SEEK_TIMEOUT = 8000;
async function seekVideo(v, time) {
  if (!v) return;
  if (v.readyState < 2) await v.__ready;
  const target = Math.max(0, Math.min(time, Math.max(0, (v.duration || time) - 0.02)));
  if (Math.abs(v.currentTime - target) < 0.002 && !v.seeking) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      v.removeEventListener('seeked', done);
      reject(new Error(`video seek timed out: ${v.currentSrc} @ ${target.toFixed(3)}s`));
    }, SEEK_TIMEOUT);
    function done() {
      clearTimeout(timer);
      resolve();
    }
    v.addEventListener('seeked', done, { once: true });
    v.currentTime = target;
  });
}

export function build(stage, site) {
  const manifest = CONFIG.media?.assets || site.media || {};
  // same list (and order) as timeline.js mediaTimeline(), so slides[i] ↔ T.m.items[i]
  const items = manifest.items || [];
  const title = CONFIG.media?.title || manifest.title || CONFIG.lockup?.title || '';
  const subtitle = CONFIG.media?.subtitle || manifest.subtitle || CONFIG.lockup?.tagline || '';
  const cta = CONFIG.media?.cta || manifest.cta || 'Shop now';
  const url = CONFIG.media?.url || manifest.url || '';
  const brand = CONFIG.brand?.name || '';

  const root = el('div', 'scene sm', null, stage);
  const slides = items.map((it, i) => {
    const node = el('div', 'sm-slide', null, root);
    const bg = el('div', 'sm-bg', null, node);
    const media = el('div', 'sm-media', null, node);
    el('div', 'sm-shade', null, node);
    const fit = fitFor(it);
    let video = null;
    let ready = null;
    if (!it?.file) {
      // no file: keep the index aligned with the schedule, show nothing
    } else if (it.kind === 'video') {
      video = document.createElement('video');
      Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: `${site.base}${it.file}` });
      css(video, { width: '100%', height: '100%', objectFit: fit });
      media.appendChild(video);
      video.__ready = new Promise((resolve, reject) => {
        if (video.readyState >= 2) return resolve();
        video.addEventListener('loadeddata', resolve, { once: true });
        video.addEventListener('error', () => reject(new Error(`video failed to load: ${it.file}`)), { once: true });
      });
      ready = video.__ready;
      video.load();
      if (it.poster) css(bg, { backgroundImage: `url(${site.base}${it.poster})` });
    } else {
      css(media, { backgroundImage: `url(${site.base}${it.file})`, backgroundSize: fit });
      css(bg, { backgroundImage: `url(${site.base}${it.file})` });
    }
    return { it, node, bg, media, video, ready };
  });

  const copy = el(
    'div',
    'sm-copy',
    `<div class="k">${esc(brand)}</div><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}`,
    root,
  );
  const end = el(
    'div',
    'sm-end',
    `<div class="lock"><div class="k">${esc(brand)}</div><h2>${esc(CONFIG.lockup?.title || title)}</h2>
     <div class="cta">${esc(cta)}</div>${url ? `<div class="url">${esc(host(url))}</div>` : ''}</div>`,
    root,
  );
  const bars = el('div', 'sm-progress', items.map(() => '<i><b></b></i>').join(''), root);
  const fills = [...bars.querySelectorAll('b')];

  return {
    async update(t) {
      const m = T.m;
      const on = t >= 0 && t <= m.end;
      show(root, on);
      if (!on) return;
      const endK = ease.inOutCubic(prog(t, m.endCard[0] - 0.15, m.endCard[0] + 0.35));

      for (let i = 0; i < slides.length; i++) {
        const s = slides[i];
        const seg = m.items[i];
        if (!seg) continue;
        const visible = t >= seg.start - 0.3 && t <= seg.end + 0.3;
        show(s.node, visible);
        if (!visible) continue;
        const kin = ease.outCubic(prog(t, seg.start - 0.3, seg.start + 0.15));
        const kout = ease.inCubic(prog(t, seg.end - 0.15, seg.end + 0.3));
        const op = Math.min(kin, 1 - kout) * (1 - endK);
        css(s.node, { opacity: String(op), zIndex: String(10 + i) });
        const k = prog(t, seg.start, seg.end);
        const dir = i % 2 ? -1 : 1;
        css(s.media, {
          transform: `scale(${(1.02 + 0.07 * k).toFixed(4)}) translateX(${(dir * (k - 0.5) * 34).toFixed(2)}px)`,
        });
        css(s.bg, { transform: `scale(${(1.12 + 0.05 * k).toFixed(4)})`, opacity: String(0.9 - 0.3 * endK) });
        // every visible clip (also while it fades in/out) shows the frame for t,
        // independent of what this render worker drew before
        if (s.video) await seekVideo(s.video, t - seg.start + 0.05);
      }

      // intro title over the first cut, end card after the montage
      const cin = ease.outQuart(prog(t, 0.25, 0.8));
      const cout = ease.inCubic(prog(t, 2.4, 2.9));
      css(copy, { opacity: String(cin * (1 - cout)), transform: `translateY(${(1 - cin) * 40 - cout * 30}px)` });

      const eIn = ease.outQuart(prog(t, m.endCard[0], m.endCard[0] + 0.6));
      css(end, { opacity: String(ease.inOutSine(prog(t, m.endCard[0], m.endCard[0] + 0.4))), transform: `scale(${lerp(0.94, 1, eIn)})` });

      m.items.forEach((seg, i) => fills[i] && css(fills[i], { width: `${(prog(t, seg.start, seg.end) * 100).toFixed(1)}%` }));
    },
  };
}
