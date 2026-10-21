// Reusable offline DSP for the soundtrack: RBJ biquads, one-pole smoothers,
// a feed-forward compressor (optional sidechain), a lookahead true-peak
// limiter, M/S width, soft saturation and an ITU-R BS.1770 loudness meter.
// Everything works in place on Float32Arrays; a "signal" is either a mono
// Float32Array or a stereo { L, R } pair.

const TAU = Math.PI * 2;

export const dbToGain = (db) => Math.pow(10, db / 20);
export const gainToDb = (g) => 20 * Math.log10(Math.max(Math.abs(g), 1e-12));

/** Channels of a signal: [mono] or [L, R]. */
export const chans = (st) => (st instanceof Float32Array || st instanceof Float64Array ? [st] : [st.L, st.R].filter(Boolean));

/** Multiply a signal by a linear gain in place. */
export function scale(st, g) {
  if (g === 1) return st;
  for (const c of chans(st)) for (let i = 0; i < c.length; i++) c[i] *= g;
  return st;
}

/** Deep copy of a signal. */
export const copy = (st) => (st instanceof Float32Array ? Float32Array.from(st) : { L: Float32Array.from(st.L), R: Float32Array.from(st.R) });

// ── biquads (RBJ Audio EQ Cookbook) ──────────────────────────────────────

/**
 * Normalised biquad coefficients.
 * type: highpass | lowpass | peaking | lowshelf | highshelf
 */
export function biquad(type, sr, f, { q = Math.SQRT1_2, gain = 0 } = {}) {
  const w = (TAU * Math.min(Math.max(f, 1), sr * 0.49)) / sr;
  const cs = Math.cos(w);
  const sn = Math.sin(w);
  const A = Math.pow(10, gain / 40);
  const alpha = sn / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'lowpass':
      b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
      break;
    case 'highpass':
      b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; a0 = 1 + alpha; a1 = -2 * cs; a2 = 1 - alpha;
      break;
    case 'peaking':
      b0 = 1 + alpha * A; b1 = -2 * cs; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cs; a2 = 1 - alpha / A;
      break;
    case 'lowshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 - (A - 1) * cs + s); b1 = 2 * A * (A - 1 - (A + 1) * cs); b2 = A * (A + 1 - (A - 1) * cs - s);
      a0 = A + 1 + (A - 1) * cs + s; a1 = -2 * (A - 1 + (A + 1) * cs); a2 = A + 1 + (A - 1) * cs - s;
      break;
    }
    case 'highshelf': {
      const s = 2 * Math.sqrt(A) * alpha;
      b0 = A * (A + 1 + (A - 1) * cs + s); b1 = -2 * A * (A - 1 + (A + 1) * cs); b2 = A * (A + 1 + (A - 1) * cs - s);
      a0 = A + 1 - (A - 1) * cs + s; a1 = 2 * (A - 1 - (A + 1) * cs); a2 = A + 1 - (A - 1) * cs - s;
      break;
    }
    default:
      throw new Error(`dsp: unknown biquad type "${type}"`);
  }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}

/** Run one biquad over a channel in place (transposed direct form II). */
export function filter(buf, c) {
  const { b0, b1, b2, a1, a2 } = c;
  let z1 = 0;
  let z2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    buf[i] = y;
  }
  return buf;
}

/** Apply a chain of EQ bands [{ type, f, q?, gain? }] to a signal in place. */
export function eq(st, sr, bands = []) {
  for (const b of bands) {
    if (!b || ((b.type === 'peaking' || b.type.endsWith('shelf')) && !b.gain)) continue;
    const c = biquad(b.type, sr, b.f, b);
    for (const ch of chans(st)) filter(ch, c);
  }
  return st;
}

/** Tilt EQ as two shelves around a pivot: +dB brightens, −dB darkens. */
export const tilt = (db, pivot = 900) =>
  db ? [{ type: 'lowshelf', f: pivot / 4, q: 0.6, gain: -db / 2 }, { type: 'highshelf', f: pivot * 4, q: 0.6, gain: db / 2 }] : [];

// ── one-pole smoothers ───────────────────────────────────────────────────

/** Coefficient of a one-pole smoother with a time constant in ms. */
export const timeCoef = (ms, sr) => (ms > 0 ? Math.exp(-1 / ((ms / 1000) * sr)) : 0);

/** Stateful one-pole smoother: s(target) → smoothed value. */
export function smoother(ms, sr, init = 0) {
  const a = timeCoef(ms, sr);
  let y = init;
  return (x) => (y = a * y + (1 - a) * x);
}

/** One-pole low/high-pass over a channel in place (6 dB/oct). */
export function onePole(buf, sr, fc, type = 'lowpass') {
  const a = Math.exp((-TAU * fc) / sr);
  let lp = 0;
  for (let i = 0; i < buf.length; i++) {
    lp = (1 - a) * buf[i] + a * lp;
    buf[i] = type === 'lowpass' ? lp : buf[i] - lp;
  }
  return buf;
}

// ── dynamics ─────────────────────────────────────────────────────────────

// Static gain computer (dB in → gain change in dB, ≤ 0) with a soft knee.
function gainComputer(xdb, T, R, W) {
  const over = xdb - T;
  if (2 * over < -W) return 0;
  if (W > 0 && 2 * Math.abs(over) <= W) return ((1 / R - 1) * (over + W / 2) ** 2) / (2 * W);
  return (1 / R - 1) * over;
}

// Linked peak detector input: max |x| over channels (optionally high-passed).
function detector(src, sr, hp) {
  const ch = chans(src);
  const N = ch[0].length;
  const det = new Float32Array(N);
  for (const c0 of ch) {
    const c = hp ? filter(Float32Array.from(c0), biquad('highpass', sr, hp)) : c0;
    for (let i = 0; i < N; i++) {
      const a = Math.abs(c[i]);
      if (a > det[i]) det[i] = a;
    }
  }
  return det;
}

/**
 * Feed-forward compressor, in place. Linked stereo, peak detector (or RMS
 * with rms > 0 ms), soft knee, smoothing on the gain-reduction in dB.
 * key: optional sidechain signal (mono or stereo) — e.g. a kick for ducking.
 * range: maximum gain reduction in dB. mix: parallel (New York) blend.
 * Returns { maxGR } in dB (positive).
 */
export function compress(st, sr, { threshold = -18, ratio = 2, knee = 6, attack = 10, release = 120, makeup = 0, key = null, keyHP = 0, range = Infinity, mix = 1, rms = 0 } = {}) {
  const ch = chans(st);
  const N = ch[0].length;
  const det = detector(key || st, sr, keyHP);
  const ca = timeCoef(attack, sr);
  const cr = timeCoef(release, sr);
  const cm = timeCoef(rms, sr);
  const mk = makeup;
  let g = 0;
  let ms = 0;
  let maxGR = 0;
  for (let i = 0; i < N; i++) {
    let x = det[i];
    if (rms > 0) {
      ms = cm * ms + (1 - cm) * x * x;
      x = Math.sqrt(ms);
    }
    const xdb = x > 1e-6 ? 20 * Math.log10(x) : -120;
    const target = Math.max(-range, gainComputer(xdb, threshold, ratio, knee));
    g = target < g ? ca * g + (1 - ca) * target : cr * g + (1 - cr) * target;
    if (-g > maxGR) maxGR = -g;
    const lin = Math.pow(10, (g + mk) / 20);
    const k = mix === 1 ? lin : 1 - mix + mix * lin;
    for (let c = 0; c < ch.length; c++) ch[c][i] *= k;
  }
  return { maxGR };
}

// ── true peak (4× oversampled, ITU-R BS.1770 Annex 2 style) ──────────────

const TP_TAPS = 12; // per phase
const TP_PHASES = (() => {
  const out = [];
  for (let p = 1; p < 4; p++) {
    const frac = p / 4;
    const c = new Float64Array(TP_TAPS);
    let sum = 0;
    for (let j = 0; j < TP_TAPS; j++) {
      const t = j - (TP_TAPS / 2 - 1) - frac; // taps at n-5 … n+6
      const sinc = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
      const w = 0.5 + 0.5 * Math.cos((Math.PI * t) / (TP_TAPS / 2 + 0.5));
      c[j] = sinc * w;
      sum += c[j];
    }
    for (let j = 0; j < TP_TAPS; j++) c[j] /= sum;
    out.push(c);
  }
  return out;
})();

/**
 * Per-sample true-peak envelope: max over channels of |x[n]| and the three
 * interpolated points between n and n+1.
 */
export function truePeakEnvelope(st) {
  const ch = chans(st);
  const N = ch[0].length;
  const env = new Float32Array(N);
  const off = TP_TAPS / 2 - 1;
  for (const x of ch) {
    for (let n = 0; n < N; n++) {
      let m = Math.abs(x[n]);
      const lo = n - off;
      if (lo >= 0 && lo + TP_TAPS <= N) {
        for (let p = 0; p < 3; p++) {
          const c = TP_PHASES[p];
          let y = 0;
          for (let j = 0; j < TP_TAPS; j++) y += c[j] * x[lo + j];
          y = Math.abs(y);
          if (y > m) m = y;
        }
      }
      if (m > env[n]) env[n] = m;
    }
  }
  return env;
}

/** Highest true peak of a signal in dBTP. */
export function truePeak(st) {
  const env = truePeakEnvelope(st);
  let m = 0;
  for (let i = 0; i < env.length; i++) if (env[i] > m) m = env[i];
  return gainToDb(m);
}

/**
 * Lookahead brickwall limiter on the 4× true-peak estimate, in place.
 * Gain = sliding minimum of the required gain over the lookahead window,
 * one-pole release, then a box average over the window (smooth attack that
 * is fully down by the time the peak arrives). Zero latency (offline).
 * Returns { maxGR } in dB.
 */
export function limit(st, sr, { ceiling = -1, lookahead = 2, release = 80, truePeak: tp = true } = {}) {
  const ch = chans(st);
  const N = ch[0].length;
  if (!N) return { maxGR: 0 };
  const c = dbToGain(ceiling - 0.4); // the 12-tap estimate reads ~0.3 dB low against BS.1770 meters
  const req = tp ? truePeakEnvelope(st) : detector(st, sr, 0);
  for (let i = 0; i < N; i++) req[i] = req[i] > c ? c / req[i] : 1;
  const W = Math.max(1, Math.round((lookahead / 1000) * sr));
  // sliding min over [i-W+1, i] (monotonic deque) + release smoothing
  const dq = new Int32Array(N);
  let h = 0;
  let t = 0;
  const cr = timeCoef(release, sr);
  let g = 1;
  for (let i = 0; i < N; i++) {
    while (t > h && req[dq[t - 1]] >= req[i]) t--;
    dq[t++] = i;
    if (dq[h] <= i - W) h++;
    const held = req[dq[h]];
    g = held < g ? held : cr * g + (1 - cr) * held;
    req[i] = g; // reuse buffer: smoothed gain
  }
  // box average over W samples; output sample m uses avg ending at m+W-1
  let sum = 0;
  let maxGR = 0;
  const at = (k) => (k < N ? req[k] : req[N - 1]);
  for (let k = 0; k < W - 1; k++) sum += at(k);
  for (let m = 0; m < N; m++) {
    sum += at(m + W - 1);
    const gm = sum / W;
    sum -= at(m);
    for (const x of ch) x[m] *= gm;
    if (gm < 1 && -gainToDb(gm) > maxGR) maxGR = -gainToDb(gm);
  }
  return { maxGR };
}

// ── stereo / colour ──────────────────────────────────────────────────────

/**
 * M/S width in place: side × amount above `monoBelow` Hz; below it the side
 * is never widened (and narrowed with amount < 1), keeping the low end mono-safe.
 */
export function width(st, sr, amount = 1, { monoBelow = 120 } = {}) {
  if (amount === 1 || !st.R) return st;
  const { L, R } = st;
  const a = Math.exp((-TAU * monoBelow) / sr);
  const lowG = Math.min(1, amount);
  let lp = 0;
  for (let i = 0; i < L.length; i++) {
    const m = (L[i] + R[i]) * 0.5;
    const s = (L[i] - R[i]) * 0.5;
    lp = (1 - a) * s + a * lp;
    const s2 = lp * lowG + (s - lp) * amount;
    L[i] = m + s2;
    R[i] = m - s2;
  }
  return st;
}

/** Soft tanh saturation in place; unity small-signal gain. drive 0…1. */
export function saturate(st, drive = 0, mix = 1) {
  if (!(drive > 0)) return st;
  const d = 1 + drive * 3;
  for (const c of chans(st)) {
    for (let i = 0; i < c.length; i++) {
      const x = c[i];
      c[i] = x + mix * (Math.tanh(d * x) / d - x);
    }
  }
  return st;
}

// ── ITU-R BS.1770-4 integrated loudness ──────────────────────────────────

// K-weighting at any sample rate (pre-filter shelf + RLB high-pass).
function kWeighting(sr) {
  let K = Math.tan((Math.PI * 1681.974450955533) / sr);
  const Vh = Math.pow(10, 3.999843853973347 / 20);
  const Vb = Math.pow(Vh, 0.4996667741545416);
  let Q = 0.7071752369554196;
  let a0 = 1 + K / Q + K * K;
  const s1 = {
    b0: (Vh + (Vb * K) / Q + K * K) / a0,
    b1: (2 * (K * K - Vh)) / a0,
    b2: (Vh - (Vb * K) / Q + K * K) / a0,
    a1: (2 * (K * K - 1)) / a0,
    a2: (1 - K / Q + K * K) / a0,
  };
  K = Math.tan((Math.PI * 38.13547087602444) / sr);
  Q = 0.5003270373238773;
  a0 = 1 + K / Q + K * K;
  const s2 = { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  return [s1, s2];
}

/**
 * Integrated loudness (LUFS) of a mono or stereo signal: K-weighting,
 * 400 ms blocks with 75 % overlap, −70 LUFS absolute and −10 LU relative gates.
 * Returns -Infinity for silence.
 */
export function loudness(st, sr) {
  const ch = chans(st);
  const N = ch[0].length;
  if (!N) return -Infinity;
  const [s1, s2] = kWeighting(sr);
  const step = Math.max(1, Math.round(0.1 * sr));
  const nSeg = Math.ceil(N / step);
  const seg = new Float64Array(nSeg); // energy per 100 ms segment, summed over channels
  for (const c0 of ch) {
    const c = filter(filter(Float32Array.from(c0), s1), s2);
    for (let i = 0; i < N; i++) seg[(i / step) | 0] += c[i] * c[i];
  }
  const blocks = [];
  const per = 4 * step;
  if (nSeg < 4) blocks.push(seg.reduce((a, b) => a + b, 0) / N);
  else for (let j = 0; j + 4 <= nSeg && j * step + per <= N; j++) blocks.push((seg[j] + seg[j + 1] + seg[j + 2] + seg[j + 3]) / per);
  const lk = (z) => -0.691 + 10 * Math.log10(z);
  const abs = blocks.filter((z) => z > 0 && lk(z) > -70);
  if (!abs.length) return -Infinity;
  const rel = lk(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const gated = abs.filter((z) => lk(z) > rel);
  return lk(gated.reduce((a, b) => a + b, 0) / gated.length);
}
