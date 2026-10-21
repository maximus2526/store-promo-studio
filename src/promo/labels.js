// Label engine for Prom / marketplace main images.
// It turns real product attributes and description bullets into a small,
// factual set of labels: one hero number/spec plus up to three chips.

const APOS = /[\u2018\u2019\u02BC\u00B4`]/g;

export const norm = (value) =>
  String(value ?? '')
    .replace(APOS, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const keyOf = (value) =>
  norm(value)
    .replace(/,\s*[а-яa-z%]+$/u, '')
    .replace(/^pa_/, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');

export const ATTRIBUTE_ALIASES = {
  color: ['колір', 'колір товару', 'цвет', 'color', 'pa_color', 'забарвлення', 'основний колір'],
  material: ['матеріал', 'материал', 'тканина', 'ткань', 'material', 'pa_material', 'тип матеріалу', 'матеріал верху', 'матеріал корпусу', 'материал корпуса'],
  volume: ['обʼєм', "об'єм", 'обєм', 'объем', 'volume', 'pa_volume', 'літраж', 'литраж', 'місткість'],
  size: ['розмір', 'размер', 'size', 'pa_size', 'розміри', 'размеры', 'розмірна сітка'],
  shoeSize: ['розмір взуття', 'размер обуви', 'shoe size', 'pa_shoe_size', 'розмір взуття (eu)'],
  country: ['країна', 'страна', 'country', 'pa_country', 'країна виробник', 'страна производитель', 'країна походження'],
  brand: ['виробник', 'производитель', 'brand', 'pa_vyrobnyk', 'бренд', 'manufacturer', 'торгова марка'],
  kind: ['вид виробу', 'вид', 'тип', 'product_kind', 'pa_product_kind', 'категорія', 'тип товару'],
  purpose: ['призначення', 'назначение', 'purpose', 'pa_purpose', 'для кого'],
  protection: ['захист', 'protection_area', 'pa_protection_area', 'зона захисту'],
  protection_class: ['клас захисту', 'класс защиты', 'тип захисту', 'тип защиты', 'ступінь захисту', 'protection_class', 'захист від пилу'],
  mount: ['система кріплення', 'система крепления', 'mount', 'pa_systema_kriplennia', 'кріплення', 'крепление'],
  capacity: ['ємність', 'ємність акумулятора', 'ємність батареї', 'емкость', 'емкость аккумулятора', 'capacity'],
  voltage: ['напруга', 'напряжение', 'вхідна напруга', 'вихідна напруга', 'выходное напряжение', 'напряжение питания', 'живлення', 'питание', 'voltage'],
  power: ['потужність', 'мощность', 'вихідна потужність', 'power'],
  current: ['струм', 'струм заряду', 'ток', 'ток заряда', 'сила струму', 'номінальна сила струму', 'current'],
  holding: ['сила утримання', 'зусилля утримання', 'holding'],
  type: ['тип акумулятора', 'тип аккумулятора', 'тип пристрою', 'тип устройства', 'тип корпусу', 'тип токовиводу', 'тип токовывода', 'тип підключення', 'тип покриття', 'тип', 'type'],
  pattern: ['візерунок', 'рисунок', 'pattern', 'pa_patterns', 'камуфляж', 'принт'],
  condition: ['стан', 'состояние', 'condition', 'pa_condition'],
  warranty: ['гарантія', 'гарантия', 'warranty', 'pa_warranty', 'гарантійний термін', 'гарантийный срок'],
  length: ['довжина', 'длина', 'length', 'pa_dovzhyna'],
  weight: ['вага', 'вес', 'weight', 'pa_vaga', 'pa_weight'],
  insulation: ['утеплювач', 'утеплитель', 'insulation', 'pa_insulation'],
  season: ['сезон', 'season', 'pa_season'],
  gender: ['стать', 'пол', 'gender', 'pa_gender'],
  pockets: ['кишені', 'карманы', 'pockets', 'pa_pockets', 'кількість кишень'],
  hood: ['капюшон', 'hood', 'pa_hood'],
  lining: ['підкладка', 'подкладка', 'lining', 'pa_lining'],
  outer: ['зовнішній шар', 'внешний слой', 'outer_layer', 'pa_outer_layer'],
  waterproof: ['водонепроникність', 'водозахист', 'waterproof', 'pa_waterproof'],
  composition: ['склад', 'состав', 'composition', 'pa_composition'],
  fit: ['посадка', 'посадка', 'fit', 'pa_fit'],
  style: ['стиль', 'style', 'pa_style'],
};

const ALIAS = new Map();
for (const [canonical, names] of Object.entries(ATTRIBUTE_ALIASES)) {
  for (const name of names) ALIAS.set(keyOf(name), canonical);
}

export function canonicalAttribute(name) {
  return ALIAS.get(keyOf(name)) || null;
}

export function stripHtml(html) {
  return String(html ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<li[^>]*>/gi, ' • ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

// The site stores bilingual copy as [:uk]…[:ru]…[:]. Labels are Ukrainian,
// so keep the UK block when it exists and drop the service markers.
export function pickLanguage(text, lang = 'uk') {
  const raw = String(text ?? '');
  if (!raw.includes('[:')) return raw;
  const uk = raw.match(/\[:uk\]([\s\S]*?)(?:\[:ru\]|\[:\])/i);
  const ru = raw.match(/\[:ru\]([\s\S]*?)\[:\]/i);
  const block = lang === 'ru' ? ru || uk : uk || ru;
  return (block ? block[1] : raw).replace(/\[:[a-z-]*\]/gi, ' ').trim();
}

export function normalizeAttributes(attributes) {
  const out = {};
  if (!attributes) return out;
  const entries = Array.isArray(attributes)
    ? attributes.map((a) => {
        if (!a || typeof a !== 'object') return null;
        const name = a.name ?? a.label ?? a.taxonomy ?? '';
        const value = Array.isArray(a.options)
          ? a.options.filter(Boolean).join(', ')
          : a.value ?? a.option ?? '';
        return name && value ? [name, value] : null;
      })
    : Object.entries(attributes).map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value]);
  for (const entry of entries) {
    if (!entry) continue;
    const [name, value] = entry;
    const canonical = canonicalAttribute(name);
    if (!canonical) continue;
    const text = stripHtml(String(value));
    if (text && !out[canonical]) out[canonical] = text;
  }
  return out;
}

const numberIn = (value) => {
  const m = String(value ?? '').replace(',', '.').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

const cleanUnit = (value) =>
  String(value ?? '')
    .replace(/[.,;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function formatVolume(value) {
  const n = numberIn(value);
  if (n == null) return '';
  if (n < 1 || n > 300) return '';
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', '4XL', '5XL'];

export function formatSize(value) {
  const text = cleanUnit(value).replace(/\s*[-–—]\s*/g, '–');
  const letters = [...text.matchAll(/\b(XS|S|M|L|XL|XXL|XXXL|2XL|3XL|4XL|5XL)\b/gi)]
    .map((m) => m[1].toUpperCase())
    .filter((v, i, all) => all.indexOf(v) === i)
    .sort((a, b) => SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b));
  if (letters.length >= 2) return `${letters[0]}–${letters[letters.length - 1]}`;

  const numbers = [...text.matchAll(/\b(\d{2})\b/g)]
    .map((m) => Number(m[1]))
    .filter((n) => n >= 20 && n <= 60)
    .filter((v, i, all) => all.indexOf(v) === i)
    .sort((a, b) => a - b);
  if (numbers.length >= 2) return `${numbers[0]}–${numbers[numbers.length - 1]}`;
  if (letters.length === 1) return letters[0];
  if (numbers.length === 1) return String(numbers[0]);
  return '';
}

export function discountPercent(regularPrice, salePrice, price) {
  const regular = numberIn(regularPrice);
  const sale = numberIn(salePrice) || numberIn(price);
  if (regular == null || sale == null || sale <= 0 || regular <= sale) return 0;
  return Math.round((1 - sale / regular) * 100);
}

const UNIT_MAP = {
  мм: 'ММ', см: 'СМ', м: 'М', кг: 'КГ', г: 'Г', в: 'В', v: 'В', вт: 'ВТ', w: 'ВТ',
  ватт: 'ВТ', вольт: 'В', а: 'А', a: 'А', ампер: 'А', ма: 'МА', ma: 'МА', ah: 'AH',
  маг: 'МАГ', mah: 'МАГ', год: 'ГОД', міс: 'МІС', місяць: 'МІС', місяців: 'МІС', шт: 'ШТ', '%': '%',
};

const fmtNum = (value) => Number(value).toLocaleString('uk-UA', { maximumFractionDigits: 2, useGrouping: false });

export function formatMeasure(value, fallback = '') {
  const text = cleanUnit(value).replace(/,/g, '.').replace(/\s+/g, ' ');
  if (!text) return '';
  const range = text.match(/(-?\d+(?:\.\d+)?)\s*([-–—xх×])\s*(-?\d+(?:\.\d+)?)\s*([a-zA-Zа-яіїєґ%]+)?/i);
  if (range) {
    const sep = /[xх×]/.test(range[2]) ? '×' : '–';
    const unit = (range[4] || fallback).toLowerCase();
    return `${fmtNum(range[1])}${sep}${fmtNum(range[3])} ${UNIT_MAP[unit] || unit.toUpperCase()}`.trim();
  }
  const match = text.match(/(-?\d+(?:\.\d+)?)\s*([a-zA-Zа-яіїєґ%]+)?/i);
  if (!match) return text.toUpperCase();
  const unit = (match[2] || fallback).toLowerCase();
  return `${fmtNum(match[1])} ${UNIT_MAP[unit] || unit.toUpperCase()}`.trim();
}

export function formatSeason(value) {
  const text = norm(value);
  const spring = /весн/.test(text);
  const summer = /літ|лет/.test(text);
  const autumn = /осін|осен/.test(text);
  const winter = /зим/.test(text);
  const count = [spring, summer, autumn, winter].filter(Boolean).length;
  if (count >= 3) return '3 СЕЗОНИ';
  if (count === 2) return 'ДЕМІСЕЗОН';
  if (winter) return 'ЗИМА';
  if (summer) return 'ЛІТО';
  if (spring) return 'ВЕСНА';
  if (autumn) return 'ОСІНЬ';
  return '';
}

const shortValue = (value, max = 24) => {
  const text = cleanUnit(value);
  if (!text) return '';
  const first = text.split(/\s*[/;|]\s*|\s*,\s*/)[0] || text;
  return first.length > max ? `${first.slice(0, max - 1).trim()}…` : first;
};

const shortMaterial = (value, max = 18) => {
  const text = cleanUnit(value);
  if (!text) return '';
  const first = text.split(/\s*[/;|]\s*/)[0] || text;
  return first.length > max ? `${first.slice(0, max - 1).trim()}…` : first;
};

const modelWord = (title, brand) => {
  const words = String(title || '')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
    .filter((w) => w.length > 1);
  if (brand && words.some((w) => norm(w) === norm(brand))) return brand;
  return words.find((w) => /^[A-Z][\p{L}\p{N}-]+$/u.test(w)) || words.slice(0, 2).join(' ') || brand || '';
};

const TITLE_KINDS = [
  [/плитонос/i, 'ПЛИТОНОСКА'],
  [/сумка[- ]?баул|баул/i, 'СУМКА-БАУЛ'],
  [/рюкзак|наплічник/i, 'РЮКЗАК'],
  [/китель|кітель/i, 'КІТЕЛЬ'],
  [/костюм|комплект/i, 'КОМПЛЕКТ'],
  [/штани|брюки|джогер/i, 'ШТАНИ'],
  [/шорти/i, 'ШОРТИ'],
  [/куртка|бомбер|вітровка|ветровка/i, 'КУРТКА'],
  [/жилетка|жилет/i, 'ЖИЛЕТКА'],
  [/футболка|термофутболка|лонгслів|лонгслив/i, 'ФУТБОЛКА'],
  [/сорочка|убакс|ubacs/i, 'СОРОЧКА'],
  [/термобілизна|термобелье/i, 'ТЕРМОБІЛИЗНА'],
  [/черевики|кросівки|бот/i, 'ВЗУТТЯ'],
  [/панама/i, 'ПАНАМА'],
  [/бейсболка|кепка/i, 'БЕЙСБОЛКА'],
  [/шапка|шапк/i, 'ШАПКА'],
  [/баф|buff/i, 'БАФ'],
  [/маска|балаклава/i, 'МАСКА'],
  [/сумка/i, 'СУМКА'],
  [/чохол|чехол/i, 'ЧОХОЛ'],
  [/пояс|ремен/i, 'ПОЯС'],
  [/підсумок/i, 'ПІДСУМОК'],
  [/рукавиц|перчат/i, 'РУКАВИЦІ'],
  [/бронежилет/i, 'БРОНЕЖИЛЕТ'],
  [/наколінник|налокітник/i, 'ЗАХИСТ'],
  [/аптечк/i, 'АПТЕЧКА'],
  [/дощовик|дождевик/i, 'ДОЩОВИК'],
  [/фліс|флис/i, 'ФЛІСКА'],
  [/акумулятор|аккумулятор|батарея|акб/i, 'АКУМУЛЯТОР'],
  [/блок питания|джерело живлення|источник питания/i, 'БЛОК ЖИВЛЕННЯ'],
  [/замок/i, 'ЗАМОК'],
  [/клавіатур|клавиатур/i, 'КЛАВІАТУРА'],
  [/камера|відеоспостереження|видеонаблюдение/i, 'КАМЕРА'],
  [/інвертор|инвертор/i, 'ІНВЕРТОР'],
  [/зарядн|зарядний/i, 'ЗАРЯДНИЙ ПРИСТРІЙ'],
  [/кабель/i, 'КАБЕЛЬ'],
  [/комутатор/i, 'КОМУТАТОР'],
  [/роутер|маршрутизатор/i, 'РОУТЕР'],
  [/сонячн|солнечн/i, 'СОНЯЧНА ПАНЕЛЬ'],
  [/ліхтар|фонар/i, 'ЛІХТАР'],
  [/навушник|беруші|беруши/i, 'НАВУШНИКИ'],
];

export function productKind(product, attributes) {
  const explicit = cleanUnit(attributes.kind || attributes.protection);
  const generic = /тактичн|військов|военн|для загального|загальн|спецодяг|аксесуар|інше|другое/i.test(explicit);
  if (explicit && explicit.length <= 28 && !generic) return explicit.toUpperCase();
  const categories = (product.categories || []).map((c) => (typeof c === 'string' ? c : c?.name)).filter(Boolean);
  const haystack = `${product.title || ''} ${categories.join(' ')}`;
  for (const [re, kind] of TITLE_KINDS) if (re.test(haystack)) return kind;
  const genericCategory = /^(новинки|новинка|залишки|акції|акции|распродажа|sale|без категорії|інше|разное)$/i;
  const category = categories.find((c) => !genericCategory.test(c.trim())) || categories[0];
  return category ? category.toUpperCase().slice(0, 24) : 'ТОВАР';
}

const FEATURE_RULES = [
  {
    key: 'material',
    re: /(cordura)\s*(\d{3,4})\s*d?\b/i,
    value: (m) => `CORDURA ${m[2]}D`,
    caption: 'МАТЕРІАЛ',
    priority: 96,
  },
  {
    key: 'material',
    re: /(oxford)\s*(\d{3,4})\s*d?\b/i,
    value: (m) => `OXFORD ${m[2]}D`,
    caption: 'МАТЕРІАЛ',
    priority: 95,
  },
  {
    key: 'waterproof',
    re: /водонепроник|водовідштовх|водозахист|waterproof|dwr/i,
    value: () => 'ВОДОНЕПРОНИКНИЙ',
    caption: 'ЗАХИСТ ВІД ВОЛОГИ',
    priority: 88,
  },
  {
    key: 'molle',
    re: /\bmolle\b/i,
    value: () => 'MOLLE',
    caption: 'МОДУЛЬНЕ КРІПЛЕННЯ',
    priority: 84,
  },
  {
    key: 'seams',
    re: /посилен\w*\s+шв|посилені шви|усиленн\w*\s+шов|reinforced\s+seams?/i,
    value: () => 'ПОСИЛЕНІ ШВИ',
    caption: 'МІЦНІСТЬ',
    priority: 76,
  },
  {
    key: 'mesh',
    re: /3d[\s-]?сітк|3d[\s-]?сетк|3d[\s-]?mesh/i,
    value: () => '3D-СІТКА',
    caption: 'ВЕНТИЛЯЦІЯ',
    priority: 72,
  },
  {
    key: 'evac',
    re: /евакуаційн\w*\s+петл|эвакуационн\w*\s+петл/i,
    value: () => 'ЕВАКУАЦІЙНА ПЕТЛЯ',
    caption: 'БЕЗПЕКА',
    priority: 66,
  },
  {
    key: 'adjust',
    re: /регулюван\w*|регулиров\w*/i,
    value: () => 'РЕГУЛЮВАННЯ',
    caption: 'ПОСАДКА',
    priority: 58,
  },
];

const FABRIC_RULES = [
  [/rip[\s-]?stop|ріп[\s-]?стоп/i, 'РІП-СТОП', 'ТКАНИНА', 92],
  [/softshell|софтшел/i, 'SOFTSHELL', 'ТКАНИНА', 90],
  [/таслан|taslan/i, 'ТАСЛАН', 'ТКАНИНА', 88],
  [/плащівк|плащевк/i, 'ПЛАЩІВКА', 'ТКАНИНА', 86],
  [/coolmax/i, 'COOLMAX', 'ТКАНИНА', 84],
  [/мембран/i, 'МЕМБРАНА', 'ЗАХИСТ', 74],
  [/фліс|флис|fleece/i, 'ФЛІС', 'УТЕПЛЮВАЧ', 70],
];

export function extractFeatures(product, attributes, text, lang = 'uk') {
  const uk = lang !== 'ru';
  const features = [];
  const push = (feature) => {
    if (!feature || features.some((f) => norm(f.value) === norm(feature.value))) return;
    features.push(feature);
  };

  const material = cleanUnit(attributes.material);
  if (material) {
    const m = material.match(/(cordura|oxford)\s*(\d{3,4})\s*d?/i);
    const genericMaterial = /пластик|метал|сталь|скло|алюмін|abs|pvc/i.test(material);
    push({
      key: 'material',
      value: m ? `${m[1].toUpperCase()} ${m[2]}D` : shortMaterial(material).toUpperCase(),
      caption: uk ? 'МАТЕРІАЛ' : 'МАТЕРИАЛ',
      priority: genericMaterial ? 40 : 96,
      source: 'attribute:material',
    });
  }

  for (const rule of FEATURE_RULES) {
    const m = text.match(rule.re);
    if (!m) continue;
    push({
      key: rule.key,
      value: rule.value(m),
      caption: uk ? rule.caption : rule.caption,
      priority: rule.priority,
      source: 'description',
    });
  }

  for (const [re, value, caption, priority] of FABRIC_RULES) {
    if (!re.test(text) && !re.test(material)) continue;
    push({ key: 'material', value, caption, priority, source: 'description' });
  }

  const outer = cleanUnit(attributes.outer);
  if (outer && (!material || !norm(material).includes(norm(outer)))) {
    push({ key: 'outer', value: outer.toUpperCase(), caption: uk ? 'ЗОВНІШНІЙ ШАР' : 'ВНЕШНИЙ СЛОЙ', priority: 78, source: 'attribute:outer' });
  }

  const pockets = numberIn(attributes.pockets);
  if (pockets != null && pockets >= 2) {
    push({ key: 'pockets', value: `${pockets} КИШЕНЬ`, caption: uk ? 'КИШЕНІ' : 'КАРМАНЫ', priority: 68, source: 'attribute:pockets' });
  }

  const lining = cleanUnit(attributes.lining);
  if (lining && !features.some((f) => f.value === lining.toUpperCase())) {
    push({ key: 'lining', value: lining.toUpperCase(), caption: uk ? 'ПІДКЛАДКА' : 'ПОДКЛАДКА', priority: 62, source: 'attribute:lining' });
  }

  const insulation = cleanUnit(attributes.insulation);
  if (insulation && !features.some((f) => f.value === insulation.toUpperCase())) {
    push({ key: 'insulation', value: insulation.toUpperCase(), caption: uk ? 'УТЕПЛЮВАЧ' : 'УТЕПЛИТЕЛЬ', priority: 60, source: 'attribute:insulation' });
  }

  const season = formatSeason(attributes.season);
  if (season) {
    push({ key: 'season', value: season, caption: uk ? 'СЕЗОН' : 'СЕЗОН', priority: 48, source: 'attribute:season' });
  }

  if (attributes.waterproof && /так|yes|водонепроник|водозахист/i.test(attributes.waterproof)) {
    push({ key: 'waterproof', value: 'ВОДОНЕПРОНИКНИЙ', caption: uk ? 'ЗАХИСТ ВІД ВОЛОГИ' : 'ЗАЩИТА ОТ ВЛАГИ', priority: 88, source: 'attribute:waterproof' });
  }

  if (attributes.mount && /molle/i.test(attributes.mount)) {
    push({ key: 'molle', value: 'MOLLE', caption: uk ? 'МОДУЛЬНЕ КРІПЛЕННЯ' : 'МОДУЛЬНОЕ КРЕПЛЕНИЕ', priority: 84, source: 'attribute:mount' });
  }

  const capacity = cleanUnit(attributes.capacity);
  if (capacity) {
    const unit = numberIn(capacity) >= 1000 ? 'МАГ' : 'AH';
    push({ key: 'capacity', value: formatMeasure(capacity, unit), caption: uk ? 'ЄМНІСТЬ' : 'ЕМКОСТЬ', priority: 108, source: 'attribute:capacity' });
  }

  const power = cleanUnit(attributes.power);
  if (power) {
    push({ key: 'power', value: formatMeasure(power, 'ВТ'), caption: uk ? 'ПОТУЖНІСТЬ' : 'МОЩНОСТЬ', priority: 107, source: 'attribute:power' });
  }

  const holding = cleanUnit(attributes.holding);
  if (holding) {
    push({ key: 'holding', value: formatMeasure(holding, 'КГ'), caption: uk ? 'УТРИМАННЯ' : 'УДЕРЖАНИЕ', priority: 106, source: 'attribute:holding' });
  }

  const voltage = cleanUnit(attributes.voltage);
  if (voltage) {
    push({ key: 'voltage', value: formatMeasure(voltage, 'В'), caption: uk ? 'НАПРУГА' : 'НАПРЯЖЕНИЕ', priority: 100, source: 'attribute:voltage' });
  }

  const current = cleanUnit(attributes.current);
  if (current) {
    const unit = numberIn(current) >= 100 ? 'МА' : 'А';
    push({ key: 'current', value: formatMeasure(current, unit), caption: uk ? 'СТРУМ' : 'ТОК', priority: 99, source: 'attribute:current' });
  }

  const protectionClass = cleanUnit(attributes.protection_class);
  if (protectionClass) {
    push({ key: 'protection_class', value: protectionClass.toUpperCase(), caption: uk ? 'ЗАХИСТ' : 'ЗАЩИТА', priority: 98, source: 'attribute:protection_class' });
  }

  const type = shortValue(attributes.type, 18).split(/\s+/)[0];
  const genericType = /^(замки|аксесуари|аксессуары|жіноча|женская|чоловіча|мужская|тактичні|тактические|військові|военные|новинки|інше|разное)$/i;
  const kind = productKind(product, attributes);
  if (type && !genericType.test(type) && !norm(type).startsWith(norm(kind))) {
    push({ key: 'type', value: type.toUpperCase(), caption: uk ? 'ТИП' : 'ТИП', priority: 74, source: 'attribute:type' });
  }

  const length = cleanUnit(attributes.length);
  if (length) {
    push({ key: 'length', value: formatMeasure(length, 'СМ'), caption: uk ? 'ДОВЖИНА' : 'ДЛИНА', priority: 54, source: 'attribute:length' });
  }

  const weight = cleanUnit(attributes.weight);
  if (weight && numberIn(weight) != null) {
    push({ key: 'weight', value: formatMeasure(weight, 'КГ'), caption: uk ? 'ВАГА' : 'ВЕС', priority: 56, source: 'attribute:weight' });
  }

  const warranty = cleanUnit(attributes.warranty);
  if (warranty && /\d/.test(warranty)) {
    push({ key: 'warranty', value: formatMeasure(warranty, 'МІС'), caption: uk ? 'ГАРАНТІЯ' : 'ГАРАНТИЯ', priority: 52, source: 'attribute:warranty' });
  }

  const purpose = cleanUnit(attributes.purpose);
  if (purpose && /зсу|військов|армі|тактич|служб/i.test(purpose)) {
    push({ key: 'purpose', value: purpose.toUpperCase(), caption: uk ? 'ПРИЗНАЧЕННЯ' : 'НАЗНАЧЕНИЕ', priority: 50, source: 'attribute:purpose' });
  }

  return features.sort((a, b) => b.priority - a.priority);
}

const BANNED = /найкращ|наилучш|100\s*%|№\s*1|топ\s*№|хіт|хит|prom рекомендує|краща пропозиція|лучшее предложение|лідер продаж|лидер продаж/i;

export function isHonest(label, config) {
  const text = `${label.value || ''} ${label.caption || ''}`;
  if (BANNED.test(text)) return false;
  const custom = config?.claims?.banned;
  if (Array.isArray(custom) && custom.some((word) => text.toLowerCase().includes(String(word).toLowerCase()))) return false;
  return true;
}

export function buildLabels(product, config = {}) {
  const lang = config.language || 'uk';
  const attributes = normalizeAttributes(product.attributes);
  const short = stripHtml(pickLanguage(product.shortDescription, lang));
  const description = stripHtml(pickLanguage(product.description, lang));
  const title = stripHtml(pickLanguage(product.title, lang));
  const text = `${title} ${short} ${description}`;
  const features = extractFeatures(product, attributes, text, lang);

  const kind = productKind(product, attributes);
  const clothing = /ШТАНИ|КУРТКА|КІТЕЛЬ|КОМПЛЕКТ|СОРОЧКА|ФУТБОЛКА|ШОРТИ|ТЕРМОБІЛИЗНА|ЖИЛЕТКА|ДОЩОВИК|ФЛІСКА/.test(kind);
  const volume = formatVolume(attributes.volume);
  const size = formatSize(attributes.size || attributes.shoeSize);
  const discount = discountPercent(product.regularPrice, product.salePrice, product.price);
  const showDiscount = config.labels?.showDiscount !== false;

  const heroes = [];
  if (volume) heroes.push({ key: 'volume', value: volume, unit: lang === 'ru' ? 'Л' : 'Л', caption: lang === 'ru' ? 'ОБЪЕМ' : "ОБ'ЄМ", priority: 110, source: 'attribute:volume' });
  if (size) heroes.push({ key: 'size', value: size, unit: '', caption: lang === 'ru' ? 'РАЗМЕРЫ' : 'РОЗМІРИ', priority: clothing ? 100 : 70, source: 'attribute:size' });
  if (discount >= 15 && showDiscount) heroes.push({ key: 'discount', value: `-${discount}%`, unit: '', caption: lang === 'ru' ? 'СКИДКА' : 'ЗНИЖКА', priority: 94, source: 'price' });
  const materialFeature = features.find((f) => f.key === 'material');
  if (materialFeature && materialFeature.priority >= 80) {
    const m = materialFeature.value.match(/^(CORDURA|OXFORD)\s*(\d{3,4}D)$/i);
    heroes.push({
      key: 'material',
      value: m ? m[1].toUpperCase() : materialFeature.value,
      unit: m ? m[2].toUpperCase() : '',
      caption: lang === 'ru' ? 'МАТЕРИАЛ' : 'МАТЕРІАЛ',
      priority: 90,
      source: materialFeature.source,
    });
  }

  for (const [key, priority] of [['capacity', 108], ['power', 107], ['holding', 106], ['voltage', 100], ['current', 99], ['protection_class', 98], ['pockets', 82]]) {
    const feature = features.find((f) => f.key === key);
    if (feature) heroes.push({ key, value: feature.value, unit: '', caption: feature.caption, priority, source: feature.source });
  }

  heroes.sort((a, b) => b.priority - a.priority);
  const hero = heroes.find((h) => isHonest(h, config)) || null;
  const corner = discount >= 15 && showDiscount && hero?.key !== 'discount'
    ? { key: 'discount', value: `-${discount}%`, unit: '', caption: lang === 'ru' ? 'СКИДКА' : 'ЗНИЖКА', source: 'price' }
    : null;

  const chips = [];
  for (const feature of features) {
    if (chips.length >= (config.labels?.maxChips ?? 3)) break;
    if (feature.key === hero?.key) continue;
    if (!isHonest(feature, config)) continue;
    chips.push({ key: feature.key, value: feature.value, caption: feature.caption, source: feature.source });
  }

  if (chips.length < (config.labels?.maxChips ?? 3) && volume && hero?.key !== 'volume') {
    chips.push({ key: 'volume', value: `${volume} Л`, caption: lang === 'ru' ? 'ОБЪЕМ' : "ОБ'ЄМ", source: 'attribute:volume' });
  }
  if (chips.length < (config.labels?.maxChips ?? 3) && size && hero?.key !== 'size') {
    chips.push({ key: 'size', value: size, caption: lang === 'ru' ? 'РАЗМЕРЫ' : 'РОЗМІРИ', source: 'attribute:size' });
  }
  if (chips.length < (config.labels?.maxChips ?? 3)) {
    const pattern = shortValue(attributes.pattern || attributes.color);
    if (pattern) chips.push({ key: 'pattern', value: pattern.toUpperCase(), caption: lang === 'ru' ? 'ЦВЕТ' : 'КОЛІР', source: 'attribute:color' });
  }

  const unique = [];
  for (const chip of chips) {
    if (!chip.value) continue;
    if (unique.some((c) => c.key === chip.key && c.value === chip.value)) continue;
    unique.push(chip);
  }
  const finalChips = unique.slice(0, config.labels?.maxChips ?? 3);

  const brand = cleanUnit(attributes.brand)
    .replace(/\bno brand\b|без бренду|немає бренду/gi, '')
    .replace(/\s*[,/]\s*$/, '')
    .trim();
  const color = shortValue(attributes.color || attributes.pattern);
  const model = [brand, color].filter(Boolean).join(' · ') || kind;
  const modelName = modelWord(title, brand);
  const titleShort = title.split(/\s+/).slice(0, 2).join(' ');
  const headlineBase = brand && norm(title).includes(norm(brand))
    ? brand
    : modelName && /^[A-Z0-9-]+$/.test(modelName)
      ? modelName
      : titleShort || brand || kind;
  const heroText = hero && ['volume', 'size', 'discount'].includes(hero.key) ? ` ${hero.value}` : '';
  const headline = `${headlineBase}${heroText}`.trim() || titleShort;
  const country = cleanUnit(attributes.country);
  const madeInUa = /україн|ukraine|^ua$/i.test(country);
  const topRight = madeInUa
    ? { type: 'ua', text: lang === 'ru' ? 'СДЕЛАНО В УКРАИНЕ' : 'ЗРОБЛЕНО В УКРАЇНІ' }
    : country
      ? { type: 'text', text: country.toUpperCase() }
      : { type: 'text', text: '' };

  const warnings = [];
  if (!hero) warnings.push('no_hero_label');
  if (!finalChips.length) warnings.push('no_chips');
  if (!product.images?.[0]?.src) warnings.push('no_source_image');
  if (/(під|для)\s+магазин|набо[їи]|патрон|боєприпас|збро[яі]|гранат|снаряд|\bammo\b|\bmagazine\b|\bweapon\b/i.test(text)) {
    warnings.push('weapon_or_ammo_risk');
  }

  return {
    hero,
    corner,
    chips: finalChips,
    kind,
    model,
    headline,
    topRight,
    madeInUa,
    attributes,
    warnings,
  };
}
