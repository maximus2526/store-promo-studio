// Product presentation: a cinematic product hero built from the real product
// page (gallery images, title, price, specs), then the live product page in a
// browser with the actual add-to-cart flow and side cart.
import { T, CONFIG, LAYOUT, WIDTH, HEIGHT, PRESETS } from '../timeline.js';
import { el, css, show, prog, ease, lerp, spring, $, $$ } from './lib.js';
import { lockupLogo } from '../brand/logo.js';

const CURSOR =
  '<svg viewBox="0 0 28 28"><path d="M5 3l17 9.5-7.4 1.8 4.6 8.2-3.3 1.8-4.6-8.2L6 21z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
const host = (u) => String(u || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
const stars = (rating) => {
  const m = /([\d.]+)/.exec(String(rating || ''));
  const n = m ? Math.max(0, Math.min(5, Math.round(+m[1]))) : 5;
  return '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n);
};

export function build(stage, site) {
  const compact = LAYOUT.compact;
  const info = site.product || {};
  const title = CONFIG.product?.title || info.title || site.cards?.[site.target]?.name || site.label || 'Product';
  const cleanPrice = (v) => String(v || '').replace(/\s*(?:Діапазон цін|Price range)\s*:.*$/i, '').trim();
  const price = cleanPrice(CONFIG.product?.price || info.price);
  const regular = cleanPrice(CONFIG.product?.regular || info.regular);
  const short = CONFIG.product?.short || info.short || '';
  const bullets = (CONFIG.product?.bullets || info.bullets || []).filter(Boolean).slice(0, 6);
  const attrs = (info.attributes || []).slice(0, 4);
  const chips = [
    ...attrs.map((a) => ({ name: a.name, value: a.value })),
    ...bullets.map((b) => ({ name: '', value: b })),
  ].slice(0, 4);
  const images = (info.images || []).map((n) => `${site.base}${n}`);
  const heroImg = images[0] || (info.pageHeight ? `${site.base}product-page.png` : `${site.base}page.png`);
  const gallery = images.slice(0, 5);
  const catalogUrl = info.url || site.url;
  const brand = CONFIG.brand?.name || '';

  const compactPose = {
    media: { x: 60, y: 100, w: 960, h: 900 },
    gallery: { x: 100, y: 1010, w: 880, h: 108 },
    copy: { x: 80, y: 1150, w: 920 },
  };
  const widePose = {
    media: { x: 110, y: 140, w: 780, h: 780 },
    gallery: { x: 130, y: 940, w: 740, h: 108 },
    copy: { x: 960, y: 180, w: 840 },
  };
  // feed posts: a square puts photo and copy side by side, 4:5 stacks a
  // shorter photo over the copy
  const H = LAYOUT.height;
  const feedPose = H <= 1100
    ? {
        media: { x: 30, y: 130, w: 520, h: 640 },
        gallery: { x: 40, y: 800, w: 500, h: 92 },
        copy: { x: 580, y: 250, w: 460 },
      }
    : {
        media: { x: 90, y: 70, w: 900, h: 640 },
        gallery: { x: 100, y: 726, w: 880, h: 96 },
        copy: { x: 80, y: 852, w: 920 },
      };
  const pos = LAYOUT.feed ? feedPose : compact ? compactPose : widePose;

  const root = el('div', 'scene sp', null, stage);
  el('div', 'sp-bg', '<i class="shot"></i><i class="l1"></i><i class="l2"></i><i class="grid"></i>', root).querySelector('.shot').style.backgroundImage = `url(${heroImg})`;

  // ── hero ────────────────────────────────────────────────────
  const hero = el('div', 'sp-hero', null, root);
  const media = el('div', 'sp-media', '<div class="sp-glow"></div><div class="sp-img"></div><div class="sp-floor"></div>', hero);
  css(media, { left: `${pos.media.x}px`, top: `${pos.media.y}px`, width: `${pos.media.w}px`, height: `${pos.media.h}px` });
  css($(media, '.sp-img'), { backgroundImage: `url(${heroImg})` });

  const gal = el('div', 'sp-gallery', null, hero);
  css(gal, { left: `${pos.gallery.x}px`, top: `${pos.gallery.y}px`, width: `${pos.gallery.w}px`, height: `${pos.gallery.h}px` });
  const thumbs = gallery.slice(1).map((src, i) => {
    const t = el('div', 'sp-thumb', null, gal);
    css(t, { backgroundImage: `url(${src})` });
    return t;
  });

  const copy = el(
    'div',
    'sp-copy',
    `<div class="sp-kicker">${esc(brand.toUpperCase())} · ${esc(site.label || '')}</div>
     <h1 class="sp-title"><span>${esc(title)}</span></h1>
     <div class="sp-meta">
       <div class="sp-price">${price ? `<b>${esc(price)}</b>${regular ? `<s>${esc(regular)}</s>` : ''}` : '<b>New</b>'}</div>
       <div class="sp-rating">${stars(info.rating)}<span>${esc(info.reviews || info.rating || '')}</span></div>
     </div>
     ${short ? `<div class="sp-desc">${esc(short.slice(0, 220))}</div>` : ''}
     <div class="sp-chips">${chips.map((c) => `<div class="sp-chip"><small>${esc(c.name || 'FEATURE')}</small><b>${esc(c.value)}</b></div>`).join('')}</div>`,
    hero,
  );
  css(copy, { left: `${pos.copy.x}px`, top: `${pos.copy.y}px`, width: `${pos.copy.w}px` });
  const titleBox = $(copy, '.sp-title');
  const titleEl = $(copy, '.sp-title span');
  const priceEl = $(copy, '.sp-price');
  const ratingEl = $(copy, '.sp-rating');
  const descEl = $(copy, '.sp-desc');
  const chipsEl = $(copy, '.sp-chips');
  const chipEls = $$(copy, '.sp-chip');

  // Long titles must not push the price and specs out of frame: shrink past
  // ~60 characters and hard-clamp to three lines with an ellipsis.
  const titleLength = [...String(title)].length;
  const titleScale = titleLength > 90 ? 0.78 : titleLength > 60 ? 0.88 : 1;
  const titleSize = Math.round((LAYOUT.feed && LAYOUT.height <= 1100 ? 44 : compact ? 56 : 64) * titleScale);
  css(titleBox, { fontSize: `${titleSize}px`, maxHeight: '3.15em' });
  css(titleEl, {
    display: '-webkit-box',
    WebkitBoxOrient: 'vertical',
    WebkitLineClamp: '3',
    lineClamp: '3',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    overflowWrap: 'break-word',
  });

  // Many attributes wrap as a 2×2 grid instead of overflowing the copy column.
  if (chipsEl) css(chipsEl, { maxWidth: '100%', minWidth: '0' });
  if (chipEls.length >= 4) {
    const half = 'calc(50% - 8px)';
    chipEls.forEach((c) => {
      css(c, { flex: `1 1 ${half}`, maxWidth: half, minWidth: '0', boxSizing: 'border-box' });
      const value = $(c, 'b');
      if (value) {
        css(value, {
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: '2',
          lineClamp: '2',
          overflow: 'hidden',
          overflowWrap: 'anywhere',
        });
      }
    });
  }

  // ── product page in a browser ───────────────────────────────
  const pageSec = el('div', 'sp-pagesec', null, root);
  const frame = el(
    'div',
    'sp-frame',
    `<div class="sp-bar"><i></i><i></i><i></i><div class="sp-url"><span>🔒</span><em>${esc(host(catalogUrl))}</em></div></div>
     <div class="sp-vp"><div class="sp-pageimg"></div><div class="sp-cart"></div></div>`,
    pageSec,
  );
  const B = LAYOUT.browser.scale;
  css(frame, { left: `${LAYOUT.browser.cx - 740}px`, top: `${LAYOUT.browser.cy - 440}px` });
  const vp = $(frame, '.sp-vp');
  const pageImg = $(frame, '.sp-pageimg');
  const pageBg = info.pageHeight ? 'product-page.png' : 'page.png';
  const pageH = Math.max(900, info.pageHeight || site.height || 2600);
  css(pageImg, { height: `${pageH}px`, backgroundImage: `url(${site.base}${pageBg})` });
  const cartEl = $(frame, '.sp-cart');
  let cart = info.cart;
  if (cart) {
    css(cartEl, { left: `${cart.x}px`, top: `${cart.y}px`, width: `${cart.w}px`, height: `${cart.h}px`, backgroundImage: `url(${site.base}product-cart.png)` });
  }
  const cursor = el('div', 'sp-cursor', CURSOR, vp);

  const add = info.add;
  const scrollY = info.scrollY || 0;
  const addPoint = add ? [add.x + add.w / 2, add.y + add.h / 2 - scrollY] : [740, 420];

  const lockup = el(
    'div',
    's3-lockup sp-lockup',
    `<div class="lk">${lockupLogo(PRESETS.style)}<b>${esc(CONFIG.lockup?.title)}</b><span>${esc(CONFIG.lockup?.tagline)}</span></div>`,
    root,
  );

  return {
    update(t) {
      const p = T.p;
      const on = t > p.start && t < p.end;
      show(root, on);
      if (!on) return;

      const out = ease.inOutCubic(prog(t, ...p.heroOut));
      const pageK = ease.inOutCubic(prog(t, ...p.pageIn));
      // keep a dim product still behind the end card instead of a black frame
      css(hero, { opacity: String(Math.max(0.22, 1 - out) * (1 - pageK * 0.1)) });
      css(pageSec, { opacity: String(pageK * (1 - ease.inOutCubic(prog(t, p.out[0], p.out[0] + 0.3)))) });

      // media: springy entrance with a slow orbit and a beat pulse
      const mIn = spring(t - p.image, 8, 14);
      const orbit = ease.inOutSine(prog(t, p.start, p.end));
      const beat = Math.exp(-Math.max(0, t - p.drop) * 3) * 0.03;
      css(media, {
        opacity: String(prog(t, p.image, p.image + 0.15)),
        transform: `perspective(1400px) translateY(${(1 - Math.max(0, mIn)) * 90}px) rotateY(${lerp(-18, 8, orbit)}deg) rotateX(${lerp(8, -3, orbit)}deg) scale(${0.9 + 0.1 * Math.max(0, mIn) + beat})`,
      });
      css($(media, '.sp-img'), { transform: `scale(${1.04 + 0.03 * orbit})` });
      css($(media, '.sp-glow'), { opacity: String(0.6 + 0.4 * Math.sin(t * 2.2)) });

      // copy
      css(copy, { opacity: String(prog(t, p.title, p.title + 0.2) * (1 - out)) });
      css(titleEl, { transform: `translateY(${(1 - ease.outQuart(prog(t, p.title, p.title + 0.55))) * 110}%)` });
      css(priceEl, { opacity: String(prog(t, p.price, p.price + 0.2)), transform: `scale(${lerp(0.8, 1, ease.outBack(prog(t, p.price, p.price + 0.45)))})` });
      css(ratingEl, { opacity: String(prog(t, p.rating, p.rating + 0.3)) });
      if (descEl) css(descEl, { opacity: String(0.85 * prog(t, p.price + 0.1, p.price + 0.4)) });
      chipEls.forEach((c, i) => {
        const at = p.specs[i] ?? p.specs[p.specs.length - 1];
        const sp = spring(t - at, 8, 13);
        css(c, { opacity: String(prog(t, at, at + 0.1)), transform: `translateY(${(1 - Math.max(0, sp)) * 26}px) scale(${Math.max(0, sp)})` });
      });
      thumbs.forEach((th, i) => {
        const at = p.gallery + i * 0.08;
        css(th, { opacity: String(prog(t, at, at + 0.25)), transform: `translateY(${(1 - ease.outBack(prog(t, at, at + 0.4))) * 30}px)` });
      });

      // page: browser pushes in, page scrolls, cursor adds to cart
      const rest = compact ? LAYOUT.restScale : 0.84;
      const sc = (lerp(0.6, rest, pageK) + 0.02 * orbit) * B;
      css(frame, { transform: `translateY(${lerp(40, 0, pageK)}px) rotateX(${lerp(8, 4, pageK)}deg) scale(${sc})` });
      const sy = scrollY * ease.inOutCubic(prog(t, ...p.scroll));
      css(pageImg, { transform: `translateY(${-sy}px)` });
      const clickIn = prog(t, p.scroll[1], p.addClick);
      const [cx, cy] = [lerp(1100, addPoint[0], clickIn), lerp(760, addPoint[1], clickIn)];
      const pressed = t > p.addClick - 0.05 && t < p.addClick + 0.1;
      css(cursor, {
        opacity: String(prog(t, p.scroll[1], p.scroll[1] + 0.3) * (1 - prog(t, p.cartOut[1], p.cartOut[1] + 0.2))),
        transform: `translate(${cx}px,${cy}px) scale(${pressed ? 0.84 : 1})`,
      });
      if (cart) {
        const ci = ease.outQuart(prog(t, ...p.cart));
        const co = ease.inOutCubic(prog(t, ...p.cartOut));
        css(cartEl, { opacity: String(ci > 0 && co < 1 ? 1 : 0), transform: `translateX(${(1 - ci + co) * 100}%)` });
      }

      const lk = ease.outQuart(prog(t, ...p.lockup));
      css(lockup, { opacity: String(ease.inOutSine(prog(t, p.lockup[0], p.lockup[0] + 0.3))), transform: `translateY(${(1 - lk) * 40}px)` });
    },
  };
}
