// Template library: ready-made promo recipes (mode, format, look, copy slots)
// that a project starts from. Copy has {brand} {product} {price} placeholders
// filled from the captured site at prepare time; Ukrainian and English text.
// A project uses one with "template": "<name>"; explicit project keys win.

const T = (label, desc, body) => ({ label, desc, ...body });

export const TEMPLATES = {
  'store-launch': T('Store launch', 'A new online store goes live: terminal → assembly → full browsing session', {
    mode: 'store', preset: 'default', tags: ['store', 'launch'],
    copy: {
      uk: { prompt: 'Запусти новий інтернет-магазин {brand} у повному обсязі', headline: ['Новий магазин', '{brand} вже онлайн'], tagline: 'Відкриття — заходьте першими.', features: ['Швидка доставка', 'Безпечна оплата', 'Повернення 14 днів', 'Підтримка 24/7'] },
      en: { prompt: 'Launch the complete {brand} online store', headline: ['Now open', '{brand} is live'], tagline: 'Be the first to shop.', features: ['Fast shipping', 'Secure checkout', '30-day returns', '24/7 support'] },
    },
  }),
  'redesign': T('Redesign showcase', 'Show off a fresh store design: emphasis on the browser and design-system pins', {
    mode: 'store', preset: 'minimal', transition: 'wipe', textFx: 'tracking', tags: ['store', 'design'],
    copy: {
      uk: { prompt: 'Онови дизайн магазину {brand} у стилі цього сайту', headline: ['Новий дизайн', '{brand}'], tagline: 'Той самий магазин — новий рівень.', features: ['Новий хедер', 'Швидкі фільтри', 'Мега-меню', 'Мобільна версія'] },
      en: { prompt: 'Redesign the {brand} store in the style of this site', headline: ['A fresh look', 'for {brand}'], tagline: 'Same store, next level.', features: ['New header', 'Instant filters', 'Mega menu', 'Mobile first'] },
    },
  }),
  'new-collection': T('New collection', 'Seasonal or new arrivals drop, elegant pacing', {
    mode: 'store', preset: 'luxury', tags: ['collection', 'fashion'],
    copy: {
      uk: { prompt: 'Покажи нову колекцію {brand}', headline: ['Нова колекція', 'вже в {brand}'], tagline: 'Обмежена кількість — встигніть.', features: ['Нові моделі', 'Лімітована серія', 'Подарункова упаковка', 'Доставка безкоштовно'] },
      en: { prompt: 'Show the new {brand} collection', headline: ['New collection', 'now at {brand}'], tagline: 'Limited quantities.', features: ['New arrivals', 'Limited edition', 'Gift wrapping', 'Free shipping'] },
    },
  }),
  'black-friday': T('Black Friday / big sale', 'Aggressive sale promo: lava red, punchy cuts, discount badges', {
    mode: 'store', preset: 'sale', tags: ['sale', 'seasonal'],
    copy: {
      uk: { prompt: 'Зроби промо розпродажу {brand}', headline: ['Black Friday', 'до −50% у {brand}'], tagline: 'Лише цього тижня.', features: ['Знижки до 50%', 'Безкоштовна доставка', 'Подарунки до замовлень', 'Обмежений час'] },
      en: { prompt: 'Make a sale promo for {brand}', headline: ['Black Friday', 'up to −50% at {brand}'], tagline: 'This week only.', features: ['Up to 50% off', 'Free shipping', 'Gifts with orders', 'Limited time'] },
    },
  }),
  'product-hero': T('Product hero', 'One product, front and centre: gallery, price, benefits, page', {
    mode: 'product', format: 'reels', preset: 'tech-launch', tags: ['product'],
    copy: {
      uk: { prompt: 'Презентуй {product} з сайту {brand}', headline: ['{product}', '{price}'], tagline: 'Замовляйте в {brand}.', features: ['Хіт продажів', 'В наявності', 'Доставка завтра', 'Гарантія'] },
      en: { prompt: 'Present {product} from {brand}', headline: ['{product}', '{price}'], tagline: 'Order now at {brand}.', features: ['Best seller', 'In stock', 'Ships tomorrow', 'Warranty'] },
    },
  }),
  'product-drop': T('Product drop', 'Hype drop for sneakers / limited items: glitch, trap, countdown copy', {
    mode: 'product', format: 'reels', preset: 'streetwear', tags: ['product', 'drop'],
    copy: {
      uk: { prompt: 'Анонсуй дроп {product} у {brand}', headline: ['Дроп', '{product}'], tagline: 'Кількість обмежена.', features: ['Лімітований тираж', 'Старт продажів', 'Один на руки', 'Тільки онлайн'] },
      en: { prompt: 'Announce the {product} drop at {brand}', headline: ['The drop', '{product}'], tagline: 'Limited run.', features: ['Limited run', 'On sale now', 'One per customer', 'Online only'] },
    },
  }),
  'winter-holidays': T('Winter holidays', 'Seasonal gift-guide feel: arctic look, chill music', {
    mode: 'store', preset: 'winter', tags: ['seasonal', 'gifts'],
    copy: {
      uk: { prompt: 'Новорічне промо магазину {brand}', headline: ['Подарунки', 'від {brand}'], tagline: 'Свята починаються тут.', features: ['Подарункова упаковка', 'Доставка до свят', 'Сертифікати', 'Святкові знижки'] },
      en: { prompt: 'Holiday promo for {brand}', headline: ['Holiday gifts', 'from {brand}'], tagline: 'The holidays start here.', features: ['Gift wrapping', 'Delivery before holidays', 'Gift cards', 'Holiday deals'] },
    },
  }),
  'premium-brand': T('Premium brand film', 'Slow, cinematic, serif — watches, jewellery, premium services', {
    mode: 'store', preset: 'premium', tags: ['premium', 'brand'],
    copy: {
      uk: { prompt: 'Створи імідж-ролик бренду {brand}', headline: ['{brand}', 'Мистецтво деталей'], tagline: 'Створено, щоб залишатися.', features: ['Ручна робота', 'Преміум матеріали', 'Персональний сервіс', 'Довічна гарантія'] },
      en: { prompt: 'Create a brand film for {brand}', headline: ['{brand}', 'The art of detail'], tagline: 'Made to last.', features: ['Handcrafted', 'Premium materials', 'Personal service', 'Lifetime warranty'] },
    },
  }),
  'eco-brand': T('Eco / natural brand', 'Plants, organic, sustainable: forest look, smooth motion', {
    mode: 'store', preset: 'eco', tags: ['eco', 'brand'],
    copy: {
      uk: { prompt: 'Промо еко-магазину {brand}', headline: ['Природне', 'від {brand}'], tagline: 'Добре для вас і для планети.', features: ['Натуральні матеріали', 'Без пластику', 'Локальне виробництво', 'Еко-доставка'] },
      en: { prompt: 'Promo for the eco store {brand}', headline: ['Naturally', 'from {brand}'], tagline: 'Good for you, good for the planet.', features: ['Natural materials', 'Plastic-free', 'Locally made', 'Green delivery'] },
    },
  }),
  'tech-gadget': T('Tech / gadgets', 'Electronics and gadgets: midnight look, techno, zoom cuts', {
    mode: 'store', preset: 'tech-launch', tags: ['tech'],
    copy: {
      uk: { prompt: 'Промо магазину техніки {brand}', headline: ['Техніка', 'майбутнього в {brand}'], tagline: 'Оригінал. Гарантія. Швидко.', features: ['Офіційна гарантія', 'Оплата частинами', 'Доставка за 1 день', 'Trade-in'] },
      en: { prompt: 'Promo for the tech store {brand}', headline: ['Tomorrow’s tech', 'at {brand}'], tagline: 'Genuine. Warranty. Fast.', features: ['Official warranty', 'Pay in instalments', 'Next-day delivery', 'Trade-in'] },
    },
  }),
  'food-cafe': T('Food & café', 'Restaurants, coffee, bakery: warm look, uplifting groove', {
    mode: 'store', preset: 'cafe', tags: ['food'],
    copy: {
      uk: { prompt: 'Промо онлайн-меню {brand}', headline: ['Смачно', 'з {brand}'], tagline: 'Замовляйте онлайн — доставимо гарячим.', features: ['Свіжі продукти', 'Доставка 30 хв', 'Оплата онлайн', 'Акції щодня'] },
      en: { prompt: 'Promo for the {brand} online menu', headline: ['Delicious', 'by {brand}'], tagline: 'Order online, delivered hot.', features: ['Fresh ingredients', '30-min delivery', 'Pay online', 'Daily deals'] },
    },
  }),
  'kids-store': T('Kids & toys', 'Pastel, bouncy, cheerful copy', {
    mode: 'store', preset: 'kids', tags: ['kids'],
    copy: {
      uk: { prompt: 'Промо дитячого магазину {brand}', headline: ['Радість', 'для малечі'], tagline: '{brand} — іграшки, що надихають.', features: ['Безпечні матеріали', 'Подарунки', 'Швидка доставка', 'Знижки родинам'] },
      en: { prompt: 'Promo for the kids store {brand}', headline: ['Joy', 'for little ones'], tagline: '{brand} — toys that inspire.', features: ['Safe materials', 'Gift ideas', 'Fast delivery', 'Family discounts'] },
    },
  }),
  'b2b-wholesale': T('B2B / wholesale', 'Trust-first: clean corporate look, facts over hype', {
    mode: 'store', preset: 'minimal', music: 'corporate', tags: ['b2b'],
    copy: {
      uk: { prompt: 'Промо оптового магазину {brand}', headline: ['Опт для бізнесу', '{brand}'], tagline: 'Надійні поставки з 2010 року.', features: ['Оптові ціни', 'Відстрочка платежу', 'Персональний менеджер', 'Доставка по Україні'] },
      en: { prompt: 'Promo for the {brand} wholesale store', headline: ['Wholesale', 'by {brand}'], tagline: 'Reliable supply for your business.', features: ['Wholesale prices', 'Net terms', 'Account manager', 'Nationwide delivery'] },
    },
  }),
  'tactical-gear': T('Tactical & outdoor', 'Military, hunting, workwear: tactical look, trap, cinematic', {
    mode: 'store', preset: 'tactical', tags: ['tactical'],
    copy: {
      uk: { prompt: 'Промо магазину спорядження {brand}', headline: ['Спорядження', 'що не підводить'], tagline: '{brand} — перевірено в полі.', features: ['Перевірена якість', 'Відправка сьогодні', 'Оплата при отриманні', 'Обмін розміру'] },
      en: { prompt: 'Promo for the gear store {brand}', headline: ['Gear', 'that never fails'], tagline: '{brand} — field-tested.', features: ['Field-tested quality', 'Ships today', 'Cash on delivery', 'Free size exchange'] },
    },
  }),
  'beauty-cosmetics': T('Beauty & cosmetics', 'Soft, dreamy, elegant: flowers bundle', {
    mode: 'store', preset: 'flowers', tags: ['beauty'],
    copy: {
      uk: { prompt: 'Промо б’юті-магазину {brand}', headline: ['Краса', 'щодня з {brand}'], tagline: 'Оригінальна косметика з доставкою.', features: ['Оригінальна продукція', 'Пробники до замовлень', 'Консультація', 'Швидка доставка'] },
      en: { prompt: 'Promo for the beauty store {brand}', headline: ['Everyday beauty', 'with {brand}'], tagline: 'Genuine cosmetics, delivered.', features: ['100% genuine', 'Free samples', 'Expert advice', 'Fast delivery'] },
    },
  }),
  'product-montage': T('Product photo montage', 'Media mode: your photos and clips cut to the beat with an end card', {
    mode: 'media', format: 'reels', preset: 'creator', tags: ['media'],
    copy: {
      uk: { prompt: 'Монтаж фото товарів {brand}', headline: ['{brand}', 'Нове надходження'], tagline: 'Замовляйте на сайті.', features: [] },
      en: { prompt: 'Product montage for {brand}', headline: ['{brand}', 'Just landed'], tagline: 'Shop now on our site.', features: [] },
    },
  }),
};

// Fill {brand} {product} {price} everywhere in a value (strings, arrays, objects)
export function fill(value, vars) {
  if (typeof value === 'string') return value.replace(/\{(brand|product|price)\}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m));
  if (Array.isArray(value)) return value.map((v) => fill(v, vars));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, vars)]));
  return value;
}

/**
 * Template → raw config defaults. Explicit raw keys win (shallow for look
 * keys, per-field for copy). Placeholders stay until fillTemplateCopy().
 */
export function applyTemplate(raw) {
  const tpl = raw?.template && TEMPLATES[raw.template];
  if (!raw?.template) return raw;
  if (!tpl) throw new Error(`config: unknown template "${raw.template}" (use: ${Object.keys(TEMPLATES).join(' | ')})`);
  const lang = raw.language || (/[а-яіїєґ]/i.test(raw.prompt || '') ? 'uk' : 'en');
  const c = tpl.copy[lang] || tpl.copy.en;
  const out = { ...raw };
  for (const k of ['mode', 'format', 'preset', 'style', 'music', 'motion', 'transition', 'textFx']) if (out[k] == null && tpl[k] != null) out[k] = tpl[k];
  out.prompt ||= raw.media?.title || c.prompt;
  out.headline = { kicker: raw.headline?.kicker, ...(raw.headline || {}), lines: raw.headline?.lines || c.headline };
  out.lockup = { ...(raw.lockup || {}), tagline: raw.lockup?.tagline || raw.media?.subtitle || c.tagline };
  if (!raw.features && c.features?.length) out.features = c.features;
  out.__templateCopy = true; // placeholders to fill once the site is known
  return out;
}

export function fillTemplateCopy(config, vars) {
  if (!config.__templateCopy) return config;
  // a missing product falls back to the brand, a missing price just drops out
  const clamp = (x, n) => (x && x.length > n ? `${x.slice(0, n - 1).replace(/[\s,.;:–—-]+\S*$/, '')}…` : x);
  const v = { brand: clamp(vars.brand || '', 32), product: clamp(vars.product || vars.brand || '', 32), price: vars.price || '' };
  const tidy = (x) => (typeof x === 'string' ? x.replace(/\s+([,.:;!?·—–-])(?=\s|$)/g, '$1').replace(/[·—–-]\s*$/, '').replace(/\s{2,}/g, ' ').trim() : Array.isArray(x) ? x.map(tidy) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, tidy(y)])) : x);
  for (const k of ['prompt', 'headline', 'lockup', 'features']) if (config[k]) config[k] = tidy(fill(config[k], v));
  // a line that was only "{price}" is empty without a price: drop it rather than show a gap
  if (Array.isArray(config.headline?.lines)) config.headline.lines = config.headline.lines.filter((x) => String(x || '').trim());
  if (Array.isArray(config.features)) config.features = config.features.filter((x) => (typeof x === 'string' ? x.trim() : x));
  delete config.__templateCopy;
  return config;
}

export function listTemplates() {
  return Object.entries(TEMPLATES).map(([name, t]) => ({ name, label: t.label, desc: t.desc, mode: t.mode, format: t.format || 'landscape', preset: t.preset, tags: t.tags || [] }));
}
