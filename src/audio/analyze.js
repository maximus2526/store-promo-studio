// Analyse a user's own music for beat-synced editing: tempo (BPM), the first
// downbeat, integrated loudness and duration. Decodes with ffmpeg (spawned
// directly, no shell) to raw f32le and works on an onset-strength envelope.
import { spawn } from 'node:child_process';
import { loudness } from './dsp.js';

const SR = 22050; // analysis rate: plenty for onsets and loudness
const WIN = 1024; // ~46 ms
const HOP = 256; // ~11.6 ms → ~86 frames/s
const FPS = SR / HOP;

/**
 * Decode any ffmpeg-readable file to interleaved Float32 PCM.
 * Resolves { data, channels, sampleRate, duration } (duration from the
 * container header when available).
 */
export function decode(file, { sampleRate = SR, channels = 2, maxSeconds = 900 } = {}) {
  return new Promise((resolve, reject) => {
    const args = ['-hide_banner', '-nostdin', '-i', String(file), '-vn', '-t', String(maxSeconds), '-ac', String(channels), '-ar', String(sampleRate), '-f', 'f32le', '-'];
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let bytes = 0;
    let err = '';
    p.stdout.on('data', (d) => {
      chunks.push(d);
      bytes += d.length;
    });
    p.stderr.on('data', (d) => {
      if (err.length < 64000) err += d;
    });
    p.on('error', (e) => reject(new Error(`analyze: cannot run ffmpeg (${e.message})`)));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`analyze: ffmpeg failed on ${file}: ${err.trim().split('\n').slice(-3).join(' ')}`));
      const n = Math.floor(bytes / 4);
      const data = new Float32Array(n);
      const u8 = new Uint8Array(data.buffer);
      let off = 0;
      for (const c of chunks) {
        const take = Math.min(c.length, n * 4 - off);
        if (take <= 0) break;
        u8.set(c.subarray(0, take), off);
        off += take;
      }
      const m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err);
      const header = m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0;
      resolve({ data, channels, sampleRate, duration: header || n / channels / sampleRate });
    });
  });
}

// ── radix-2 FFT (in place, real input in re, im = 0) ─────────────────────
function makeFFT(n) {
  const bits = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r = (r << 1) | ((i >> b) & 1);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  return (re, im) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let s = 0; s < n; s += size) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * step];
          const wi = sin[k * step];
          const a = s + k;
          const b = a + half;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
  };
}

/**
 * Onset features of a mono signal at SR: spectral flux on log magnitudes
 * (full band and < 150 Hz), plus 16 log-spaced band energies per frame for
 * harmonic-change novelty. Frame f is centred at (f·HOP + WIN/2) / SR.
 */
export function onsetEnvelope(mono) {
  const F = Math.max(0, Math.floor((mono.length - WIN) / HOP) + 1);
  const fft = makeFFT(WIN);
  const re = new Float64Array(WIN);
  const im = new Float64Array(WIN);
  const win = new Float64Array(WIN).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  const K = WIN / 2 + 1;
  const kLow = Math.max(2, Math.round((150 * WIN) / SR));
  const NB = 16;
  const edges = Array.from({ length: NB + 1 }, (_, b) => Math.round((60 * Math.pow(8000 / 60, b / NB) * WIN) / SR));
  let prev = new Float64Array(K);
  let cur = new Float64Array(K);
  const flux = new Float32Array(F);
  const low = new Float32Array(F);
  const bands = new Float32Array(F * NB);
  for (let f = 0; f < F; f++) {
    const o = f * HOP;
    for (let i = 0; i < WIN; i++) {
      re[i] = mono[o + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    let s = 0;
    let sl = 0;
    for (let k = 0; k < K; k++) {
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]) / WIN;
      const v = Math.log1p(1000 * mag);
      cur[k] = v;
      const d = v - prev[k];
      if (d > 0 && f > 0) {
        s += d;
        if (k <= kLow) sl += d;
      }
    }
    flux[f] = s;
    low[f] = sl;
    for (let b = 0; b < NB; b++) {
      let e = 0;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) e += cur[k];
      bands[f * NB + b] = e / Math.max(1, edges[b + 1] - edges[b]);
    }
    [prev, cur] = [cur, prev];
  }
  return { flux: normalise(flux), low: normalise(low), bands, NB, frames: F };
}

// subtract a ~0.5 s moving average, half-wave rectify, scale to unit std
function normalise(x) {
  const N = x.length;
  const W = Math.round(FPS * 0.25);
  const out = new Float32Array(N);
  const pre = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) pre[i + 1] = pre[i] + x[i];
  let ss = 0;
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - W);
    const b = Math.min(N, i + W + 1);
    const v = Math.max(0, x[i] - (pre[b] - pre[a]) / (b - a));
    out[i] = v;
    ss += v * v;
  }
  const sd = Math.sqrt(ss / Math.max(1, N)) || 1;
  for (let i = 0; i < N; i++) out[i] /= sd;
  return out;
}

const at = (env, x) => {
  const i = Math.round(x);
  return i >= 0 && i < env.length ? env[i] : 0;
};

/**
 * Tempo from the onset envelope: autocorrelation with harmonic reinforcement
 * (lags ×2, ×4) and a log-normal prior around 120 BPM (resolves half/double
 * tempo), restricted to 60–180 BPM, then a fine comb search for BPM + phase.
 * Returns { bpm, phase (frames), confidence }.
 */
export function estimateTempo(env, { min = 60, max = 180 } = {}) {
  const F = env.length;
  const minLag = Math.floor((FPS * 60) / max);
  const maxLag = Math.ceil((FPS * 60) / min);
  const top = Math.min(F - 1, 4 * maxLag + 4);
  const ac = new Float64Array(top + 1);
  for (let l = 1; l <= top; l++) {
    let s = 0;
    for (let i = 0; i + l < F; i++) s += env[i] * env[i + l];
    ac[l] = s / (F - l);
  }
  const acAt = (l) => {
    const i = Math.floor(l);
    const fr = l - i;
    return i + 1 <= top ? ac[i] * (1 - fr) + ac[i + 1] * fr : 0;
  };
  const score = (l) => acAt(l) + 0.5 * acAt(2 * l) + 0.25 * acAt(4 * l);
  const prior = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
  let best = minLag;
  let bestS = -Infinity;
  for (let l = minLag; l <= Math.min(maxLag, top); l++) {
    const s = score(l) * prior((FPS * 60) / l);
    if (s > bestS) {
      bestS = s;
      best = l;
    }
  }
  // parabolic refinement of the lag
  const s0 = score(best - 1);
  const s1 = score(best);
  const s2 = score(best + 1);
  const den = s0 - 2 * s1 + s2;
  const lag = den < 0 ? best + (0.5 * (s0 - s2)) / den : best;
  let bpm = Math.min(max, Math.max(min, (FPS * 60) / lag));

  // fine comb search: BPM ±3 % in 0.02 steps, phase in half-frames
  let fine = { bpm, phase: 0, s: -Infinity };
  for (let b = bpm * 0.97; b <= bpm * 1.03; b += 0.02) {
    const P = (FPS * 60) / b;
    const n = Math.floor((F - 1) / P);
    if (n < 2) continue;
    for (let ph = 0; ph < P; ph += 0.5) {
      let s = 0;
      for (let k = 0; k < n; k++) s += at(env, ph + k * P);
      s /= n;
      if (s > fine.s) fine = { bpm: b, phase: ph, s };
    }
  }
  if (Number.isFinite(fine.s)) bpm = fine.bpm;
  // whole-number tempos are the norm for produced music
  if (Math.abs(bpm - Math.round(bpm)) < 0.12) bpm = Math.round(bpm);
  const envMean = env.reduce((a, b) => a + b, 0) / Math.max(1, F);
  const confidence = Number.isFinite(fine.s) ? Math.max(0, Math.min(1, (fine.s / (envMean || 1) - 1) / 3)) : 0;
  return { bpm, phase: fine.phase || 0, confidence };
}

/**
 * Pick which of the four beats is the downbeat: low-band onsets (kick/bass)
 * plus harmonic change between consecutive beats (chords move on the one).
 */
function downbeatIndex(feat, beatsF) {
  const { low, flux, bands, NB } = feat;
  const nb = beatsF.length;
  const vec = beatsF.map((b, k) => {
    const a = Math.max(0, Math.round(b));
    const e = Math.min(feat.frames, Math.round(beatsF[k + 1] ?? b + (beatsF[1] - beatsF[0])));
    const v = new Float64Array(NB);
    for (let f = a; f < e; f++) for (let j = 0; j < NB; j++) v[j] += bands[f * NB + j];
    return v.map((x) => x / Math.max(1, e - a));
  });
  const nov = vec.map((v, k) => (k ? v.reduce((s, x, j) => s + Math.abs(x - vec[k - 1][j]), 0) : 0));
  const nm = nov.reduce((a, b) => a + b, 0) / Math.max(1, nb) || 1;
  const sc = [0, 0, 0, 0];
  const cnt = [0, 0, 0, 0];
  beatsF.forEach((b, k) => {
    const j = k % 4;
    sc[j] += at(low, b) + 0.5 * at(flux, b) + nov[k] / nm;
    cnt[j]++;
  });
  let best = 0;
  for (let j = 1; j < 4; j++) if (sc[j] / (cnt[j] || 1) > sc[best] / (cnt[best] || 1)) best = j;
  return best;
}

/**
 * Analyse a music file → { bpm, offset, lufs, duration, firstBeat, start, confidence }.
 * offset: time (s) of the first downbeat at or after the music starts;
 * firstBeat: first beat ≥ 0 s; start: first clear onset (s).
 */
export async function analyzeTrack(file, { maxSeconds = 900 } = {}) {
  const { data, duration } = await decode(file, { sampleRate: SR, channels: 2, maxSeconds });
  const n = data.length >> 1;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = data[2 * i];
    R[i] = data[2 * i + 1];
    mono[i] = 0.5 * (L[i] + R[i]);
  }
  const lufs = loudness({ L, R }, SR);
  // tempo / beats from the first 4 minutes at most (plenty, keeps it fast)
  const feat = onsetEnvelope(mono.subarray(0, Math.min(n, SR * 240)));
  const t0 = WIN / 2 / SR; // frame-centre offset
  const toSec = (f) => f / FPS + t0;
  if (feat.frames < FPS * 3) return { bpm: 120, offset: 0, lufs: round(lufs), duration: round(duration), firstBeat: 0, start: 0, confidence: 0 };

  const { bpm, phase, confidence } = estimateTempo(feat.flux);
  const P = (FPS * 60) / bpm;
  const beatsF = [];
  for (let b = phase; b < feat.frames; b += P) beatsF.push(b);
  const j = downbeatIndex(feat, beatsF);

  // music start: first frame whose onset strength clears a fraction of the peak
  let peak = 0;
  for (const v of feat.flux) peak = Math.max(peak, v);
  let startF = feat.flux.findIndex((v) => v > peak * 0.2);
  if (startF < 0) startF = 0;

  const beatSec = 60 / bpm;
  const barSec = 4 * beatSec;
  let first = toSec(phase);
  while (first - beatSec >= -0.02) first -= beatSec;
  let down = toSec(beatsF[j] ?? phase);
  while (down - barSec >= toSec(startF) - 0.05) down -= barSec;
  while (down < toSec(startF) - 0.05) down += barSec;
  return {
    bpm: Math.round(bpm * 100) / 100,
    offset: round(Math.max(0, down)),
    lufs: round(lufs),
    duration: round(duration),
    firstBeat: round(Math.max(0, first)),
    start: round(toSec(startF)),
    confidence: round(confidence),
  };
}

const round = (x) => (Number.isFinite(x) ? Math.round(x * 1000) / 1000 : x);
