import { domainToUnicode } from 'node:url';
// Site-derived copy overrides, so captured projects don't keep demo defaults.

const clean = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
};

const stripEdges = (value) =>
  clean(value).replace(/^[\s.,:;!?'"«»„“”|/\\–—-]+|[\s.,:;!?'"«»„“”|/\\–—-]+$/g, '').trim();

const isUkrainian = (config) => {
  const lang = clean(config?.language).toLowerCase();
  if (lang) return lang === 'uk' || lang === 'ua' || lang.startsWith('uk-');
  return /[а-яіїєґ]/i.test(clean(config?.prompt));
};

const charLength = (value) => [...value].length;

const GENERIC_RE =
  /(?<![\p{L}\p{N}])(?:інтернет[\s-]*магазин|official\s+(?:online\s+)?store|official|online\s+store|shop|home|головна|магазин)(?![\p{L}\p{N}])/giu;

// WordPress/TasteWP installs put this boilerplate after the real site name.
const CMS_SUFFIX_RE = /\bjust another wordpress (?:site|weblog)\b.*$/i;

const GENERIC_LINE_RE =
  /^(?:home|головна|shop|магазин|store|cart|кошик|checkout|оформлення|my account|мій акаунт|blog|блог|contact|контакти|about|about us|про нас|information|інформація|wishlist|обране|search|пошук|all|all products|усі товари)$/i;

const GENERIC_HOST_RE = /^(?:internet|shop|home|магазин|головна)$/i;

const PUBLIC_SUFFIX_RE =
  /\.(?:co\.uk|com\.ua|co\.nz|co\.za|com\.au|com\.br|co\.jp|myshopify\.com|tastewp\.com|wordpress\.com|wixsite\.com|webflow\.io|com|net|org|io|shop|store|site|online|dev|app|ai|me|us|uk|de|fr|es|it|pl|ua|by|kz|ro|cz|nl|se|no|fi|dk|ca|au|nz|in|jp|br|mx|ch|at|be|pt|gr|tr|il|ae|za|edu|gov|укр|бел|срб|қаз)$/i;

const normalizeBrandPart = (value) => {
  const text = stripEdges(clean(value));
  if (!text) return '';
  return stripEdges(text.replace(CMS_SUFFIX_RE, ' ').replace(GENERIC_RE, ' '));
};

const firstText = (value) => {
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = clean(item);
      if (text) return text;
    }
    return '';
  }
  return clean(value);
};

const labels = (value) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return clean(item);
      if (item && typeof item === 'object') return firstText(item.label ?? item.title ?? item.text ?? item.name);
      return '';
    })
    .filter(Boolean);
};

const sameKey = (a, b) => {
  const norm = (value) => clean(value).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return norm(a) !== '' && norm(a) === norm(b);
};

const ogSiteName = (layout) => {
  const candidates = [
    layout?.ogSiteName,
    layout?.['og:site_name'],
    layout?.og?.site_name,
    layout?.og?.['og:site_name'],
    layout?.meta?.['og:site_name'],
    layout?.meta?.og?.site_name,
  ];
  for (const value of candidates) {
    const text = clean(value);
    if (text) return text;
  }
  return '';
};

const brandSegmentScore = (value) => {
  const words = value.split(/\s+/).filter(Boolean);
  let score = 0;
  if (charLength(value) <= 24) score += 4;
  if (words.length <= 3) score += 2;
  if (/^[\p{Lu}]/u.test(value)) score += 1;
  if (/^[\p{L}\p{N}][\p{L}\p{N}&.'’-]*$/u.test(value)) score += 2;
  return score;
};

const brandFromTitle = (title) => {
  // «Інтернет магазин … » Brand», «Brand | Tagline», «Brand — Tagline».
  const segments = clean(title)
    .split(/\s*(?:[»|•·]|::?)\s*|\s+[–—-]\s+/)
    .map((segment) => normalizeBrandPart(segment))
    .filter(Boolean);
  let best = '';
  let bestScore = -1;
  for (const segment of segments) {
    const score = brandSegmentScore(segment);
    if (score > bestScore) {
      best = segment;
      bestScore = score;
    }
  }
  return best;
};

const capitalize = (word) => {
  const lower = word.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

const brandFromHost = (url) => {
  const raw = clean(url);
  if (!raw) return '';
  let host = '';
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname;
  } catch {
    host = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').split(/[/?#]/)[0];
  }
  // IDN hosts (магазин.укр → xn--80aairftm.xn--j1amh) back to readable Unicode
  host = (domainToUnicode(host) || host).toLowerCase().replace(/^www\./, '');
  if (!host || !/\p{L}/u.test(host)) return '';
  const base = host.replace(PUBLIC_SUFFIX_RE, '');
  const words = base
    .split(/[.\-_]+/)
    .filter((word) => word && !/^xn--/.test(word) && !/^s\d+$/.test(word) && !/^www$/.test(word) && !GENERIC_HOST_RE.test(word));
  return words.map(capitalize).join(' ');
};

const brandFromName = (value) => {
  const words = clean(value).replace(/[-_.]+/g, ' ').split(' ').filter(Boolean);
  const brand = words.map(capitalize).join(' ');
  return /^woodmart$/i.test(brand) ? '' : brand;
};

// A brand is a short name. Header link texts such as "Вхід / Реєстрація",
// "+38 067 …", "Free shipping over $50" or "Logo" must never become one.
const NOT_A_BRAND_RE = /\b(logo|login|log in|sign in|sign up|register|account|cart|checkout|shipping|delivery|menu|search|home)\b|вхід|реєстрац|увійти|кабінет|кошик|корзин|доставк|пошук|меню|головна/i;
export const isPlausibleBrand = (value) => {
  const v = clean(value);
  if (!v || charLength(v) > 32) return false;
  if (/\d{3,}|[/@+]|https?:/.test(v)) return false;
  if (v.split(/\s+/).length > 4) return false;
  return !NOT_A_BRAND_RE.test(v);
};

const deriveBrand = (config, main) => {
  for (const value of [main?.brandName, main?.brand, ogSiteName(main)]) {
    const brand = brandFromTitle(value) || normalizeBrandPart(value);
    if (isPlausibleBrand(brand)) return brand;
  }
  const titleBrand = brandFromTitle(main?.title);
  if (isPlausibleBrand(titleBrand)) return titleBrand;
  const firstSite = config?.sites?.[0];
  const hostBrand = brandFromHost(typeof firstSite === 'string' ? firstSite : firstSite?.url);
  if (hostBrand) return hostBrand;
  const nameBrand = brandFromName(config?.name);
  if (nameBrand) return nameBrand;
  const configured = clean(config?.brand?.name);
  if (configured && !/^woodmart$/i.test(configured)) return configured;
  return '';
};

const siteDescription = (main) => {
  const candidates = [
    main?.description,
    main?.ogDescription,
    main?.['og:description'],
    main?.og?.description,
    main?.meta?.description,
    main?.meta?.['og:description'],
    main?.meta?.og?.description,
  ];
  for (const value of candidates) {
    let description = clean(value).replace(/^[^\p{L}\p{N}]+/u, '');
    const sentences = description.split(/(?<=[.!?])\s+/);
    if (sentences.length > 1 && /(?:інтернет[\s-]*магазин|online\s+store|official\s+store)/iu.test(sentences[0])) {
      sentences.shift();
    }
    description = sentences.join(' ');
    description = description.charAt(0).toUpperCase() + description.slice(1);
    const length = charLength(description);
    if (length < 8) continue;
    if (length > 120) description = `${[...description].slice(0, 117).join('').replace(/\s+\S*$/, '')}…`;
    return description;
  }
  return '';
};

const productData = (config, main) => {
  const fromConfig = config?.product && typeof config.product === 'object' ? config.product : {};
  const fromLayout = main?.product && typeof main.product === 'object' ? main.product : {};
  const configCategories = labels(fromConfig.categories);
  const layoutCategories = labels(fromLayout.categories);
  return {
    title: clean(fromConfig.title) || clean(fromLayout.title),
    price: clean(fromConfig.price) || clean(fromLayout.price),
    categories: configCategories.length ? configCategories : layoutCategories,
  };
};

const secondHeadlineLine = (candidates, { brand, productTitle, uk }) => {
  for (const raw of candidates) {
    const value = stripEdges(clean(raw));
    if (!value || charLength(value) > 28) continue;
    if (sameKey(value, brand) || sameKey(value, productTitle)) continue;
    if (GENERIC_LINE_RE.test(value)) continue;
    if (/woodmart/i.test(value) && !/woodmart/i.test(brand)) continue;
    return value;
  }
  return uk ? 'Нова колекція' : 'New season collection';
};

export function deriveProjectCopy(config, layouts = []) {
  const main = Array.isArray(layouts) ? layouts[0] || {} : {};
  const uk = isUkrainian(config);
  const productMode = config?.mode === 'product';
  const product = productData(config, main);
  const brand = deriveBrand(config, main) || (uk ? 'Магазин' : 'Store');

  const description = siteDescription(main);
  const tagline =
    description ||
    (uk ? `${brand} — офіційний онлайн-магазин.` : `${brand} — official online store.`);

  const nav = labels(main?.nav);
  const hero = firstText(main?.heroHeading);
  const candidates = productMode
    ? [...product.categories, hero, description, ...nav]
    : [hero, description, ...nav];
  const secondLine = secondHeadlineLine(candidates, {
    brand,
    productTitle: productMode ? product.title : '',
    uk,
  });

  const lockupTitle = productMode && product.title ? product.title : brand;
  const caption =
    productMode && product.title
      ? clean(`${product.title}${product.price ? ` — ${product.price}` : ''}`)
      : clean(tagline.toLowerCase().startsWith(brand.toLowerCase()) ? tagline : `${brand} — ${tagline}`);
  const brandTag = brand.replace(/[^\p{L}\p{N}_]/gu, '');
  const genericTags = uk ? '#Магазин #Шопінг' : '#OnlineStore #Shopping';
  const hashtags = clean([brandTag ? `#${brandTag}` : '', genericTags].filter(Boolean).join(' '));

  return {
    brand: {
      name: brand,
      watermark: [...brand.toUpperCase()].slice(0, 20).join('').trim(),
      tabSuffix: brand,
    },
    lockup: {
      title: lockupTitle,
      tagline,
    },
    headline: {
      kicker: uk ? 'Офіційний онлайн-магазин' : 'Official online store',
      lines: [brand, secondLine],
    },
    social: {
      caption,
      hashtags,
    },
  };
}
