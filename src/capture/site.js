// Headless capture of a live Woodmart site: full-page render, element
// geometry and real interaction states (hover, quick view, sticky header,
// dropdown menu, mobile). Scenes 2–3 are composed from these assets.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { extractBrandKit, saveLogo, brandSummary } from '../brand/extract.js';

const W = 1480;
const H = 828;

const CLEAN_CSS = `
  .wd-side-hidden:not(.wd-opened), .wd-close-side, .cookies-popup, .wd-cookies-popup,
  .scrollToTop, .wd-sticky-nav, #wpadminbar, .woocommerce-store-notice { display: none !important; }
  html { margin-top: 0 !important; scrollbar-width: none; }
  ::-webkit-scrollbar { display: none; }
`;

const rect = (el) => {
  if (!el) return null;
  const b = el.getBoundingClientRect();
  return { x: Math.round(b.x), y: Math.round(b.y + scrollY), w: Math.round(b.width), h: Math.round(b.height) };
};

async function settle(page, ms = 600) {
  // short, best-effort idle wait: chat widgets / analytics beacons never go idle
  await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

// Marketing popups (Woodmart Popup Builder, newsletter, promo) appear on timers
// and block clicks; close and remove them before every step.
async function dismissPopups(page) {
  await page
    .evaluate(() => {
      const builder = document.querySelector('.wd-popup-builder-wrap, .wd-promo-popup, .wd-age-verify');
      if (builder && window.jQuery?.magnificPopup) window.jQuery.magnificPopup.close();
      document.querySelectorAll('.wd-popup-builder-wrap, .wd-promo-popup, .wd-age-verify, .wd-popup-builder').forEach((e) => e.remove());
      if (!document.querySelector('.mfp-wrap')) {
        document.querySelectorAll('.mfp-bg').forEach((e) => e.remove());
        document.documentElement.style.removeProperty('overflow');
        document.documentElement.style.removeProperty('margin-right');
      }
    })
    .catch(() => {});
}

async function loadImages(page) {
  await page.evaluate(() => {
    document.querySelectorAll('img[data-src], img[data-lazy], img[data-srcset]').forEach((img) => {
      img.loading = 'eager';
      const src = img.getAttribute('data-src') || img.getAttribute('data-lazy');
      if (src) img.setAttribute('src', src);
      const srcset = img.getAttribute('data-srcset');
      if (srcset) img.setAttribute('srcset', srcset);
    });
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => {
    i.onload = i.onerror = r;
    setTimeout(r, 4000);
  }))));
}

// Chromium can't screenshot taller pages reliably (~16k px texture limit)
const MAX_SHOT = 16000;

// "load" + a short settle instead of a hard "networkidle" gate
async function openPage(page, url) {
  await page.goto(url, { waitUntil: 'load', timeout: 90000 });
  await settle(page, 1200);
}

// Analytics / ad pixels: blocked so a capture (which adds to cart) doesn't send
// page views or add_to_cart conversions into the store owner's stats.
const TRACKERS = /(^|\.)(google-analytics\.com|googletagmanager\.com|doubleclick\.net|googleadservices\.com|connect\.facebook\.net|hotjar\.com|clarity\.ms|analytics\.tiktok\.com|mc\.yandex\.ru|bat\.bing\.com|snap\.licdn\.com|static\.ads-twitter\.com)$/i;
export const isTracker = (url) => {
  try {
    const u = new URL(url);
    return TRACKERS.test(u.hostname) || (/(^|\.)facebook\.com$/i.test(u.hostname) && u.pathname.startsWith('/tr'));
  } catch {
    return false;
  }
};
async function blockTrackers(ctx) {
  await ctx.route('**/*', (route) => (isTracker(route.request().url()) ? route.abort() : route.continue()));
}

// Product gallery: one entry per image — drop thumbnails/zoom clones that only
// differ by a size suffix, a .webp twin or a query string; skip SVG icons.
export function dedupeGallery(urls, max = 6) {
  const key = (u) =>
    String(u)
      .split(/[?#]/)[0]
      .replace(/\.(jpe?g|png|gif)\.webp$/i, '.$1')
      .replace(/-\d+x\d+(?=\.\w+$)/, '')
      .replace(/-scaled(?=\.\w+$)/, '')
      .toLowerCase();
  const seen = new Set();
  const out = [];
  for (const u of urls) {
    if (!u || /\.svg(\?|$)/i.test(u) || u.startsWith('data:')) continue;
    const k = key(u);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(u);
  }
  return out.slice(0, max);
}

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) {
    await page.evaluate((yy) => scrollTo(0, yy), y);
    await page.waitForTimeout(120);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page, 900);
  await dismissPopups(page);
}

export async function captureSite({ url, outDir, target = 1, light = false, log = console.log, product = false, productUrl = null }) {
  await mkdir(outDir, { recursive: true });
  const browser = await chromium.launch({ args: ['--hide-scrollbars', '--force-color-profile=srgb', ...(process.env.PLAYWRIGHT_NO_SANDBOX ? ['--no-sandbox'] : [])] });
  const layout = { url, width: W, viewport: { w: W, h: H } };
  try {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await blockTrackers(ctx);
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    log(`  · loading ${url}`);
    await openPage(page, url);
    await page.addStyleTag({ content: CLEAN_CSS });
    await scrollThrough(page);

    // geometry first (document coordinates, nothing hovered)
    Object.assign(
      layout,
      await page.evaluate((rectSrc) => {
        const rect = new Function(`return ${rectSrc}`)();
        const top = document.querySelector('[data-elementor-type="wp-page"]') || document.querySelector('.entry-content');
        const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
        const visible = (el) => {
          if (!el) return false;
          const b = el.getBoundingClientRect();
          if (b.width <= 0 || b.height <= 0) return false;
          const cs = getComputedStyle(el);
          return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0;
        };
        const meta = (sel) => (document.querySelector(sel)?.getAttribute('content') || '').replace(/\s+/g, ' ').trim();
        const cleansed = (v) => {
          let s = (v || '').replace(/\s+/g, ' ').trim();
          const generic = '(?:Інтернет[\\s-]*магазин|Official store|Online store|Shop|Home|Головна)(?=\\s|$|[-–—|·:•])';
          const prefix = new RegExp(`^${generic}\\s*[-–—|·:•]?\\s*`, 'i');
          const suffix = new RegExp(`\\s*[-–—|·:•]?\\s*${generic}$`, 'i');
          for (let changed = true; changed && s; ) {
            changed = false;
            const p = s.replace(prefix, '').trim();
            if (p !== s) { s = p; changed = true; }
            const q = s.replace(suffix, '').trim();
            if (q !== s) { s = q; changed = true; }
          }
          return s;
        };
        const logoImg = document.querySelector('.wd-logo img');
        const navSels = [
          '.whb-header .wd-nav-main > li > a',
          '.whb-header .wd-header-main-nav > ul > li > a',
          '.whb-header .wd-header-nav .wd-nav > li > a',
          '.whb-header nav > ul > li > a',
          'header nav > ul > li > a',
        ];
        const nav = [...new Set(
          navSels.flatMap((s) => [...document.querySelectorAll(s)])
            .filter(visible)
            .map(text)
            .filter(Boolean),
        )].slice(0, 8);
        const themeSels = ['.single_add_to_cart_button', '.button', '.wd-button-primary'];
        let themeColor = meta('meta[name="theme-color"]');
        if (!themeColor) {
          for (const s of themeSels) {
            const el = [...document.querySelectorAll(s)].find(visible);
            if (el) { themeColor = getComputedStyle(el).backgroundColor; break; }
          }
        }
        const hero = [...document.querySelectorAll('h1, h2')].find(visible);
        return {
          height: document.documentElement.scrollHeight,
          title: document.title,
          header: rect(document.querySelector('.whb-header')),
          topbar: rect(document.querySelector('.whb-top-bar')),
          sections: top ? [...top.children].map(rect).filter((r) => r && r.h > 40) : [],
          cards: [...document.querySelectorAll('.wd-product, .product-grid-item')]
            .map((e) => ({
              ...rect(e),
              img: rect(e.querySelector('.product-element-top, .product-image-link, img')),
              qv: rect(e.querySelector('.wd-quick-view-btn, .quick-view')),
              name: (e.querySelector('.wd-entities-title, h3')?.textContent || '').trim(),
            }))
            .filter((c) => c.w > 40 && c.h > 40)
            .slice(0, 8),
          footer: rect(document.querySelector('.footer-container, footer')),
          brand: (document.querySelector('.wd-logo img')?.alt || document.querySelector('.wd-logo')?.textContent || '').trim(),
          brandName: [
            meta('meta[property="og:site_name"]'),
            logoImg?.alt,
            text(document.querySelector('.site-title a')),
            text(document.querySelector('.wd-logo')),
            // no "first header link" fallback: on logo-image sites that picks up
            // "Login / Register", a phone number or a shipping notice
          ].map(cleansed).find(Boolean) || '',
          description: (meta('meta[name="description"]') || meta('meta[property="og:description"]')).slice(0, 300).trim(),
          logo: logoImg?.src || '',
          themeColor,
          nav,
          heroHeading: text(hero).slice(0, 120),
        };
      }, rect.toString()),
    );
    layout.height = Math.min(layout.height, MAX_SHOT);

    // brand kit (main store only): logo file, Woodmart CSS vars, colours, fonts
    if (!light) {
      try {
        log('  · brand kit');
        const kit = await page.evaluate(extractBrandKit);
        const saved = await saveLogo(page, kit, outDir).catch(() => null);
        if (saved) kit.logo = { ...(kit.logo || {}), ...saved, svg: undefined };
        else if (kit.logo) kit.logo = { ...kit.logo, file: null, svg: undefined };
        await writeFile(path.join(outDir, 'brand.json'), JSON.stringify(kit, null, 1));
        // apple-touch icons and og:images are opaque squares/photos: as a mask they become a block
        const logoOk = saved && !['icon', 'og-image'].includes(saved.source);
        layout.brandKit = { ...brandSummary(kit), logo: logoOk ? saved.file : null };
        log(`  · brand: ${layout.brandKit.colors?.primary || 'no accent'}${logoOk ? ` · ${saved.file} (${saved.source})` : ` · no logo${saved ? ` (only ${saved.source}, not used)` : ''}`}${layout.brandKit.fonts?.display ? ` · ${layout.brandKit.fonts.heading || '?'} → ${layout.brandKit.fonts.display}` : ''}`);
      } catch (e) {
        log(`  ! brand kit not extracted (${e.message.split('\n')[0]})`);
      }
    }

    log('  · full page');
    await dismissPopups(page);
    await page.screenshot({ path: path.join(outDir, 'page.png'), fullPage: true, clip: { x: 0, y: 0, width: W, height: layout.height } });
    if (light) {
      // secondary sites only need the full page and its geometry
      await writeFile(path.join(outDir, 'layout.json'), JSON.stringify(layout, null, 1));
      return layout;
    }

    // product hover state (Woodmart hover effect, action buttons)
    // sticky header
    try {
      log('  · sticky header');
      await dismissPopups(page);
      await page.mouse.move(5, 600);
      await page.evaluate(() => scrollTo(0, 1400));
      await page.waitForTimeout(1200);
      // Woodmart sticky headers are often translucent: freeze them on an opaque
      // background, otherwise the captured crop ghosts the page behind it.
      await page.evaluate(() => {
        const clear = (v) => !v || v === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(v);
        const body = getComputedStyle(document.body).backgroundColor;
        const fill = clear(body) ? '#ffffff' : body;
        const h = document.querySelector('.whb-sticked, .whb-header.whb-sticked, .whb-main-header');
        const row = h?.querySelector('.whb-sticky-row, .whb-general-header') || h;
        for (const el of [h, row].filter(Boolean)) {
          if (clear(getComputedStyle(el).backgroundColor)) el.style.backgroundColor = fill;
          el.style.backdropFilter = 'none';
          el.style.boxShadow = 'none';
        }
      });
      const sticky = await page.evaluate(() => {
        const h = document.querySelector('.whb-sticked, .whb-header.whb-sticked, .whb-main-header');
        const b = (h?.querySelector('.whb-sticky-row, .whb-general-header') || h)?.getBoundingClientRect();
        return b && b.top <= 1 && b.height > 30 ? Math.round(b.bottom) : null;
      });
      if (sticky) {
        await page.screenshot({ path: path.join(outDir, 'sticky.png'), clip: { x: 0, y: 0, width: W, height: sticky } });
        layout.sticky = { h: sticky };
      }
    } catch {}

    // dropdown / mega menu
    try {
      log('  · dropdown menu');
      await page.evaluate(() => scrollTo(0, 0));
      await page.waitForTimeout(600);
      await dismissPopups(page);
      const item = await page.$('.wd-header-main-nav .menu-item-has-children > a, .wd-nav-main > li.menu-item-has-children > a');
      await item.hover();
      await page.waitForTimeout(900);
      const dd = await page.evaluateHandle(() =>
        [...document.querySelectorAll('.wd-dropdown-menu, .wd-dropdown')].find((d) => {
          const b = d.getBoundingClientRect();
          return b.height > 40 && getComputedStyle(d).visibility !== 'hidden' && +getComputedStyle(d).opacity > 0.9;
        }),
      );
      const el = dd.asElement();
      if (el) {
        const b = await el.boundingBox();
        await el.screenshot({ path: path.join(outDir, 'menu.png') });
        layout.menu = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
      }
    } catch {}
    // product → quick view → add to cart → side cart: the real Woodmart purchase flow.
    // Adds one item to this headless session's cart only (gone when the browser closes).
    const ti = layout.cards[target] && layout.cards[target].w > 40 ? target : 0;
    const card = layout.cards[ti];
    layout.target = ti;
    let handle = null;
    if (card) {
      try {
        log('  · product hover state');
        const scrollY = Math.max(0, card.y - 260);
        await page.evaluate((y) => scrollTo(0, y), scrollY);
        await settle(page, 500);
        await dismissPopups(page);
        // side-cart / popup layers intercept hover events on some themes
        await page.evaluate(() => {
          document.querySelectorAll('.wd-close-side, .mfp-bg, .wd-popup-builder-wrap, .wd-promo-popup, .wd-age-verify').forEach((e) => e.remove());
          document.documentElement.style.removeProperty('overflow');
        });
        const handles = await page.$$('.wd-product, .product-grid-item');
        for (const h of handles) {
          const b = await h.boundingBox();
          if (b && Math.abs(b.x - card.x) < 12 && Math.abs(b.y - (card.y - scrollY)) < 12) {
            handle = h;
            break;
          }
        }
        handle ||= handles[ti] || handles[0];
        const hb = await handle.boundingBox();
        if (!hb) throw new Error('product card is not visible');
        // mouse.move instead of handle.hover: carousels keep animating and
        // Playwright's stability wait can time out on them.
        await page.mouse.move(hb.x + card.w / 2, hb.y + card.h * 0.35);
        await page.waitForTimeout(1200);
        const pad = 24;
        const clip = { x: card.x - pad, y: card.y - scrollY - pad, width: card.w + pad * 2, height: card.h + pad * 2 + 60 };
        await page.screenshot({ path: path.join(outDir, 'hover.png'), clip });
        layout.flowScroll = scrollY;
        layout.hover = { x: card.x - pad, y: card.y - pad, w: clip.width, h: clip.height };
        layout.hover.qv = await handle.evaluate((e, rs) => new Function(`return ${rs}`)()(e.querySelector('.wd-quick-view-btn, .quick-view')), rect.toString());
      } catch (e) {
        log(`  ! product hover not captured (${e.message.split('\n')[0]}) — the video skips the purchase flow`);
        handle = null;
      }
    }
    if (handle && layout.hover.qv) {
      const vrect = async (sel) => {
        const h = await page.$(sel);
        const b = h && (await h.boundingBox());
        return b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
      };
      try {
        log('  · quick view popup');
        await dismissPopups(page);
        await handle.$eval('.open-quick-view, .wd-quick-view-btn a', (a) => a.click());
        // themes use a few different quick-view containers; take the first one
        // that actually becomes visible instead of waiting for one class name
        await page.waitForTimeout(2200);
        const qvSel = '.mfp-content, .wd-quick-view-content, .quick-view-content, .wd-quick-view-popup';
        const box = await page.$(qvSel);
        if (!box || !(await box.isVisible())) throw new Error('quick view did not open');
        await settle(page, 1200);
        await box.screenshot({ path: path.join(outDir, 'quickview.png') });
        const addSel = '.single_add_to_cart_button';
        const add = await box.$(addSel);
        // positions are viewport coordinates at flowScroll
        const ab = add && (await add.boundingBox());
        const qvRect = await vrect(qvSel);
        if (!ab || !qvRect || qvRect.h < 200) throw new Error('quick view has no usable add-to-cart button');
        layout.quickview = {
          ...qvRect,
          close: await vrect('.mfp-wrap .mfp-close, .mfp-wrap [class*="close"], .wd-quick-view-popup [class*="close"]'),
          add: { x: Math.round(ab.x), y: Math.round(ab.y), w: Math.round(ab.width), h: Math.round(ab.height) },
        };

        log('  · add to cart → side cart');
        await add.click();
        await page.waitForSelector('.cart-widget-side.wd-opened', { timeout: 15000 });
        await settle(page, 1500);
        const side = await page.$('.cart-widget-side');
        await side.screenshot({ path: path.join(outDir, 'sidecart.png') });
        layout.sidecart = { ...(await vrect('.cart-widget-side')), close: await vrect('.cart-widget-side .close-side-widget, .cart-widget-side [class*="close"]') };

        // header with the updated cart (sticky state)
        await page.click('.cart-widget-side .close-side-widget, .cart-widget-side [class*="close"]').catch(() => page.keyboard.press('Escape'));
        await page.mouse.move(5, 600);
        await page.evaluate(() => scrollTo(0, 1400));
        await page.waitForTimeout(1200);
        if (layout.sticky) {
          await page.screenshot({ path: path.join(outDir, 'sticky-cart.png'), clip: { x: 0, y: 0, width: W, height: layout.sticky.h } });
          layout.stickyCart = true;
        }
      } catch (e) {
        log(`  ! purchase flow not fully captured (${e.message.split('\n')[0]})`);
      }
    }


    if (product) {
      try {
        const purl = productUrl || (await page.evaluate(() => document.querySelector('.wd-product .product-image-link, .wd-product .wd-entities-title a, a.woocommerce-LoopProduct-link, .product-grid-item a[href*="/product/"], .wd-product a[href*="/product/"]')?.href || null));
        if (purl) await captureProduct(ctx, purl, outDir, layout, log);
        else log('  ! no product link found — product mode falls back to the first product card');
      } catch (e) {
        log(`  ! product capture failed (${e.message.split('\n')[0]})`);
      }
    }

    await captureShop(page, layout, outDir, log);

    await ctx.close();

    // mobile (optional like every other extra step: a failure must not lose the desktop capture)
    try {
      log('  · mobile');
      const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await blockTrackers(m);
      const mp = await m.newPage();
      mp.setDefaultTimeout(15000);
      await openPage(mp, url);
      await mp.addStyleTag({ content: CLEAN_CSS });
      await scrollThrough(mp);
      const mh = Math.min(await mp.evaluate(() => document.documentElement.scrollHeight), 4200);
      await mp.screenshot({ path: path.join(outDir, 'mobile.png'), fullPage: true, clip: { x: 0, y: 0, width: 390, height: mh } });
      layout.mobile = { w: 390, h: mh };
      await m.close();
    } catch (e) {
      log(`  ! mobile not captured (${e.message.split('\n')[0]})`);
    }
  } finally {
    await browser.close();
  }
  await writeFile(path.join(outDir, 'layout.json'), JSON.stringify(layout, null, 1));
  return layout;
}


// Product presentation assets: real gallery images, copy, price and the
// add-to-cart interaction from the product page.
async function captureProduct(ctx, url, outDir, layout, log) {
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  try {
    log(`  · product page ${url}`);
    await openPage(page, url);
    await page.addStyleTag({ content: CLEAN_CSS });
    await scrollThrough(page);
    await loadImages(page);
    await dismissPopups(page);
    const info = await page.evaluate((rs) => {
      const rect = new Function(`return ${rs}`)();
      const txt = (s) => [...document.querySelectorAll(s)].map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).find(Boolean) || '';
      const slides = [...document.querySelectorAll('.woocommerce-product-gallery__image img, .wd-carousel-item img, .product-image-wrap img')];
      const any = [...document.querySelectorAll('.woocommerce-product-gallery img, .wd-product-gallery img, .product-images img')];
      const gallery = (slides.length ? slides : any)
        .filter((i) => !i.classList.contains('zoomImg') && !i.closest('.flex-control-thumbs, .wd-gallery-thumb, .thumbnails'))
        .map((i) => i.getAttribute('data-large_image') || i.closest('a[href]')?.getAttribute('href') || i.getAttribute('data-src') || i.currentSrc || i.src)
        .filter((u) => u && /\.(jpe?g|png|webp|avif|gif)(\?|$)/i.test(u));
      const cleanPrice = (v) => v.split(/\s*(?:Діапазон цін|Price range)\s*:/i)[0].trim();
      return {
        url: location.href,
        title: txt('.product_title') || txt('h1'),
        price: cleanPrice(txt('.entry-summary .price ins .amount') || txt('.entry-summary .price > .amount') || txt('.entry-summary .price') || txt('.summary .price ins .amount') || txt('.summary .price') || txt('.price')),
        regular: txt('.summary .price del .amount'),
        rating: document.querySelector('.woocommerce-product-rating .star-rating')?.getAttribute('aria-label') || '',
        reviews: txt('.woocommerce-review-link'),
        sku: txt('.sku'),
        short: txt('.woocommerce-product-details__short-description'),
        categories: [...document.querySelectorAll('.posted_in a, .product_meta .posted_in a')].map((a) => a.textContent.trim()).filter(Boolean),
        bullets: [...document.querySelectorAll('.woocommerce-product-details__short-description li, #tab-description li, .wd-product-details li')].map((l) => l.textContent.trim()).filter(Boolean).slice(0, 6),
        attributes: [...document.querySelectorAll('.woocommerce-product-attributes tr, .shop_attributes tr')]
          .map((tr) => {
            const th = tr.querySelector('th');
            const td = tr.querySelector('td');
            return th && td ? { name: th.textContent.trim(), value: td.textContent.trim() } : null;
          })
          .filter(Boolean)
          .slice(0, 8),
        gallery,
        summary: rect(document.querySelector('.summary, .wd-single-product') || document.querySelector('.product_title')?.closest('div')),
        add: rect(document.querySelector('.single_add_to_cart_button')),
        height: Math.min(document.documentElement.scrollHeight, 12000),
        brand: (document.querySelector('.wd-logo img')?.alt || '').trim(),
      };
    }, rect.toString());
    if (!info.title) throw new Error('no product title on the page');

    const height = Math.max(900, info.height);
    await page.screenshot({ path: path.join(outDir, 'product-page.png'), fullPage: true, clip: { x: 0, y: 0, width: W, height } });

    const images = [];
    info.gallery = dedupeGallery(info.gallery);
    for (let i = 0; i < info.gallery.length; i++) {
      try {
        const res = await page.request.get(info.gallery[i]);
        if (!res.ok()) continue;
        const type = res.headers()['content-type'] || '';
        if (/svg/i.test(type) || /\.svg(\?|$)/i.test(info.gallery[i])) continue; // placeholders
        const body = await res.body();
        if (body.length < 5000) continue;
        const ext = /png/i.test(type) ? 'png' : /webp/i.test(type) ? 'webp' : /gif/i.test(type) ? 'gif' : 'jpg';
        const name = `product-${images.length + 1}.${ext}`;
        await writeFile(path.join(outDir, name), body);
        images.push(name);
      } catch {}
    }

    let cart = null;
    if (info.add) {
      try {
        const y = Math.max(0, (info.summary?.y || 0) - 120);
        await page.evaluate((yy) => scrollTo(0, yy), y);
        await page.waitForTimeout(600);
        await dismissPopups(page);
        const btn = await page.$('.single_add_to_cart_button');
        if (btn) {
          await btn.click();
          await page.waitForSelector('.cart-widget-side.wd-opened', { timeout: 12000 });
          await settle(page, 1200);
          const side = await page.$('.cart-widget-side');
          const b = side && (await side.boundingBox());
          if (b) {
            await side.screenshot({ path: path.join(outDir, 'product-cart.png') });
            cart = { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
          }
        }
      } catch (e) {
        log(`  ! add-to-cart not captured (${e.message.split('\n')[0]})`);
      }
    }

    layout.product = {
      ...info,
      images,
      cart,
      pageHeight: height,
      scrollY: Math.max(0, (info.summary?.y || info.add?.y || 700) - 140),
      viewport: { w: W, h: H },
    };
    log(`  · product: ${info.title}${images.length ? ` · ${images.length} images` : ''}${cart ? ' · cart' : ''}`);
  } finally {
    await page.close().catch(() => {});
  }
}


// The Shop link (sticky header preferred, normal header fallback), the shop
// page and the AJAX filter — independent of the quick-view flow.
async function captureShop(page, layout, outDir, log) {
  try {
    await page.evaluate(() => scrollTo(0, 0));
    await page.waitForTimeout(600);
    const nav = await page.evaluate(() => {
      const links = [...document.querySelectorAll('.whb-header a, .wd-nav-main a, header a, nav a')]
        .filter((el) => /\/shop(\/|$)|\/magazin/i.test(el.href) || /^(shop|магазин|каталог)$/i.test(el.textContent.trim()))
        .map((el) => ({ el, b: el.getBoundingClientRect() }))
        .filter(({ b }) => b.width > 0 && b.height > 0)
        .sort((a, c) => a.b.top - c.b.top);
      const hit = links[0];
      if (!hit) return null;
      const b = hit.b;
      return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), href: hit.el.href, label: hit.el.textContent.trim() };
    });
    if (!nav) return;
    layout.shopNav = nav;
    log(`  · shop page (${nav.href})`);
    await openPage(page, nav.href);
    await page.addStyleTag({ content: CLEAN_CSS });
    await scrollThrough(page);
    const sh = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), MAX_SHOT);
    await page.screenshot({ path: path.join(outDir, 'shop.png'), fullPage: true, clip: { x: 0, y: 0, width: W, height: sh } });
    const shop = await page.evaluate((rs) => {
      const rect = new Function(`return ${rs}`)();
      const f = document.querySelector('.wd-swatches-filter a, .woocommerce-widget-layered-nav-list a, .wd-filter-list a, .widget_layered_nav a');
      return {
        grid: rect(document.querySelector('.products, .wd-products')),
        filter: f ? { ...rect(f), label: f.textContent.trim(), href: f.href } : null,
      };
    }, rect.toString());
    layout.shop = { url: nav.href, height: sh, ...shop };
    if (shop.filter) {
      log(`  · AJAX filter: ${shop.filter.label}`);
      await page.evaluate((y) => scrollTo(0, y), Math.max(0, shop.filter.y - 400));
      await page.waitForTimeout(500);
      await dismissPopups(page);
      await page.click('.wd-swatches-filter a, .woocommerce-widget-layered-nav-list a, .wd-filter-list a, .widget_layered_nav a');
      await settle(page, 2500);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.evaluate(() => scrollTo(0, 0));
      await scrollThrough(page);
      const fh = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), MAX_SHOT);
      // a failed AJAX filter often leaves a blank viewport-height page: skip it
      if (fh > H + 200) {
        await page.screenshot({ path: path.join(outDir, 'shop-filtered.png'), fullPage: true, clip: { x: 0, y: 0, width: W, height: fh } });
        layout.shop.filteredHeight = fh;
      } else log('  · filter result is empty — skipped');
    }
  } catch (e) {
    log(`  ! shop page not captured (${e.message.split('\n')[0]})`);
  }
}
