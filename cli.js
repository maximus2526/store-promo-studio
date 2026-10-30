#!/usr/bin/env node
// Promo video generator — from a prompt + store URLs to a 60 fps motion-graphics video.
//
//   node cli.js new "Build the store like https://a.com, also https://b.com" [--name shop] [--reels] [--product]
//                                    → projects/<name>.json (edit copy/brand there)
//   node cli.js import <folder>      → normalise photos/clips + music into a media project
//   node cli.js all      [project]   capture (if needed) → audio → frames → mux → out/<name>.mp4
//   node cli.js capture  [project]   grab design + interaction states → work/<name>/site<i>/
//   node cli.js video    [project]   [--from 0 --to 8] [--blur 4] [--crf 14] [--workers 6] [--format reels]  (one Chromium per worker)
//   node cli.js audio    [project]   synthesize the soundtrack → work/<name>/audio.wav
//   node cli.js mux      [project]   merge video + audio (--audio track.wav to use your own)
//   node cli.js stills   [project]   --t 1.2,3.4,6.9   PNG frames for review
//   node cli.js preview  [project]   live loop in your browser
//   node cli.js social   [project]   captions, thumbnails and a per-platform publish plan
//   node cli.js publish  [project]   upload to YouTube / Instagram / Facebook / TikTok (--yes to post)
//   node cli.js promo                Prom product images from a Woo JSON feed → out/promo/<name>/
//   node cli.js variants [project]   A/B looks → projects/<name>-<look>.json (--n 4 | --looks a,b) [--stills]
//   node cli.js export   [project]   out/<name>.mp4 → GIF / WebM / poster (--gif --webm --poster, --width 640)
//
// [project] is a name in projects/ or a path to a .json config (default: promo.config.json).
// `all` and `video` open a progress window (live frame, ETA, Stop); --no-window disables it.
import { mkdir, writeFile, readFile, stat, rename, readdir, cp } from 'node:fs/promises';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { FPS, WIDTH, HEIGHT, configure } from './src/timeline.js';
import * as timeline from './src/timeline.js';
import { DEFAULTS, resolveConfig, resolveFormat, resolveReels, FORMATS, configFromPrompt } from './src/config.js';
import { deriveProjectCopy } from './src/site-data.js';
import { renderVideo, renderStills } from './src/render/video.js';
import { synthesize, toWav } from './src/audio/synth.js';
import { analyzeTrack } from './src/audio/analyze.js';
import { masterFilter } from './src/audio/master.js';
import { run } from './src/render/ffmpeg.js';
import { ROOT } from './src/render/browser.js';
import { captureSite } from './src/capture/site.js';
import { startMonitor, listenWithFallback } from './src/render/monitor.js';
import { resolvePresets, catalog, STYLES, pickVariants, bundleLook } from './src/presets/index.js';
import { exportArgs, EXPORTS } from './src/render/export.js';
import { PROVIDERS, providerStatus, loadGenCredentials, normaliseJob, runJob, candidates } from './src/generate/index.js';
import { LOOKS, MOVES, expandPrompts, shotList, autoMove, buildPrompt } from './src/generate/prompts.js';
import { preflight } from './src/render/preflight.js';
import { buildSocialKit, publishKit } from './src/social/index.js';
import { importMedia } from './src/media/import.js';
import { runPromo } from './src/promo/index.js';
import { slug } from './src/config.js';
import { applyTemplate, fillTemplateCopy, TEMPLATES } from './src/templates/index.js';

const { positionals, values: o } = parseArgs({
  allowPositionals: true,
  allowNegative: true,
  options: {
    config: { type: 'string' },
    name: { type: 'string' },
    out: { type: 'string' },
    audio: { type: 'string' },
    workers: { type: 'string' },
    from: { type: 'string' },
    to: { type: 'string' },
    crf: { type: 'string' },
    preset: { type: 'string' }, // x264 speed preset (default: from the quality preset)
    // looks — see `node cli.js presets`
    look: { type: 'string' },
    auto: { type: 'string' },
    dry: { type: 'boolean', default: false },
    history: { type: 'boolean', default: false },
    review: { type: 'boolean', default: false },
    style: { type: 'string' },
    genre: { type: 'string' },
    motion: { type: 'string' },
    quality: { type: 'string' },
    transition: { type: 'string' },
    'text-fx': { type: 'string' },
    template: { type: 'string' },
    stems: { type: 'boolean', default: false },
    open: { type: 'boolean', default: true },
    preview: { type: 'boolean', default: false },
    listen: { type: 'boolean', default: false },
    grid: { type: 'string', default: 'styles' },
    // variants (A/B looks) and export (gif / webm / poster)
    n: { type: 'string' },
    looks: { type: 'string' },
    stills: { type: 'boolean', default: false },
    gif: { type: 'boolean', default: false },
    webm: { type: 'boolean', default: false },
    poster: { type: 'boolean', default: false },
    width: { type: 'string' },
    at: { type: 'string' }, // presets --preview: styles | backgrounds | transitions | text | motion
    // AI generation (see `node cli.js generate --list`)
    kind: { type: 'string' },
    provider: { type: 'string' },
    prompt: { type: 'string' },
    negative: { type: 'string' },
    count: { type: 'string' },
    aspect: { type: 'string' },
    image: { type: 'string' },
    'image-url': { type: 'string' },
    duration: { type: 'string' },
    model: { type: 'string' },
    workflow: { type: 'string' },
    endpoint: { type: 'string' },
    seed: { type: 'string' },
    look: { type: 'string' },
    move: { type: 'string' },
    fit: { type: 'string' },
    fallback: { type: 'string' },
    retries: { type: 'string' },
    prompts: { type: 'string' },
    fps: { type: 'string' },
    import: { type: 'boolean', default: false },
    list: { type: 'boolean', default: false },
    blur: { type: 'string' },
    format: { type: 'string' },
    hook: { type: 'string' },
    price: { type: 'string' },
    handle: { type: 'string' },
    safe: { type: 'boolean', default: false },
    t: { type: 'string', default: '1,3.5,5,7.5,9.5,11,13,15' },
    port: { type: 'string', default: '5178' },
    window: { type: 'boolean', default: true },
    force: { type: 'boolean', default: false },
    recapture: { type: 'boolean', default: false },
    reels: { type: 'boolean', default: false },
    product: { type: 'boolean', default: false },
    'product-url': { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    cta: { type: 'string' },
    url: { type: 'string' },
    music: { type: 'string' },
    platforms: { type: 'string' },
    'video-url': { type: 'string' },
    yes: { type: 'boolean', default: false },
    render: { type: 'boolean', default: false },
    // promo images (Prom / marketplace cards)
    feed: { type: 'string' },
    'product-id': { type: 'string' },
    variants: { type: 'string' },
    'out-dir': { type: 'string' },
    'promo-config': { type: 'string' },
    lang: { type: 'string' },
    limit: { type: 'string' },
    offset: { type: 'string' },
    sku: { type: 'string' },
    category: { type: 'string' },
    'base-url': { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    sheet: { type: 'boolean', default: true },
    organize: { type: 'boolean', default: false },
    'batch-size': { type: 'string' },
  },
});
const cmd = positionals[0] || 'all';
const rel = (p) => path.relative(ROOT, p);
// numeric flags: a typo like --from abc must fail loudly, not silently become 0
function num(name, fallback, { min = -Infinity, int = false } = {}) {
  const raw = o[name];
  if (raw == null || raw === '') return fallback;
  const v = Number(raw);
  if (!Number.isFinite(v) || v < min || (int && !Number.isInteger(v))) throw new Error(`--${name} must be ${int ? 'a whole number' : 'a number'}${min > -Infinity ? ` ≥ ${min}` : ''} (got "${raw}")`);
  return v;
}

// ── project ────────────────────────────────────────────────────
// --look / --style / --genre / --motion / --quality → project config keys
const LOOK_FLAGS = { look: 'preset', style: 'style', genre: 'music', motion: 'motion', quality: 'quality', transition: 'transition', 'text-fx': 'textFx' };
function applyLookFlags(config) {
  for (const [flag, key] of Object.entries(LOOK_FLAGS)) if (o[flag]) config[key] = o[flag];
  resolvePresets(config); // unknown names fail here, with the list of valid ones
  return config;
}

async function newProject() {
  const text = positionals.slice(1).join(' ');
  if (!text) throw new Error('Usage: node cli.js new "your prompt with https://store-urls"');
  const raw = configFromPrompt(text, { name: o.name });
  if (o.reels) raw.format = 'reels';
  if (o.template) {
    if (!TEMPLATES[o.template]) throw new Error(`Unknown template "${o.template}" (use: ${Object.keys(TEMPLATES).join(' | ')})`);
    raw.template = o.template;
  }
  applyLookFlags(raw);
  if (o.product) {
    raw.mode = 'product';
    raw.product = o['product-url'] ? { url: o['product-url'] } : {};
  }
  const file = path.join(ROOT, 'projects', `${raw.name}.json`);
  await mkdir(path.dirname(file), { recursive: true });
  if (!o.force) {
    const exists = await stat(file).then(() => true, () => false);
    if (exists) throw new Error(`${rel(file)} already exists — use --force to overwrite it`);
  }
  await writeFile(file, JSON.stringify(raw, null, 2) + '\n');
  console.log(`✓ ${rel(file)}`);
  console.log(`  prompt: ${raw.prompt}`);
  raw.sites.forEach((s, i) => console.log(`  site ${i}: ${s.url}${i ? '' : '  (main store: full purchase flow)'}`));
  console.log(`  format: ${raw.format || 'landscape'}${raw.mode ? ` · mode: ${raw.mode}` : ''}`);
  console.log(`\nEdit copy/brand in that file if you like (see promo.config.json for every option), then:\n  node cli.js all ${raw.name}`);
}

async function loadProject() {
  const arg = o.config || positionals[1];
  const file = !arg ? path.join(ROOT, 'promo.config.json') : arg.endsWith('.json') ? path.resolve(arg) : path.join(ROOT, 'projects', `${arg}.json`);
  const raw = JSON.parse(await readFile(file, 'utf8'));
  const config = resolveConfig(raw);
  if (o.format) config.format = resolveFormat(o.format);
  // reels toolkit from the command line (--hook, --handle, --cta, --price, --safe); any of them switches it on
  if (o.hook || o.handle || o.cta || o.price || o.safe) {
    const cur = config.reels || { progress: 'top' };
    config.reels = resolveReels({ ...cur, ...(o.hook && { hook: o.hook }), ...(o.handle && { handle: o.handle }), ...(o.cta && { cta: o.cta }), ...(o.price && { price: o.price }), ...(o.safe && { safe: true }) }, config.language);
  }
  const work = path.join(ROOT, 'work', config.name);
  await mkdir(work, { recursive: true });
  return { file, raw, config, work };
}

const P = ['new', 'import', 'promo', 'studio'].includes(cmd) || (cmd === 'presets' && !o.preview && !o.listen) || (cmd === 'generate' && o.list) ? null : await loadProject();
const FORMAT = P?.config.format?.name || 'landscape';
const PROJECT_FORMAT = P ? resolveConfig(JSON.parse(await readFile(P.file, 'utf8'))).format.name : 'landscape';
const WORK = P?.work;
const videoFile = (fmt) => (WORK ? path.join(WORK, fmt && fmt !== PROJECT_FORMAT ? `video-${fmt}.mp4` : 'video.mp4') : null);
const VIDEO = P && videoFile(FORMAT);
// one soundtrack per format, like the video: timings can differ between cuts,
// so rendering a second format must not overwrite the main one's audio
const AUDIO = WORK && path.join(WORK, FORMAT && FORMAT !== PROJECT_FORMAT ? `audio-${FORMAT}.wav` : 'audio.wav');
const OUTFILE = P && path.resolve(ROOT, o.out || `out/${P.config.name}${FORMAT === PROJECT_FORMAT ? '' : `-${FORMAT}`}.mp4`);
const outForFormat = (fmt) => path.resolve(ROOT, `out/${P.config.name}${fmt === PROJECT_FORMAT ? '' : `-${fmt}`}.mp4`);

async function readLayouts() {
  const sites = [];
  for (let i = 0; i < P.config.sites.length; i++) {
    try {
      sites.push(JSON.parse(await readFile(path.join(WORK, `site${i}`, 'layout.json'), 'utf8')));
    } catch {
      return null;
    }
  }
  return sites;
}

// Captured sites supply the real brand and copy; anything set in the project wins.
function applyDerivedCopy(P, sites) {
  const copy = deriveProjectCopy(P.config, sites);
  const raw = applyTemplate(P.raw || {}); // template copy counts as set by the project
  const cfg = P.config;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const auto = (value, fallback) => value === undefined || (fallback !== undefined && same(value, fallback));

  if (auto(raw.brand?.name, DEFAULTS.brand.name)) cfg.brand.name = copy.brand.name || DEFAULTS.brand.name;
  if (auto(raw.brand?.watermark, DEFAULTS.brand.watermark)) cfg.brand.watermark = copy.brand.watermark || DEFAULTS.brand.watermark;
  if (auto(raw.brand?.tabSuffix, DEFAULTS.brand.tabSuffix)) cfg.brand.tabSuffix = copy.brand.tabSuffix || DEFAULTS.brand.tabSuffix;

  if (auto(raw.lockup?.title, DEFAULTS.lockup.title)) cfg.lockup.title = copy.lockup.title || DEFAULTS.lockup.title;
  if (auto(raw.lockup?.tagline, DEFAULTS.lockup.tagline)) cfg.lockup.tagline = copy.lockup.tagline || DEFAULTS.lockup.tagline;

  if (auto(raw.headline?.kicker, DEFAULTS.headline.kicker)) cfg.headline.kicker = copy.headline.kicker || DEFAULTS.headline.kicker;
  if (auto(raw.headline?.lines, DEFAULTS.headline.lines)) cfg.headline.lines = copy.headline.lines?.length ? copy.headline.lines : DEFAULTS.headline.lines;

  if (auto(raw.social?.caption, DEFAULTS.social.caption)) cfg.social.caption = copy.social.caption || DEFAULTS.social.caption;
  if (auto(raw.social?.hashtags, DEFAULTS.social.hashtags)) cfg.social.hashtags = copy.social.hashtags || DEFAULTS.social.hashtags;
  const ytTags = raw.social?.platforms?.youtube?.tags;
  if (!ytTags || same(ytTags, DEFAULTS.social.platforms.youtube.tags)) {
    cfg.social.platforms.youtube.tags = [cfg.brand.name, 'store', 'shopping', 'ecommerce'];
  }

  // the design-system pin is a vendor label by default: use the captured brand
  if (auto(raw.pins?.designSystem?.title, DEFAULTS.pins.designSystem.title)) {
    cfg.pins.designSystem.title = `${cfg.brand.name} Design System`;
  }
  if (auto(raw.pins?.designSystem?.text, DEFAULTS.pins.designSystem.text)) {
    cfg.pins.designSystem.text = 'Layouts, typography & components';
  }

  if (auto(raw.terminal?.reply)) {
    cfg.terminal.reply =
      cfg.language === 'uk' || cfg.language === 'ua'
        ? 'Зніму дизайн сайту й зберу магазин через MCP.'
        : "I'll capture the site's design and build the store via MCP.";
  }
}

// writes the resolved config for the browser and builds the timeline in Node
const ownTrack = () => {
  const media = P.config.media?.audio ? path.join(WORK, 'media', P.config.media.audio) : null;
  return media || (P.config.audio?.track ? path.resolve(P.config.audio.track) : null);
};
// own music: tempo + first downbeat, cached per file so every command cuts to the same beat
async function trackAnalysis() {
  const file = ownTrack();
  if (!file || P.config.audio?.sync === false) return null;
  const st = await stat(file);
  const cache = path.join(WORK, 'track.json');
  const key = `${file}:${st.size}:${st.mtimeMs}`;
  try {
    const c = JSON.parse(await readFile(cache, 'utf8'));
    if (c.key === key) return c.analysis;
  } catch {}
  preflight({ ffmpeg: true });
  console.log(`▶ Analysing ${rel(file)} (tempo, downbeat, loudness)…`);
  const analysis = await analyzeTrack(file);
  console.log(`  ${analysis.bpm} BPM · first downbeat ${analysis.offset.toFixed(2)} s · ${analysis.lufs.toFixed(1)} LUFS · confidence ${(analysis.confidence ?? 0).toFixed(2)}`);
  await writeFile(cache, JSON.stringify({ key, analysis }, null, 2));
  return analysis;
}

async function prepare() {
  applyLookFlags(P.config);
  const A = await trackAnalysis().catch((e) => console.log(`  ! track analysis skipped: ${e.message.split('\n')[0]}`));
  const userBpm = typeof P.raw.music === 'object' && P.raw.music?.bpm;
  if (A?.bpm && (A.confidence ?? 0) >= 0.3 && !userBpm) {
    A.bpm = Math.min(180, Math.max(60, Math.round(A.bpm * 10) / 10)); // the preset validator's range
    // the cuts follow the track's tempo instead of the preset's
    const m = P.config.music;
    P.config.music = { ...(typeof m === 'object' && m ? m : { preset: m || undefined }), bpm: A.bpm };
  }
  if (P.config.mode === 'media') {
    const manifest = JSON.parse(await readFile(path.join(WORK, 'media', 'manifest.json'), 'utf8'));
    P.config.media.assets = manifest;
    fillTemplateCopy(P.config, { brand: P.config.lockup?.title || P.config.brand.name });
    await writeFile(path.join(WORK, 'config.json'), JSON.stringify(P.config, null, 2));
    configure(P.config, []);
    return;
  }
  const sites = await readLayouts();
  if (!sites) throw new Error(`Sites not captured yet — run: node cli.js capture ${P.config.name}`);
  applyDerivedCopy(P, sites);
  const product = sites[0]?.product;
  fillTemplateCopy(P.config, { brand: P.config.brand.name, product: product?.title, price: product?.price });
  P.config.sites.forEach((s, i) => (s.label ||= (sites[i].title || '').split(/\s[–|-]\s/)[0] || `Store ${i + 1}`));
  await writeFile(path.join(WORK, 'config.json'), JSON.stringify(P.config, null, 2));
  configure(P.config, sites);
}

// ── progress window ────────────────────────────────────────────
const monitor =
  P && ['all', 'video'].includes(cmd) && o.window
    ? await startMonitor({ title: P.config.lockup?.title || P.config.name, videoPath: OUTFILE })
    : null;
let inVideo = false;
if (monitor) {
  const log = console.log;
  console.log = (...a) => {
    log(...a);
    monitor.log(a.join(' ').trim());
  };
  console.log(`▶ Progress window: ${monitor.url}`);
  // outside the frame loop nothing can stop cleanly mid-step, so just quit
  monitor.onStop(() => setTimeout(() => !inVideo && (monitor.finish(), setTimeout(() => process.exit(130), 400)), 50));
}
const stage = (name) => monitor?.stage(name);

const bar = (done, total, secs) => {
  const w = 30;
  const k = done / total;
  process.stdout.write(`\r  [${'█'.repeat(Math.round(k * w)).padEnd(w, '░')}] ${done}/${total} frames · ${(done / secs).toFixed(1)} fps`);
};

const captureStamp = () => path.join(WORK, 'capture.json');
async function captureIsCurrent() {
  try {
    const saved = JSON.parse(await readFile(captureStamp(), 'utf8'));
    return (
      saved.mode === P.config.mode &&
      (saved.product || null) === (P.config.product?.url || null) &&
      JSON.stringify(saved.sites) === JSON.stringify(P.config.sites.map((s) => s.url))
    );
  } catch {
    return false;
  }
}

// ── steps ──────────────────────────────────────────────────────
async function capture({ force = o.recapture } = {}) {
  preflight({ browser: true });
  if (!force && (await captureIsCurrent())) {
    console.log('✓ Captures are up to date (use --recapture to refresh)');
    return;
  }
  stage('capture');
  for (let i = 0; i < P.config.sites.length; i++) {
    const { url } = P.config.sites[i];
    console.log(`▶ Capturing ${i ? 'extra' : 'main'} store (headless): ${url}`);
    const l = await captureSite({
      url,
      outDir: path.join(WORK, `site${i}`),
      light: i > 0,
      product: i === 0 && P.config.mode === 'product',
      productUrl: P.config.product?.url,
    });
    console.log(
      `✓ site${i} · ${l.width}x${l.height}` +
        (i ? '' : ` · quick view: ${!!l.quickview} · side cart: ${!!l.sidecart} · shop: ${!!l.shop} · filter: ${!!l.shop?.filteredHeight}`) +
        (l.product ? ` · product: ${l.product.title}` : ''),
    );
  }
  await writeFile(captureStamp(), JSON.stringify({ sites: P.config.sites.map((s) => s.url), mode: P.config.mode, product: P.config.product?.url || null, at: new Date().toISOString() }, null, 2));
}

async function audio() {
  stage('audio');
  await prepare();
  const own = ownTrack();
  const flavour = P.config.audio?.master || timeline.PRESETS.music.master || 'clean';
  if (own) {
    preflight({ ffmpeg: true });
    await stat(own);
    const A = await trackAnalysis().catch(() => null);
    const D = timeline.DURATION;
    const mf = masterFilter(flavour, A?.lufs != null ? { lufs: A.lufs } : {});
    console.log(`▶ Preparing soundtrack from ${rel(own)} (master: ${typeof flavour === 'string' ? flavour : 'custom'})…`);
    const bar = (4 * 60) / timeline.BPM;
    const loopLen = A ? Math.floor((A.duration - A.offset) / bar) * bar : 0;
    if (A && (A.confidence ?? 0) >= 0.3 && loopLen >= bar) {
      // put a downbeat on the video's beat grid origin (the drop; 0 in media mode), then
      // loop whole bars from the first downbeat so repeats stay on the grid
      const origin = timeline.T.s2?.drop ?? 0;
      const k = Math.max(0, Math.ceil((origin - A.offset) / bar - 1e-9));
      const shift = A.offset + k * bar - origin; // track time at video t=0 (≥ 0)
      const loopEnd = A.offset + loopLen;
      const first = shift < loopEnd ? `[x]atrim=start=${shift.toFixed(4)}:end=${loopEnd.toFixed(4)},asetpts=PTS-STARTPTS[a];` : '';
      const fc =
        `[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[x][y];${first || '[x]anullsink;'}` +
        `[y]atrim=start=${A.offset.toFixed(4)}:end=${loopEnd.toFixed(4)},asetpts=PTS-STARTPTS,aloop=loop=-1:size=${Math.round(loopLen * 48000)}[b];` +
        `${first ? '[a][b]concat=n=2:v=0:a=1' : '[b]anull'},atrim=0:${D},asetpts=PTS-STARTPTS,${mf}`;
      console.log(`  downbeat at ${origin.toFixed(2)} s (track from ${shift.toFixed(2)} s), loop ${loopLen.toFixed(2)} s = ${Math.round(loopLen / bar)} bars`);
      await run(['-i', own, '-filter_complex', fc, '-t', String(D), '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', AUDIO]).done;
    } else {
      // tempo unknown: plain loop from the start
      await run(['-stream_loop', '-1', '-i', own, '-t', String(D), '-af', mf, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', AUDIO]).done;
    }
  } else {
    console.log('▶ Synthesizing soundtrack…');
    const a = synthesize({ stems: o.stems });
    await writeFile(AUDIO, toWav(a));
    if (a.master) console.log(`  master ${a.master.flavour}: ${a.master.lufs?.toFixed(1)} LUFS · ${a.master.truePeak?.toFixed(1)} dBTP`);
    if (o.stems && a.stems) {
      const dir = path.join(WORK, 'stems');
      await mkdir(dir, { recursive: true });
      // pre-master stems can exceed full scale, so keep them float
      for (const [k, st] of Object.entries(a.stems)) await writeFile(path.join(dir, `${k}.wav`), toWav({ ...st, sampleRate: a.sampleRate }, { float: true }));
      console.log(`✓ stems: ${rel(dir)}/{${Object.keys(a.stems).join(',')}}.wav`);
    }
  }
  // voiceover on top: the music ducks under the voice (sidechain), voice stays dry and clear
  const V = P.config.audio?.voice;
  if (V) {
    preflight({ ffmpeg: true });
    const file = path.isAbsolute(V.file || V) ? V.file || V : path.join(WORK, V.file || V);
    await stat(file);
    const delay = Math.round((V.offset || 0) * 1000);
    const music = V.musicGain ?? 0.32;
    console.log(`▶ Mixing voiceover ${rel(file)} (music ×${music}, ducked)…`);
    const tmp = AUDIO.replace(/\.wav$/, '.mix.wav');
    await run([
      '-i', AUDIO, '-i', file,
      '-filter_complex',
      `[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${delay}|${delay},highpass=f=70,acompressor=threshold=-20dB:ratio=3:attack=5:release=120,volume=${V.gain ?? 1.8},apad[v];` +
      `[v]asplit=2[vk][vm];[0:a]volume=${music}[m];` +
      '[m][vk]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=350[md];' +
      '[md][vm]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.84:attack=2:release=80:level=disabled',
      '-t', String(timeline.DURATION), '-ar', '48000', '-c:a', 'pcm_s16le', tmp,
    ]).done;
    await rename(tmp, AUDIO);
  }
  console.log(`✓ ${rel(AUDIO)}`);
}

async function video() {
  await prepare();
  preflight({ ffmpeg: true, browser: true });
  stage('video');
  // quality preset < explicit "render" in the project < CLI flags
  const Q = { ...timeline.PRESETS.quality, ...(P.config.render || {}) };
  const blur = num('blur', Q.blur, { min: 1, int: true });
  const frameFormat = Q.frameFormat === 'png' ? 'png' : 'jpeg';
  const look = timeline.PRESETS;
  console.log(`▶ Rendering ${WIDTH}x${HEIGHT} @ ${FPS}fps, ${timeline.DURATION}s · ${look.quality.name} (blur ×${blur}, ${frameFormat}) · style ${look.style.name} · music ${look.music.name} ${look.music.bpm} BPM · motion ${look.motion.name}`);
  inVideo = true;
  const r = await renderVideo({
    out: VIDEO, fps: FPS, width: WIDTH, height: HEIGHT, project: P.config.name,
    from: num('from', 0, { min: 0 }), to: num('to', timeline.DURATION, { min: 0 }), workers: num('workers', undefined, { min: 1, int: true }),
    crf: num('crf', Q.crf, { min: 0, int: true }), preset: o.preset || Q.preset, blur, frameFormat, jpegQuality: Q.jpegQuality ?? 95, onProgress: bar, monitor,
  });
  inVideo = false;
  if (r.stopped) {
    process.stdout.write('\n');
    console.log(`⏹ Stopped after ${r.seconds.toFixed(0)}s — ${rel(VIDEO)} is incomplete, final video not updated`);
    return false;
  }
  console.log(`\n✓ ${r.frames} frames${r.still ? ` (${r.still} static, blur samples skipped)` : ''} in ${r.seconds.toFixed(1)}s → ${rel(VIDEO)}`);
  return true;
}

async function mux() {
  await prepare();
  preflight({ ffmpeg: true });
  // audio() already looped/trimmed the project's own track (audio.track or
  // media music) into AUDIO; only an explicit --audio bypasses it
  const track = o.audio ? path.resolve(o.audio) : AUDIO;
  await stat(track).catch(() => {
    throw new Error(`no soundtrack for ${FORMAT}: run "node cli.js audio ${P.config.name}${FORMAT !== PROJECT_FORMAT ? ` --format ${FORMAT}` : ''}" first (or pass --audio file)`);
  });
  await stat(VIDEO);
  const from = num('from', 0, { min: 0 });
  const dur = num('to', timeline.DURATION, { min: 0 }) - from;
  // two-pass EBU R128 loudness normalisation → -14 LUFS, true peak -1 dBTP (streaming/social standard)
  const target = 'I=-14:TP=-1:LRA=11';
  stage('mux');
  console.log('▶ Measuring loudness…');
  const measured = await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-i', track, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-']);
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (c) => (c === 0 ? resolve(JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1))) : reject(new Error(err))));
  });
  // A mastered mix only needs a plain gain. loudnorm's "linear" quietly turns into a
  // dynamic AGC when the gain would break the true-peak ceiling, so do the linear part
  // ourselves and keep loudnorm for mixes that are far off (unmastered voice, raw tracks).
  const I = +measured.input_i;
  const TP = +measured.input_tp;
  const gain = Math.min(-14 - I, -1.1 - TP);
  const linear = Number.isFinite(gain) && -14 - (I + gain) <= 3;
  const ln = linear
    ? `volume=${gain.toFixed(2)}dB`
    : `loudnorm=${target}:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}:offset=${measured.target_offset}:linear=true`;
  await mkdir(path.dirname(OUTFILE), { recursive: true });
  console.log(`▶ Muxing ${rel(track)} (${I} LUFS, ${TP} dBTP → ${linear ? `${(I + gain).toFixed(1)} LUFS, gain ${gain.toFixed(1)} dB` : '-14 LUFS via loudnorm'}) → ${rel(OUTFILE)}`);
  await run([
    // a partial render (--from) gets the matching slice of the soundtrack
    '-i', VIDEO, ...(from > 0 ? ['-ss', String(from)] : []), '-i', track, '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
    '-af', `${ln},afade=t=out:st=${dur - 0.3}:d=0.3`, '-t', String(dur),
    '-movflags', '+faststart', OUTFILE,
  ]).done;
  console.log(`✓ ${rel(OUTFILE)}`);
}

async function stills() {
  await prepare();
  preflight({ browser: true });
  const dir = path.join(WORK, `stills${FORMAT === PROJECT_FORMAT ? '' : `-${FORMAT}`}`);
  await mkdir(dir, { recursive: true });
  const times = o.t.split(',').map(Number).filter((t) => Number.isFinite(t) && t >= 0);
  const bad = o.t.split(',').map(Number).filter((t) => !Number.isFinite(t));
  if (bad.length) throw new Error(`stills: bad --t values: ${bad.join(', ')}`);
  const inRange = times.filter((t) => t <= timeline.DURATION);
  if (!inRange.length) throw new Error(`stills: all times are after the ${timeline.DURATION}s duration`);
  const files = await renderStills({ times: inRange, width: WIDTH, height: HEIGHT, outDir: dir, project: P.config.name });
  files.forEach((f) => console.log('✓', rel(f)));
  if (inRange.length < times.length) console.log(`  (skipped ${times.length - inRange.length} times after ${timeline.DURATION}s)`);
}

async function preview() {
  await prepare();
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.mp4': 'video/mp4' };
  const server = http.createServer(async (req, res) => {
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    const inside = !path.relative(ROOT, file).startsWith('..') && !path.isAbsolute(path.relative(ROOT, file));
    try {
      if (!inside) throw new Error('outside');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  const url = await listenWithFallback(server, +o.port);
  const q = `project=${encodeURIComponent(P.config.name)}`;
  console.log(`▶ Live preview:  ${url}src/scenes/index.html?${q}&play`);
  console.log(`  Freeze frame:  ${url}src/scenes/index.html?${q}&t=5.8`);
}

async function importCommand() {
  preflight({ ffmpeg: true });
  const inputs = positionals.slice(1);
  if (!inputs.length) throw new Error('Usage: node cli.js import <folder | files…> [--name my-brand] [--reels | --format landscape] [--title "…"] [--subtitle "…"] [--music track.mp3]');
  const first = path.resolve(inputs[0]);
  const name = o.name || (inputs.length === 1 ? path.basename(first).replace(path.extname(first), '') : path.basename(path.dirname(first)));
  const format = o.reels ? 'reels' : o.format || 'reels';
  resolveFormat(format); // fail now on a typo, not at render time
  const work = path.join(ROOT, 'work', slug(name));
  const r = await importMedia({
    inputs, workDir: work, name,
    format, title: o.title, subtitle: o.subtitle, cta: o.cta, url: o.url,
    music: o.music ? path.resolve(o.music) : null, force: o.force,
  });
  console.log(`✓ media → ${rel(path.join(work, 'media'))} · ${r.images} image(s), ${r.videos} clip(s)${r.audio ? ` · ${r.audio}` : ''}`);
  console.log(`  project: ${rel(r.projectFile)}`);
  console.log(`\nNext:\n  node cli.js all ${slug(name)}`);
}

async function social() {
  await prepare();
  preflight({ ffmpeg: true });
  await buildSocialKit({ config: P.config, work: WORK, outDir: path.join(ROOT, 'out', 'social', P.config.name), formats: { [PROJECT_FORMAT]: outForFormat(PROJECT_FORMAT), ...(FORMAT !== PROJECT_FORMAT ? { [FORMAT]: outForFormat(FORMAT) } : {}) }, projectFormat: PROJECT_FORMAT, render: o.render, videoForFormat: outForFormat, project: P.config.name });
}

async function publish() {
  await prepare();
  await publishKit({
    config: P.config,
    outDir: path.join(ROOT, 'out', 'social', P.config.name),
    platforms: o.platforms ? o.platforms.split(',').map((s) => s.trim()).filter(Boolean) : null,
    videoUrl: o['video-url'],
    dryRun: !o.yes,
    force: o.force,
  });
}

async function promo() {
  return runPromo({
    feed: o.feed,
    productId: o['product-id'],
    variants: o.variants,
    outDir: o['out-dir'],
    configFile: o['promo-config'],
    language: o.lang,
    limit: o.limit,
    offset: o.offset,
    sku: o.sku,
    category: o.category,
    baseUrl: o['base-url'],
    dryRun: o['dry-run'],
    sheet: o.sheet,
    organize: o.organize,
    batchSize: o['batch-size'],
    workers: o.workers,
    force: o.force,
  });
}

// ── run ────────────────────────────────────────────────────────
// `presets`: the catalog; --preview renders one still per style into a contact
// sheet; --listen writes a short sample of every music preset for this project.
async function presets() {
  if (!o.preview && !o.listen) {
    for (const sec of catalog()) {
      console.log(`\n${sec.title}`);
      for (const it of sec.items) console.log(`  ${it.name.padEnd(13)} ${it.desc}`);
    }
    console.log('\nUse in a project ("preset", "style", "music", "motion", "quality") or as flags:');
    console.log('  node cli.js new "…https://store" --look luxury   ·   node cli.js all my-store --style neon --genre trap --quality draft');
    console.log('  node cli.js all my-store --transition glitch --text-fx typewriter --motion retro');
    console.log('  node cli.js presets my-store --preview [--grid styles|backgrounds|transitions|text|motion]   ·   --listen   (music samples)');
    return;
  }
  await prepare();
  const dir = path.join(ROOT, 'out', 'presets', P.config.name);
  await mkdir(dir, { recursive: true });
  if (o.listen) {
    preflight({ ffmpeg: true });
    const { MUSIC } = await import('./src/presets/index.js');
    const sites = await readLayouts();
    for (const genre of Object.keys(MUSIC)) {
      configure({ ...P.config, music: genre }, sites || []);
      const wav = path.join(dir, `music-${genre}.wav`);
      await writeFile(wav, toWav(synthesize()));
      const mp3 = wav.replace(/\.wav$/, '.mp3');
      await run(['-i', wav, '-af', 'loudnorm=I=-14:TP=-1', '-b:a', '192k', mp3]).done;
      await (await import('node:fs/promises')).rm(wav);
      console.log(`✓ ${rel(mp3)} · ${MUSIC[genre].bpm} BPM · ${MUSIC[genre].desc}`);
    }
    configure(P.config, sites || []);
  }
  if (o.preview) {
    preflight({ ffmpeg: true, browser: true });
    const T0 = timeline.T;
    const { BACKGROUNDS, TRANSITIONS, TEXT_FX, MOTION } = await import('./src/presets/index.js');
    const custom = o.t !== '1,3.5,5,7.5,9.5,11,13,15' ? o.t.split(',').map(Number) : null;
    // the first big cut (terminal → build, or the first media cut) and the first headline
    const cut = T0.m ? T0.m.items[1]?.start ?? T0.m.endCard[0] : T0.s2.drop;
    const head = T0.m ? (T0.m.items[0]?.start ?? 0) + 0.15 : T0.s2.card[0];
    const SHEETS = {
      // default: the "#1 Best Selling" card and the store in the browser (or the media/product equivalents)
      styles: { names: Object.keys(STYLES), key: 'style', times: T0.m ? [T0.m.items[0]?.start + 0.6 || 1, T0.m.endCard[0] + 0.8] : [T0.s2.card[0] + 0.5, T0.s3.hit + 1.6] },
      backgrounds: { names: Object.keys(BACKGROUNDS), key: 'bg', times: T0.m ? [T0.m.endCard[0] + 0.8] : [T0.s2.card[0] + 0.5, T0.s3.hit + 1.6] },
      transitions: { names: Object.keys(TRANSITIONS), key: 'transition', times: [cut - 0.12, cut - 0.04, cut + 0.04, cut + 0.12] },
      text: { names: Object.keys(TEXT_FX), key: 'textFx', times: [head + 0.1, head + 0.25, head + 0.45, head + 0.9] },
      motion: { names: Object.keys(MOTION), key: 'motion', times: T0.m ? [cut + 0.1, T0.m.endCard[0] + 0.3] : [T0.s2.drop + 0.05, T0.s3.hit + 0.1, T0.s3.hit + 1.6] },
    };
    const sheet = SHEETS[o.grid];
    if (!sheet) throw new Error(`presets --preview: unknown --grid "${o.grid}" (use: ${Object.keys(SHEETS).join(' | ')})`);
    const times = (custom || sheet.times).filter((t) => t >= 0 && t < timeline.DURATION);
    const shots = [];
    for (const name of sheet.names) {
      const files = await renderStills({ times, width: WIDTH, height: HEIGHT, outDir: dir, project: P.config.name, query: `${sheet.key}=${encodeURIComponent(name)}`, prefix: `${o.grid}-${name}` });
      shots.push(...files);
      console.log(`  ✓ ${name}`);
    }
    const file = path.join(dir, `${o.grid}.png`);
    const w = WIDTH > HEIGHT ? 640 : WIDTH === HEIGHT ? 420 : 300;
    const list = path.join(dir, `${o.grid}.txt`);
    await writeFile(list, shots.map((f) => `file '${f}'`).join('\n'));
    await run(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${w}:-1,tile=${times.length}x${sheet.names.length}:padding=6:color=black`, '-frames:v', '1', file]).done;
    console.log(`✓ ${rel(file)} — rows: ${sheet.names.join(', ')} · columns: ${times.map((t) => `${t.toFixed(2)}s`).join(', ')}`);
  }
}

// `variants`: A/B copies of a project in different looks → projects/<name>-<look>.json.
// The copies share the captures (work/<name>/ is copied without renders), so
// `node cli.js all <name>-<look>` renders straight away. --stills renders one
// row per look into out/variants/<name>.png for a side-by-side comparison.
async function variants() {
  const looks = o.looks
    ? o.looks.split(',').map((s) => s.trim()).filter(Boolean)
    : pickVariants(num('n', 4, { min: 1, int: true }), { seed: P.config.name, exclude: [P.raw.preset].filter(Boolean) });
  const LOOK_KEYS = ['preset', 'style', 'music', 'motion', 'transition', 'textFx'];
  const base = P.config.name;
  // names are cut to 60 characters: shorten the base part so the look always survives
  const plan = looks.map((look) => ({ look, keys: bundleLook(look), name: slug(`${base.slice(0, 59 - look.length)}-${look}`) })); // unknown names fail before anything is written
  const files = await readdir(WORK).catch(() => []);
  // renders and per-run output stay with the original project
  const keep = (f) => !/^(video.*\.mp4|audio.*\.wav|stills.*|stems|config\.json|.*\.log)$/.test(f);
  for (const { keys, name } of plan) {
    if (name === base) throw new Error(`variants: "${name}" would overwrite the project itself`);
    const raw = { ...P.raw, name };
    for (const k of LOOK_KEYS) delete raw[k];
    Object.assign(raw, keys);
    // an own track (music object with a file/bpm) keeps its settings, only the genre changes
    if (P.raw.music && typeof P.raw.music === 'object') raw.music = { ...P.raw.music, preset: keys.music };
    const file = path.join(ROOT, 'projects', `${name}.json`);
    if (!o.force && (await stat(file).then(() => true, () => false))) {
      console.log(`  · ${rel(file)} exists (use --force to overwrite)`);
      continue; // its work/ folder (renders, captures) stays untouched too
    }
    await writeFile(file, JSON.stringify(raw, null, 2) + '\n');
    console.log(`✓ ${rel(file)} · ${keys.style} · ${keys.music} · ${keys.motion} · ${keys.transition} · ${keys.textFx}`);
    const dest = path.join(ROOT, 'work', name);
    for (const f of files.filter(keep)) await cp(path.join(WORK, f), path.join(dest, f), { recursive: true, force: true });
  }
  if (o.stills) {
    await prepare();
    preflight({ ffmpeg: true, browser: true });
    const T0 = timeline.T;
    const custom = o.t !== '1,3.5,5,7.5,9.5,11,13,15' ? o.t.split(',').map(Number) : null;
    const times = (custom || (T0.m ? [T0.m.items[0]?.start + 0.6 || 1, T0.m.endCard[0] + 0.8] : [T0.s2.card[0] + 0.5, T0.s3.hit + 1.6])).filter((t) => t >= 0 && t < timeline.DURATION);
    const dir = path.join(ROOT, 'out', 'variants', base);
    await mkdir(dir, { recursive: true });
    const shots = [];
    for (const { look, keys } of plan) {
      const query = Object.entries(keys).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      shots.push(...(await renderStills({ times, width: WIDTH, height: HEIGHT, outDir: dir, project: base, query, prefix: look })));
      console.log(`  ✓ ${look}`);
    }
    const sheet = path.join(ROOT, 'out', 'variants', `${base}.png`);
    const list = path.join(dir, 'list.txt');
    await writeFile(list, shots.map((f) => `file '${f}'`).join('\n'));
    await run(['-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${WIDTH > HEIGHT ? 640 : WIDTH === HEIGHT ? 420 : 300}:-1,tile=${times.length}x${plan.length}:padding=6:color=black`, '-frames:v', '1', sheet]).done;
    console.log(`✓ ${rel(sheet)} — rows: ${looks.join(', ')}`);
  }
  console.log(`\nRender one:  node cli.js all ${plan[0].name}`);
  console.log(`All of them: for v in ${plan.map((x) => x.name).join(' ')}; do node cli.js all $v --no-window; done`);
}

// `export`: GIF / WebM / poster from the finished out/<name>.mp4 → out/export/<name>.<ext>.
async function exportCommand() {
  await prepare();
  preflight({ ffmpeg: true });
  const input = OUTFILE;
  if (!(await stat(input).then(() => true, () => false))) throw new Error(`${rel(input)} not found — render it first: node cli.js all ${P.config.name}`);
  const kinds = Object.keys(EXPORTS).filter((k) => o[k]);
  const dir = path.join(ROOT, 'out', 'export');
  await mkdir(dir, { recursive: true });
  const T0 = timeline.T;
  // poster default: the end lockup, after its title has landed
  const lockAt = T0.m ? T0.m.endCard[0] + 0.8 : (T0.s3.lockup?.[0] ?? 0) + 0.9;
  const at = Math.min(timeline.DURATION - 0.05, num('at', lockAt, { min: 0 }));
  const from = num('from', 0, { min: 0 });
  const to = num('to', 0, { min: 0 });
  for (const kind of kinds.length ? kinds : Object.keys(EXPORTS)) {
    const output = path.join(dir, `${path.basename(input, '.mp4')}.${EXPORTS[kind].ext}`);
    // GIFs get big fast: default to a phone-friendly width
    const width = num('width', kind === 'gif' ? (WIDTH > HEIGHT ? 640 : WIDTH === HEIGHT ? 540 : 432) : undefined, { min: 16, int: true });
    const started = Date.now();
    await run(exportArgs(kind, { input, output, width, fps: num('fps', 15, { min: 1 }), from, to, at })).done;
    const { size } = await stat(output);
    console.log(`✓ ${rel(output)} · ${(size / 1048576).toFixed(2)} MB · ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
}

// `generate`: AI images / clips from cloud or local providers into
// work/<name>/gen/. One job from flags, or every job in the project's
// "generate": [...] list. --import turns everything generated so far into a
// media-mode montage project <name>-media.
async function generate() {
  if (o.list) {
    console.log('Providers (cloud + local) — model ids are defaults, override with --model:\n');
    for (const p of providerStatus(loadGenCredentials(ROOT))) {
      console.log(`  ${p.ready ? '✓' : '·'} ${p.name.padEnd(10)} ${p.kinds.join('+').padEnd(11)} ${p.label}`);
      console.log(`    ${''.padEnd(10)} ${''.padEnd(11)} model: ${p.model} · ${p.note}`);
    }
    console.log('\nLooks (--look, images):  ' + Object.keys(LOOKS).join(' · '));
    console.log('Camera moves (--move, video / kenburns):  ' + Object.keys(MOVES).join(' · '));
    console.log('\n--provider auto (default) picks the first ready one; --fallback a,b tries them if it fails; --fit reels|portrait|square|landscape crops results to a format.');
    console.log('\nKeys: environment variables or providers.local.json (git-ignored). Example:');
    console.log('  node cli.js generate my-store --provider openai --prompt "hero shot of …" --aspect 9:16 --count 2');
    console.log('  node cli.js generate my-store --provider runway --kind video --image work/my-store/gen/….png --prompt "slow push-in"');
    console.log('  node cli.js generate my-store --provider comfyui --workflow examples/comfyui/sdxl-txt2img.api.json --prompt "…"');
    return;
  }
  const outDir = path.join(WORK, 'gen');
  if (o.review) {
    // one review sheet of everything generated so far (videos: a frame at 40 %)
    const { contactSheet } = await import('./src/generate/fit.js');
    const items = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8').catch(() => '{"items":[]}')).items;
    const files = [];
    for (const it of items) if (await stat(path.join(outDir, it.file)).then(() => true, () => false)) files.push(path.join(outDir, it.file));
    if (!files.length) return console.log('Nothing generated yet.');
    const out = await contactSheet(files, path.join(outDir, 'sheet.jpg'));
    return console.log(`✓ ${rel(out)} — ${files.length} file(s), in the order of manifest.json`);
  }
  if (o.history) {
    const items = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8').catch(() => '{"items":[]}')).items;
    if (!items.length) return console.log('Nothing generated yet.');
    for (const it of items) console.log(`${it.at.slice(0, 16).replace('T', ' ')}  ${it.kind.padEnd(5)} ${it.provider.padEnd(9)} ${String(it.seconds).padStart(4)}s  ${it.file}${it.look ? `  [${it.look}]` : ''}${it.move ? `  [${it.move}]` : ''}\n    ${it.prompt.slice(0, 100)}`);
    return console.log(`\n${items.length} file(s) in ${rel(outDir)}`);
  }
  const aspect = o.aspect || (o.fit && FORMATS[o.fit]?.ratio) || P.config.format?.ratio || '16:9';
  const auto = o.auto !== undefined ? num('auto', 4, { min: 1, int: true }) : 0;
  const site0 = auto ? (await readLayouts())?.[0] : null;
  const subject = o.prompt || site0?.product?.title || site0?.title?.split(/\s[–|-]\s/)[0] || P.config.media?.title || P.config.lockup?.title || P.config.name;
  const fromFlags = o.prompt || o.prompts || o.provider;
  // --prompts file.txt (one idea per line) or "a | b | c" in --prompt → one job each
  const prompts = o.prompts ? expandPrompts(await readFile(path.resolve(o.prompts), 'utf8')) : expandPrompts(o.prompt);
  let autoJobs = null;
  if (auto && (o.kind || 'image') === 'video') {
    // every still generated so far (newest first) becomes a clip with a different camera move
    const stills = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8').catch(() => '{"items":[]}')).items.filter((it) => it.kind === 'image').slice(-auto);
    if (!stills.length) throw new Error('generate --auto --kind video: no stills yet — run `generate <project> --auto` for images first');
    autoJobs = stills.map((it, i) => ({ provider: o.provider || 'kenburns', kind: 'video', prompt: it.prompt, image: path.join(outDir, it.file), move: o.move || autoMove(i), duration: o.duration && num('duration', 5, { min: 1 }), aspect, fit: o.fit, fallback: o.fallback, retries: o.retries }));
  } else if (auto) {
    autoJobs = shotList(subject, auto).map((shot) => ({ provider: o.provider, kind: 'image', ...shot, negative: o.negative, count: 1, aspect, model: o.model, seed: o.seed && num('seed', 0, { int: true }), fit: o.fit, fallback: o.fallback, retries: o.retries }));
  }
  const jobs = autoJobs ? autoJobs : fromFlags
    ? (prompts.length ? prompts : [o.prompt]).map((prompt) => ({ provider: o.provider, kind: o.kind || (o.move && !o.look ? 'video' : 'image'), prompt, negative: o.negative, count: o.count, aspect, image: o.image && path.resolve(o.image), imageUrl: o['image-url'], duration: o.duration && num('duration', 5, { min: 1 }), model: o.model, workflow: o.workflow && path.resolve(o.workflow), endpoint: o.endpoint, seed: o.seed && num('seed', 0, { int: true }), fps: o.fps && num('fps', 16, { min: 1, int: true }), look: o.look, move: o.move, fit: o.fit, fallback: o.fallback, retries: o.retries }))
    : (P.config.generate || []).map((j) => ({ ...j, image: j.image && path.resolve(ROOT, j.image), workflow: j.workflow && path.resolve(ROOT, j.workflow) }));
  if (!jobs.length) throw new Error('Nothing to generate: pass --provider and --prompt, or add a "generate": [{ provider, kind, prompt }] list to the project');
  if (o.dry) {
    const creds = loadGenCredentials(ROOT);
    for (const j of jobs.map((x) => normaliseJob(x, { aspect }))) {
      const chain = [...(j.provider === 'auto' ? candidates(j, creds) : [j.provider]), ...(j.fallback || [])];
      console.log(`${j.kind.padEnd(5)} ${j.aspect}${j.fit ? ` → ${j.fit}` : ''}  via ${chain.join(' → ') || 'NO READY PROVIDER'}\n    ${buildPrompt(j).prompt}`);
    }
    return console.log(`\n${jobs.length} job(s), nothing was generated (--dry).`);
  }
  const made = [];
  for (const j of jobs) made.push(...(await runJob(normaliseJob(j, { aspect }), { outDir, root: ROOT })));
  console.log(`✓ ${made.length} file(s) → ${rel(outDir)}`);
  if (o.import) {
    const manifest = JSON.parse(await readFile(path.join(outDir, 'manifest.json'), 'utf8'));
    const inputs = manifest.items.map((it) => path.join(outDir, it.file));
    const name = `${P.config.name}-media`;
    // template copy still has {brand}/{product}: fill it from the capture (if any) before reuse
    const site0 = (await readLayouts())?.[0];
    fillTemplateCopy(P.config, { brand: P.config.brand.name, product: site0?.product?.title, price: site0?.product?.price });
    const r = await importMedia({
      inputs, workDir: path.join(ROOT, 'work', name), name,
      format: P.config.format?.name || 'reels', title: P.config.lockup?.title || P.config.name, subtitle: P.config.lockup?.tagline, url: P.config.sites?.[0]?.url, force: true,
    });
    console.log(`✓ imported ${r.images} image(s), ${r.videos} clip(s) → ${rel(r.projectFile)}\nNext: node cli.js all ${name}`);
  }
}

// local web UI: projects, looks, director, assets, render queue, publishing
async function studio() {
  const { startStudio } = await import('./src/studio/server.js');
  const { url } = await startStudio({ root: ROOT, port: o.port === '5178' ? 5180 : num('port', 5180, { min: 1, int: true }), open: o.open });
  console.log(`▶ Studio: ${url}  (Ctrl+C to stop)`);
  await new Promise(() => {}); // serve until killed
}

// LLM director: proposes template, look and copy; --yes writes it into the project
async function direct() {
  const { direct: run, applyDirectorPatch } = await import('./src/director/index.js');
  const sites = (await readLayouts()) || [];
  // the template may decide mode/format: the director must see them
  const config = { ...applyTemplate(P.raw), mode: P.config.mode, format: P.config.format.name, ...(o.prompt ? { prompt: o.prompt } : {}) };
  delete config.__templateCopy;
  const r = await run({ config, sites, provider: o.provider || 'auto', model: o.model, root: ROOT });
  console.log(`▶ Director: ${r.provider}${r.model ? ` · ${r.model}` : ''}${r.niche ? ` · niche ${r.niche}` : ''}`);
  if (r.fallback) console.log(`  ! ${r.fallback.from} failed (${r.fallback.error}) — offline suggestion`);
  if (r.rationale) console.log(`  ${r.rationale}`);
  console.log(JSON.stringify(r.patch, null, 2));
  if (!o.yes) return console.log(`\nNothing changed. Apply with: node cli.js direct ${P.config.name} --yes  (values you set keep priority; --force overwrites them)`);
  const raw = applyDirectorPatch(P.raw, r.patch, { force: o.force });
  resolveConfig(raw);
  await writeFile(P.file, JSON.stringify(raw, null, 2) + '\n');
  console.log(`✓ ${rel(P.file)} updated`);
}

const steps = {
  studio,
  direct,
  // writes work/<name>/config.json (template copy, looks, captured brand) without rendering
  prepare: async () => {
    await prepare();
    console.log(`✓ ${rel(path.join(WORK, 'config.json'))}`);
  },
  generate,
  presets,
  promo,
  new: newProject,
  import: importCommand,
  capture, video, audio, mux, stills, preview, social, publish, variants,
  export: exportCommand,
  all: async () => {
    if (P.config.mode !== 'media' && (!(await hasAssets()) || !(await captureIsCurrent()))) await capture();
    await audio();
    if (!(await video())) return false;
    await mux();
    return true;
  },
};
if (!steps[cmd]) {
  console.error(`Unknown command "${cmd}". Use: ${Object.keys(steps).join(' | ')}`);
  process.exit(1);
}
const hasAssets = async () => !!(await readLayouts());

try {
  const ok = await steps[cmd]();
  if (monitor) {
    monitor.finish({ video: ok !== false && ['all', 'video'].includes(cmd) && cmd === 'all' });
    if (ok !== false && cmd === 'all') console.log('✓ Video is playing in the progress window — close the tab when done');
    await monitor.waitClosed();
  }
} catch (e) {
  monitor?.finish({ error: e });
  if (monitor) await monitor.waitClosed(60 * 1000);
  throw e;
}
