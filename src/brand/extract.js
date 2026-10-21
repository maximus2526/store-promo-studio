// Brand kit from a live site: logo, theme colour, Woodmart
// CSS custom properties, computed colours and font families.
//
// extractBrandKit() runs INSIDE the page (page.evaluate(extractBrandKit) or
// via BRAND_EXTRACT_SRC), so it must stay self-contained: no closures, no
// imports. saveLogo() runs in Node and downloads the best logo candidate.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { brandStyle, brandSummary, mapFont } from './style.js';

export { brandStyle, brandSummary, mapFont };

// ── in-page extraction ───────────────────────────────────────────────────
export function extractBrandKit() {
  const out = { url: location.href, themeColor: '', vars: {}, colors: {}, fonts: {}, logo: null, icons: [], ogImage: '' };
  const visible = (el) => {
    if (!el) return false;
    const b = el.getBoundingClientRect();
    if (b.width <= 0 || b.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0;
  };
  // any CSS colour → '#rrggbb' (null when transparent / invalid)
  const cv = document.createElement('canvas').getContext('2d');
  const norm = (val) => {
    const s = String(val || '').trim();
    if (!s || s === 'transparent' || /^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/.test(s) || /\/\s*0(?:\.0+)?\s*\)$/.test(s)) return null;
    if (!cv) return s;
    cv.fillStyle = '#010203';
    cv.fillStyle = s;
    const got = cv.fillStyle;
    if (got === '#010203' && !/^#010203$/i.test(s)) return null; // unparsable
    const m = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(got);
    if (m) return +m[4] < 0.5 ? null : '#' + [m[1], m[2], m[3]].map((x) => (+x).toString(16).padStart(2, '0')).join('');
    return got;
  };
  const first = (sels, ok = visible) => {
    for (const s of sels) {
      for (const el of document.querySelectorAll(s)) if (ok(el)) return el;
    }
    return null;
  };
  const bgOf = (el) => {
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const c = norm(getComputedStyle(e).backgroundColor);
      if (c) return c;
    }
    return null;
  };
  const family = (el) => (el ? getComputedStyle(el).fontFamily : '');
  const lumHex = (hex) => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return null;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  // meta
  out.themeColor = norm(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')) || '';
  out.ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
  out.icons = [...document.querySelectorAll('link[rel*="icon"]')]
    .map((l) => ({ href: l.href, rel: l.rel, sizes: l.getAttribute('sizes') || '', type: l.type || '' }))
    .filter((i) => i.href)
    .slice(0, 8);

  // CSS custom properties: known Woodmart names + whatever :root/body rules declare
  const KNOWN = ['--wd-primary-color', '--wd-alternative-color', '--wd-link-color', '--wd-link-color-hover', '--wd-title-font', '--wd-title-font-weight', '--wd-title-color', '--wd-text-font', '--wd-text-color', '--wd-entities-title-font', '--wd-entities-title-color', '--wd-header-el-font', '--wd-widget-title-font', '--wd-brd-radius', '--wd-form-brd-radius', '--btn-default-bgcolor', '--btn-default-color', '--btn-default-bgcolor-hover', '--btn-accented-bgcolor', '--btn-accented-color', '--btn-accented-bgcolor-hover', '--btn-shop-bgcolor', '--btn-shop-color', '--btn-default-font-family', '--btn-accented-font-family', '--btn-brd-radius', '--wd-main-bgcolor', '--wd-bg-color'];
  const names = new Set(KNOWN);
  const scan = (rules, depth = 0) => {
    if (!rules || depth > 3 || names.size > 160) return;
    for (const r of rules) {
      if (r.cssRules && !r.selectorText) scan(r.cssRules, depth + 1); // @media / @layer / @supports
      if (!r.style || !/(^|,)\s*(:root|html|body)\b/.test(r.selectorText || '')) continue;
      for (let i = 0; i < r.style.length; i++) {
        const p = r.style[i];
        if (/^--(wd|btn|e-global|theme|primary|secondary|accent|brand)/i.test(p)) names.add(p);
      }
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      scan(sheet.cssRules);
    } catch {} // cross-origin sheet
  }
  const rootCs = getComputedStyle(document.documentElement);
  const bodyCs = getComputedStyle(document.body);
  for (const n of names) {
    const val = (bodyCs.getPropertyValue(n) || rootCs.getPropertyValue(n) || '').trim();
    if (val && val.length < 200) out.vars[n] = val;
  }
  for (const [k, val] of Object.entries(out.vars)) {
    if (/color|bgcolor/i.test(k)) {
      const c = norm(val);
      if (c) out.vars[k] = c;
    }
  }

  // computed colours
  const btn = first(['.btn.btn-color-primary', '.wd-button-wrapper .btn-color-primary', '.btn-style-default.btn-color-primary', '.single_add_to_cart_button', '.button.alt', '.wd-button-primary', '.add_to_cart_button', '.btn-color-alt', '.woocommerce .button', '.button', 'button[type="submit"]'], (e) => visible(e) && !!norm(getComputedStyle(e).backgroundColor));
  if (btn) {
    const cs = getComputedStyle(btn);
    out.colors.button = norm(cs.backgroundColor);
    out.colors.buttonText = norm(cs.color);
    out.fonts.button = cs.fontFamily;
    out.buttonRadius = cs.borderRadius;
  }
  const header = first(['.whb-main-header .whb-general-header', '.whb-general-header', '.whb-main-header', '.whb-header', 'header']);
  if (header) {
    out.colors.header = bgOf(header);
    const hl = header.querySelector('.wd-nav > li > a, nav a, a');
    out.colors.headerText = norm(getComputedStyle(hl || header).color);
  }
  const link = first(['.entry-content p a', '.site-content p a', 'main p a', '.wd-entities-title a', '.site-content a:not(.btn):not(.button)', 'main a:not(.btn):not(.button)']);
  out.colors.link = norm(out.vars['--wd-link-color']) || (link ? norm(getComputedStyle(link).color) : null);
  out.colors.bodyBg = norm(bodyCs.backgroundColor) || norm(rootCs.backgroundColor) || '#ffffff';
  out.colors.bodyText = norm(bodyCs.color);
  const h = first(['h1', 'h2', '.wd-entities-title', '.title']);
  out.colors.heading = h ? norm(getComputedStyle(h).color) : null;
  out.colors.primary = norm(out.vars['--wd-primary-color']) || null;
  out.colors.secondary = norm(out.vars['--wd-alternative-color']) || null;

  // fonts
  out.fonts.body = bodyCs.fontFamily;
  out.fonts.h1 = family(first(['h1']));
  out.fonts.h2 = family(first(['h2', '.title', '.wd-entities-title']));
  out.fonts.heading = out.fonts.h1 || out.fonts.h2 || '';
  out.fonts.nav = family(first(['.wd-nav-main > li > a', '.whb-header .wd-nav > li > a', 'header nav a']));

  // logo: Woodmart main logo first (not the sticky clone), then generic
  const logoEl = first([
    '.whb-main-header .wd-logo.wd-main-logo img', '.wd-logo.wd-main-logo img', '.wd-logo.wd-main-logo svg',
    '.wd-logo img', '.wd-logo svg', '.site-logo img', '.site-logo svg', '.custom-logo',
    'header .logo img', 'header .logo svg', 'header [class*="logo"] img', 'header [class*="logo"] svg',
  ]);
  const headerBg = header ? bgOf(header) : out.colors.bodyBg;
  if (logoEl && logoEl.tagName.toLowerCase() === 'svg') {
    const b = logoEl.getBoundingClientRect();
    // class-based fills/currentColor live in page CSS: bake the computed paint into a clone
    const clone = logoEl.cloneNode(true);
    const src = [logoEl, ...logoEl.querySelectorAll('*')];
    const dst = [clone, ...clone.querySelectorAll('*')];
    src.forEach((el, i) => {
      const cs = getComputedStyle(el);
      for (const prop of ['fill', 'stroke', 'stop-color', 'opacity', 'fill-opacity', 'stroke-width']) {
        const v = cs.getPropertyValue(prop);
        if (v && !/url\(/.test(v)) dst[i].setAttribute(prop, v.trim());
      }
    });
    const markup = clone.outerHTML;
    const fills = [...logoEl.querySelectorAll('path, rect, circle, polygon, text, g')].slice(0, 30).map((e) => norm(getComputedStyle(e).fill)).filter(Boolean);
    const ls = fills.map(lumHex).filter((x) => x != null);
    out.logo = {
      kind: 'svg',
      svg: markup.length < 300000 ? markup : '',
      width: Math.round(b.width),
      height: Math.round(b.height),
      viewBox: logoEl.getAttribute('viewBox') || '',
      alt: logoEl.getAttribute('aria-label') || '',
      tone: ls.length ? (ls.reduce((a, x) => a + x, 0) / ls.length < 0.35 ? 'dark' : 'light') : null,
      colors: [...new Set(fills)].slice(0, 6),
    };
  } else if (logoEl) {
    const b = logoEl.getBoundingClientRect();
    out.logo = {
      kind: 'img',
      src: logoEl.currentSrc || logoEl.src || logoEl.getAttribute('data-src') || '',
      srcAttr: logoEl.getAttribute('src') || '',
      dataSrc: logoEl.getAttribute('data-src') || logoEl.getAttribute('data-lazy-src') || '',
      srcset: logoEl.getAttribute('srcset') || logoEl.getAttribute('data-srcset') || '',
      width: Math.round(b.width),
      height: Math.round(b.height),
      naturalWidth: logoEl.naturalWidth || 0,
      naturalHeight: logoEl.naturalHeight || 0,
      alt: logoEl.alt || '',
      tone: null,
    };
    // tone from pixels (same-origin images only; cross-origin taints the canvas)
    try {
      const c = document.createElement('canvas');
      const w = (c.width = 64);
      const hh = (c.height = Math.max(8, Math.round((64 * (logoEl.naturalHeight || 1)) / (logoEl.naturalWidth || 1))));
      const x = c.getContext('2d');
      x.drawImage(logoEl, 0, 0, w, hh);
      const d = x.getImageData(0, 0, w, hh).data;
      let sum = 0, n = 0, opaque = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        opaque++;
        const [r, g, bb] = [d[i], d[i + 1], d[i + 2]].map((v) => v / 255);
        sum += 0.2126 * r + 0.7152 * g + 0.0722 * bb;
        n++;
      }
      if (n) out.logo.tone = sum / n < 0.45 ? 'dark' : 'light';
      out.logo.transparent = opaque < (d.length / 4) * 0.9;
    } catch {}
  }
  if (out.logo && !out.logo.tone) {
    // a logo is drawn to read on its header: light header → dark logo
    const l = lumHex(headerBg);
    out.logo.tone = l == null ? null : l > 0.45 ? 'dark' : 'light';
  }
  out.headerBg = headerBg;
  return out;
}

// Source string for callers that prefer page.evaluate(`(${src})()`).
export const BRAND_EXTRACT_SRC = extractBrandKit.toString();

// ── Node side: logo download ─────────────────────────────────────────────
const MIN_SIDE = 40;

// width/height from a raster header (PNG, GIF, JPEG, WebP); null if unknown
export function imageSize(buf) {
  try {
    if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'GIF') return { w: buf.readUInt16LE(6), h: buf.readUInt16LE(8) };
    if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const kind = buf.toString('ascii', 12, 16);
      if (kind === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
      if (kind === 'VP8L') {
        const b = buf.readUInt32LE(21);
        return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) };
      }
      if (kind === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    }
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      for (let i = 2; i < buf.length - 9; ) {
        if (buf[i] !== 0xff) { i++; continue; }
        const m = buf[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
  } catch {}
  return null;
}

// Inline/remote SVG → safe standalone file: no scripts, handlers, foreign
// objects or external references; xmlns added for <img>/mask use.
export function sanitizeSvg(text) {
  let s = String(text || '');
  const start = s.search(/<svg[\s>]/i);
  if (start < 0) return null;
  s = s.slice(start);
  const end = s.lastIndexOf('</svg>');
  if (end < 0) return null;
  s = s.slice(0, end + 6)
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, '')
    // SMIL animates on wall-clock time (breaks frame determinism) and can rewrite href
    .replace(/<(animate\w*|set)\b[\s\S]*?(<\/\1\s*>|\/>)/gi, '')
    .replace(/<(animate\w*|set)\b[^>]*>/gi, '')
    .replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/gi, '')
    .replace(/\banimation(-[\w-]+)?\s*:[^;"'}]*;?/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("(?!#|data:image\/(?:png|jpe?g|webp|gif);)[^"]*"|'(?!#|data:image\/(?:png|jpe?g|webp|gif);)[^']*'|(?![\s"'])[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/url\(\s*["']?(?!#|data:)[^)]*\)/gi, 'none');
  if (!/^<svg[^>]*\sxmlns=/i.test(s)) s = s.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return s;
}

// average luminance of the colours an SVG paints with (default fill = black)
function svgTone(svg) {
  const cols = [...svg.matchAll(/(?:fill|stroke|stop-color|color)\s*[:=]\s*["']?\s*(#[0-9a-f]{3,6}\b|rgb\([^)]*\)|white|black)/gi)].map((m) => m[1].toLowerCase());
  const rgb = cols
    .map((c) => (c === 'white' ? [255, 255, 255] : c === 'black' ? [0, 0, 0] : c.startsWith('#') ? (c.length === 4 ? [...c.slice(1)].map((x) => parseInt(x + x, 16)) : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))) : (c.match(/\d+/g) || []).slice(0, 3).map(Number)))
    .filter((a) => a.length === 3);
  if (!rgb.length) return 'dark';
  const l = rgb.reduce((acc, [r, g, b]) => acc + (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0) / rgb.length;
  return l < 0.45 ? 'dark' : 'light';
}

const absolute = (u, base) => {
  try {
    const url = new URL(u, base);
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};
const parseSrcset = (srcset, base) =>
  String(srcset || '')
    .split(/,\s+(?=\S)/)
    .map((part) => {
      const [u, d] = part.trim().split(/\s+/);
      const n = parseFloat(d) || 1;
      return { url: absolute(u, base), score: /w$/.test(d || '') ? n : n * 1000 };
    })
    .filter((x) => x.url)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.url);

/**
 * Download the best logo candidate to `outDir/logo.<ext>`.
 * `client`: Playwright Page, BrowserContext or APIRequestContext (anything
 * with `.request.get` or `.get`). Prefers inline/remote SVG, then the largest
 * srcset entry, then src, then icons (apple-touch first) and og:image.
 * Skips tiny/tracking images. Returns { file, ext, source, width, height,
 * bytes, tone } or null.
 */
export async function saveLogo(client, kit, outDir) {
  if (!kit) return null;
  const base = kit.url || undefined;
  const get = client?.request?.get ? (u) => client.request.get(u, { timeout: 15000 }) : client?.get ? (u) => client.get(u, { timeout: 15000 }) : null;
  const lg = kit.logo || {};

  if (lg.kind === 'svg' && lg.svg) {
    const svg = sanitizeSvg(lg.svg);
    if (svg && svg.length > 120) {
      await writeFile(path.join(outDir, 'logo.svg'), svg);
      return { file: 'logo.svg', ext: 'svg', source: 'inline-svg', width: lg.width || null, height: lg.height || null, bytes: svg.length, tone: lg.tone || svgTone(svg) };
    }
  }

  const cands = [];
  const push = (url, source) => {
    const a = absolute(url, base);
    if (a && !a.startsWith('data:') && !cands.some((c) => c.url === a)) cands.push({ url: a, source });
  };
  if (lg.kind === 'img') {
    for (const u of [lg.src, lg.dataSrc, lg.srcAttr]) if (/\.svg(\?|#|$)/i.test(u || '')) push(u, 'logo-svg');
    for (const u of parseSrcset(lg.srcset, base)) push(u, 'logo-srcset');
    for (const u of [lg.src, lg.dataSrc, lg.srcAttr]) if (u) push(u, 'logo');
  }
  const icons = (kit.icons || []).slice().sort((a, b) => {
    const s = (i) => (/apple-touch/i.test(i.rel) ? 10000 : 0) + (/svg/i.test(i.type) || /\.svg(\?|$)/i.test(i.href) ? 5000 : 0) + (parseInt(i.sizes, 10) || 0);
    return s(b) - s(a);
  });
  for (const i of icons) push(i.href, 'icon');
  if (kit.ogImage) push(kit.ogImage, 'og-image');
  if (!get) return null;

  for (const c of cands) {
    try {
      const res = await get(c.url);
      if (!res.ok()) continue;
      const type = (res.headers()['content-type'] || '').toLowerCase();
      const body = await res.body();
      if (body.length < 200) continue; // tracking pixel / empty
      if (c.source === 'og-image' && body.length > 600000) continue; // a hero photo, not a logo
      const isSvg = /svg/.test(type) || /\.svg(\?|#|$)/i.test(c.url);
      if (isSvg) {
        const svg = sanitizeSvg(body.toString('utf8'));
        if (!svg) continue;
        await writeFile(path.join(outDir, 'logo.svg'), svg);
        return { file: 'logo.svg', ext: 'svg', source: c.source, url: c.url, width: lg.width || null, height: lg.height || null, bytes: svg.length, tone: (c.source.startsWith('logo') && lg.tone) || svgTone(svg) };
      }
      if (/x-icon|vnd\.microsoft\.icon/.test(type) || /\.ico(\?|$)/i.test(c.url)) continue;
      const ext = /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : /jpe?g/.test(type) ? 'jpg' : /\.(png|webp|jpe?g)(\?|$)/i.exec(c.url)?.[1]?.toLowerCase().replace('jpeg', 'jpg');
      if (!ext) continue;
      const size = imageSize(body);
      if (size && (Math.max(size.w, size.h) < MIN_SIDE || size.w * size.h < MIN_SIDE * 24)) continue;
      const file = `logo.${ext}`;
      await writeFile(path.join(outDir, file), body);
      return { file, ext, source: c.source, url: c.url, width: size?.w || null, height: size?.h || null, bytes: body.length, tone: (c.source.startsWith('logo') && lg.tone) || null };
    } catch {}
  }
  return null;
}
