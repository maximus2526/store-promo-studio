// Ready-made looks for the promo: colour/typography styles, music, motion,
// render quality and niche bundles that combine them. Pure data + helpers:
// runs in Node (synth, CLI) and in the browser (scenes), so no node: imports.

// ── fonts bundled from npm (@fontsource, all with Cyrillic) ──────────────
// Served from node_modules by the renderer, so Mac and Docker renders match.
export const FONTS = {
  inter: { family: 'Inter', pkg: 'inter', weights: [400, 600, 700, 800, 900] },
  manrope: { family: 'Manrope', pkg: 'manrope', weights: [400, 600, 700, 800] },
  montserrat: { family: 'Montserrat', pkg: 'montserrat', weights: [400, 600, 700, 800, 900] },
  playfair: { family: 'Playfair Display', pkg: 'playfair-display', weights: [400, 600, 700, 800, 900] },
  unbounded: { family: 'Unbounded', pkg: 'unbounded', weights: [400, 600, 700, 800, 900] },
  oswald: { family: 'Oswald', pkg: 'oswald', weights: [400, 500, 600, 700] },
  rubik: { family: 'Rubik', pkg: 'rubik', weights: [400, 500, 600, 700, 800, 900] },
  jetbrains: { family: 'JetBrains Mono', pkg: 'jetbrains-mono', weights: [400, 600, 700] },
};
const DISPLAY_SCALE = { unbounded: 0.74, rubik: 0.86, oswald: 1.12, playfair: 1.02 };
const SYSTEM_SANS = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Arial, sans-serif";
const SYSTEM_MONO = "'SF Mono', Menlo, Monaco, monospace";
const stack = (key, fallback = SYSTEM_SANS) => (key && FONTS[key] ? `'${FONTS[key].family}', ${fallback}` : fallback);

// ── styles: palette + typography + background treatment ─────────────────
// accent = brand colour (buttons, glows, pins); accent2 = secondary highlight;
// ink = stage background; background = treatment of the dark scenes.
export const STYLES = {
  woodmart: { label: 'Woodmart', desc: 'The original: Woodmart green + warm gold on near-black', accent: '#83b735', accent2: '#c9a96e', ink: '#0a0a0a', sans: null, display: null, background: 'dots' },
  midnight: { label: 'Midnight', desc: 'Electric blue and cyan, crisp tech launch', accent: '#4f8cff', accent2: '#67e8f9', ink: '#060a16', sans: 'inter', display: 'inter', background: 'grid' },
  luxe: { label: 'Luxe', desc: 'Gold on black, serif headlines — jewellery, fashion, premium', accent: '#d4af37', accent2: '#f1d9a7', ink: '#0b0906', sans: 'inter', display: 'playfair', background: 'spotlight' },
  neon: { label: 'Neon', desc: 'Magenta + cyan, wide display type — gaming, streetwear', accent: '#ff2bd6', accent2: '#22d3ee', ink: '#07020f', sans: 'rubik', display: 'unbounded', background: 'grid' },
  sunset: { label: 'Sunset', desc: 'Coral and amber warmth — food, travel, summer', accent: '#ff6b4a', accent2: '#ffb547', ink: '#120806', sans: 'montserrat', display: 'montserrat', background: 'aurora' },
  forest: { label: 'Forest', desc: 'Emerald and sand — plants, eco, outdoor', accent: '#34c77b', accent2: '#e3c98d', ink: '#06100b', sans: 'manrope', display: 'manrope', background: 'aurora' },
  ocean: { label: 'Ocean', desc: 'Teal and sky blue — wellness, swim, clean beauty', accent: '#14b8a6', accent2: '#7dd3fc', ink: '#04121a', sans: 'inter', display: 'manrope', background: 'mesh' },
  mono: { label: 'Mono', desc: 'Black and white minimalism — design, furniture, tech', accent: '#f5f5f5', accent2: '#a3a3a3', ink: '#0a0a0a', sans: 'inter', display: 'inter', background: 'lines' },
  candy: { label: 'Candy', desc: 'Pink and lilac, rounded type — beauty, kids, gifts', accent: '#ff7ab6', accent2: '#b794ff', ink: '#120a16', sans: 'rubik', display: 'rubik', background: 'mesh' },
  tactical: { label: 'Tactical', desc: 'Olive and coyote, condensed caps — outdoor, tactical gear', accent: '#9aab63', accent2: '#c2a26b', ink: '#0c0d09', sans: 'manrope', display: 'oswald', background: 'lines' },
  terracotta: { label: 'Terracotta', desc: 'Clay red and cream, editorial serif — ceramics, home, craft', accent: '#e07a5f', accent2: '#f2cc8f', ink: '#140d0a', sans: 'manrope', display: 'playfair', background: 'spotlight' },
  violet: { label: 'Violet', desc: 'Deep purple and lime — SaaS, digital goods, creators', accent: '#8b5cf6', accent2: '#bef264', ink: '#0a0714', sans: 'inter', display: 'unbounded', background: 'aurora' },
  auto: { label: 'Auto', desc: 'Accent taken from the captured site (theme colour), Woodmart look otherwise', auto: true },
};
export const BACKGROUNDS = {
  dots: 'Dotted field (default)',
  grid: 'Perspective-style square grid',
  aurora: 'Soft moving colour blobs in the accent colours',
  mesh: 'Gradient mesh, calm and glossy',
  spotlight: 'Single warm spotlight with deep vignette',
  lines: 'Fine diagonal pinstripes',
  none: 'Flat background',
};

// ── music: tempo, key, harmony and groove for the synth ──────────────────
// Chords are MIDI notes written in A minor / C major; `key` transposes all.
const AM = { intro: [45, 48, 52, 57], prog: [[41, 45, 48, 52], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 52]], end: [45, 48, 52, 57, 64], stab: [45, 52, 57, 60, 64], roots: [45, 45, 41, 43] };
const CMAJ = { intro: [48, 52, 55, 60], prog: [[48, 52, 55, 59], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53]], end: [48, 52, 55, 60, 67], stab: [48, 55, 60, 64, 67], roots: [48, 48, 43, 45] };
const DARK = { intro: [45, 48, 52, 56], prog: [[45, 48, 52, 55], [41, 45, 48, 51], [43, 46, 50, 53], [44, 48, 51, 55]], end: [45, 48, 52, 57, 60], stab: [45, 52, 57, 60, 63], roots: [45, 45, 41, 43] };
export const MUSIC = {
  house: { label: 'House', desc: '120 BPM four-on-the-floor, offbeat bass, A minor (the original)', bpm: 120, key: 0, harmony: AM, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1, fx: 1, bells: true },
  techno: { label: 'Techno', desc: '128 BPM driving 16ths, dark minor, sparse harmony', bpm: 128, key: -4, harmony: DARK, kick: 'four', clap: true, hats: 'sixteenth', bass: 'rolling', swing: 0, pad: 0.6, fx: 1.1, bells: false },
  chill: { label: 'Chill', desc: '92 BPM laid-back swing, soft kick, warm pads', bpm: 92, key: -7, harmony: AM, kick: 'soft', clap: false, hats: 'swing', bass: 'long', swing: 0.18, pad: 1.3, fx: 0.55, bells: true },
  trap: { label: 'Trap', desc: '140 BPM half-time, rolling hats, long 808 bass', bpm: 140, key: -5, harmony: DARK, kick: 'half', clap: true, hats: 'trap', bass: '808', swing: 0, pad: 0.8, fx: 1.2, bells: false },
  corporate: { label: 'Corporate', desc: '110 BPM bright major, clean claps, optimistic', bpm: 110, key: 0, harmony: CMAJ, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1.1, fx: 0.7, bells: true },
  uplifting: { label: 'Uplifting', desc: '124 BPM major key, big builds and bells', bpm: 124, key: 2, harmony: CMAJ, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1.2, fx: 1.2, bells: true },
  cinematic: { label: 'Cinematic', desc: '100 BPM epic: no hats, huge impacts, long pads', bpm: 100, key: -3, harmony: DARK, kick: 'half', clap: false, hats: 'none', bass: 'long', swing: 0, pad: 1.5, fx: 1.5, bells: true },
};

// ── motion: how hard things hit ──────────────────────────────────────────
export const MOTION = {
  energetic: { label: 'Energetic', desc: 'Camera shake on hits, particle bursts, flashes (the original)', shake: 1, particles: 1, flash: 1, grain: 0.06, vignette: 0.55, float: 1, letterbox: 0, marquee: 1 },
  smooth: { label: 'Smooth', desc: 'No shake, light particles, soft flashes', shake: 0, particles: 0.45, flash: 0.5, grain: 0.05, vignette: 0.5, float: 0.7, letterbox: 0, marquee: 0.7 },
  minimal: { label: 'Minimal', desc: 'Clean: no shake, no particles, no grain, no flashes', shake: 0, particles: 0, flash: 0.15, grain: 0, vignette: 0.35, float: 0.4, letterbox: 0, marquee: 0.4 },
  cinematic: { label: 'Cinematic', desc: 'Letterbox bars, heavier grain and vignette, gentle shake', shake: 0.4, particles: 0.6, flash: 0.8, grain: 0.1, vignette: 0.75, float: 0.6, letterbox: 1, marquee: 0.6 },
};

// ── render quality ───────────────────────────────────────────────────────
export const QUALITY = {
  draft: { label: 'Draft', desc: 'Fast check: no motion blur, quick encode', blur: 1, crf: 24, preset: 'veryfast', frameFormat: 'jpeg', jpegQuality: 85 },
  standard: { label: 'Standard', desc: '2× motion blur, good for previews and drafts to clients', blur: 2, crf: 20, preset: 'medium', frameFormat: 'jpeg', jpegQuality: 92 },
  final: { label: 'Final', desc: '4× motion blur, social-ready (default)', blur: 4, crf: 18, preset: 'medium', frameFormat: 'jpeg', jpegQuality: 95 },
  ultra: { label: 'Ultra', desc: '8× motion blur, PNG frames, near-lossless — slow', blur: 8, crf: 14, preset: 'slow', frameFormat: 'png', jpegQuality: 100 },
};

// ── niche bundles: a starting point for a whole look ─────────────────────
export const BUNDLES = {
  default: { label: 'Default', desc: 'Woodmart green, house beat, energetic', style: 'woodmart', music: 'house', motion: 'energetic' },
  'tech-launch': { label: 'Tech launch', desc: 'Gadgets, electronics, SaaS', style: 'midnight', music: 'techno', motion: 'energetic' },
  luxury: { label: 'Luxury', desc: 'Jewellery, watches, premium fashion', style: 'luxe', music: 'cinematic', motion: 'smooth' },
  streetwear: { label: 'Streetwear', desc: 'Sneakers, apparel drops, gaming', style: 'neon', music: 'trap', motion: 'energetic' },
  food: { label: 'Food & drink', desc: 'Restaurants, coffee, groceries', style: 'sunset', music: 'uplifting', motion: 'smooth' },
  eco: { label: 'Eco & plants', desc: 'Plants, organic, outdoor living', style: 'forest', music: 'chill', motion: 'smooth' },
  wellness: { label: 'Wellness', desc: 'Spa, swimwear, clean beauty', style: 'ocean', music: 'chill', motion: 'smooth' },
  minimal: { label: 'Minimal', desc: 'Furniture, design objects, architecture', style: 'mono', music: 'corporate', motion: 'minimal' },
  beauty: { label: 'Beauty & gifts', desc: 'Cosmetics, kids, gift shops', style: 'candy', music: 'uplifting', motion: 'smooth' },
  tactical: { label: 'Tactical & outdoor', desc: 'Military gear, hunting, workwear', style: 'tactical', music: 'trap', motion: 'cinematic' },
  craft: { label: 'Home & craft', desc: 'Ceramics, handmade, home decor', style: 'terracotta', music: 'chill', motion: 'cinematic' },
  creator: { label: 'Creator', desc: 'Courses, digital products, templates', style: 'violet', music: 'uplifting', motion: 'energetic' },
  brand: { label: 'Brand (auto)', desc: 'Colours from the site itself, house beat', style: 'auto', music: 'house', motion: 'energetic' },
};

// ── colour helpers ───────────────────────────────────────────────────────
const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function parseColor(c) {
  if (!c) return null;
  const s = String(c).trim();
  const h = HEX_RE.exec(s);
  if (h) {
    const v = h[1].length === 3 ? h[1].replace(/./g, (x) => x + x) : h[1];
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  }
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  return m ? [+m[1], +m[2], +m[3]] : null;
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const sat = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, sat, l];
}
function fromHsl([h, sat, l]) {
  const k = (n) => (n + h / 30) % 12;
  const a = sat * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

// A brand colour that reads on a dark stage: keep its hue, bring lightness
// into a glowing mid range, make greys a little more colourful; derive a
// lighter companion 35° around the wheel and a near-black ink tinted by it.
export function styleFromColor(color) {
  const rgb = parseColor(color);
  if (!rgb) return null;
  const [h, sat, l] = toHsl(rgb);
  const grey = sat < 0.08;
  const accent = fromHsl([h, grey ? 0 : Math.max(sat, 0.55), Math.min(0.68, Math.max(0.52, l))]);
  const accent2 = fromHsl([(h + 35) % 360, grey ? 0 : Math.max(0.45, sat * 0.8), 0.76]);
  const ink = fromHsl([h, grey ? 0 : Math.min(0.35, sat), 0.045]);
  return { accent: toHex(accent), accent2: toHex(accent2), ink: toHex(ink) };
}

// ── resolution ───────────────────────────────────────────────────────────
const pick = (table, value, kind) => {
  if (value == null || value === '') return null;
  if (typeof value === 'object') return value;
  const p = table[value];
  if (!p) throw new Error(`config: unknown ${kind} preset "${value}" (use: ${Object.keys(table).join(' | ')})`);
  return p;
};

/**
 * Resolve style / music / motion / quality from a raw config.
 * Precedence: explicit value (name or partial object) > bundle (`preset`) > defaults.
 * `site` (captured layout) feeds the `auto` style.
 */
export function resolvePresets(raw = {}, site = null) {
  const bundle = pick(BUNDLES, raw.preset, 'preset') || BUNDLES.default;
  const named = (v, fallbackName) => (typeof v === 'object' && v ? { name: v.preset || fallbackName, over: v } : { name: v || fallbackName, over: {} });

  const st = named(raw.style, bundle.style);
  let style = { ...pick(STYLES, st.name, 'style') };
  if (style.auto) {
    const derived = styleFromColor(site?.themeColor || site?.brandColor);
    style = { ...STYLES.woodmart, ...(derived || {}), label: 'Auto', desc: STYLES.auto.desc, auto: true, derived: !!derived };
  }
  style = { ...style, ...st.over, name: st.name };
  for (const k of ['accent', 'accent2', 'ink']) if (!parseColor(style[k])) throw new Error(`config: style.${k} must be a colour like #83b735`);

  const mu = named(raw.music, bundle.music);
  const music = { ...pick(MUSIC, mu.name, 'music'), ...mu.over, name: mu.name };
  if (!(music.bpm >= 60 && music.bpm <= 180)) throw new Error('config: music.bpm must be between 60 and 180');

  const mo = named(raw.motion, bundle.motion);
  const motion = { ...pick(MOTION, mo.name, 'motion'), ...mo.over, name: mo.name };

  const qu = named(raw.quality, 'final');
  const quality = { ...pick(QUALITY, qu.name, 'quality'), ...qu.over, name: qu.name };

  return { bundle: raw.preset || 'default', style, music, motion, quality };
}

// CSS custom properties for a resolved style (applied on #stage).
export function styleVars(style) {
  const a = parseColor(style.accent);
  const a2 = parseColor(style.accent2);
  const ink = parseColor(style.ink);
  const hi = mix(a, [255, 255, 255], 0.45);
  return {
    '--accent': toHex(a),
    '--accent-rgb': a.join(','),
    '--accent-hi': toHex(hi),
    '--accent2': toHex(a2),
    '--accent2-rgb': a2.join(','),
    '--ink': toHex(ink),
    '--ink-rgb': ink.join(','),
    '--on-accent': luminance(a) > 0.32 ? '#111111' : '#ffffff',
    // legacy aliases must be set here too: a var() alias defined on :root is
    // resolved there and would keep the default green
    '--green': toHex(a),
    '--green-hi': toHex(hi),
    '--gold': toHex(a2),
    // wide display faces (Unbounded, Rubik) get a smaller headline size
    '--display-scale': String(style.displayScale ?? DISPLAY_SCALE[style.display] ?? 1),
    '--sans': stack(style.sans),
    '--display': stack(style.display || style.sans),
    // the terminal keeps the system mono font so it still looks like Claude Code
    '--mono': style.mono === 'jetbrains' ? stack('jetbrains', SYSTEM_MONO) : SYSTEM_MONO,
  };
}

// Font files the stage must load before the first frame (Latin + Cyrillic).
export function fontsFor(style) {
  const keys = [...new Set([style.sans, style.display].filter((k) => k && FONTS[k]))];
  return keys.map((k) => ({ ...FONTS[k], key: k }));
}

// Text listing for `node cli.js presets`.
export function catalog() {
  const sec = (title, table) => ({ title, items: Object.entries(table).map(([k, v]) => ({ name: k, label: v.label || k, desc: v.desc || '' })) });
  return [sec('Bundles (preset)', BUNDLES), sec('Styles (style)', STYLES), sec('Music (music)', MUSIC), sec('Motion (motion)', MOTION), sec('Quality (quality)', QUALITY), { title: 'Backgrounds (style.background)', items: Object.entries(BACKGROUNDS).map(([k, d]) => ({ name: k, label: k, desc: d })) }];
}
