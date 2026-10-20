// Icon library for feature badges, pins and cards: 24×24 stroke icons
// (currentColor), plus keyword matching so plain feature labels get a fitting
// icon automatically ("Free shipping" → truck, "Безпечна оплата" → shield).
const S = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${extra}>${d}</svg>`;

export const ICONS = {
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="currentColor"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2" opacity=".5"/></svg>',
  eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  heart: S('<path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z"/>'),
  truck: S('<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  shield: S('<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
  lock: S('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  card: S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>'),
  refresh: S('<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>'),
  star: S('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/>'),
  gift: S('<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S10.5 3 8 4s0 4 4 4zM12 8s1.5-5 4-4 0 4-4 4z"/>'),
  tag: S('<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>'),
  percent: S('<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>'),
  cart: S('<path d="M3 4h2l2.4 11h11L21 8H6.2"/><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/>'),
  clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  chat: S('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>'),
  phone: S('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
  leaf: S('<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="M5 19 13 11"/>'),
  sparkle: S('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  award: S('<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 7 5-3 5 3-1.5-7"/>'),
  box: S('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  ruler: S('<path d="M3 17 17 3l4 4L7 21z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/>'),
  sliders: S('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  swatch: '<svg viewBox="0 0 24 24"><circle cx="7" cy="12" r="4" fill="var(--accent, #83b735)"/><circle cx="17" cy="12" r="4" fill="var(--accent2, #c9a96e)"/><circle cx="12" cy="7" r="4" fill="#fff"/><circle cx="12" cy="17" r="4" fill="#444"/></svg>',
  globe: S('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>'),
  user: S('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  thumb: S('<path d="M7 11v10H4V11zM7 11l4-8a2 2 0 0 1 3 2l-1 5h6a2 2 0 0 1 2 2.3l-1.5 7A2 2 0 0 1 17.5 21H7"/>'),
  flame: S('<path d="M12 21c4 0 7-3 7-7 0-5-5-6-5-11-3 2-5 5-4 8-2-1-2-3-2-3-2 2-3 4-3 6 0 4 3 7 7 7z"/>'),
  search: S('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  compare: S('<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>'),
  layers: S('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
  rocket: S('<path d="M12 15 9 12c1-5 5-9 11-9 0 6-4 10-9 11z"/><path d="M9 12H5l2-4h4M12 15v4l4-2v-4M6 18l-2 2"/>'),
};

const KEYWORDS = [
  [/ship|deliver|доставк|відправ|courier|кур'?єр/i, 'truck'],
  [/secur|safe|protect|guarantee|гарант|безпеч|захист|warrant/i, 'shield'],
  [/pay|checkout|оплат|card|карт/i, 'card'],
  [/return|refund|повернен|обмін|exchange/i, 'refresh'],
  [/review|rating|відгук|рейтинг|star|зір/i, 'star'],
  [/gift|подар|bonus|бонус/i, 'gift'],
  [/sale|discount|знижк|акці|promo|%/i, 'percent'],
  [/price|ціна|tag/i, 'tag'],
  [/quick shop|cart|кошик|корзин|buy|купи/i, 'cart'],
  [/quick view|preview|перегляд/i, 'eye'],
  [/wishlist|favou?rite|обран|бажан|compare|порівн/i, 'heart'],
  [/mega ?menu|menu|меню|category|катег/i, 'menu'],
  [/filter|фільтр|sort/i, 'sliders'],
  [/swatch|colou?r|колір|кольор|variation|варіац/i, 'swatch'],
  [/support|chat|чат|підтримк|consult/i, 'chat'],
  [/mobile|phone|телефон|app/i, 'phone'],
  [/eco|organic|natural|еко|органі|натурал|plant|рослин/i, 'leaf'],
  [/fast|speed|ajax|instant|швидк|миттєв/i, 'bolt'],
  [/24\/?7|time|hours|годин|час/i, 'clock'],
  [/quality|premium|якіс|преміум|award|best/i, 'award'],
  [/size|розмір|fit|посадк/i, 'ruler'],
  [/stock|склад|pack|упаков|box/i, 'box'],
  [/world|international|global|світ|міжнарод/i, 'globe'],
  [/hot|trend|popular|хіт|популяр|тренд/i, 'flame'],
  [/search|пошук/i, 'search'],
  [/new|launch|новин|запуск/i, 'rocket'],
];

export function iconFor(label, fallbackIndex = 0) {
  const text = String(label || '');
  for (const [re, name] of KEYWORDS) if (re.test(text)) return name;
  return ['bolt', 'menu', 'eye', 'heart'][fallbackIndex % 4];
}

// A feature can be "Label" or { label, icon } (icon = name from ICONS or raw <svg…>).
export function featureIcon(feature, i = 0) {
  const label = typeof feature === 'string' ? feature : feature?.label;
  const icon = typeof feature === 'object' && feature?.icon;
  if (icon && icon.trim().startsWith('<svg')) return icon;
  return ICONS[icon] || ICONS[iconFor(label, i)];
}
