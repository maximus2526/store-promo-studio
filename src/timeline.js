// Single source of truth for timing and layout, built from the project config
// and the captured site layouts. The browser scenes AND the Node audio synth
// call configure() with the same inputs, so every hit, click and keystroke
// lands on the same frame. Exports are live bindings: read them after configure().

import { resolveFormat } from './config.js';
import { resolvePresets } from './presets/index.js';

export let FPS = 60;
export let WIDTH = 1920;
export let HEIGHT = 1080;
export let FORMAT = resolveFormat('landscape');
export let LAYOUT = null;
export let CONFIG = null;
export let COMMAND = '';
export let DURATION = 0;
export let T = null;

// tempo comes from the music preset; the beat grid (groove, end titles on the
// beat, media cuts) follows it
export let BPM = 120;
export let BEAT = 60 / BPM;
// resolved style / music / motion / quality presets for this project
export let PRESETS = resolvePresets({});
export const OFF = 1e6; // time for segments a project doesn't have (never reached)

const r2 = (x) => Math.round(x * 1000) / 1000;
const off2 = [OFF, OFF + 1];
const off3 = [OFF, OFF + 1, OFF + 2];
const off4 = [OFF, OFF + 1, OFF + 2, OFF + 3];
const off8 = off4.concat(off4.map((x) => x + 4));

// Screen-space layout for both formats. The browser mock is always laid out at
// its capture size (1480×880) and scaled as a whole, so scene 2's handoff and
// scene 3's camera can use the same numbers in 16:9 and 9:16.
export function buildLayout(format) {
  const W = format.width;
  const H = format.height;
  const compact = W < 1600;
  // feed posts (4:5, 1:1): narrow like a reel but short — pins go in a band
  // above the browser, the score card overlaps its lower half
  const feed = compact && H < 1600;
  const bScale = compact ? (W - 80) / 1480 : 1;
  const browser = {
    cx: W / 2,
    cy: compact ? (feed ? H / 2 + (H - 1080) * 0.22 : 860) : 540,
    scale: bScale,
    w: 1480 * bScale,
    h: 880 * bScale,
  };
  browser.top = browser.cy - 440 * bScale;
  browser.pageTop = browser.top + 52 * bScale;
  const plateScale = compact ? (feed ? 0.62 + (H - 1080) * 0.0006 : 0.96) : 1;
  const plate = {
    w: 960,
    h: 930,
    scale: plateScale,
    x: (W - 960) / 2,
    y: (H - 930 * plateScale) / 2,
  };
  const bTop = browser.cy - 440 * bScale;
  const pins = feed
    ? [
        { key: 'designSystem', x: 40, y: Math.max(24, bTop - 220), tx: W * 0.52, ty: bTop + 137 },
        { key: 'pageLoad', x: 40, y: Math.max(120, bTop - 120), tx: W * 0.32, ty: bTop + 277 },
        { key: 'mobile', x: W - 40 - 330, y: Math.max(24, bTop - 220), tx: W * 0.72, ty: bTop + 217 },
      ]
    : compact
    ? [
        { key: 'designSystem', x: 40, y: 110, tx: W * 0.52, ty: 700 },
        { key: 'pageLoad', x: 40, y: 280, tx: W * 0.32, ty: 840 },
        { key: 'mobile', x: 40, y: 450, tx: W * 0.72, ty: 780 },
      ]
    : [
        { key: 'designSystem', x: 70, y: 150, tx: 560, ty: 300 },
        { key: 'pageLoad', x: 90, y: 780, tx: 560, ty: 720 },
        { key: 'mobile', x: 1310, y: 120, tx: 1420, ty: 300 },
      ];
  const badges = compact
    ? [
        { icon: 'bolt', x: 40, y: 96 },
        { icon: 'menu', x: 560, y: 96 },
        { icon: 'eye', x: 40, y: 232 },
        { icon: 'heart', x: 560, y: 232 },
      ]
    : [
        { icon: 'bolt', x: 120, y: 250 },
        { icon: 'menu', x: 1470, y: 205 },
        { icon: 'eye', x: 100, y: 760 },
        { icon: 'heart', x: 1440, y: 735 },
      ];
  return {
    width: W,
    height: H,
    compact,
    browser,
    plate,
    pins,
    badges,
    // browser pose used when scene 3 takes over from scene 2
    restScale: compact ? 0.99 : 0.79,
    cardWidth: compact ? 920 : 1220,
    psi: compact ? { x: (W - 960) / 2, y: feed ? browser.cy + 20 : 1180, w: 960 } : null,
    feed,
  };
}

// Where scene 2's assembly must end so that its page matches scene 3's
// opening browser frame (browser starts at scale 0.6, then pushes in).
export function handoffPose(layout, siteWidth = 1480) {
  const K = (layout.plate.w - 42) / siteWidth;
  const scale = (0.6 * layout.browser.scale) / K;
  const pageTop = layout.browser.cy - 388 * 0.6 * layout.browser.scale;
  const centerY = layout.plate.y + layout.plate.h / 2;
  const y = pageTop - (centerY + (16 - layout.plate.h / 2) * scale);
  return { scale, y, rx: 10, ry: -16 };
}

/**
 * @param {object} config   project config (see promo.config.json)
 * @param {object[]} sites  captured layout.json per site (sites[0] = main store)
 */
export function configure(config, sites = []) {
  CONFIG = config;
  COMMAND = config.prompt;
  FORMAT = resolveFormat(config.format);
  WIDTH = FORMAT.width;
  HEIGHT = FORMAT.height;
  FPS = FORMAT.fps || 60;
  LAYOUT = buildLayout(FORMAT);
  LAYOUT.handoff = handoffPose(LAYOUT, sites[0]?.width || 1480);
  PRESETS = resolvePresets(config, sites[0]);
  BPM = PRESETS.music.bpm;
  BEAT = 60 / BPM;

  // typing speed stays constant (~60 chars/s); a longer prompt shifts everything after it
  const typeDur = Math.min(2.2, Math.max(0.7, COMMAND.length / 60));
  const d = typeDur - 1.02;
  const s1t = (x) => r2(x + (x >= 1.52 ? d : 0));
  const s1 = {
    start: 0,
    termIn: [0, 0.5],
    typeStart: 0.5,
    typeEnd: s1t(1.52),
    enter: s1t(1.62),
    spinner: s1t(1.7),
    lines: [1.76, 1.9, 1.98, 2.08, 2.16, 2.26, 2.34, 2.46].map(s1t),
    todos: [2.5, 2.54, 2.58, 2.62].map(s1t),
    checks: [2.66, 2.74, 2.82, 2.9].map(s1t),
    exit: [2.95, 3.32].map(s1t),
  };
  s1.end = s1t(3.2);

  if (config.mode === 'product') {
    T = productTimeline({ s1 });
    DURATION = T.p.end;
    return { T, DURATION, LAYOUT };
  }

  if (config.mode === 'media') {
    T = mediaTimeline(config, s1);
    DURATION = T.m.end;
    return { T, DURATION, LAYOUT };
  }

  // scene 2: fixed choreography relative to the drop
  const D = s1.end;
  const s2t = (x) => r2(D + (x - 3.2));
  const s2 = {
    start: D,
    end: s2t(7.2),
    drop: D,
    tra: [3.2, 3.325, 3.45].map(s2t),
    headers: [3.2, 3.45, 3.7].map(s2t),
    hero: s2t(3.95),
    heroImg: s2t(4.05),
    strip: s2t(4.2),
    cards: [4.25, 4.35, 4.45, 4.55].map(s2t),
    badges: [4.45, 4.7, 4.95, 5.2].map(s2t),
    mega: [4.7, 5.55].map(s2t),
    card: [5.7, 6.85].map(s2t),
    impact: s2t(5.7),
    roll: [6.7, 6.825, 6.9, 6.95, 7.0, 7.05, 7.1, 7.15].map(s2t),
    outro: [6.8, 7.25].map(s2t),
  };

  // scene 3: a sequence of optional segments, depending on what the capture found
  const H = s2.end;
  const main = sites[0] || {};
  const s3 = {
    start: r2(H - 0.1),
    hit: H,
    enter: [H - 0.1, H + 1.1].map(r2),
    sweep: [H + 0.5, H + 1.4].map(r2),
    glare: [H + 0.2, H + 1.4].map(r2),
    stickySweep: [H + 1.5, H + 2.3].map(r2),
    scroll: [H + 0.7, H + 1.95].map(r2),
    cursorIn: r2(H + 1.4),
    pins: [H + 0.8, H + 1.15, OFF].map(r2),
  };
  let c = H + 2.0;
  const hasFlow = !!(main.hover && main.quickview && main.sidecart);
  Object.assign(s3, {
    hover: hasFlow || main.hover ? r2(c) : OFF,
    quickClick: hasFlow ? r2(c + 0.4) : OFF,
    modal: hasFlow ? [c + 0.42, c + 0.85].map(r2) : off2,
    addClick: hasFlow ? r2(c + 1.2) : OFF,
    modalOut: hasFlow ? [c + 1.24, c + 1.44].map(r2) : off2,
    cart: hasFlow ? [c + 1.28, c + 1.72].map(r2) : off2,
    closeClick: hasFlow ? r2(c + 2.0) : OFF,
    cartOut: hasFlow ? [c + 2.02, c + 2.3].map(r2) : off2,
  });
  c += hasFlow ? 2.75 : main.hover ? 0.9 : 0.2;

  const hasShop = !!(main.shop && main.shopNav);
  const hasFilter = hasShop && !!main.shop.filter && !!main.shop.filteredHeight;
  Object.assign(s3, {
    shopClick: hasShop ? r2(c) : OFF,
    nav: hasShop ? [c + 0.05, c + 0.45].map(r2) : off2,
    scroll3: hasShop ? [c + 0.5, c + 1.25].map(r2) : off2,
    filterClick: hasFilter ? r2(c + 1.55) : OFF,
    filter: hasFilter ? [c + 1.6, c + 1.95].map(r2) : off2,
  });
  c += hasShop ? (hasFilter ? 2.0 : 1.4) : 0;

  // each extra store opens in its own browser tab
  s3.extra = sites.slice(1).map(() => {
    const seg = { tab: [c, c + 0.25].map(r2), switch: [c + 0.05, c + 0.45].map(r2), scroll: [c + 0.6, c + 1.7].map(r2) };
    c += 1.85;
    return seg;
  });

  const psiOn = config.pagespeed?.enabled !== false;
  s3.pins[2] = config.pins?.mobile === false ? OFF : r2(c - 0.05);
  s3.psi = psiOn ? [c, c + 0.75].map(r2) : off2;
  if (psiOn) c += 0.9;
  // end titles land on the beat grid
  const L = r2(D + Math.ceil((c - D) / BEAT - 1e-6) * BEAT);
  s3.lockup = [L, r2(L + 1)];
  s3.end = r2(L + 1);
  s3.cursorOut = s3.extra[0]?.tab[0] ?? (psiOn ? s3.psi[0] : L);

  T = { s1, s2, s3, p: null };
  DURATION = s3.end;
  return { T, DURATION, LAYOUT };
}

// Product presentation: terminal → cinematic product hero → the real product
// page in a browser (add to cart) → end titles. Shares the beat grid and the
// scene-1 block with the store film.
function productTimeline({ s1 }) {
  const D = s1.end;
  const p = {
    start: D,
    drop: D,
    image: r2(D + 0.05),
    title: r2(D + 0.45),
    price: r2(D + 0.8),
    rating: r2(D + 0.95),
    specs: [0.15, 0.38, 0.61, 0.84].map((x) => r2(D + 1.2 + x)),
    gallery: r2(D + 1.95),
    heroOut: [r2(D + 2.45), r2(D + 2.8)],
    pageIn: [r2(D + 2.75), r2(D + 3.2)],
    scroll: [r2(D + 3.2), r2(D + 3.75)],
    addClick: r2(D + 3.95),
    cart: [r2(D + 4.0), r2(D + 4.4)],
    closeClick: r2(D + 4.72),
    cartOut: [r2(D + 4.74), r2(D + 5.02)],
    out: [r2(D + 5.2), r2(D + 5.55)],
  };
  // land the lockup on the beat while the page is still leaving: no empty gap
  const L = r2(D + Math.ceil((p.out[0] - D) / BEAT) * BEAT);
  p.lockup = [L, r2(L + 1)];
  p.end = r2(L + 1.4);

  // scene 2 / 3 keep their shapes (audio and finishing layers read them)
  const s2 = {
    start: D, end: D, drop: D, tra: off3, headers: off3,
    hero: OFF, heroImg: OFF, strip: OFF, cards: off4, badges: off4,
    mega: off2, card: off2, impact: OFF, roll: off8, outro: off2,
  };
  const s3 = {
    start: p.start, hit: p.pageIn[0], enter: off2, sweep: off2, glare: off2,
    stickySweep: off2, scroll: p.scroll, cursorIn: OFF, pins: off3,
    hover: OFF, quickClick: OFF, modal: off2, addClick: p.addClick,
    modalOut: off2, cart: p.cart, closeClick: p.closeClick, cartOut: p.cartOut,
    shopClick: OFF, nav: off2, scroll3: off2, filterClick: OFF, filter: off2,
    extra: [], psi: off2, lockup: p.lockup, end: p.end, cursorOut: p.out[0],
  };
  return { s1, s2, s3, p };
}

// Media mode: a beat-cut montage from the user's own photos and clips, then
// an end card. No site capture, no terminal.
function mediaTimeline(config, s1) {
  const items = config.media?.assets?.items || [];
  const segs = [];
  let t = 0.2;
  for (const item of items) {
    // explicit timing (e.g. cut to a voiceover) wins over the beat-cut default
    if (item.start != null && item.end != null) {
      segs.push({ ...item, start: r2(item.start), end: r2(item.end), dur: r2(item.end - item.start) });
      t = item.end;
      continue;
    }
    // a clip's segment never outlasts the clip (it would freeze on its last frame)
    const dur = item.kind === 'video' ? Math.max(0.8, Math.min(3.4, (item.duration || 2.4) * 0.92)) : 2.2;
    segs.push({ ...item, start: r2(t), end: r2(t + dur), dur });
    t += dur;
  }
  const end = config.media?.end || {};
  const endStart = r2(end.start ?? (items.length ? Math.max(t + 0.15, Math.ceil(t / BEAT) * BEAT) : 0.8));
  const endCard = [endStart, r2(end.end ?? endStart + 2.6)];
  const lockup = [endCard[0], r2(endCard[0] + 1)];
  const m = { start: 0, intro: [0, 0.45], items: segs, endCard, lockup, end: endCard[1], flashes: [0.2, r2(endStart)] };

  // shapes read by the finishing/audio layers
  const s2 = {
    start: 0, end: 0, drop: 0.2, tra: off3, headers: off3, hero: OFF, heroImg: OFF,
    strip: OFF, cards: off4, badges: off4, mega: off2, card: off2, impact: OFF, roll: off8, outro: off2,
  };
  const s3 = {
    start: 0, hit: 0.2, enter: off2, sweep: off2, glare: off2, stickySweep: off2, scroll: off2,
    cursorIn: OFF, pins: off3, hover: OFF, quickClick: OFF, modal: off2, addClick: OFF, modalOut: off2,
    cart: off2, closeClick: OFF, cartOut: off2, shopClick: OFF, nav: off2, scroll3: off2, filterClick: OFF,
    filter: off2, extra: [], psi: off2, lockup, end: m.end, cursorOut: endStart,
  };
  return { s1, s2, s3, p: null, m };
}

// Deterministic keystroke times (seeded jitter) for the typing animation and
// the matching key-click sounds.
export function typeTimes() {
  const n = COMMAND.length;
  const { typeStart, typeEnd } = T.s1;
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const w = [];
  for (let i = 0; i < n; i++) w.push(0.55 + rnd() * 0.9 + (COMMAND[i] === ' ' ? 0.6 : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  const out = [];
  let acc = typeStart;
  for (let i = 0; i < n; i++) {
    acc += (w[i] / sum) * (typeEnd - typeStart);
    out.push(acc);
  }
  return out;
}

// Every downbeat from the drop to the end titles (scene pulses, kicks).
export function beats(from = T.s2.drop, to = T.s3.lockup[0]) {
  const out = [];
  for (let t = from; t < to - 1e-6; t += BEAT) out.push(+t.toFixed(4));
  return out;
}
