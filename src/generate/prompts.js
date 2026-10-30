// Prompt helpers shared by every provider: image "looks" (photographic
// styles that are appended to the prompt), camera moves for video, and batch
// expansion. Pure functions, so they are testable and provider-independent.

export const LOOKS = {
  'product-photo': { label: 'Product photo', add: 'professional product photography, soft studio lighting, sharp focus, clean seamless background, high detail', negative: 'blurry, watermark, text, distorted, low quality' },
  'studio-white': { label: 'White studio', add: 'product on a pure white background, soft shadow, centered, e-commerce catalogue photo, even lighting', negative: 'clutter, colour cast, text, watermark' },
  lifestyle: { label: 'Lifestyle', add: 'natural lifestyle photo, product in use, warm daylight, shallow depth of field, authentic candid feel', negative: 'stock-photo pose, watermark, text, oversaturated' },
  'flat-lay': { label: 'Flat lay', add: 'top-down flat lay composition, styled props, neat arrangement, soft even light, editorial', negative: 'perspective distortion, messy, watermark, text' },
  macro: { label: 'Macro detail', add: 'extreme close-up macro shot, material texture, shallow depth of field, crisp detail, soft rim light', negative: 'blurry, noise, watermark, text' },
  cinematic: { label: 'Cinematic', add: 'cinematic still, dramatic lighting, film grain, anamorphic bokeh, rich colour grading, 35mm', negative: 'flat lighting, cartoon, watermark, text' },
  'ugc-phone': { label: 'UGC phone shot', add: 'casual photo taken on a smartphone, natural light, slightly imperfect framing, authentic user-generated look', negative: 'studio lighting, over-polished, watermark, text' },
  luxury: { label: 'Luxury', add: 'luxury advertising photo, dark moody background, gold highlights, elegant reflections, premium feel', negative: 'cheap, cluttered, watermark, text' },
  neon: { label: 'Neon night', add: 'night scene lit by neon signs, magenta and cyan glow, wet reflections, futuristic urban mood', negative: 'daylight, flat, watermark, text' },
  pastel: { label: 'Pastel', add: 'soft pastel colour palette, minimal set design, airy light, gentle shadows, modern aesthetic', negative: 'harsh contrast, dark, watermark, text' },
  outdoor: { label: 'Outdoor', add: 'outdoor photo in golden hour light, natural scenery, adventure mood, wide dynamic range', negative: 'indoor, flat light, watermark, text' },
  'ad-banner': { label: 'Ad banner', add: 'bold advertising visual with generous empty space for headline copy, strong focal product, vivid colours, graphic composition', negative: 'text, letters, logos, watermark, clutter' },
};

export const MOVES = {
  'push-in': { label: 'Push in', add: 'slow smooth camera push-in toward the subject', zoom: [1, 1.25], pan: [0, 0] },
  'pull-out': { label: 'Pull out', add: 'slow camera pull-out revealing the scene', zoom: [1.25, 1], pan: [0, 0] },
  'pan-left': { label: 'Pan left', add: 'smooth camera pan from right to left', zoom: [1.12, 1.12], pan: [1, -1] },
  'pan-right': { label: 'Pan right', add: 'smooth camera pan from left to right', zoom: [1.12, 1.12], pan: [-1, 1] },
  'tilt-up': { label: 'Tilt up', add: 'camera tilts up slowly', zoom: [1.12, 1.12], pan: [0, 0], tilt: [1, -1] },
  orbit: { label: 'Orbit', add: 'camera slowly orbits around the subject', zoom: [1.05, 1.18], pan: [-0.6, 0.6] },
  handheld: { label: 'Handheld', add: 'handheld camera, subtle natural shake', zoom: [1.06, 1.1], pan: [-0.3, 0.3] },
  timelapse: { label: 'Timelapse', add: 'timelapse, fast moving light and clouds, static camera', zoom: [1.02, 1.08], pan: [0, 0] },
  'slow-motion': { label: 'Slow motion', add: 'slow motion, fluid movement, high frame rate look', zoom: [1.02, 1.1], pan: [0, 0] },
  static: { label: 'Static', add: 'locked-off static camera, only the subject moves', zoom: [1, 1], pan: [0, 0] },
};

const list = (t) => Object.keys(t).join(' | ');

// Final prompt + negative for a job: look (images) / move (video) appended.
export function buildPrompt(job) {
  let prompt = String(job.prompt || '').trim();
  let negative = job.negative ? String(job.negative).trim() : '';
  if (job.look) {
    const L = LOOKS[job.look];
    if (!L) throw new Error(`generate: unknown look "${job.look}" (use: ${list(LOOKS)})`);
    prompt = `${prompt}, ${L.add}`;
    negative = [negative, L.negative].filter(Boolean).join(', ');
  }
  if (job.move) {
    const M = MOVES[job.move];
    if (!M) throw new Error(`generate: unknown move "${job.move}" (use: ${list(MOVES)})`);
    prompt = `${prompt}, ${M.add}`;
  }
  return { prompt, negative: negative || undefined };
}

// "a | b | c" or one idea per line → separate prompts (blank lines dropped)
export function expandPrompts(text) {
  return String(text || '')
    .split(/\r?\n|\s\|\s/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('#'));
}

// A ready shot list for one subject: the usual set of product visuals
// (hero, lifestyle, detail, flat lay, …), each with its look. Prompts are in
// English because that is what image models follow best.
const SHOTS = [
  { look: 'product-photo', idea: 'hero shot of {s}' },
  { look: 'lifestyle', idea: '{s} in everyday use, natural setting' },
  { look: 'macro', idea: 'close-up of the material and craftsmanship of {s}' },
  { look: 'flat-lay', idea: '{s} with complementary props' },
  { look: 'studio-white', idea: '{s} on a clean white background' },
  { look: 'cinematic', idea: 'moody cinematic scene featuring {s}' },
  { look: 'ugc-phone', idea: 'a customer showing off {s}' },
  { look: 'ad-banner', idea: 'advertising visual for {s}' },
];

export function shotList(subject, n = 4) {
  const s = String(subject || '').trim();
  if (!s) throw new Error('generate: no subject for --auto (give --prompt "what it is", or a product/brand title)');
  const count = Math.max(1, Math.min(SHOTS.length, Math.round(Number(n) || 4)));
  return SHOTS.slice(0, count).map((x) => ({ look: x.look, prompt: x.idea.replace('{s}', s) }));
}

// camera moves cycled over a set of stills (for --auto --kind video)
const AUTO_MOVES = ['push-in', 'orbit', 'pan-right', 'handheld', 'pull-out', 'pan-left'];
export const autoMove = (i) => AUTO_MOVES[i % AUTO_MOVES.length];
