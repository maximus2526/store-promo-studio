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
  'flash-sale': T('Flash sale 24h', 'Short countdown sale: hyper motion, drill beat, glitch titles', {
    mode: 'store', format: 'reels', preset: 'esports', tags: ['sale'],
    copy: {
      uk: { prompt: 'Зроби промо 24-годинного розпродажу {brand}', headline: ['Лише 24 години', '−30% у {brand}'], tagline: 'Таймер уже пішов.', features: ['Знижки до 30%', 'Лише сьогодні', 'Безкоштовна доставка', 'Кількість обмежена'] },
      en: { prompt: 'Make a 24-hour flash sale promo for {brand}', headline: ['24 hours only', '−30% at {brand}'], tagline: 'The clock is ticking.', features: ['Up to 30% off', 'Today only', 'Free shipping', 'While stocks last'] },
    },
  }),
  'new-year': T('New Year & Christmas', 'Festive pop, confetti, gift copy', {
    mode: 'store', preset: 'holidays', tags: ['seasonal', 'gifts'],
    copy: {
      uk: { prompt: 'Новорічна кампанія магазину {brand}', headline: ['З Новим роком', 'від {brand}'], tagline: 'Подарунки, що радують.', features: ['Святкове пакування', 'Доставка до 31 грудня', 'Подарункові сертифікати', 'Святкові ціни'] },
      en: { prompt: 'New Year campaign for {brand}', headline: ['Happy holidays', 'from {brand}'], tagline: 'Gifts that delight.', features: ['Festive wrapping', 'Delivery before Dec 31', 'Gift cards', 'Holiday prices'] },
    },
  }),
  'valentines': T('Valentine’s Day', 'Rose gold, soft and romantic gift promo', {
    mode: 'store', preset: 'wedding', tags: ['seasonal', 'gifts'],
    copy: {
      uk: { prompt: 'Промо до Дня закоханих для {brand}', headline: ['Для коханих', 'з любов’ю від {brand}'], tagline: 'Подаруйте більше, ніж слова.', features: ['Подарункові набори', 'Листівка в подарунок', 'Доставка 14 лютого', 'Таємна упаковка'] },
      en: { prompt: 'Valentine’s Day promo for {brand}', headline: ['For your love', 'from {brand}'], tagline: 'Give more than words.', features: ['Gift sets', 'Free card', 'Delivered on Feb 14', 'Discreet packaging'] },
    },
  }),
  'back-to-school': T('Back to school', 'Kraft paper, typewriter titles, lo-fi', {
    mode: 'store', preset: 'stationery', tags: ['seasonal', 'kids'],
    copy: {
      uk: { prompt: 'Промо «Знову до школи» для {brand}', headline: ['Знову до школи', 'усе є в {brand}'], tagline: 'Зберіть портфель за 5 хвилин.', features: ['Готові набори', 'Знижки для родин', 'Доставка за 1 день', 'Обмін без питань'] },
      en: { prompt: 'Back-to-school promo for {brand}', headline: ['Back to school', 'all at {brand}'], tagline: 'Pack the bag in five minutes.', features: ['Ready-made kits', 'Family discounts', 'Next-day delivery', 'Easy exchanges'] },
    },
  }),
  'summer-sale': T('Summer sale', 'Citrus confetti, latin groove, bouncing prices', {
    mode: 'store', preset: 'summer', tags: ['sale', 'seasonal'],
    copy: {
      uk: { prompt: 'Літній розпродаж у {brand}', headline: ['Літній розпродаж', 'в {brand}'], tagline: 'Сонце, знижки, доставка.', features: ['До −40%', 'Нові літні моделі', 'Безкоштовна доставка', 'Повернення 30 днів'] },
      en: { prompt: 'Summer sale at {brand}', headline: ['Summer sale', 'at {brand}'], tagline: 'Sun, deals, delivery.', features: ['Up to −40%', 'New summer styles', 'Free shipping', '30-day returns'] },
    },
  }),
  'cyber-monday': T('Cyber Monday', 'Tech deals: neon synthwave, scrambled titles', {
    mode: 'store', preset: 'synthwave', tags: ['sale', 'tech'],
    copy: {
      uk: { prompt: 'Кібер-понеділок у {brand}', headline: ['Cyber Monday', 'техніка дешевше в {brand}'], tagline: 'Найкращі ціни року — онлайн.', features: ['Знижки на гаджети', 'Оплата частинами', 'Офіційна гарантія', 'Доставка завтра'] },
      en: { prompt: 'Cyber Monday at {brand}', headline: ['Cyber Monday', 'tech deals at {brand}'], tagline: 'Best prices of the year, online.', features: ['Gadget deals', 'Pay in instalments', 'Official warranty', 'Next-day delivery'] },
    },
  }),
  'grand-opening': T('Grand opening', 'Offline or online store opening with festival energy', {
    mode: 'store', preset: 'festival', tags: ['store', 'launch'],
    copy: {
      uk: { prompt: 'Велике відкриття {brand}', headline: ['Велике відкриття', '{brand}'], tagline: 'Подарунки першим покупцям.', features: ['Подарунок кожному', 'Знижки відкриття', 'Розіграш призів', 'Безкоштовна доставка'] },
      en: { prompt: 'Grand opening of {brand}', headline: ['Grand opening', '{brand}'], tagline: 'Gifts for the first customers.', features: ['A gift for everyone', 'Opening deals', 'Prize draw', 'Free shipping'] },
    },
  }),
  'made-in-ukraine': T('Made in Ukraine', 'Blue and yellow, proud local brand story', {
    mode: 'store', preset: 'made-in-ua', tags: ['brand', 'local'],
    copy: {
      uk: { prompt: 'Промо українського бренду {brand}', headline: ['Зроблено в Україні', '{brand}'], tagline: 'Підтримуйте своїх — купуйте українське.', features: ['Українське виробництво', 'Чесні матеріали', 'Підтримка ЗСУ з кожного замовлення', 'Доставка по Україні'] },
      en: { prompt: 'Promo for the Ukrainian brand {brand}', headline: ['Made in Ukraine', '{brand}'], tagline: 'Support local, buy Ukrainian.', features: ['Made in Ukraine', 'Honest materials', 'Every order supports Ukraine', 'Ships worldwide'] },
    },
  }),
  'fashion-lookbook': T('Fashion lookbook', 'Noir editorial: flip titles, slow push cuts', {
    mode: 'store', preset: 'fashion', tags: ['fashion', 'collection'],
    copy: {
      uk: { prompt: 'Лукбук нової колекції {brand}', headline: ['Лукбук', 'сезону {brand}'], tagline: 'Стиль, що говорить за вас.', features: ['Нова колекція', 'Обмежені розміри', 'Примірка вдома', 'Повернення 30 днів'] },
      en: { prompt: 'Lookbook for the new {brand} collection', headline: ['The lookbook', '{brand} season'], tagline: 'Style that speaks for you.', features: ['New collection', 'Limited sizes', 'Try at home', '30-day returns'] },
    },
  }),
  'furniture-interior': T('Furniture & interior', 'Marble and gold, deep house, calm architecture feel', {
    mode: 'store', preset: 'architecture', tags: ['home'],
    copy: {
      uk: { prompt: 'Промо меблевого магазину {brand}', headline: ['Простір', 'з характером'], tagline: '{brand} — меблі, з якими живуть.', features: ['Власне виробництво', 'Доставка і збирання', 'Розстрочка 0%', 'Гарантія 5 років'] },
      en: { prompt: 'Promo for the furniture store {brand}', headline: ['Spaces', 'with character'], tagline: '{brand} — furniture you live with.', features: ['Own production', 'Delivery and assembly', '0% instalments', '5-year warranty'] },
    },
  }),
  'pet-store': T('Pet store', 'Safari colours, afrobeat, handheld camera', {
    mode: 'store', preset: 'pets', tags: ['pets'],
    copy: {
      uk: { prompt: 'Промо зоомагазину {brand}', headline: ['Усе для улюбленців', 'у {brand}'], tagline: 'Хвости задоволені.', features: ['Корми преміум-класу', 'Ветеринарна консультація', 'Доставка сьогодні', 'Бонуси за покупки'] },
      en: { prompt: 'Promo for the pet store {brand}', headline: ['Everything for pets', 'at {brand}'], tagline: 'Happy tails guaranteed.', features: ['Premium food', 'Vet advice', 'Same-day delivery', 'Loyalty rewards'] },
    },
  }),
  'wine-gourmet': T('Wine & gourmet', 'Bordeaux and gold, cinematic and slow', {
    mode: 'store', preset: 'wine', tags: ['food', 'premium'],
    copy: {
      uk: { prompt: 'Промо винного бутика {brand}', headline: ['Смак, що запам’ятовується', '{brand}'], tagline: 'Колекція від сомельє.', features: ['Добірка сомельє', 'Подарункові набори', 'Доставка в день замовлення', 'Дегустації'] },
      en: { prompt: 'Promo for the wine boutique {brand}', headline: ['A taste to remember', '{brand}'], tagline: 'A sommelier’s selection.', features: ['Sommelier picks', 'Gift sets', 'Same-day delivery', 'Tastings'] },
    },
  }),
  'candles-aroma': T('Candles & aroma', 'Lavender bokeh, ambient pads, soft blur titles', {
    mode: 'store', preset: 'candles', tags: ['home', 'gifts'],
    copy: {
      uk: { prompt: 'Промо магазину свічок {brand}', headline: ['Затишок', 'у кожному домі'], tagline: '{brand} — аромати, що зігрівають.', features: ['Натуральний віск', 'Ручна робота', 'Подарункові набори', 'Доставка по Україні'] },
      en: { prompt: 'Promo for the candle store {brand}', headline: ['Cosiness', 'in every home'], tagline: '{brand} — scents that warm.', features: ['Natural wax', 'Hand-poured', 'Gift sets', 'Fast delivery'] },
    },
  }),
  'sport-nutrition': T('Sport & nutrition', 'Lava red, drum & bass, hyper cuts', {
    mode: 'store', preset: 'sport', tags: ['sport'],
    copy: {
      uk: { prompt: 'Промо магазину спортивного харчування {brand}', headline: ['Сила', 'щодня з {brand}'], tagline: 'Тренуйтеся. Ми подбаємо про решту.', features: ['Оригінальні бренди', 'Сертифікати якості', 'Доставка за 1 день', 'Знижки для клубів'] },
      en: { prompt: 'Promo for the sports nutrition store {brand}', headline: ['Power', 'every day with {brand}'], tagline: 'You train. We handle the rest.', features: ['Genuine brands', 'Quality certified', 'Next-day delivery', 'Gym club discounts'] },
    },
  }),
  'auto-parts': T('Auto parts & tools', 'Carbon and orange, techno, whip pans', {
    mode: 'store', preset: 'automotive', tags: ['auto', 'tools'],
    copy: {
      uk: { prompt: 'Промо магазину автозапчастин {brand}', headline: ['Запчастини', 'без очікування'], tagline: '{brand} — підбір за VIN за хвилину.', features: ['Підбір за VIN', 'Оригінал і аналоги', 'Доставка сьогодні', 'Гарантія на все'] },
      en: { prompt: 'Promo for the auto parts store {brand}', headline: ['Parts', 'without the wait'], tagline: '{brand} — VIN lookup in a minute.', features: ['VIN lookup', 'OEM and aftermarket', 'Same-day shipping', 'Warranty on everything'] },
    },
  }),
  'saas-app': T('SaaS / app launch', 'Violet and lime, deep house, scrambled titles', {
    mode: 'store', preset: 'saas', tags: ['tech', 'launch'],
    copy: {
      uk: { prompt: 'Промо запуску сервісу {brand}', headline: ['Запуск', '{brand}'], tagline: 'Спробуйте безкоштовно 14 днів.', features: ['Старт за 5 хвилин', 'Інтеграції', 'Підтримка українською', 'Без кредитної картки'] },
      en: { prompt: 'Launch promo for {brand}', headline: ['Introducing', '{brand}'], tagline: 'Try it free for 14 days.', features: ['Set up in 5 minutes', 'Integrations', 'Human support', 'No credit card'] },
    },
  }),
  'restaurant-delivery': T('Restaurant delivery', 'Street-food energy: lava, hip-hop, handheld camera', {
    mode: 'store', format: 'reels', preset: 'streetfood', tags: ['food'],
    copy: {
      uk: { prompt: 'Промо доставки їжі {brand}', headline: ['Голодні?', '{brand} вже везе'], tagline: 'Гаряче за 30 хвилин.', features: ['Доставка 30 хв', 'Знижка на перше замовлення', 'Оплата онлайн', 'Працюємо до ночі'] },
      en: { prompt: 'Food delivery promo for {brand}', headline: ['Hungry?', '{brand} is on the way'], tagline: 'Hot in 30 minutes.', features: ['30-min delivery', 'First order discount', 'Pay online', 'Open late'] },
    },
  }),
  'product-review': T('Product review reel', 'One product as a short review: handheld UGC look, lo-fi', {
    mode: 'product', format: 'reels', preset: 'ugc', tags: ['product', 'ugc'],
    copy: {
      uk: { prompt: 'Огляд {product} від {brand}', headline: ['Чесний огляд', '{product}'], tagline: 'Беріть у {brand}.', features: ['Реальні фото', 'Відгуки покупців', 'Ціна {price}', 'Доставка завтра'] },
      en: { prompt: 'Honest review of {product} from {brand}', headline: ['Honest review', '{product}'], tagline: 'Get it at {brand}.', features: ['Real photos', 'Customer reviews', 'Price {price}', 'Ships tomorrow'] },
    },
  }),
  'product-sale': T('Product on sale', 'One product with its price front and centre: lava red, pop titles', {
    mode: 'product', format: 'reels', preset: 'sale', tags: ['product', 'sale'],
    copy: {
      uk: { prompt: 'Акція на {product} у {brand}', headline: ['{product}', 'лише {price}'], tagline: 'Поки є в наявності.', features: ['Ціна тижня', 'В наявності', 'Відправка сьогодні', 'Гарантія'] },
      en: { prompt: 'Deal on {product} at {brand}', headline: ['{product}', 'only {price}'], tagline: 'While stocks last.', features: ['Deal of the week', 'In stock', 'Ships today', 'Warranty'] },
    },
  }),
  'product-luxury': T('Luxury product', 'One premium product: rose gold, slow flip titles, cinematic', {
    mode: 'product', format: 'reels', preset: 'luxury2', tags: ['product', 'premium'],
    copy: {
      uk: { prompt: 'Імідж-ролик {product} від {brand}', headline: ['{product}', 'Для особливих моментів'], tagline: 'Ексклюзивно в {brand}.', features: ['Преміум матеріали', 'Подарункова коробка', 'Персональна гравіровка', 'Доставка кур’єром'] },
      en: { prompt: 'Brand film for {product} by {brand}', headline: ['{product}', 'For special moments'], tagline: 'Exclusively at {brand}.', features: ['Premium materials', 'Gift box', 'Personal engraving', 'Courier delivery'] },
    },
  }),
  'movie-trailer': T('Movie trailer', 'Store as a film trailer: noir, epic music, letterbox, iris cuts', {
    mode: 'store', preset: 'trailer', tags: ['brand', 'premium'],
    copy: {
      uk: { prompt: 'Зроби трейлер магазину {brand}', headline: ['Цієї осені', '{brand}'], tagline: 'Скоро на вашому екрані.', features: ['Прем’єра колекції', 'Обмежений показ', 'Лише онлайн', 'Не пропустіть'] },
      en: { prompt: 'Make a trailer for the {brand} store', headline: ['This fall', '{brand}'], tagline: 'Coming soon to your screen.', features: ['Collection premiere', 'Limited release', 'Online only', 'Don’t miss it'] },
    },
  }),
  'media-lifestyle': T('Lifestyle montage', 'Media mode: lifestyle photos cut to deep house with wave titles', {
    mode: 'media', format: 'reels', preset: 'breakfast', music: 'deephouse', tags: ['media', 'ugc'],
    copy: {
      uk: { prompt: 'Лайфстайл-монтаж {brand}', headline: ['{brand}', 'Кожен день'], tagline: 'Більше — на сайті.', features: [] },
      en: { prompt: 'Lifestyle montage for {brand}', headline: ['{brand}', 'Every day'], tagline: 'More on our site.', features: [] },
    },
  }),
  'media-sale': T('Sale montage', 'Media mode: product photos with punchy sale cuts and confetti', {
    mode: 'media', format: 'reels', preset: 'holidays', tags: ['media', 'sale'],
    copy: {
      uk: { prompt: 'Монтаж розпродажу {brand}', headline: ['Розпродаж', 'у {brand}'], tagline: 'Встигніть до кінця тижня.', features: [] },
      en: { prompt: 'Sale montage for {brand}', headline: ['Sale', 'at {brand}'], tagline: 'Ends this week.', features: [] },
    },
  }),
  'real-estate': T('Real estate tour', 'Media mode: property photos as a calm walkthrough — agencies, developers, rentals', {
    mode: 'media', format: 'reels', preset: 'architecture', tags: ['media', 'services', 'real-estate'],
    copy: {
      uk: { prompt: 'Тур об’єктом {brand}', headline: ['Ваш новий дім', 'від {brand}'], tagline: 'Запишіться на перегляд.', features: [] },
      en: { prompt: 'Property tour by {brand}', headline: ['Your new home', 'by {brand}'], tagline: 'Book a viewing.', features: [] },
    },
  }),
  'event-promo': T('Event / conference', 'Media mode: speakers, venue and date — conferences, concerts, festivals', {
    mode: 'media', format: 'reels', preset: 'festival', tags: ['media', 'event'],
    copy: {
      uk: { prompt: 'Анонс події {brand}', headline: ['{brand}', 'Реєстрація відкрита'], tagline: 'Кількість місць обмежена.', features: [] },
      en: { prompt: 'Event announcement for {brand}', headline: ['{brand}', 'Registration is open'], tagline: 'Seats are limited.', features: [] },
    },
  }),
  'online-course': T('Online course', 'Media mode: lessons, instructor and results — courses, schools, coaching', {
    mode: 'media', format: 'reels', preset: 'saas', tags: ['media', 'education'],
    copy: {
      uk: { prompt: 'Промо курсу {brand}', headline: ['Навчіться з {brand}', 'Старт потоку скоро'], tagline: 'Перше заняття — безкоштовно.', features: [] },
      en: { prompt: 'Promo for the {brand} course', headline: ['Learn with {brand}', 'Next cohort starts soon'], tagline: 'First lesson is free.', features: [] },
    },
  }),
  'portfolio': T('Portfolio reel', 'Media mode: best works of a designer, photographer or studio', {
    mode: 'media', format: 'reels', preset: 'fashion', tags: ['media', 'personal-brand'],
    copy: {
      uk: { prompt: 'Портфоліо {brand}', headline: ['{brand}', 'Вибрані роботи'], tagline: 'Відкрито для нових проєктів.', features: [] },
      en: { prompt: 'Portfolio of {brand}', headline: ['{brand}', 'Selected work'], tagline: 'Open for new projects.', features: [] },
    },
  }),
  'podcast-intro': T('Podcast / YouTube intro', 'Media mode, landscape: a short punchy channel or episode intro', {
    mode: 'media', format: 'landscape', preset: 'synthwave', tags: ['media', 'creator'],
    copy: {
      uk: { prompt: 'Інтро каналу {brand}', headline: ['{brand}', 'Новий випуск'], tagline: 'Підписуйтеся, щоб не пропустити.', features: [] },
      en: { prompt: 'Intro for the {brand} channel', headline: ['{brand}', 'New episode'], tagline: 'Subscribe so you don’t miss it.', features: [] },
    },
  }),
  'app-promo': T('Mobile app promo', 'Media mode: app screenshots with scrambled tech titles', {
    mode: 'media', format: 'reels', preset: 'saas', tags: ['media', 'tech'],
    copy: {
      uk: { prompt: 'Промо застосунку {brand}', headline: ['{brand}', 'Завантажуйте безкоштовно'], tagline: 'App Store та Google Play.', features: [] },
      en: { prompt: 'Promo for the {brand} app', headline: ['{brand}', 'Download for free'], tagline: 'On the App Store and Google Play.', features: [] },
    },
  }),
  'charity-fundraiser': T('Charity / fundraiser', 'Media mode: a cause, a goal and a call to donate', {
    mode: 'media', format: 'reels', preset: 'made-in-ua', tags: ['media', 'charity'],
    copy: {
      uk: { prompt: 'Збір коштів {brand}', headline: ['Разом до мети', '{brand}'], tagline: 'Кожна гривня має значення.', features: [] },
      en: { prompt: 'Fundraiser by {brand}', headline: ['Together to the goal', '{brand}'], tagline: 'Every donation counts.', features: [] },
    },
  }),
  'hiring': T('We’re hiring', 'Media mode: team photos and open roles — recruitment, employer brand', {
    mode: 'media', format: 'reels', preset: 'tools', tags: ['media', 'hr'],
    copy: {
      uk: { prompt: 'Вакансії в {brand}', headline: ['Ми шукаємо тебе', 'Команда {brand}'], tagline: 'Надсилайте резюме вже сьогодні.', features: [] },
      en: { prompt: 'Jobs at {brand}', headline: ['We’re hiring', 'Join {brand}'], tagline: 'Send your CV today.', features: [] },
    },
  }),
  'travel-agency': T('Travel & tours', 'Media mode: destinations cut to an afrobeat groove', {
    mode: 'media', format: 'reels', preset: 'pets', tags: ['media', 'travel'],
    copy: {
      uk: { prompt: 'Тури від {brand}', headline: ['Подорожуйте з {brand}', 'Гарячі тури'], tagline: 'Бронюйте зараз — вилітайте завтра.', features: [] },
      en: { prompt: 'Tours by {brand}', headline: ['Travel with {brand}', 'Last-minute deals'], tagline: 'Book today, fly tomorrow.', features: [] },
    },
  }),
  'salon-services': T('Salon & services', 'Media mode: beauty salon, barbershop, spa — before/after and booking', {
    mode: 'media', format: 'reels', preset: 'candles', tags: ['media', 'services', 'beauty'],
    copy: {
      uk: { prompt: 'Промо салону {brand}', headline: ['{brand}', 'Запис онлайн'], tagline: 'Перший візит зі знижкою.', features: [] },
      en: { prompt: 'Promo for the {brand} salon', headline: ['{brand}', 'Book online'], tagline: 'First visit discounted.', features: [] },
    },
  }),
  'gym-fitness': T('Gym & fitness club', 'Media mode: workouts and trainers, high energy', {
    mode: 'media', format: 'reels', preset: 'sport', tags: ['media', 'sport', 'services'],
    copy: {
      uk: { prompt: 'Промо фітнес-клубу {brand}', headline: ['Твоя найкраща форма', '{brand}'], tagline: 'Перше тренування — безкоштовно.', features: [] },
      en: { prompt: 'Promo for the {brand} gym', headline: ['Your best shape', '{brand}'], tagline: 'First workout is free.', features: [] },
    },
  }),
  'wedding-film': T('Wedding & love story', 'Media mode: a soft, dreamy love story or wedding teaser', {
    mode: 'media', format: 'reels', preset: 'wedding', tags: ['media', 'wedding'],
    copy: {
      uk: { prompt: 'Love story {brand}', headline: ['Наша історія', '{brand}'], tagline: 'Збережено назавжди.', features: [] },
      en: { prompt: 'Love story by {brand}', headline: ['Our story', '{brand}'], tagline: 'Kept forever.', features: [] },
    },
  }),
  'restaurant-menu': T('Restaurant menu', 'Media mode: dishes cut to a warm groove — restaurants, cafés, bars', {
    mode: 'media', format: 'reels', preset: 'cafe', tags: ['media', 'food'],
    copy: {
      uk: { prompt: 'Меню {brand}', headline: ['Смак {brand}', 'Нове меню'], tagline: 'Бронюйте столик онлайн.', features: [] },
      en: { prompt: 'Menu at {brand}', headline: ['Taste {brand}', 'New menu'], tagline: 'Book a table online.', features: [] },
    },
  }),
  'testimonials': T('Customer testimonials', 'Media mode: customer photos and quotes, trust-first', {
    mode: 'media', format: 'reels', preset: 'minimal', tags: ['media', 'trust'],
    copy: {
      uk: { prompt: 'Відгуки клієнтів {brand}', headline: ['Нам довіряють', 'клієнти {brand}'], tagline: 'Приєднуйтесь.', features: [] },
      en: { prompt: 'Customer stories for {brand}', headline: ['Trusted by', '{brand} customers'], tagline: 'Join them.', features: [] },
    },
  }),
  'before-after': T('Before / after', 'Media mode: transformation shots — repairs, cleaning, beauty, fitness', {
    mode: 'media', format: 'reels', preset: 'tools', tags: ['media', 'services'],
    copy: {
      uk: { prompt: 'До і після з {brand}', headline: ['До → після', 'з {brand}'], tagline: 'Результат, який видно.', features: [] },
      en: { prompt: 'Before and after with {brand}', headline: ['Before → after', 'with {brand}'], tagline: 'Results you can see.', features: [] },
    },
  }),
  'countdown-teaser': T('Teaser / countdown', 'Media mode: mysterious teaser before a launch — trailer music, iris cuts', {
    mode: 'media', format: 'reels', preset: 'trailer', tags: ['media', 'launch'],
    copy: {
      uk: { prompt: 'Тизер {brand}', headline: ['Скоро', '{brand}'], tagline: 'Слідкуйте за анонсом.', features: [] },
      en: { prompt: 'Teaser for {brand}', headline: ['Coming soon', '{brand}'], tagline: 'Stay tuned.', features: [] },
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
  // store / product reels come with the toolkit (media reels draw their own progress and end card)
  if (out.reels == null && tpl.format === 'reels' && tpl.mode !== 'media') out.reels = { progress: 'top', cta: true };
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
