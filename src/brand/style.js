// Brand kit → promo style. Pure helpers with no imports, so they run in Node
// (capture, CLI, director) and in the browser (scenes via presets/index.js).
//
// A "kit" is either the raw extraction (brand.json: vars, colors, fonts, logo)
// or its summary (layout.brandKit). Both expose `colors`, `fonts` and `vars`.

// ── colour maths (sRGB, WCAG 2.x relative luminance) ────────────────────
const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i;
export function parseRgb(c) {
  if (!c) return null;
  const s = String(c).trim();
  const h = HEX_RE.exec(s);
  if (h) {
    const v = h[1].length === 3 ? h[1].replace(/./g, (x) => x + x) : h[1];
    if (h[2] && parseInt(h[2], 16) < 128) return null; // mostly transparent
    return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?/i.exec(s);
  if (!m) return null;
  if (m[4] != null) {
    const a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    if (a < 0.5) return null;
  }
  return [+m[1], +m[2], +m[3]].map((v) => Math.max(0, Math.min(255, v)));
}
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lum = (rgb) => {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
function toHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function fromHsl([h, s, l]) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const hueDist = (a, b) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

// "Colourful enough to be a brand accent": not grey, not near-white/black.
const isBrandy = (rgb) => {
  if (!rgb) return false;
  const [, s, l] = toHsl(rgb);
  return s >= 0.18 && l >= 0.12 && l <= 0.9;
};

/**
 * Raise (or lower) lightness in HSL, keeping hue, until the colour reaches
 * `min` contrast against `bg` (3:1 = WCAG large text / UI components).
 */
export function ensureContrast(color, bg, min = 3) {
  let rgb = parseRgb(color);
  const back = parseRgb(bg);
  if (!rgb || !back) return color;
  if (contrast(rgb, back) >= min) return toHex(rgb);
  const [h, s, l0] = toHsl(rgb);
  const up = lum(back) < 0.18; // dark stage → go lighter
  for (let l = l0; up ? l <= 0.97 : l >= 0.03; l += up ? 0.02 : -0.02) {
    rgb = fromHsl([h, s, l]);
    if (contrast(rgb, back) >= min) return toHex(rgb);
  }
  return up ? '#f5f5f5' : '#111111';
}

// ── fonts: site family → nearest bundled font key ───────────────────────
// Keys must match FONTS in presets/index.js (kept local to avoid a cycle).
const FONT_KEYS = ['inter', 'manrope', 'montserrat', 'playfair', 'unbounded', 'oswald', 'rubik', 'jetbrains'];
const EXACT = { inter: 'inter', manrope: 'manrope', montserrat: 'montserrat', 'playfair display': 'playfair', playfair: 'playfair', unbounded: 'unbounded', oswald: 'oswald', rubik: 'rubik', 'jetbrains mono': 'jetbrains' };
const CATEGORIES = [
  ['jetbrains', /\bmono\b|monospace|courier|consolas|menlo|source code|fira code|ibm plex mono|space mono|roboto mono|dm mono/],
  ['oswald', /condensed|narrow|compressed|bebas|anton|fjalla|league gothic|teko|pathway gothic|big shoulders|saira extra condensed|six caps|antonio|staatliches/],
  ['unbounded', /extended|expanded|\bwide\b|syncopate|michroma|krona|lexend (?:zetta|peta|giga|mega|exa|tera)|dela gothic|monument|druk wide|clash display|archivo black/],
  ['playfair', /serif(?!.*\bsans\b)|playfair|lora|merriweather|georgia|times|garamond|cormorant|baskerville|pt serif|noto serif|dm serif|prata|marcellus|cinzel|bodoni|didot|abril|libre caslon|crimson|spectral|frank ruhl|playfair|yeseva|tenor|gilda|cardo|eb garamond|old standard|vollkorn|alice|forum|literata|fraunces|instrument serif/],
  ['rubik', /rounded|rubik|nunito|quicksand|varela round|comfortaa|baloo|fredoka|m plus rounded|kodchasan|sniglet|chewy|grandstander|mali|itim/],
  ['montserrat', /montserrat|poppins|raleway|josefin|futura|gilroy|syne|space grotesk|urbanist|outfit|lexend|jost|sora|red hat display|avenir|proxima|gotham|kanit|prompt|league spartan|questrial|lato|exo|display/],
  ['manrope', /manrope|dm sans|plus jakarta|figtree|work sans|mulish|karla|albert sans|onest|golos|be vietnam|hanken/],
  ['inter', /inter|roboto|helvetica|arial|open sans|noto sans|pt sans|source sans|ibm plex sans|public sans|segoe|sf pro|system-ui|-apple-system/],
];
const GENERIC = /^(?:inherit|initial|unset|sans-serif|serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace|-apple-system|blinkmacsystemfont|var\(.*\))$/i;

const families = (family) =>
  String(family || '')
    .split(',')
    .map((f) => f.trim().replace(/^["']|["']$/g, '').trim())
    .filter(Boolean);

/** Nearest bundled font key for a CSS font-family value (or one family name). */
export function mapFont(family) {
  const list = families(family);
  if (!list.length) return 'inter';
  // first real (non-generic) family decides; generic fallbacks only as a hint
  for (const f of list) {
    const n = f.toLowerCase().replace(/\s+/g, ' ');
    if (GENERIC.test(n)) continue;
    if (EXACT[n]) return EXACT[n];
    for (const [key, re] of CATEGORIES) if (re.test(n)) return key;
    return 'inter';
  }
  const g = list.map((f) => f.toLowerCase()).join(',');
  if (/\bserif\b/.test(g) && !/sans-serif/.test(g)) return 'playfair';
  if (/monospace/.test(g)) return 'jetbrains';
  return 'inter';
}
export const isFontKey = (k) => FONT_KEYS.includes(k);

// ── kit access (raw extraction or summary) ──────────────────────────────
const v = (kit, name) => kit?.vars?.[name] || '';
function primaryCandidates(kit) {
  const c = kit?.colors || {};
  return [c.primary, v(kit, '--wd-primary-color'), c.button, v(kit, '--btn-accented-bgcolor'), v(kit, '--btn-default-bgcolor'), kit?.themeColor, c.link, v(kit, '--wd-link-color')];
}
function secondaryCandidates(kit) {
  const c = kit?.colors || {};
  return [c.secondary, v(kit, '--wd-alternative-color'), c.link, v(kit, '--wd-link-color'), c.heading, c.header];
}
const headingFamily = (kit) => kit?.fonts?.heading || kit?.fonts?.h1 || kit?.fonts?.h2 || v(kit, '--wd-title-font') || v(kit, '--wd-entities-title-font');
const bodyFamily = (kit) => kit?.fonts?.body || v(kit, '--wd-text-font');

const BG_BY_FONT = { playfair: 'spotlight', oswald: 'lines', rubik: 'mesh', unbounded: 'grid', jetbrains: 'scanlines', montserrat: 'aurora', manrope: 'aurora', inter: 'dots' };

/**
 * Style override from a brand kit: { accent, accent2, ink, sans, display,
 * background, logo, logoTone, contrast }. Accent keeps the site's hue and is
 * lightened until it reaches ≥ 3:1 on the dark ink. Null when the kit has
 * no usable colour.
 */
export function brandStyle(kit) {
  if (!kit || typeof kit !== 'object') return null;
  const prim = primaryCandidates(kit).map(parseRgb);
  let base = prim.find(isBrandy) || null;
  const mono = !base;
  if (!base) base = prim.find(Boolean) || null;
  if (!base && !kit.logo) return null;

  const [h, s] = base ? toHsl(base) : [0, 0];
  // ink: near-black tinted by the brand hue (or a dark site background)
  const siteBg = parseRgb(kit.colors?.bodyBg);
  const ink = siteBg && lum(siteBg) < 0.03 ? toHex(siteBg) : toHex(fromHsl([h, mono ? 0 : Math.min(0.35, s), 0.045]));

  let accent;
  if (mono) accent = '#f2f2f2';
  else {
    const [, sat, l] = toHsl(base);
    accent = toHex(fromHsl([h, Math.max(sat, 0.5), Math.min(0.72, Math.max(0.45, l))]));
  }
  accent = ensureContrast(accent, ink, 3);

  let a2 = secondaryCandidates(kit).map(parseRgb).find((c) => isBrandy(c) && (mono || hueDist(toHsl(c)[0], h) > 20));
  let accent2 = a2 ? toHex(fromHsl([toHsl(a2)[0], Math.max(0.4, toHsl(a2)[1]), Math.max(0.62, toHsl(a2)[2])])) : toHex(fromHsl([(h + 35) % 360, mono ? 0 : Math.max(0.45, s * 0.8), mono ? 0.66 : 0.76]));
  accent2 = ensureContrast(accent2, ink, 3);

  const display = mapFont(headingFamily(kit) || bodyFamily(kit));
  const sans = mapFont(bodyFamily(kit) || headingFamily(kit));
  return {
    accent,
    accent2,
    ink,
    sans,
    display,
    background: BG_BY_FONT[display] || 'dots',
    logo: typeof kit.logo === 'string' ? kit.logo : kit.logo?.file || null,
    logoTone: kit.logoTone || kit.logo?.tone || null,
    contrast: Math.round(contrast(parseRgb(accent), parseRgb(ink)) * 100) / 100,
  };
}

/** Compact, JSON-safe kit description for layout.json / UI. */
export function brandSummary(kit) {
  if (!kit) return null;
  const c = kit.colors || {};
  const hex = (x) => {
    const rgb = parseRgb(x);
    return rgb ? toHex(rgb) : null;
  };
  const style = brandStyle(kit);
  const wdVars = Object.fromEntries(Object.entries(kit.vars || {}).filter(([k, val]) => /^--(wd|btn)-/.test(k) && val && String(val).length < 120).slice(0, 40));
  return {
    colors: {
      primary: hex(primaryCandidates(kit).find((x) => isBrandy(parseRgb(x)))) || hex(c.button) || null,
      secondary: hex(secondaryCandidates(kit).find((x) => isBrandy(parseRgb(x)))) || null,
      button: hex(c.button),
      buttonText: hex(c.buttonText),
      header: hex(c.header),
      headerText: hex(c.headerText),
      link: hex(c.link),
      heading: hex(c.heading),
      bodyBg: hex(c.bodyBg),
      bodyText: hex(c.bodyText),
    },
    fonts: {
      body: families(bodyFamily(kit))[0] || null,
      heading: families(headingFamily(kit))[0] || null,
      button: families(kit.fonts?.button)[0] || null,
      nav: families(kit.fonts?.nav)[0] || null,
      sans: style?.sans || null,
      display: style?.display || null,
    },
    themeColor: hex(kit.themeColor),
    vars: wdVars,
    logo: typeof kit.logo === 'string' ? kit.logo : kit.logo?.file || null,
    logoTone: kit.logoTone || kit.logo?.tone || null,
    logoSource: kit.logoSource || kit.logo?.source || null,
    style: style ? { accent: style.accent, accent2: style.accent2, ink: style.ink, sans: style.sans, display: style.display, contrast: style.contrast } : null,
  };
}
