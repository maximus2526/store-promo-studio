// Ready-made looks for the promo: colour/typography styles, music, motion,
// render quality and niche bundles that combine them. Pure data + helpers:
// runs in Node (synth, CLI) and in the browser (scenes), so no node: imports.
import { brandStyle } from '../brand/style.js';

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
  lora: { family: 'Lora', pkg: 'lora', weights: [400, 600, 700] },
  nunito: { family: 'Nunito', pkg: 'nunito', weights: [400, 600, 700, 800, 900] },
  exo: { family: 'Exo 2', pkg: 'exo-2', weights: [400, 600, 700, 800, 900] },
  comfortaa: { family: 'Comfortaa', pkg: 'comfortaa', weights: [400, 600, 700] },
};
const DISPLAY_SCALE = { unbounded: 0.74, rubik: 0.86, oswald: 1.12, playfair: 1.02, comfortaa: 0.8, exo: 0.92, nunito: 0.9 };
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
  arctic: { label: 'Arctic', desc: 'Ice blue and white, crisp sans — winter, tech, clean products', accent: '#7dd3fc', accent2: '#e0f2fe', ink: '#050b12', sans: 'inter', display: 'manrope', background: 'stars' },
  coffee: { label: 'Coffee', desc: 'Espresso brown and cream — cafés, bakery, leather goods', accent: '#c08552', accent2: '#f3e5d0', ink: '#110a06', sans: 'manrope', display: 'playfair', background: 'spotlight' },
  sakura: { label: 'Sakura', desc: 'Cherry pink and soft white, elegant serif — cosmetics, flowers', accent: '#f9a8d4', accent2: '#fde2ec', ink: '#140a10', sans: 'manrope', display: 'playfair', background: 'mesh' },
  cyber: { label: 'Cyber', desc: 'Acid yellow on black with glitchy edges — tech, gaming, drops', accent: '#facc15', accent2: '#22d3ee', ink: '#06060a', sans: 'jetbrains', display: 'unbounded', background: 'scanlines' },
  royal: { label: 'Royal', desc: 'Navy and gold, classic serif — watches, law, premium services', accent: '#c9a227', accent2: '#93c5fd', ink: '#050a1a', sans: 'inter', display: 'playfair', background: 'rays' },
  mint: { label: 'Mint', desc: 'Fresh mint and coral — pharmacy, skincare, healthy food', accent: '#5eead4', accent2: '#fb7185', ink: '#051210', sans: 'rubik', display: 'rubik', background: 'waves' },
  lava: { label: 'Lava', desc: 'Hot red and orange, heavy caps — sport, energy drinks, sales', accent: '#ef4444', accent2: '#fb923c', ink: '#120404', sans: 'montserrat', display: 'oswald', background: 'rays' },
  pastel: { label: 'Pastel', desc: 'Lavender and peach, rounded — kids, stationery, gifts', accent: '#c4b5fd', accent2: '#fdba74', ink: '#100c18', sans: 'rubik', display: 'rubik', background: 'stars' },
  carbon: { label: 'Carbon', desc: 'Graphite with signal orange, condensed — auto, tools, sportswear', accent: '#f97316', accent2: '#d4d4d8', ink: '#08080a', sans: 'inter', display: 'oswald', background: 'hex' },
  emerald: { label: 'Emerald', desc: 'Jewel green and champagne, serif — luxury, banking, gifts', accent: '#10b981', accent2: '#f5e1a4', ink: '#03100b', sans: 'inter', display: 'playfair', background: 'noise' },
  noir: { label: 'Noir', desc: 'Silver on pitch black with a red signal, editorial serif — fashion, film, perfume', accent: '#e5e5e5', accent2: '#ef4444', ink: '#050505', sans: 'inter', display: 'lora', background: 'spotlight' },
  sand: { label: 'Sand', desc: 'Desert beige and terracotta, calm serif — linen, interior, travel', accent: '#d6b88a', accent2: '#c2410c', ink: '#120e09', sans: 'nunito', display: 'lora', background: 'topo' },
  matcha: { label: 'Matcha', desc: 'Matcha green and rice cream, rounded — tea, vegan, zero waste', accent: '#a3c76d', accent2: '#f4ecd8', ink: '#0b0f07', sans: 'nunito', display: 'comfortaa', background: 'bokeh' },
  berry: { label: 'Berry', desc: 'Raspberry and blueberry, bold rounded type — juices, sweets, kids fashion', accent: '#e11d74', accent2: '#6366f1', ink: '#12050c', sans: 'nunito', display: 'nunito', background: 'confetti' },
  denim: { label: 'Denim', desc: 'Indigo and stitch orange, condensed caps — jeans, workwear, barbershop', accent: '#3b6fd4', accent2: '#f59e0b', ink: '#050a14', sans: 'manrope', display: 'oswald', background: 'stripes' },
  rosegold: { label: 'Rose gold', desc: 'Rose gold and blush, elegant serif — weddings, jewellery, salons', accent: '#e8a39b', accent2: '#f6d5c8', ink: '#140b0a', sans: 'manrope', display: 'playfair', background: 'bokeh' },
  citrus: { label: 'Citrus', desc: 'Lemon and orange zest, bouncy — drinks, summer sale, fitness food', accent: '#facc15', accent2: '#fb923c', ink: '#110d02', sans: 'nunito', display: 'comfortaa', background: 'confetti' },
  steel: { label: 'Steel', desc: 'Brushed steel and cyan, techy display — hardware, engineering, B2B', accent: '#94a3b8', accent2: '#22d3ee', ink: '#06080b', sans: 'exo', display: 'exo', background: 'hex' },
  vintage: { label: 'Vintage', desc: 'Faded mustard and teal, old-print serif — antiques, vinyl, barbers', accent: '#d4a72c', accent2: '#5eaaa8', ink: '#100d07', sans: 'lora', display: 'lora', background: 'stripes' },
  holo: { label: 'Holo', desc: 'Iridescent cyan → pink plasma, futuristic — tech drops, NFTs, cosmetics', accent: '#a78bfa', accent2: '#5eead4', ink: '#07040f', sans: 'exo', display: 'unbounded', background: 'plasma' },
  ocean2: { label: 'Deep sea', desc: 'Navy abyss and bioluminescent aqua — diving, marine, premium water', accent: '#2dd4bf', accent2: '#38bdf8', ink: '#020a14', sans: 'inter', display: 'exo', background: 'bokeh' },
  sunrise: { label: 'Sunrise', desc: 'Peach to gold dawn gradient, friendly rounded — breakfast, yoga, morning routines', accent: '#fb923c', accent2: '#fde68a', ink: '#140c06', sans: 'nunito', display: 'nunito', background: 'aurora' },
  graphite: { label: 'Graphite', desc: 'Pencil grey with electric lime, engineered — tools, cycling, outdoor tech', accent: '#a3e635', accent2: '#a1a1aa', ink: '#09090b', sans: 'exo', display: 'oswald', background: 'grid' },
  wine: { label: 'Wine', desc: 'Bordeaux and gold, classic serif — wine, spirits, gourmet', accent: '#e0465f', accent2: '#e6c27a', ink: '#12040a', sans: 'lora', display: 'playfair', background: 'spotlight' },
  lavender: { label: 'Lavender', desc: 'Lavender and sage, calm serif — candles, aroma, slow living', accent: '#a78bfa', accent2: '#a7c4a0', ink: '#0d0a14', sans: 'nunito', display: 'lora', background: 'bokeh' },
  toxic: { label: 'Toxic', desc: 'Radioactive green and purple, glitchy — energy drinks, esports, vape', accent: '#84cc16', accent2: '#c026d3', ink: '#050a02', sans: 'exo', display: 'unbounded', background: 'scanlines' },
  marble: { label: 'Marble', desc: 'White marble grey and soft gold, refined — interior, bathrooms, architecture', accent: '#e7e5e4', accent2: '#d6b56d', ink: '#0c0b0a', sans: 'manrope', display: 'lora', background: 'topo' },
  safari: { label: 'Safari', desc: 'Khaki and burnt orange, condensed caps — travel, outdoor, pet food', accent: '#d97706', accent2: '#bfae7a', ink: '#100c05', sans: 'manrope', display: 'oswald', background: 'stripes' },
  ice: { label: 'Ice cream', desc: 'Pistachio, strawberry and vanilla, bubbly — desserts, kids, summer', accent: '#f472b6', accent2: '#86efac', ink: '#120a10', sans: 'comfortaa', display: 'comfortaa', background: 'confetti' },
  ukraine: { label: 'Blue & yellow', desc: 'Azure and wheat yellow, bold — Ukrainian brands, made in Ukraine, charity', accent: '#3b82f6', accent2: '#facc15', ink: '#030814', sans: 'montserrat', display: 'montserrat', background: 'rays' },
  forest2: { label: 'Pine', desc: 'Dark pine and amber lantern light — camping, cabins, craft beer', accent: '#4d7c0f', accent2: '#f59e0b', ink: '#040a05', sans: 'manrope', display: 'oswald', background: 'stars' },
  chrome: { label: 'Chrome', desc: 'Liquid silver with hot pink, Y2K — fashion drops, audio, beauty tech', accent: '#cbd5e1', accent2: '#f472b6', ink: '#06060a', sans: 'exo', display: 'unbounded', background: 'plasma' },
  paper: { label: 'Kraft paper', desc: 'Kraft brown and ink blue, handmade feel — stationery, packaging, crafts', accent: '#c8a27a', accent2: '#3b5b92', ink: '#0f0b07', sans: 'lora', display: 'comfortaa', background: 'lines' },
  midnight2: { label: 'Night city', desc: 'Neon blue and amber street lights — nightlife, delivery, urban apparel', accent: '#60a5fa', accent2: '#fbbf24', ink: '#03050c', sans: 'inter', display: 'oswald', background: 'bokeh' },
  auto: { label: 'Auto', desc: 'Brand kit from the captured site (colours, fonts, logo), theme colour or Woodmart look otherwise', auto: true },
  brand: { label: 'Brand kit', desc: 'Logo, Woodmart CSS colours and fonts taken from the captured site; contrast-checked accent on dark ink', auto: true, brand: true },
};
export const BACKGROUNDS = {
  dots: 'Dotted field (default)',
  grid: 'Perspective-style square grid',
  aurora: 'Soft moving colour blobs in the accent colours',
  mesh: 'Gradient mesh, calm and glossy',
  spotlight: 'Single warm spotlight with deep vignette',
  lines: 'Fine diagonal pinstripes',
  stars: 'Twinkling star field in the accent colours',
  rays: 'Slowly rotating sunburst rays',
  hex: 'Honeycomb pattern with a sweeping highlight',
  waves: 'Concentric ripples expanding from the centre',
  scanlines: 'CRT scanlines with a rolling bright band',
  noise: 'Animated gradient noise (soft, filmic)',
  bokeh: 'Out-of-focus light discs drifting upwards',
  confetti: 'Small accent-coloured confetti falling slowly',
  topo: 'Topographic contour lines, slowly breathing',
  plasma: 'Iridescent rotating conic gradient (holographic)',
  stripes: 'Bold diagonal stripes sliding sideways',
  none: 'Flat background',
};

// ── music: tempo, key, harmony and groove for the synth ──────────────────
// Chords are MIDI notes written in A minor / C major; `key` transposes all.
const AM = { intro: [45, 48, 52, 57], prog: [[41, 45, 48, 52], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 52]], end: [45, 48, 52, 57, 64], stab: [45, 52, 57, 60, 64], roots: [45, 45, 41, 43] };
const CMAJ = { intro: [48, 52, 55, 60], prog: [[48, 52, 55, 59], [43, 47, 50, 55], [45, 48, 52, 57], [41, 45, 48, 53]], end: [48, 52, 55, 60, 67], stab: [48, 55, 60, 64, 67], roots: [48, 48, 43, 45] };
// seventh / ninth chords: Fmaj7 → Dm9 → G7 → Cmaj7 (lo-fi, disco, ambient)
const JAZZ = { intro: [45, 48, 52, 55, 59], prog: [[41, 45, 48, 52], [50, 53, 57, 60, 64], [43, 47, 50, 53], [48, 52, 55, 59]], end: [45, 48, 52, 55, 59, 64], stab: [48, 52, 55, 59, 62], roots: [41, 38, 43, 48] };
const DARK = { intro: [45, 48, 52, 56], prog: [[45, 48, 52, 55], [41, 45, 48, 51], [43, 46, 50, 53], [44, 48, 51, 55]], end: [45, 48, 52, 57, 60], stab: [45, 52, 57, 60, 63], roots: [45, 45, 41, 43] };
export const MUSIC = {
  house: { label: 'House', desc: '120 BPM four-on-the-floor, offbeat bass, A minor (the original)', bpm: 120, key: 0, harmony: AM, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1, fx: 1, bells: true, master: 'clean', duck: 0.3 },
  techno: { label: 'Techno', desc: '128 BPM driving 16ths, dark minor, sparse harmony', bpm: 128, key: -4, harmony: DARK, kick: 'four', clap: true, hats: 'sixteenth', bass: 'rolling', swing: 0, pad: 0.6, fx: 1.1, bells: false, master: 'punchy', duck: 0.6 },
  chill: { label: 'Chill', desc: '92 BPM laid-back swing, soft kick, warm pads', bpm: 92, key: -7, harmony: AM, kick: 'soft', clap: false, hats: 'swing', bass: 'long', swing: 0.18, pad: 1.3, fx: 0.55, bells: true, master: 'warm', duck: 0.35 },
  trap: { label: 'Trap', desc: '140 BPM half-time, rolling hats, long 808 bass', bpm: 140, key: -5, harmony: DARK, kick: 'half', clap: true, hats: 'trap', bass: '808', swing: 0, pad: 0.8, fx: 1.2, bells: false, master: 'punchy', duck: 0.55 },
  corporate: { label: 'Corporate', desc: '110 BPM bright major, clean claps, optimistic', bpm: 110, key: 0, harmony: CMAJ, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1.1, fx: 0.7, bells: true, master: 'broadcast', duck: 0.3 },
  uplifting: { label: 'Uplifting', desc: '124 BPM major key, big builds and bells', bpm: 124, key: 2, harmony: CMAJ, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0, pad: 1.2, fx: 1.2, bells: true, master: 'wide', duck: 0.45 },
  cinematic: { label: 'Cinematic', desc: '100 BPM epic: no hats, huge impacts, long pads', bpm: 100, key: -3, harmony: DARK, kick: 'half', clap: false, hats: 'none', bass: 'long', swing: 0, pad: 1.5, fx: 1.5, bells: true, master: 'wide', duck: 0.25 },
  dnb: { label: 'Drum & bass', desc: '172 BPM two-step breaks, rolling 16th hats, long sub bass', bpm: 172, key: -2, harmony: DARK, kick: 'break', clap: false, hats: 'sixteenth', bass: 'long', swing: 0, pad: 0.9, fx: 1.2, bells: false, master: 'punchy', duck: 0.5 },
  lofi: { label: 'Lo-fi', desc: '82 BPM dusty swing, soft kick, jazzy seventh chords', bpm: 82, key: -5, harmony: JAZZ, kick: 'soft', clap: false, hats: 'swing', bass: 'long', swing: 0.28, pad: 1.2, fx: 0.4, bells: true, master: 'warm', duck: 0.3 },
  disco: { label: 'Disco / funk', desc: '116 BPM open hats on the off-beat, octave bass, bright sevenths', bpm: 116, key: 0, harmony: JAZZ, kick: 'four', clap: true, hats: 'disco', bass: 'octave', swing: 0.06, pad: 1, fx: 0.8, bells: true, master: 'broadcast', duck: 0.35 },
  latin: { label: 'Latin / reggaeton', desc: '96 BPM dembow groove, punchy snare, minor key', bpm: 96, key: -3, harmony: AM, kick: 'dembow', clap: false, hats: 'house', bass: 'offbeat', swing: 0, pad: 0.9, fx: 1, bells: false, master: 'punchy', duck: 0.45 },
  phonk: { label: 'Phonk', desc: '130 BPM drift phonk: cowbell riff, distorted 808, trap hats', bpm: 130, key: -6, harmony: DARK, kick: 'half', clap: true, hats: 'trap', bass: '808', swing: 0, pad: 0.6, fx: 1.2, bells: false, cowbell: true, master: 'punchy', duck: 0.6 },
  ambient: { label: 'Ambient', desc: '80 BPM no drums, wide pads and bells — spa, luxury, calm product shots', bpm: 80, key: 2, harmony: JAZZ, kick: 'none', clap: false, hats: 'none', bass: 'long', swing: 0, pad: 1.6, fx: 0.7, bells: true, master: 'wide', duck: 0 },
  deephouse: { label: 'Deep house', desc: '122 BPM warm deep house, jazzy sevenths, offbeat bass', bpm: 122, key: -2, harmony: JAZZ, kick: 'four', clap: true, hats: 'house', bass: 'offbeat', swing: 0.05, pad: 1.3, fx: 0.8, bells: true, master: 'warm', duck: 0.4 },
  synthwave: { label: 'Synthwave', desc: '104 BPM retro 80s drive: rolling bass, big pads, wide master', bpm: 104, key: -3, harmony: AM, kick: 'four', clap: true, hats: 'sixteenth', bass: 'rolling', swing: 0, pad: 1.5, fx: 1.1, bells: true, master: 'wide', duck: 0.45 },
  hiphop: { label: 'Hip-hop', desc: '90 BPM boom-bap swing, half-time kick, long bass', bpm: 90, key: -5, harmony: DARK, kick: 'half', clap: true, hats: 'swing', bass: 'long', swing: 0.22, pad: 0.8, fx: 0.9, bells: false, master: 'punchy', duck: 0.5 },
  drill: { label: 'Drill', desc: '142 BPM dark drill: sliding 808, trap rolls, minor key', bpm: 142, key: -6, harmony: DARK, kick: 'half', clap: true, hats: 'trap', bass: '808', swing: 0, pad: 0.5, fx: 1.3, bells: false, master: 'punchy', duck: 0.6 },
  festive: { label: 'Festive', desc: '118 BPM bright holiday pop: bells, claps, major key', bpm: 118, key: 2, harmony: CMAJ, kick: 'four', clap: true, hats: 'disco', bass: 'octave', swing: 0.04, pad: 1.1, fx: 0.9, bells: true, master: 'broadcast', duck: 0.35 },
  garage: { label: 'UK garage', desc: '132 BPM shuffled two-step breaks, swung hats, sevenths', bpm: 132, key: -1, harmony: JAZZ, kick: 'break', clap: false, hats: 'swing', bass: 'offbeat', swing: 0.2, pad: 1, fx: 1, bells: false, master: 'punchy', duck: 0.45 },
  reggaeton: { label: 'Afrobeat', desc: '104 BPM bright dembow groove, octave bass, major key', bpm: 104, key: 0, harmony: CMAJ, kick: 'dembow', clap: false, hats: 'disco', bass: 'octave', swing: 0.08, pad: 1, fx: 0.8, bells: true, master: 'warm', duck: 0.4 },
  trailer: { label: 'Trailer', desc: '86 BPM epic trailer: half-time hits, no hats, huge pads and impacts', bpm: 86, key: -4, harmony: DARK, kick: 'half', clap: false, hats: 'none', bass: '808', swing: 0, pad: 1.6, fx: 1.6, bells: true, master: 'wide', duck: 0.2 },
};

// ── motion: how hard things hit ──────────────────────────────────────────
export const MOTION = {
  energetic: { label: 'Energetic', desc: 'Camera shake on hits, particle bursts, flashes (the original)', shake: 1, particles: 1, flash: 1, grain: 0.06, vignette: 0.55, float: 1, letterbox: 0, marquee: 1 },
  smooth: { label: 'Smooth', desc: 'No shake, light particles, soft flashes', shake: 0, particles: 0.45, flash: 0.5, grain: 0.05, vignette: 0.5, float: 0.7, letterbox: 0, marquee: 0.7 },
  minimal: { label: 'Minimal', desc: 'Clean: no shake, no particles, no grain, no flashes', shake: 0, particles: 0, flash: 0.15, grain: 0, vignette: 0.35, float: 0.4, letterbox: 0, marquee: 0.4 },
  cinematic: { label: 'Cinematic', desc: 'Letterbox bars, heavier grain and vignette, gentle shake', shake: 0.4, particles: 0.6, flash: 0.8, grain: 0.1, vignette: 0.75, float: 0.6, letterbox: 1, marquee: 0.6, leaks: 0.5 },
  punchy: { label: 'Punchy', desc: 'Harder shake, zoom pulses on every beat, bright flashes — sales, drops', shake: 1.5, particles: 1.3, flash: 1.2, grain: 0.05, vignette: 0.5, float: 1.2, letterbox: 0, marquee: 1, pulse: 1 },
  retro: { label: 'Retro', desc: 'VHS feel: scanlines, chromatic aberration, heavy grain', shake: 0.6, particles: 0.6, flash: 0.8, grain: 0.14, vignette: 0.7, float: 0.8, letterbox: 0, marquee: 0.8, scanlines: 1, chromatic: 1 },
  dreamy: { label: 'Dreamy', desc: 'Soft glow and drifting light leaks, no shake — beauty, weddings, wellness', shake: 0, particles: 0.4, flash: 0.4, grain: 0.04, vignette: 0.45, float: 0.6, letterbox: 0, marquee: 0.5, glow: 1, leaks: 1 },
  handheld: { label: 'Handheld', desc: 'Constant gentle camera drift, like a hand-held shot — lifestyle, UGC, vlogs', shake: 0.5, particles: 0.5, flash: 0.6, grain: 0.07, vignette: 0.5, float: 0.8, letterbox: 0, marquee: 0.7, handheld: 1 },
  hyper: { label: 'Hyper', desc: 'Maximum energy: hardest shake, big particle bursts, beat pulses — drops, gaming, flash sales', shake: 1.8, particles: 1.5, flash: 1.3, grain: 0.05, vignette: 0.55, float: 1.3, letterbox: 0, marquee: 1.2, pulse: 1.4 },
};

// ── transitions at the scene cuts (terminal → build → store, media cuts) ─
export const TRANSITIONS = {
  flash: { label: 'Flash', desc: 'Accent-tinted light flash on the cut (the original)' },
  whip: { label: 'Whip pan', desc: 'Fast horizontal whip with motion blur' },
  zoom: { label: 'Zoom through', desc: 'Punch-in zoom with radial blur into the next scene' },
  glitch: { label: 'Glitch', desc: 'RGB split, sliced offsets and noise bars for a few frames' },
  wipe: { label: 'Diagonal wipe', desc: 'Accent-coloured diagonal panel sweeps across' },
  iris: { label: 'Iris', desc: 'Circle closes to black and opens on the next scene' },
  burn: { label: 'Film burn', desc: 'Warm light leak burns across the frame' },
  slice: { label: 'Slices', desc: 'Horizontal bars in the accent colours slide over the cut' },
  blur: { label: 'Blur dissolve', desc: 'Defocus out and back in' },
  push: { label: 'Push', desc: 'The scene is pushed up and out, the next one slides in from below' },
  spin: { label: 'Spin', desc: 'Quick rotate-and-zoom with blur through the cut' },
  blinds: { label: 'Blinds', desc: 'Vertical accent-coloured blinds close and open over the cut' },
  bubble: { label: 'Bubble', desc: 'An accent circle grows from the centre and pops into the next scene' },
  pixel: { label: 'Pixelate', desc: 'The frame breaks into coarse pixel blocks and resolves again' },
  none: { label: 'Hard cut', desc: 'No effect' },
};

// ── headline / title animation ───────────────────────────────────────────
export const TEXT_FX = {
  rise: { label: 'Rise', desc: 'Lines slide up out of a mask (the original)' },
  split: { label: 'Split letters', desc: 'Letters drop in one after another' },
  typewriter: { label: 'Typewriter', desc: 'Characters appear with a blinking caret' },
  blur: { label: 'Blur in', desc: 'Lines sharpen from a soft blur' },
  pop: { label: 'Pop', desc: 'Words spring in with overshoot' },
  tracking: { label: 'Tracking', desc: 'Wide letter-spacing collapses to tight' },
  slide: { label: 'Slide', desc: 'Lines slide in from alternate sides' },
  wave: { label: 'Wave', desc: 'Letters rise in a wave and keep a gentle ripple' },
  flip: { label: 'Flip', desc: 'Lines flip down in 3D like a split-flap board' },
  scramble: { label: 'Scramble', desc: 'Random characters settle into the real text, left to right' },
  glitch: { label: 'Glitch', desc: 'Lines jitter in with RGB split and snap into place' },
  bounce: { label: 'Bounce', desc: 'Letters fall in and bounce on the baseline' },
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
  'tech-launch': { label: 'Tech launch', desc: 'Gadgets, electronics, SaaS', style: 'midnight', music: 'techno', motion: 'energetic', transition: 'zoom', textFx: 'split' },
  luxury: { label: 'Luxury', desc: 'Jewellery, watches, premium fashion', style: 'luxe', music: 'cinematic', motion: 'smooth', transition: 'burn', textFx: 'tracking' },
  streetwear: { label: 'Streetwear', desc: 'Sneakers, apparel drops, gaming', style: 'neon', music: 'trap', motion: 'energetic', transition: 'glitch', textFx: 'slide' },
  food: { label: 'Food & drink', desc: 'Restaurants, coffee, groceries', style: 'sunset', music: 'uplifting', motion: 'smooth' },
  eco: { label: 'Eco & plants', desc: 'Plants, organic, outdoor living', style: 'forest', music: 'chill', motion: 'smooth' },
  wellness: { label: 'Wellness', desc: 'Spa, swimwear, clean beauty', style: 'ocean', music: 'chill', motion: 'smooth' },
  minimal: { label: 'Minimal', desc: 'Furniture, design objects, architecture', style: 'mono', music: 'corporate', motion: 'minimal' },
  beauty: { label: 'Beauty & gifts', desc: 'Cosmetics, kids, gift shops', style: 'candy', music: 'uplifting', motion: 'smooth' },
  tactical: { label: 'Tactical & outdoor', desc: 'Military gear, hunting, workwear', style: 'tactical', music: 'trap', motion: 'cinematic' },
  craft: { label: 'Home & craft', desc: 'Ceramics, handmade, home decor', style: 'terracotta', music: 'chill', motion: 'cinematic' },
  creator: { label: 'Creator', desc: 'Courses, digital products, templates', style: 'violet', music: 'uplifting', motion: 'energetic' },
  brand: { label: 'Brand (auto)', desc: 'Colours from the site itself, house beat', style: 'auto', music: 'house', motion: 'energetic' },
  winter: { label: 'Winter', desc: 'Seasonal: ice-blue, calm, star field', style: 'arctic', music: 'chill', motion: 'dreamy', transition: 'blur', textFx: 'blur' },
  cafe: { label: 'Café & bakery', desc: 'Coffee tones, warm and cozy', style: 'coffee', music: 'chill', motion: 'smooth', transition: 'burn', textFx: 'rise' },
  flowers: { label: 'Flowers & cosmetics', desc: 'Sakura pink, soft and elegant', style: 'sakura', music: 'uplifting', motion: 'dreamy', transition: 'iris', textFx: 'blur' },
  gaming: { label: 'Gaming & drops', desc: 'Acid yellow, glitches, trap beat', style: 'cyber', music: 'trap', motion: 'retro', transition: 'glitch', textFx: 'typewriter' },
  premium: { label: 'Premium services', desc: 'Navy and gold, cinematic', style: 'royal', music: 'cinematic', motion: 'cinematic', transition: 'iris', textFx: 'tracking' },
  health: { label: 'Health & pharmacy', desc: 'Fresh mint, clean and friendly', style: 'mint', music: 'corporate', motion: 'smooth', transition: 'wipe', textFx: 'pop' },
  sale: { label: 'Big sale', desc: 'Lava red, punchy cuts — Black Friday, clearance', style: 'lava', music: 'trap', motion: 'punchy', transition: 'slice', textFx: 'pop' },
  kids: { label: 'Kids & toys', desc: 'Pastel, bouncy, cheerful', style: 'pastel', music: 'uplifting', motion: 'smooth', transition: 'wipe', textFx: 'split' },
  automotive: { label: 'Automotive & tools', desc: 'Carbon and orange, aggressive', style: 'carbon', music: 'techno', motion: 'punchy', transition: 'whip', textFx: 'slide' },
  jewellery: { label: 'Jewellery', desc: 'Emerald and champagne, slow and rich', style: 'emerald', music: 'cinematic', motion: 'dreamy', transition: 'burn', textFx: 'tracking' },
  fashion: { label: 'Fashion editorial', desc: 'Noir silver and red, slow serif reveals', style: 'noir', music: 'ambient', motion: 'cinematic', transition: 'push', textFx: 'flip' },
  interior: { label: 'Interior & linen', desc: 'Sand tones, topographic calm, lo-fi', style: 'sand', music: 'lofi', motion: 'handheld', transition: 'blur', textFx: 'rise' },
  tea: { label: 'Tea & vegan', desc: 'Matcha green, soft bokeh, lo-fi beat', style: 'matcha', music: 'lofi', motion: 'smooth', transition: 'bubble', textFx: 'wave' },
  sweets: { label: 'Sweets & juices', desc: 'Berry colours, confetti, disco groove', style: 'berry', music: 'disco', motion: 'energetic', transition: 'bubble', textFx: 'bounce' },
  workwear: { label: 'Denim & workwear', desc: 'Indigo stripes, phonk riff, hard cuts', style: 'denim', music: 'phonk', motion: 'punchy', transition: 'blinds', textFx: 'slide' },
  wedding: { label: 'Wedding & salons', desc: 'Rose gold bokeh, ambient pads', style: 'rosegold', music: 'ambient', motion: 'dreamy', transition: 'blur', textFx: 'blur' },
  summer: { label: 'Summer sale', desc: 'Citrus confetti, latin groove', style: 'citrus', music: 'latin', motion: 'punchy', transition: 'spin', textFx: 'bounce' },
  hardware: { label: 'Hardware & B2B', desc: 'Steel and cyan, drum & bass energy', style: 'steel', music: 'dnb', motion: 'energetic', transition: 'pixel', textFx: 'scramble' },
  retro: { label: 'Retro & vinyl', desc: 'Vintage print colours, disco, VHS look', style: 'vintage', music: 'disco', motion: 'retro', transition: 'blinds', textFx: 'typewriter' },
  drop: { label: 'Hype drop', desc: 'Holographic plasma, phonk, maximum energy', style: 'holo', music: 'phonk', motion: 'hyper', transition: 'glitch', textFx: 'glitch' },
  sport: { label: 'Sport & fitness', desc: 'Lava red, drum & bass, hyper cuts', style: 'lava', music: 'dnb', motion: 'hyper', transition: 'spin', textFx: 'scramble' },
  ugc: { label: 'UGC / lifestyle', desc: 'Brand colours, handheld camera, lo-fi', style: 'auto', music: 'lofi', motion: 'handheld', transition: 'push', textFx: 'wave' },
  diving: { label: 'Marine & diving', desc: 'Deep sea bokeh, ambient pads', style: 'ocean2', music: 'ambient', motion: 'dreamy', transition: 'blur', textFx: 'wave' },
  breakfast: { label: 'Breakfast & yoga', desc: 'Sunrise colours, lo-fi, calm', style: 'sunrise', music: 'lofi', motion: 'smooth', transition: 'bubble', textFx: 'rise' },
  tools: { label: 'Tools & cycling', desc: 'Graphite and lime, techno drive', style: 'graphite', music: 'techno', motion: 'punchy', transition: 'whip', textFx: 'slide' },
  wine: { label: 'Wine & gourmet', desc: 'Bordeaux and gold, slow cinematic', style: 'wine', music: 'cinematic', motion: 'cinematic', transition: 'burn', textFx: 'tracking' },
  candles: { label: 'Candles & aroma', desc: 'Lavender bokeh, ambient, dreamy', style: 'lavender', music: 'ambient', motion: 'dreamy', transition: 'blur', textFx: 'blur' },
  esports: { label: 'Esports & energy', desc: 'Toxic green glitch, drill beat', style: 'toxic', music: 'drill', motion: 'hyper', transition: 'glitch', textFx: 'glitch' },
  architecture: { label: 'Interior & architecture', desc: 'Marble and gold, deep house', style: 'marble', music: 'deephouse', motion: 'smooth', transition: 'push', textFx: 'flip' },
  pets: { label: 'Pets & travel', desc: 'Safari colours, afrobeat, handheld', style: 'safari', music: 'reggaeton', motion: 'handheld', transition: 'wipe', textFx: 'bounce' },
  desserts: { label: 'Desserts & ice cream', desc: 'Pastel ice cream, festive pop', style: 'ice', music: 'festive', motion: 'smooth', transition: 'bubble', textFx: 'bounce' },
  'made-in-ua': { label: 'Made in Ukraine', desc: 'Blue and yellow, uplifting, proud', style: 'ukraine', music: 'uplifting', motion: 'energetic', transition: 'wipe', textFx: 'rise' },
  camping: { label: 'Camping & craft beer', desc: 'Pine and lantern amber, hip-hop swing', style: 'forest2', music: 'hiphop', motion: 'handheld', transition: 'push', textFx: 'slide' },
  y2k: { label: 'Y2K fashion', desc: 'Chrome and pink plasma, synthwave', style: 'chrome', music: 'synthwave', motion: 'retro', transition: 'pixel', textFx: 'scramble' },
  stationery: { label: 'Stationery & crafts', desc: 'Kraft paper, lo-fi, typewriter', style: 'paper', music: 'lofi', motion: 'handheld', transition: 'blinds', textFx: 'typewriter' },
  nightlife: { label: 'Nightlife & delivery', desc: 'Night city lights, UK garage', style: 'midnight2', music: 'garage', motion: 'punchy', transition: 'whip', textFx: 'split' },
  holidays: { label: 'Holiday sale', desc: 'Festive pop with confetti — New Year, Christmas, birthdays', style: 'berry', music: 'festive', motion: 'energetic', transition: 'bubble', textFx: 'bounce' },
  trailer: { label: 'Movie trailer', desc: 'Noir, epic trailer music, letterbox', style: 'noir', music: 'trailer', motion: 'cinematic', transition: 'iris', textFx: 'tracking' },
  synthwave: { label: 'Retro synthwave', desc: 'Neon grid, 80s drive, VHS look', style: 'neon', music: 'synthwave', motion: 'retro', transition: 'glitch', textFx: 'typewriter' },
  streetfood: { label: 'Street food', desc: 'Lava red and orange, hip-hop, handheld', style: 'lava', music: 'hiphop', motion: 'handheld', transition: 'whip', textFx: 'pop' },
  saas: { label: 'SaaS & apps', desc: 'Violet and lime, deep house, clean cuts', style: 'violet', music: 'deephouse', motion: 'smooth', transition: 'push', textFx: 'scramble' },
  luxury2: { label: 'Rose gold luxury', desc: 'Rose gold, deep house, slow serif', style: 'rosegold', music: 'deephouse', motion: 'cinematic', transition: 'burn', textFx: 'flip' },
  drill: { label: 'Streetwear drill', desc: 'Toxic glitch with dark drill', style: 'cyber', music: 'drill', motion: 'punchy', transition: 'slice', textFx: 'glitch' },
  festival: { label: 'Festival & events', desc: 'Holographic plasma, afrobeat, hyper', style: 'holo', music: 'reggaeton', motion: 'hyper', transition: 'spin', textFx: 'wave' },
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

// Brand-kit style for a captured site (layout.brandKit): colours + fonts, and
// the logo as a stage URL (`${site.base}logo.svg`) when the capture saved one.
export function brandFromSite(site) {
  const kit = site?.brandKit;
  if (!kit) return null;
  const st = brandStyle(kit);
  if (!st) return null;
  const { logo, logoTone, contrast, ...rest } = st;
  const out = { ...rest };
  for (const k of ['sans', 'display']) if (!FONTS[out[k]]) delete out[k];
  if (logo) {
    out.logo = `${site.base || ''}${logo}`;
    out.logoTone = logoTone || null;
  }
  return out;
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
    const meta = { label: style.label, desc: style.desc, auto: true, brand: !!style.brand };
    const kit = brandFromSite(site);
    if (kit) style = { ...STYLES.woodmart, ...kit, ...meta, derived: true, source: 'brandKit' };
    else {
      const derived = styleFromColor(site?.themeColor || site?.brandColor);
      style = { ...STYLES.woodmart, ...(derived || {}), ...meta, derived: !!derived, source: derived ? 'themeColor' : 'default' };
    }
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

  const trName = raw.transition || bundle.transition || 'flash';
  const transition = { ...pick(TRANSITIONS, trName, 'transition'), name: trName };
  const fxName = raw.textFx || bundle.textFx || 'rise';
  const textFx = { ...pick(TEXT_FX, fxName, 'textFx'), name: fxName };

  return { bundle: raw.preset || 'default', style, music, motion, quality, transition, textFx };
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

// Bundles for A/B variants: n looks that differ as much as possible (no
// repeated style or music while unused ones are left), in an order that is
// stable for a given seed (the project name), so reruns give the same set.
export function pickVariants(n = 4, { seed = '', exclude = [] } = {}) {
  const hash = (str) => {
    let h = 2166136261; // FNV-1a
    for (const c of str) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
    return h;
  };
  const pool = Object.keys(BUNDLES)
    .filter((k) => k !== 'default' && !exclude.includes(k))
    .sort((a, b) => hash(`${seed}:${a}`) - hash(`${seed}:${b}`) || a.localeCompare(b));
  const out = [];
  const used = { style: new Set(), music: new Set() };
  for (const strict of [true, false]) {
    for (const k of pool) {
      if (out.length >= n) break;
      if (out.includes(k)) continue;
      const b = BUNDLES[k];
      if (strict && (used.style.has(b.style) || used.music.has(b.music))) continue;
      out.push(k);
      used.style.add(b.style);
      used.music.add(b.music);
    }
  }
  return out;
}

// The look keys a bundle sets, as a project config / stage query would carry them.
export function bundleLook(name) {
  const b = BUNDLES[name];
  if (!b) throw new Error(`unknown preset "${name}" (use: ${Object.keys(BUNDLES).join(' | ')})`);
  return { preset: name, style: b.style, music: b.music, motion: b.motion, transition: b.transition || 'flash', textFx: b.textFx || 'rise' };
}

// Text listing for `node cli.js presets`.
export function catalog() {
  const sec = (title, table) => ({ title, items: Object.entries(table).map(([k, v]) => ({ name: k, label: v.label || k, desc: v.desc || '' })) });
  return [sec('Bundles (preset)', BUNDLES), sec('Styles (style)', STYLES), sec('Music (music)', MUSIC), sec('Motion (motion)', MOTION), sec('Transitions (transition)', TRANSITIONS), sec('Text animation (textFx)', TEXT_FX), sec('Quality (quality)', QUALITY), { title: 'Backgrounds (style.background)', items: Object.entries(BACKGROUNDS).map(([k, d]) => ({ name: k, label: k, desc: d })) }];
}
