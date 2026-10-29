import { resolvePresets } from './presets/index.js';
import { applyTemplate } from './templates/index.js';

// Project configs: defaults + derivation, so a project can be as small as
// { "prompt": "…", "sites": [{ "url": "https://…" }] }.

const isUk = (s) => /[а-яіїєґ]/i.test(s);

const COPY = {
  uk: {
    reply: 'Зніму дизайн сайту й зберу магазин на {brand} через MCP.',
    todos: ['Зняти дизайн сайту', 'Хедер і мега-меню', 'Головна сторінка', 'Товари та Quick View'],
  },
  en: {
    reply: "I'll capture the site's design and build the store on {brand} via MCP.",
    todos: ['Capture the site design', 'Header & mega menu', 'Home page', 'Products & Quick View'],
  },
};

// Output sizes. `reels` is the vertical 9:16 cut used by Reels, TikTok,
// Shorts and Stories; `landscape` is the original 16:9 master; `portrait`
// (4:5) and `square` (1:1) are feed posts.
export const FORMATS = {
  landscape: { name: 'landscape', width: 1920, height: 1080, ratio: '16:9' },
  reels: { name: 'reels', width: 1080, height: 1920, ratio: '9:16' },
  // feed cuts for Instagram / Facebook / LinkedIn posts and feed ads
  portrait: { name: 'portrait', width: 1080, height: 1350, ratio: '4:5' },
  square: { name: 'square', width: 1080, height: 1080, ratio: '1:1' },
};

export function resolveFormat(value) {
  if (value == null) return { ...FORMATS.landscape };
  if (typeof value === 'string') {
    const f = FORMATS[value];
    if (!f) throw new Error(`config: unknown format "${value}" (use: ${Object.keys(FORMATS).join(' | ')})`);
    return { ...f };
  }
  if (typeof value === 'object' && value.width > 0 && value.height > 0) {
    // scene layouts are tuned for the two preset canvases; other sizes would
    // put pins and plates off-screen, so refuse them instead of rendering badly
    const width = Math.round(value.width);
    const height = Math.round(value.height);
    const preset = Object.values(FORMATS).find((f) => f.width === width && f.height === height);
    if (!preset) {
      throw new Error(`config: format ${width}×${height} is not supported — use ${Object.values(FORMATS).map((f) => `${f.name} (${f.width}×${f.height})`).join(' or ')} and scale the finished video if you need another size`);
    }
    return { ...preset, name: value.name || preset.name };
  }
  throw new Error(`config: "format" must be ${Object.keys(FORMATS).map((f) => `"${f}"`).join(', ')} or { width, height }`);
}

// Safe areas for vertical video: the platform UI (username, caption, buttons)
// covers the top, the bottom and the right edge of a 9:16 reel. Other formats
// only keep a small margin.
export function safeZones(format) {
  const tall = format.height / format.width > 1.5;
  return tall ? { top: 250, bottom: 420, side: 64, right: 150 } : { top: 60, bottom: 80, side: 60, right: 60 };
}

const REELS_CTA = { uk: 'Посилання в профілі', en: 'Link in bio' };

// reels: true | { progress, hook, handle, cta, safe } → one normalised shape
// (or null when the project has no reels toolkit)
export function resolveReels(value, lang = 'en') {
  if (!value) return null;
  const v = value === true ? {} : value;
  if (typeof v !== 'object') throw new Error('config: "reels" must be true or an object');
  const progress = v.progress === undefined ? 'top' : v.progress;
  if (progress && !['top', 'bottom', 'segments'].includes(progress)) throw new Error(`config: reels.progress "${progress}" (use top | bottom | segments | false)`);
  const obj = (x, def) => (x ? { ...def, ...(typeof x === 'string' ? { text: x } : x) } : null);
  const hook = obj(v.hook, { until: 1.8 });
  const cta = obj(v.cta === true ? REELS_CTA[lang] || REELS_CTA.en : v.cta, { style: 'pill', for: 2.4 });
  if (cta && !['pill', 'arrow', 'bag'].includes(cta.style)) throw new Error(`config: reels.cta.style "${cta.style}" (use pill | arrow | bag)`);
  const handle = v.handle ? `@${String(v.handle).replace(/^@+/, '').trim()}` : null;
  // price sticker: "$49" or { text, old, at }
  const price = obj(v.price, {});
  if (price && !price.text) throw new Error('config: reels.price needs a text');
  return { progress: progress || null, hook, handle, cta, price, safe: !!v.safe };
}

export const SOCIAL_DEFAULTS = {
  enabled: true,
  caption: null,
  hashtags: '#Woodmart #WooCommerce #WordPress #WebDesign #Ecommerce',
  links: '',
  thumbnailAt: 1.5,
  platforms: {
    youtube: {
      enabled: true,
      title: null,
      description: null,
      tags: ['Woodmart', 'WooCommerce', 'WordPress', 'web design', 'ecommerce'],
      categoryId: '22',
      privacy: 'public',
      madeForKids: false,
    },
    instagram: { enabled: true, shareToFeed: true, videoUrl: null },
    facebook: { enabled: true, privacy: 'public' },
    tiktok: { enabled: true, privacy: 'SELF_ONLY', disableComment: false, disableDuet: false, disableStitch: false },
  },
};

export const DEFAULTS = {
  mode: 'store', // store | product | media
  format: 'landscape',
  brand: { name: 'Woodmart', watermark: 'WOODMART', tabSuffix: 'Woodmart' },
  terminal: {
    server: 'woodmart',
    spinner: 'Building…',
    calls: [
      { tool: 'mcp-adapter-discover-abilities', result: 'Found <b>90</b> abilities' },
      { tool: 'mcp-adapter-execute-ability', ability: 'woodmart/create-header', result: 'Header created · sticky · mega menu' },
      { tool: 'mcp-adapter-execute-ability', ability: 'woodmart/elementor-create-content', result: 'Home page created · 9 sections' },
    ],
  },
  features: ['AJAX Quick Shop', 'Mega Menu', 'AJAX Quick View', 'Wishlist & Compare'],
  marquee: ['DESIGN SYSTEM', 'HEADER BUILDER', 'AJAX QUICK SHOP', 'QUICK VIEW', 'MEGA MENU', 'PRODUCT HOVERS'],
  headline: { kicker: 'WooCommerce theme', lines: ['#1 Best Selling', 'WooCommerce Theme'], stars: true },
  pins: {
    designSystem: { title: 'Woodmart Design System', text: 'Header Builder, presets & layouts' },
    pageLoad: { value: '0.2s', title: 'Page Load', text: 'Optimized CSS & lazy assets' },
    mobile: { value: '100%', title: 'Mobile Optimized', text: 'Responsive on every breakpoint' },
  },
  pagespeed: { enabled: true, scores: [100, 100, 100, 100] },
  lockup: { title: 'MCP Woodmart', tagline: 'Your complete WooCommerce store — built by AI.' },
  product: {},
  media: { title: null, subtitle: null, cta: 'Shop now', url: null, audio: null, images: [], videos: [] },
  audio: { track: null },
  render: {}, // filled from the quality preset (presets/index.js); explicit values win
  social: SOCIAL_DEFAULTS,
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
  return out;
}

const PUBLIC_SUFFIX = /\.(co\.uk|com\.ua|co\.nz|co\.za|com\.au|com\.br|co\.jp|myshopify\.com|tastewp\.com|wordpress\.com|wixsite\.com|webflow\.io|com|net|org|io|shop|store|site|online|dev|app|ai|me|us|uk|de|fr|es|it|pl|ua|by|kz|ro|cz|nl|se|no|fi|dk|ca|au|nz|in|jp|br|mx|ch|at|be|pt|gr|tr|il|ae|za|edu|gov)$/i;

// Ukrainian (+ Russian letters) → Latin, so Cyrillic names give distinct,
// readable folder names instead of all collapsing to "promo".
const TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'h', ґ: 'g', д: 'd', е: 'e', є: 'ie', ж: 'zh', з: 'z', и: 'y', і: 'i', ї: 'i', й: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ь: '', ю: 'iu', я: 'ia', ы: 'y', э: 'e', ё: 'io', ъ: '', "'": '', '’': '', ʼ: '' };
export const translit = (s) => String(s).toLowerCase().replace(/[а-яіїєґёыэъ'’ʼ]/g, (c) => TRANSLIT[c] ?? '');

// punycode label → Unicode (tiny RFC 3492 decoder; no node:url so this file also runs in the browser)
function punyDecode(label) {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  let n = 128, i = 0, bias = 72;
  const input = label.slice(4);
  const d = input.lastIndexOf('-');
  const out = d > 0 ? [...input.slice(0, d)] : [];
  const digit = (c) => (c >= 48 && c < 58 ? c - 22 : c >= 65 && c < 91 ? c - 65 : c >= 97 && c < 123 ? c - 97 : base);
  for (let p = d > 0 ? d + 1 : 0; p < input.length; ) {
    const oldi = i;
    for (let w = 1, k = base; ; k += base) {
      const dg = digit(input.charCodeAt(p++));
      i += dg * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (dg < t) break;
      w *= base - t;
    }
    const len = out.length + 1;
    let delta = i - oldi;
    delta = oldi === 0 ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / len);
    let k = 0;
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    bias = Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
    n += Math.floor(i / len);
    i %= len;
    out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join('');
}
const unpuny = (host) => host.split('.').map((l) => (/^xn--/i.test(l) ? punyDecode(l.toLowerCase()) : l)).join('.');

export function slug(input) {
  let host = String(input ?? '').trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(host) ? host : `https://${host}`);
    host = u.hostname;
  } catch {
    host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split('/')[0];
  }
  host = unpuny(host).replace(/^www\./i, '').replace(/(^|\.)s\d+-/i, '$1');
  const words = translit(host.toLowerCase().replace(PUBLIC_SUFFIX, '').replace(/\.(укр|бел|срб|қаз)$/i, ''))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return words.slice(0, 60).replace(/-$/g, '') || 'promo';
}

export function resolveConfig(raw) {
  raw = applyTemplate(raw); // a template only fills keys the project leaves unset
  const mode = raw?.mode === 'product' ? 'product' : raw?.mode === 'media' ? 'media' : 'store';
  const prompt = raw?.prompt || (mode === 'media' ? raw?.media?.title : null);
  if (!prompt) throw new Error('config: "prompt" is required');
  if (mode !== 'media' && (!raw.sites?.length || !raw.sites[0].url)) throw new Error('config: "sites" needs at least one { "url": … }');
  const cfg = merge(DEFAULTS, raw);
  cfg.prompt = prompt;
  cfg.name = slug(raw.name || raw.media?.title || raw.sites?.[0]?.url);
  cfg.mode = mode;
  cfg.format = resolveFormat(raw.format);
  resolvePresets(raw); // validate preset / style / music / motion / quality names early
  cfg.social = merge(SOCIAL_DEFAULTS, raw.social || {});
  cfg.social.enabled = cfg.social.enabled !== false;
  if (mode === 'media') {
    cfg.sites ||= [];
    cfg.lockup = merge(cfg.lockup, {
      title: raw.lockup?.title || raw.media?.title || cfg.name,
      tagline: raw.lockup?.tagline || raw.media?.subtitle || cfg.lockup.tagline,
    });
  }
  const lang = raw.language || (isUk(prompt) ? 'uk' : 'en');
  const copy = COPY[lang] || COPY.en;
  cfg.language = lang;
  cfg.reels = resolveReels(raw.reels, lang);
  cfg.terminal = {
    ...cfg.terminal,
    cwd: raw.terminal?.cwd || `~/stores/${cfg.name}`,
    reply: raw.terminal?.reply || copy.reply.replace('{brand}', cfg.brand.name),
    todos: raw.terminal?.todos || copy.todos,
  };
  return cfg;
}

// "Make a promo … https://a.com and https://b.com" → { prompt, sites }
export function configFromPrompt(text, { name } = {}) {
  const urls = [...text.matchAll(/https?:\/\/[^\s,;)]+/g)].map((m) => m[0].replace(/[.:]+$/, ''));
  if (!urls.length) throw new Error('Put at least one site URL into the prompt');
  const prompt = text
    .replace(/https?:\/\/[^\s,;)]+/g, '')
    .replace(/\s+([,.:;!?])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/([\s,:;—-]+(і|й|та|ще|і ще|and|also|plus|or))+\s*$/i, '')
    .replace(/[\s,:;—-]+$/g, '')
    .trim();
  // the URL itself isn't shown in the terminal, so close a dangling "…design of" / "…дизайн з"
  const ending = /\b(of|from|like|at|on)$/i.test(prompt) ? ' this site' : /(^|\s)(з|із|зі|як|на)$/i.test(prompt) ? ' цього сайту' : '';
  return { name: name || slug(urls[0]), prompt: prompt ? prompt + ending : 'Build the full store from this design', sites: urls.map((url) => ({ url })) };
}
