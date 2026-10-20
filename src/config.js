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
// Shorts and Stories; `landscape` is the original 16:9 master.
export const FORMATS = {
  landscape: { name: 'landscape', width: 1920, height: 1080, ratio: '16:9' },
  reels: { name: 'reels', width: 1080, height: 1920, ratio: '9:16' },
};

export function resolveFormat(value) {
  if (value == null) return { ...FORMATS.landscape };
  if (typeof value === 'string') {
    const f = FORMATS[value];
    if (!f) throw new Error(`config: unknown format "${value}" (use: ${Object.keys(FORMATS).join(' | ')})`);
    return { ...f };
  }
  if (typeof value === 'object' && value.width > 0 && value.height > 0) {
    const width = Math.round(value.width);
    const height = Math.round(value.height);
    const base = height > width ? FORMATS.reels : FORMATS.landscape;
    return { ...base, name: value.name || base.name, width, height };
  }
  throw new Error('config: "format" must be "landscape", "reels" or { width, height }');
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
  render: { blur: 4, crf: 18, frameFormat: 'jpeg', jpegQuality: 95 },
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

export function slug(input) {
  let host = String(input ?? '').trim();
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(host) ? host : `https://${host}`);
    host = u.hostname;
  } catch {
    host = host.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split('/')[0];
  }
  host = host.replace(/^www\./i, '').replace(/(^|\.)s\d+-/i, '$1');
  const words = host
    .toLowerCase()
    .replace(PUBLIC_SUFFIX, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return words.slice(0, 60).replace(/-$/g, '') || 'promo';
}

export function resolveConfig(raw) {
  const mode = raw?.mode === 'product' ? 'product' : raw?.mode === 'media' ? 'media' : 'store';
  const prompt = raw?.prompt || (mode === 'media' ? raw?.media?.title : null);
  if (!prompt) throw new Error('config: "prompt" is required');
  if (mode !== 'media' && (!raw.sites?.length || !raw.sites[0].url)) throw new Error('config: "sites" needs at least one { "url": … }');
  const cfg = merge(DEFAULTS, raw);
  cfg.prompt = prompt;
  cfg.name = slug(raw.name || raw.media?.title || raw.sites?.[0]?.url);
  cfg.mode = mode;
  cfg.format = resolveFormat(raw.format);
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
