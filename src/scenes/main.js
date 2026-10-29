// Entry point: loads the project (config + captures or media), builds all
// layers and exposes window.__seek(t) for the headless renderer.
//   ?project=<name>  which work/<name>/ to load (required)
//   ?play            loop in real time      ?t=3.2  freeze on a frame
//   ?preset= ?style= ?music= ?motion= ?transition= ?textFx=   try another look without editing the project
import { WIDTH, HEIGHT, configure } from '../timeline.js';
import { styleVars, fontsFor } from '../presets/index.js';
import { resolveReels, resolveFormat } from '../config.js';
import * as timeline from '../timeline.js';
import * as scene1 from './scene1.js';
import * as scene2 from './scene2.js';
import * as scene3 from './scene3.js';
import * as product from './product.js';
import * as media from './media.js';
import * as overlay from './overlay.js';
import * as reels from './reels.js';

const stage = document.getElementById('stage');
const params = new URLSearchParams(location.search);
const project = params.get('project');
if (!project) throw new Error('Add ?project=<name> to the URL, e.g. ?project=my-store (see projects/)');
const WORK = `/work/${encodeURIComponent(project)}`;

// only what the capture actually produced (a missing image would 404)
const mainAssets = (l) =>
  [
    'page',
    l.hover && 'hover',
    l.quickview && 'quickview',
    l.sidecart && 'sidecart',
    l.sticky && 'sticky',
    l.stickyCart && 'sticky-cart',
    l.menu && 'menu',
    l.shop && 'shop',
    l.shop?.filteredHeight && 'shop-filtered',
  ].filter(Boolean);

function setupStage() {
  // the stage is laid out natively for the chosen format (16:9 or 9:16)
  stage.style.width = `${WIDTH}px`;
  stage.style.height = `${HEIGHT}px`;
  document.documentElement.style.width = `${WIDTH}px`;
  document.documentElement.style.height = `${HEIGHT}px`;
  document.body.style.width = `${WIDTH}px`;
  document.body.style.height = `${HEIGHT}px`;
  stage.classList.toggle('compact', timeline.LAYOUT.compact);
  stage.classList.toggle('tall', HEIGHT > WIDTH);
  // 4:5 / 1:1 feed posts: narrow like a reel, but without its height
  stage.classList.toggle('feed', !!timeline.LAYOUT.feed);
  stage.classList.toggle('square', !!timeline.LAYOUT.feed && HEIGHT <= WIDTH);
  // style preset → CSS custom properties + background treatment
  const st = timeline.PRESETS.style;
  for (const [k, v] of Object.entries(styleVars(st))) stage.style.setProperty(k, v);
  stage.classList.add(`bg-${st.background || 'dots'}`);
}

// Bundled webfonts (node_modules/@fontsource): load every weight in Latin and
// Cyrillic before the first frame, so no frame is drawn with a fallback font.
async function loadFonts() {
  const fonts = fontsFor(timeline.PRESETS.style);
  await Promise.all(
    fonts.flatMap((f) =>
      f.weights.map(
        (w) =>
          new Promise((resolve, reject) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = `/node_modules/@fontsource/${f.pkg}/${w}.css`;
            link.onload = resolve;
            link.onerror = () => reject(new Error(`font stylesheet missing: ${link.href} — run npm install`));
            document.head.appendChild(link);
          }),
      ),
    ),
  );
  await Promise.all(fonts.flatMap((f) => f.weights.map((w) => document.fonts.load(`${w} 40px "${f.family}"`, 'AaЯяЇїҐґ0'))));
}

// look overrides from the URL (used by `node cli.js presets --preview`)
function applyOverrides(config) {
  for (const k of ['preset', 'style', 'music', 'motion', 'transition', 'textFx']) if (params.get(k)) config[k] = params.get(k);
  if (params.get('format')) config.format = resolveFormat(params.get('format'));
  // ?reels=1 (demo toolkit) or ?reels={json}: try the reels overlays; ?safe=1 draws the safe zones
  if (params.get('reels')) {
    const v = params.get('reels');
    config.reels = resolveReels(v === '1' ? { handle: 'brand', hook: 'Дивись до кінця', cta: true, progress: 'top' } : JSON.parse(v), config.language);
  }
  // ?bg=hex keeps the style and swaps only its background treatment
  if (params.get('bg')) {
    const st = config.style;
    config.style = typeof st === 'object' && st ? { ...st, background: params.get('bg') } : { ...(st ? { preset: st } : {}), background: params.get('bg') };
  }
  return config;
}

// Decode every image and load every clip before the first frame; a clip that
// fails to load is an error, not a silently black slide.
const isVideo = (src) => /\.(webm|mp4|mov)$/i.test(src);
async function decodeAll(files) {
  await Promise.all(
    files.map(async (src) => {
      if (isVideo(src)) {
        const v = document.createElement('video');
        Object.assign(v, { muted: true, preload: 'auto', src });
        await new Promise((resolve, reject) => {
          v.addEventListener('loadeddata', resolve, { once: true });
          v.addEventListener('error', () => reject(new Error(`video failed to load: ${src}`)), { once: true });
        });
        return v;
      }
      const img = new Image();
      img.src = src;
      await img.decode().catch(() => {});
      return img;
    }),
  );
}

async function loadProject() {
  const json = (u) => fetch(u).then((r) => (r.ok ? r.json() : null), () => null);
  const config = applyOverrides(await json(`${WORK}/config.json`) || {});
  if (!config.name) throw new Error(`No ${WORK}/config.json — run "node cli.js ${project}" first`);

  if (config.mode === 'media') {
    const manifest = await json(`${WORK}/media/manifest.json`);
    if (!manifest) throw new Error('No media/manifest.json — run "node cli.js import <folder>" first');
    config.media.assets = manifest;
    configure(config, []);
    setupStage();
    await loadFonts();
    await decodeAll(manifest.items.filter((it) => it?.file).map((it) => `${WORK}/media/${it.file}`));
    return { media: manifest, base: `${WORK}/media/` };
  }

  const sites = [];
  for (let i = 0; i < config.sites.length; i++) {
    const layout = await json(`${WORK}/site${i}/layout.json`);
    if (!layout) continue;
    sites.push({ ...layout, base: `${WORK}/site${i}/`, label: config.sites[i].label || layout.title?.split(/\s[–|-]\s/)[0] || `Store ${i + 1}`, url: config.sites[i].url });
  }
  if (!sites.length) throw new Error('No captured sites');
  configure(config, sites);
  setupStage();
  await loadFonts();

  // decode every capture up front so no frame is grabbed before an image paints
  const files = [...mainAssets(sites[0]).map((n) => `${sites[0].base}${n}.png`), ...sites.slice(1).map((s) => `${s.base}page.png`)];
  const productFiles = (sites[0].product?.images || []).map((name) => `${sites[0].base}${name}`);
  const logo = timeline.PRESETS.style?.logo ? [timeline.PRESETS.style.logo] : []; // brand-kit logo (watermark is a CSS mask)
  await decodeAll([...files, ...productFiles, ...logo]);
  return { ...sites[0], extras: sites.slice(1) };
}

window.__ready = Promise.all([document.fonts.ready, loadProject()]).then(async ([, site]) => {
  const mode = timeline.CONFIG.mode;
  const only = mode === 'media' ? [media, overlay, reels] : mode === 'product' ? [scene1, product, overlay, reels] : [scene1, scene2, scene3, overlay, reels];
  const layers = only.map((s) => s.build(stage, site));
  // Scenes with real video need to await seeking before the frame is grabbed.
  window.__seek = async (t) => {
    for (const l of layers) await l.update(t);
    return t;
  };
  await window.__seek(0);
  return { duration: timeline.DURATION, width: WIDTH, height: HEIGHT, format: timeline.FORMAT.name };
});

if (params.has('play') || params.has('t')) {
  document.body.classList.add('preview');
  const fit = () => (stage.style.transform = `scale(${Math.min(innerWidth / WIDTH, innerHeight / HEIGHT)})`);
  addEventListener('resize', fit);
  fit();
  window.__ready.then(() => {
    if (params.has('t')) return window.__seek(+params.get('t'));
    const t0 = performance.now();
    // wait for each (possibly async, video-seeking) update before the next one
    const loop = async () => {
      await window.__seek(((performance.now() - t0) / 1000) % timeline.DURATION);
      requestAnimationFrame(loop);
    };
    loop();
  });
}

window.__ready.catch((e) => {
  console.error(e);
  document.body.innerHTML = `<pre style="color:#f66;font:14px/1.5 monospace;padding:24px;white-space:pre-wrap">${String(e.message || e)}</pre>`;
});
