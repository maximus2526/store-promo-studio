// HTML/CSS templates for the three Prom image slots:
//   clean  — slot 1, no text/logos, safe for Prom moderation + Google feeds
//   badge  — slot 2 / A-B test, one big factual label + up to three chips
//   info   — slot 3, a compact feature card built from real attributes

export const DEFAULT_THEME = {
  ink: '#14170f',
  olive: '#3f4a2e',
  accent: '#d96b2b',
  paper: '#f2f3ee',
  muted: '#6b735c',
};

const ICONS = {
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/></svg>',
  box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/></svg>',
  award: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13 11 22H3V14l9-9h8z"/><circle cx="16" cy="8" r="1.4"/></svg>',
  swatch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="12" r="4"/><circle cx="16" cy="12" r="4"/></svg>',
};

const ICON_BY_KEY = {
  material: 'layers',
  waterproof: 'shield',
  molle: 'sliders',
  seams: 'shield',
  mesh: 'layers',
  evac: 'award',
  adjust: 'sliders',
  length: 'ruler',
  warranty: 'shield',
  purpose: 'award',
  pattern: 'swatch',
  volume: 'box',
  size: 'ruler',
  discount: 'tag',
};

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const icon = (key) => ICONS[ICON_BY_KEY[key] || 'sparkle'] || ICONS.award;

const cssVars = (theme) => `
  --ink:${theme.ink};--olive:${theme.olive};--accent:${theme.accent};--paper:${theme.paper};--muted:${theme.muted};
`;

const baseCss = (theme) => `
  *{box-sizing:border-box}
  html,body{margin:0;padding:0}
  body{font-family:'Manrope',Arial,sans-serif;-webkit-font-smoothing:antialiased}
  .canvas{position:relative;width:1280px;height:1280px;overflow:hidden;background:var(--paper);${cssVars(theme)}}
  .bg{position:absolute;inset:0;background:radial-gradient(1200px 900px at 78% 34%,#fff 0%,#f7f8f3 42%,#ebede4 100%)}
  .grid{position:absolute;inset:0;opacity:.5;background:repeating-linear-gradient(135deg,rgba(63,74,46,.05) 0 2px,transparent 2px 18px)}
  .glow{position:absolute;width:900px;height:900px;right:-220px;top:-160px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.9) 0%,rgba(255,255,255,0) 68%)}
  .frame{position:absolute;inset:34px;border:1px solid rgba(20,23,15,.14);border-radius:22px}
  .top{position:absolute;left:68px;right:68px;top:62px;display:flex;align-items:center;justify-content:space-between;gap:24px}
  .kicker{display:inline-flex;align-items:center;gap:12px;font-weight:700;font-size:21px;letter-spacing:.19em;color:var(--olive);text-transform:uppercase;max-width:720px}
  .dot{flex:none;width:11px;height:11px;border-radius:50%;background:var(--accent);box-shadow:0 0 0 5px rgba(217,107,43,.13)}
  .ua{display:inline-flex;align-items:center;gap:11px;font-weight:700;font-size:18px;letter-spacing:.09em;color:#2a3022;white-space:nowrap}
  .flag{width:38px;height:26px;border-radius:3px;overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,.18);display:inline-flex;flex-direction:column;flex:none}
  .flag i:first-child{height:50%;background:#2b6cb0}
  .flag i:last-child{height:50%;background:#f2c94c}
  .top-right{padding:11px 17px;border-radius:999px;background:rgba(255,255,255,.78);border:1px solid rgba(63,74,46,.18);font-weight:700;font-size:17px;letter-spacing:.1em;color:var(--olive);white-space:nowrap}
  .headline{position:absolute;left:68px;top:212px;width:520px}
  .num{font-family:'Oswald','Arial Narrow',sans-serif;font-weight:700;font-size:306px;line-height:.82;letter-spacing:-.025em;color:var(--ink);display:flex;align-items:baseline;white-space:nowrap}
  .num span{font-size:118px;line-height:1;margin-left:10px;color:var(--olive);letter-spacing:0}
  .num.medium{font-size:218px}
  .num.long{font-size:142px}
  .num.long span{font-size:64px}
  .num.xlong{font-size:110px}
  .num.xlong span{font-size:48px}
  .num.material{font-size:100px}
  .num.material span{font-size:44px}
  .num.xxlong{font-size:72px}
  .num.xxlong span{font-size:36px}
  .cap{margin-top:6px;font-weight:700;font-size:25px;letter-spacing:.4em;color:var(--muted);text-transform:uppercase}
  .rule{width:112px;height:7px;background:var(--accent);margin-top:28px;border-radius:4px}
  .model{margin-top:24px;font-weight:700;font-size:21px;letter-spacing:.2em;color:var(--olive);text-transform:uppercase}
  .corner{display:inline-flex;align-items:center;gap:10px;margin-top:26px;padding:12px 20px;border-radius:999px;background:var(--accent);color:#fff;font-weight:800;font-size:30px;letter-spacing:.02em}
  .headline-text{font-family:'Oswald','Arial Narrow',sans-serif;font-weight:700;font-size:88px;line-height:.95;color:var(--ink);text-transform:uppercase}
  .product{position:absolute;right:34px;top:82px;width:724px;height:1090px;display:flex;align-items:center;justify-content:center}
  .product img{max-width:100%;max-height:100%;mix-blend-mode:multiply}
  .product.photo img{mix-blend-mode:normal;border-radius:22px;box-shadow:0 22px 55px rgba(20,23,15,.16)}
  .product.photo + .shadow{opacity:.35}
  .shadow{position:absolute;right:150px;bottom:92px;width:470px;height:90px;border-radius:50%;background:radial-gradient(ellipse at center,rgba(20,23,15,.2) 0%,rgba(20,23,15,0) 70%);filter:blur(12px)}
  .chips{position:absolute;left:68px;bottom:78px;display:flex;flex-direction:column;gap:12px;align-items:flex-start;max-width:560px}
  .chip{display:inline-flex;align-items:center;gap:13px;padding:13px 21px;border-radius:999px;background:rgba(255,255,255,.8);border:1px solid rgba(63,74,46,.22);box-shadow:0 8px 24px rgba(20,23,15,.07);font-weight:700;font-size:21px;letter-spacing:.055em;color:#2a3022;white-space:nowrap}
  .chip svg{width:24px;height:24px;color:var(--olive);flex:none}
  .brand{position:absolute;right:68px;bottom:62px;text-align:right}
  .brand b{display:block;font-weight:800;font-size:21px;letter-spacing:.26em;color:var(--ink)}
  .brand small{display:block;margin-top:5px;font-weight:600;font-size:11px;letter-spacing:.24em;color:var(--muted);text-transform:uppercase}
  .clean .bg{background:#fff}
  .clean .grid,.clean .frame,.clean .top,.clean .headline,.clean .chips,.clean .brand,.clean .corner{display:none}
  .clean .product{right:70px;top:40px;width:1140px;height:1200px}
  .clean .shadow{right:360px;bottom:52px;width:560px;height:90px;opacity:.8}
  .info .bg{background:radial-gradient(1100px 900px at 74% 50%,#fff 0%,#f4f5ef 48%,#e9ece1 100%)}
  .info .top{top:58px}
  .info .title{position:absolute;left:68px;top:118px;width:560px}
  .info .title h1{margin:0;font-family:'Oswald','Arial Narrow',sans-serif;font-weight:700;font-size:74px;line-height:.95;letter-spacing:-.01em;color:var(--ink);text-transform:uppercase}
  .info .title p{margin:12px 0 0;font-weight:700;font-size:20px;letter-spacing:.18em;color:var(--olive);text-transform:uppercase}
  .info .product{right:-10px;top:238px;width:760px;height:900px}
  .info .shadow{right:170px;bottom:132px;width:470px;height:80px}
  .info .features{position:absolute;left:68px;top:360px;width:560px;display:flex;flex-direction:column;gap:16px}
  .feature{display:flex;gap:18px;align-items:flex-start;padding:18px 22px;border-radius:18px;background:rgba(255,255,255,.72);border:1px solid rgba(63,74,46,.16)}
  .feature .ico{flex:none;width:52px;height:52px;border-radius:14px;display:flex;align-items:center;justify-content:center;background:var(--olive);color:var(--paper)}
  .feature .ico svg{width:27px;height:27px}
  .feature b{display:block;font-family:'Oswald','Arial Narrow',sans-serif;font-weight:700;font-size:34px;line-height:1;color:var(--ink);letter-spacing:.01em;text-transform:uppercase}
  .feature b.long{font-size:27px}
  .feature small{display:block;margin-top:5px;font-weight:600;font-size:15px;letter-spacing:.08em;color:var(--muted);text-transform:uppercase}
  .info .foot{position:absolute;left:68px;right:68px;bottom:58px;display:flex;align-items:center;justify-content:space-between;gap:24px}
  .info .foot .made{display:inline-flex;align-items:center;gap:11px;font-weight:700;font-size:18px;letter-spacing:.1em;color:#2a3022;text-transform:uppercase}
  .info .foot .brand{position:static}
  .wide .headline{top:170px;width:1144px}
  .wide .num{font-size:210px}
  .wide .num.medium{font-size:170px}
  .wide .num.long{font-size:120px}
  .wide .num.material{font-size:100px}
  .wide .num.material span{font-size:44px}
  .wide .num.xxlong{font-size:72px}
  .wide .num.xxlong span{font-size:36px}
  .wide .product{left:190px;right:auto;top:500px;width:900px;height:600px}
  .wide .product.photo{left:260px;top:480px;width:760px;height:620px}
  .wide .shadow{left:360px;right:auto;bottom:118px;width:520px;height:70px}
  .wide .chips{left:68px;right:68px;bottom:78px;max-width:none;flex-direction:row;flex-wrap:wrap;align-items:flex-end}
  .wide .chip{font-size:19px;padding:11px 18px}
  .wide .brand{bottom:56px}
  .wide.clean .product{left:90px;right:auto;top:180px;width:1100px;height:920px}
  .wide.clean .shadow{left:330px;right:auto;bottom:120px;width:620px;height:80px}
  .wide.info .title{top:108px;width:760px}
  .wide.info .title h1{font-size:64px}
  .wide.info .product{left:190px;right:auto;top:276px;width:900px;height:560px}
  .wide.info .shadow{left:380px;right:auto;bottom:360px;width:520px;height:64px}
  .wide.info .features{left:68px;right:68px;top:862px;width:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
  .wide.info .feature{padding:14px 16px;gap:12px}
  .wide.info .feature .ico{width:42px;height:42px;border-radius:11px}
  .wide.info .feature .ico svg{width:22px;height:22px}
  .wide.info .feature b{font-size:26px}
  .wide.info .feature b.long{font-size:21px}
  .wide.info .feature small{font-size:12px}
  .wide.info .foot{bottom:48px}

  .featured .photo{position:absolute;inset:0;overflow:hidden;background:#0d0f0a}
  .featured .photo img{width:100%;height:100%;object-fit:cover;transform:scale(1.04);filter:saturate(1.03) contrast(1.02)}
  .featured .scrim-top{position:absolute;left:0;right:0;top:0;height:330px;background:linear-gradient(180deg,rgba(10,12,8,.8) 0%,rgba(10,12,8,.32) 58%,rgba(10,12,8,0) 100%)}
  .featured .scrim-bottom{position:absolute;left:0;right:0;bottom:0;height:590px;background:linear-gradient(0deg,rgba(10,12,8,.96) 0%,rgba(10,12,8,.78) 36%,rgba(10,12,8,0) 100%)}
  .featured .scrim-left{position:absolute;left:0;top:0;bottom:0;width:720px;background:linear-gradient(90deg,rgba(10,12,8,.46) 0%,rgba(10,12,8,0) 100%)}
  .featured .vignette{position:absolute;inset:0;box-shadow:inset 0 0 180px rgba(0,0,0,.34)}
  .featured .top{top:60px}
  .featured .kicker{color:#fff}
  .featured .ua{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.26);color:#fff;backdrop-filter:blur(10px);padding:11px 17px;border-radius:999px}
  .featured .hero{position:absolute;left:64px;bottom:172px;max-width:980px}
  .featured .hero .label{font-weight:700;font-size:20px;letter-spacing:.32em;color:rgba(255,255,255,.72);text-transform:uppercase}
  .featured .hero .value{font-family:'Oswald','Arial Narrow',sans-serif;font-weight:700;font-size:158px;line-height:.84;letter-spacing:-.02em;color:#fff;margin-top:6px;white-space:nowrap}
  .featured .hero .value.long{font-size:96px}
  .featured .hero .value span{font-size:72px;line-height:1;margin-left:8px;color:#d8ddca}
  .featured .hero .rule{width:112px;height:7px;background:var(--accent);border-radius:4px;margin-top:20px}
  .featured .hero .model{margin-top:18px;font-weight:700;font-size:20px;letter-spacing:.2em;color:rgba(255,255,255,.78);text-transform:uppercase}
  .featured .chips{left:64px;bottom:66px;max-width:900px;flex-direction:row;flex-wrap:wrap;gap:12px;align-items:flex-end}
  .featured .chip{background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.24);box-shadow:none;color:#fff;backdrop-filter:blur(10px);font-size:19px;padding:12px 18px}
  .featured .chip svg{color:#fff}
  .featured .brand{right:64px;bottom:62px}
  .featured .brand b{color:#fff}
  .featured .brand small{color:rgba(255,255,255,.6)}
`;

const productBlock = (image, photoCard) => `<div class="product${photoCard ? ' photo' : ''}"><img src="${image}" alt=""></div><div class="shadow"></div>`;

const topBlock = (labels, config) => {
  const brand = config.brand || {};
  const kicker = labels.kind || brand.kicker || '';
  const right = labels.topRight?.type === 'ua'
    ? `<div class="ua"><span class="flag"><i></i><i></i></span>${esc(labels.topRight.text)}</div>`
    : labels.topRight?.text
      ? `<div class="top-right">${esc(labels.topRight.text)}</div>`
      : '';
  return `<div class="top"><div class="kicker"><span class="dot"></span>${esc(kicker)}</div>${right}</div>`;
};

const brandBlock = (config) => {
  const brand = config.brand || {};
  if (!brand.name && !brand.tagline) return '';
  return `<div class="brand"><b>${esc(brand.name || '')}</b><small>${esc(brand.tagline || '')}</small></div>`;
};

const heroClass = (hero) => {
  const length = `${hero?.value || ''}${hero?.unit || ''}`.length;
  if (length > 14) return hero?.key === 'material' ? 'material xxlong' : 'xxlong';
  if (hero?.key === 'material') return 'material';
  if (length > 7) return 'xlong';
  if (length > 4) return 'long';
  if (length > 2) return 'medium';
  return '';
};

const badgeBody = ({ labels, config, image, layout, photoCard }) => {
  const hero = labels.hero;
  const headline = hero
    ? `<div class="num ${heroClass(hero)}">${esc(hero.value)}${hero.unit ? `<span>${esc(hero.unit)}</span>` : ''}</div><div class="cap">${esc(hero.caption)}</div>`
    : `<div class="headline-text">${esc(labels.headline)}</div><div class="cap">${esc(labels.kind)}</div>`;
  const corner = labels.corner && hero ? `<div class="corner">${esc(labels.corner.value)}</div>` : '';
  const chips = labels.chips?.length
    ? `<div class="chips">${labels.chips.map((chip) => `<div class="chip">${icon(chip.key)}<span>${esc(chip.value)}</span></div>`).join('')}</div>`
    : '';
  return `<div class="canvas badge ${layout}">
    <div class="bg"></div><div class="grid"></div><div class="glow"></div><div class="frame"></div>
    ${topBlock(labels, config)}
    <div class="headline">${headline}<div class="rule"></div><div class="model">${esc(labels.model)}</div>${corner}</div>
    ${productBlock(image, photoCard)}
    ${chips}
    ${brandBlock(config)}
  </div>`;
};

const cleanBody = ({ image, layout, photoCard }) => `<div class="canvas clean ${layout}"><div class="bg"></div>${productBlock(image, photoCard)}</div>`;

const infoBody = ({ labels, config, image, layout, photoCard }) => {
  const items = [labels.hero, ...(labels.chips || [])].filter(Boolean).slice(0, 4);
  const features = items.length
    ? `<div class="features">${items.map((item) => {
        const value = `${item.value || ''}${item.unit ? ` ${item.unit}` : ''}`.trim();
        return `<div class="feature"><div class="ico">${icon(item.key)}</div><div><b class="${value.length > 12 ? 'long' : ''}">${esc(value)}</b><small>${esc(item.caption || '')}</small></div></div>`;
      }).join('')}</div>`
    : '';
  const made = labels.topRight?.type === 'ua'
    ? `<div class="made"><span class="flag"><i></i><i></i></span>${esc(labels.topRight.text)}</div>`
    : labels.topRight?.text ? `<div class="made">${esc(labels.topRight.text)}</div>` : '';
  return `<div class="canvas info ${layout}">
    <div class="bg"></div><div class="grid"></div><div class="glow"></div><div class="frame"></div>
    ${topBlock(labels, config)}
    <div class="title"><h1>${esc(labels.headline)}</h1><p>${esc(labels.model || labels.kind)}</p></div>
    ${productBlock(image, photoCard)}
    ${features}
    <div class="foot">${made}${brandBlock(config)}</div>
  </div>`;
};

const featuredHeroClass = (hero) => (`${hero?.value || ''}${hero?.unit || ''}`.length > 7 ? 'long' : '');

const featuredBody = ({ labels, config, image }) => {
  const hero = labels.hero;
  const heroHtml = hero
    ? `<div class="label">${esc(hero.caption)}</div><div class="value ${featuredHeroClass(hero)}">${esc(hero.value)}${hero.unit ? `<span>${esc(hero.unit)}</span>` : ''}</div>`
    : `<div class="value long">${esc(labels.headline)}</div>`;
  const chips = labels.chips?.length
    ? `<div class="chips">${labels.chips.map((chip) => `<div class="chip">${icon(chip.key)}<span>${esc(chip.value)}</span></div>`).join('')}</div>`
    : '';
  return `<div class="canvas featured">
    <div class="photo"><img src="${image}" alt=""></div>
    <div class="scrim-top"></div><div class="scrim-bottom"></div><div class="scrim-left"></div><div class="vignette"></div>
    ${topBlock(labels, config)}
    <div class="hero">${heroHtml}<div class="rule"></div><div class="model">${esc(labels.model)}</div></div>
    ${chips}
    ${brandBlock(config)}
  </div>`;
};

export function renderHtml({ product, labels, variant = 'featured', config = {}, image, layout = 'portrait', photoCard = false, fontsCss = '' }) {
  const theme = { ...DEFAULT_THEME, ...(config.theme || {}) };
  const body = variant === 'clean'
    ? cleanBody({ image, layout, photoCard })
    : variant === 'info'
      ? infoBody({ labels, config, image, layout, photoCard })
      : variant === 'badge'
        ? badgeBody({ labels, config, image, layout, photoCard })
        : featuredBody({ labels, config, image });
  return `<!doctype html><html lang="${esc(config.language || 'uk')}"><head><meta charset="utf-8"><style>${fontsCss}\n${baseCss(theme)}</style></head><body>${body}</body></html>`;
}

export { esc };
