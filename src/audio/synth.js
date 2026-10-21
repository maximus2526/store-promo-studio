// Procedural soundtrack (no samples): ambient intro + typing, "tra-ta-ta" drop,
// a groove shaped by the music preset (tempo, key, harmony, drums, bass) and
// UI sounds locked to the same timeline as the visuals. Voices go to mix
// buses (drums, bass, music, fx, ui), are processed per bus and mastered.
import { T, DURATION, BEAT, CONFIG, PRESETS, typeTimes, beats } from '../timeline.js';
import { compress, eq } from './dsp.js';
import { master } from './master.js';

const TAU = Math.PI * 2;

function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// Chamberlin state-variable filter (stable below sr/6).
function svf(sr) {
  let low = 0;
  let band = 0;
  return (x, fc, damp = 0.7) => {
    const f = 2 * Math.sin((Math.PI * Math.min(fc, sr / 6.2)) / sr);
    const high = x - low - damp * band;
    band += f * high;
    low += f * band;
    return { low, band, high };
  };
}

let KEY = 0; // semitones, from the music preset
const note = (m) => 440 * Math.pow(2, (m + KEY - 69) / 12); // MIDI → Hz (transposed)

// ── mix buses ──────────────────────────────────────────────────────────
// Every voice is routed to one bus; each bus gets its own EQ / dynamics and
// its own reverb send (Freeverb, return high/low-passed), then the buses sum
// into the master chain (src/audio/master.js). Bass and music duck under the
// kick (sidechain) by the music preset's `duck` amount (0…1 → 0…12 dB).
export const BUSES = ['drums', 'bass', 'music', 'fx', 'ui'];
const BUS_FX = {
  drums: {
    eq: [{ type: 'highpass', f: 30, q: 0.7 }, { type: 'lowshelf', f: 75, q: 0.7, gain: 2 }, { type: 'peaking', f: 420, q: 1.1, gain: -1.5 }, { type: 'highshelf', f: 10000, q: 0.7, gain: 1 }],
    comp: { threshold: -12, ratio: 2, knee: 6, attack: 12, release: 110, makeup: 1 }, // glue
  },
  bass: {
    eq: [{ type: 'highpass', f: 28, q: 0.7 }, { type: 'peaking', f: 280, q: 1, gain: -1.5 }],
    duck: true,
  },
  music: {
    eq: [{ type: 'highpass', f: 110, q: 0.55 }, { type: 'peaking', f: 320, q: 0.9, gain: -2 }, { type: 'highshelf', f: 8000, q: 0.7, gain: 1 }],
    duck: true,
    comp: { threshold: -20, ratio: 1.6, knee: 8, attack: 30, release: 250, makeup: 0.5 },
  },
  fx: {
    // impacts keep their sub (no 120 Hz HP here), harshness and fizz are tamed
    eq: [{ type: 'highpass', f: 30, q: 0.7 }, { type: 'peaking', f: 3500, q: 1.2, gain: -2.5 }, { type: 'highshelf', f: 8000, q: 0.7, gain: -3 }, { type: 'lowpass', f: 15000, q: 0.7 }],
    comp: { threshold: -9, ratio: 2, knee: 6, attack: 5, release: 150 },
  },
  ui: {
    eq: [{ type: 'highpass', f: 180, q: 0.7 }, { type: 'peaking', f: 4500, q: 1.4, gain: -1.5 }, { type: 'highshelf', f: 10000, q: 0.7, gain: -2 }],
  },
};
// reverb return filtering (applied to the send — same result, it's linear)
const RETURN_EQ = [{ type: 'highpass', f: 220, q: 0.7 }, { type: 'lowpass', f: 7500, q: 0.7 }];

export function synthesize({ sampleRate: SR = 48000, stems = false } = {}) {
  const MU = PRESETS.music;
  const H = MU.harmony;
  KEY = MU.key || 0;
  const FX = MU.fx ?? 1; // impacts, risers, crashes
  const PAD = MU.pad ?? 1; // chord beds
  const BELL = MU.bells === false ? 0.35 : 1;
  const N = Math.ceil(DURATION * SR);
  const bus = {};
  const SC = new Float32Array(N); // kick sidechain key
  const rand = rng(2026);
  const noise = () => rand() * 2 - 1;

  function add(t0, dur, voice, { bus: name, gain = 1, pan = 0, send = 0, key = false } = {}) {
    if (!BUSES.includes(name)) throw new Error(`synth: unknown bus "${name}"`);
    const B = (bus[name] ||= { L: new Float32Array(N), R: new Float32Array(N), SL: null, SR: null });
    if (send && !B.SL) {
      B.SL = new Float32Array(N);
      B.SR = new Float32Array(N);
    }
    const { L, R, SL, SR: SRt } = B;
    const s0 = Math.max(0, Math.round(t0 * SR));
    const s1 = Math.min(N, Math.round((t0 + dur) * SR));
    const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const st = {};
    for (let i = s0; i < s1; i++) {
      const v = voice((i - s0) / SR, st);
      L[i] += v * gl;
      R[i] += v * gr;
      if (send) {
        SL[i] += v * gl * send;
        SRt[i] += v * gr * send;
      }
      if (key) SC[i] += v * gain;
    }
  }

  // ── instruments ─────────────────────────────────────────────
  const kick = (punch = 1, dec = 7) => (t, s) => {
    const f = 44 + 120 * punch * Math.exp(-t * 30);
    s.ph = (s.ph || 0) + (TAU * f) / SR;
    const click = t < 0.005 ? noise() * (1 - t / 0.005) * 0.5 : 0;
    return Math.tanh(1.8 * Math.sin(s.ph) * Math.exp(-t * dec)) + click;
  };
  const snare = (tone = 190, bright = 3600) => (t, s) => {
    s.f ||= svf(SR);
    const n = s.f(noise(), bright, 0.6);
    const body = Math.sin(TAU * tone * t - 6 * Math.exp(-t * 40)) * Math.exp(-t * 28);
    return (0.9 * (n.high + n.band) * Math.exp(-t * 15) + 0.7 * body) * 0.8;
  };
  const clap = (t, s) => {
    s.f ||= svf(SR);
    const env = [0, 0.011, 0.022].reduce((a, d) => a + (t >= d ? Math.exp(-(t - d) * (d === 0.022 ? 18 : 140)) : 0), 0);
    return s.f(noise(), 1500, 0.4).band * env * 1.4;
  };
  const hat = (open = false) => (t, s) => {
    s.f ||= svf(SR);
    return s.f(noise(), 7600, 0.5).high * Math.exp(-t * (open ? 11 : 55));
  };
  const crash = (t, s) => {
    s.f ||= svf(SR);
    const metal = [3.1, 4.7, 6.3, 8.9].reduce((a, k) => a + Math.sign(Math.sin(TAU * 540 * k * t)), 0) * 0.05;
    return (s.f(noise(), 6200, 0.6).high + metal) * Math.exp(-t * 2.6);
  };
  const bass = (freq, len) => (t, s) => {
    s.f ||= svf(SR);
    s.ph = (s.ph || 0) + freq / SR;
    const saw = 2 * (s.ph % 1) - 1;
    const env = Math.min(1, t / 0.004) * (t < len ? Math.exp(-t * 3) : Math.exp(-len * 3 - (t - len) * 60));
    const fc = 180 + 1500 * Math.exp(-t * 14);
    return (Math.tanh(1.6 * s.f(saw, fc, 0.45).low) + 0.6 * Math.sin(TAU * freq * t)) * env;
  };
  const stab = (freqs, len) => (t, s) => {
    s.f ||= svf(SR);
    s.ph ||= freqs.flatMap(() => [rand(), rand()]);
    let x = 0;
    freqs.forEach((f, i) => {
      s.ph[2 * i] += (f * 1.004) / SR;
      s.ph[2 * i + 1] += (f * 0.996) / SR;
      x += (s.ph[2 * i] % 1) + (s.ph[2 * i + 1] % 1) - 1;
    });
    const env = Math.min(1, t / 0.003) * Math.exp(-t * (t < len ? 5 : 30));
    return s.f(x / freqs.length, 300 + 5200 * Math.exp(-t * 9), 0.35).low * env;
  };
  const pad = (freqs, dur, attack, release, fc0, fc1) => (t, s) => {
    s.f ||= [svf(SR), svf(SR)];
    s.ph ||= freqs.flatMap(() => [rand(), rand(), rand()]);
    let x = 0;
    freqs.forEach((f, i) => {
      [1.006, 0.994, 0.5].forEach((d, j) => {
        s.ph[3 * i + j] += (f * d) / SR;
        x += j === 2 ? Math.sin(TAU * s.ph[3 * i + j]) * 0.8 : 2 * (s.ph[3 * i + j] % 1) - 1;
      });
    });
    const env = Math.min(1, t / attack) * Math.min(1, Math.max(0, (dur - t) / release));
    const fc = fc0 + (fc1 - fc0) * Math.min(1, t / dur);
    return s.f[1](s.f[0](x / freqs.length, fc, 0.6).low, fc, 0.6).low * env;
  };
  const riser = (dur, f0 = 200, f1 = 1600) => (t, s) => {
    s.f ||= svf(SR);
    const k = t / dur;
    s.ph = (s.ph || 0) + (f0 * Math.pow(f1 / f0, k)) / SR;
    const n = s.f(noise(), 300 * Math.pow(25, k), 0.35).band;
    return (n * 0.9 + 0.35 * Math.sin(TAU * s.ph)) * k * k;
  };
  const whoosh = (dur, up = true) => (t, s) => {
    s.f ||= svf(SR);
    const k = t / dur;
    const fc = up ? 400 * Math.pow(12, k) : 5000 * Math.pow(1 / 10, k);
    return s.f(noise(), fc, 0.3).band * Math.sin(Math.PI * k) ** 2;
  };
  const impact = (t, s) => {
    s.f ||= svf(SR);
    const sub = Math.sin(TAU * (36 + 30 * Math.exp(-t * 8)) * t) * Math.exp(-t * 2.2);
    const crunch = s.f(noise(), 900 + 3000 * Math.exp(-t * 6), 0.5).low * Math.exp(-t * 5);
    return Math.tanh(1.5 * sub) + crunch * 0.8;
  };
  const pop = (f = 700) => (t) => Math.sin(TAU * (f + f * 1.2 * Math.min(1, t / 0.03)) * t) * Math.exp(-t * 32);
  const keyClick = (t, s) => {
    s.f ||= svf(SR);
    return s.f(noise(), 3800, 0.4).high * Math.exp(-t * 420) + Math.sin(TAU * 1800 * t) * Math.exp(-t * 600) * 0.3;
  };
  const uiClick = (t) => (Math.sin(TAU * 2600 * t) * 0.6 + noise() * 0.4) * Math.exp(-t * 260);
  const bell = (f) => (t) =>
    (Math.sin(TAU * f * t + 1.2 * Math.sin(TAU * f * 3.5 * t) * Math.exp(-t * 6)) * Math.exp(-t * 3.2));
  // TR-808 cowbell: two detuned squares through a band-pass, short decay
  const cowbell = (f) => (t, s) => {
    s.f ||= svf(SR);
    const sq = Math.sign(Math.sin(TAU * f * t)) + Math.sign(Math.sin(TAU * f * 1.48 * t));
    return s.f(sq * 0.5, f * 1.6, 0.25).band * (0.75 * Math.exp(-t * 28) + 0.25 * Math.exp(-t * 7));
  };
  const sub808 = (freq, len) => (t) => {
    const env = Math.min(1, t / 0.005) * (t < len ? Math.exp(-t * 0.9) : Math.exp(-len * 0.9 - (t - len) * 30));
    const f = freq * (1 + 0.6 * Math.exp(-t * 25));
    return Math.tanh(2 * Math.sin(TAU * f * t)) * env;
  };

  // one beat of drums + bass, shaped by the music preset
  function groove(b, i, { k = 1, root = H.roots[i % 4], kickOn = true } = {}) {
    const B = BEAT;
    const sw = (MU.swing || 0) * B * 0.5; // late off-beat 8ths
    if (kickOn) {
      if (MU.kick === 'four') add(b, 0.5, kick(1, 7), { bus: 'drums', key: true, gain: 0.95 * k });
      else if (MU.kick === 'soft') add(b, 0.45, kick(0.55, 9), { bus: 'drums', key: true, gain: 0.72 * k });
      else if (MU.kick === 'half') {
        if (i % 4 === 0) add(b, 0.6, kick(1.15, 5), { bus: 'drums', key: true, gain: k });
        if (i % 4 === 2) add(b + B * 0.5, 0.5, kick(1, 6), { bus: 'drums', key: true, gain: 0.75 * k });
      } else if (MU.kick === 'break') {
        // two-step: kick on 1 and the "and" of 3, snare on 2 and 4
        if (i % 4 === 0) add(b, 0.4, kick(1.1, 8), { bus: 'drums', key: true, gain: k });
        if (i % 4 === 2) add(b + B * 0.5, 0.4, kick(1, 8), { bus: 'drums', key: true, gain: 0.85 * k });
        if (i % 2 === 1) add(b, 0.3, snare(200, 4200), { bus: 'drums', gain: 0.62 * k, send: 0.3 });
      } else if (MU.kick === 'dembow') {
        // kick on every beat, snare on 16ths 4 and 7 of each half bar
        add(b, 0.45, kick(1, 8), { bus: 'drums', key: true, gain: 0.9 * k });
        add(b + B * (i % 2 ? 0.5 : 0.75), 0.25, snare(230, 3800), { bus: 'drums', gain: 0.5 * k, send: 0.25 });
      }
    }
    if (MU.clap) {
      if (MU.kick === 'half' ? i % 4 === 2 : i % 2 === 1) add(b, 0.3, clap, { bus: 'drums', gain: 0.42 * k, send: 0.35 });
    } else if (MU.kick === 'soft' && i % 2 === 1) add(b, 0.22, snare(220, 2600), { bus: 'drums', gain: 0.22 * k, send: 0.4 });
    switch (MU.hats) {
      case 'house':
        add(b + B / 2, 0.2, hat(i % 4 === 3), { bus: 'drums', gain: 0.2 * k, pan: 0.25 });
        add(b + B / 4, 0.06, hat(), { bus: 'drums', gain: 0.07 * k, pan: -0.3 });
        add(b + (3 * B) / 4, 0.06, hat(), { bus: 'drums', gain: 0.09 * k, pan: -0.3 });
        break;
      case 'sixteenth':
        for (let q = 0; q < 4; q++) add(b + (q * B) / 4, 0.05, hat(q === 2), { bus: 'drums', gain: (q === 2 ? 0.16 : 0.09) * k, pan: q % 2 ? 0.3 : -0.2 });
        break;
      case 'swing':
        add(b, 0.05, hat(), { bus: 'drums', gain: 0.07 * k, pan: -0.2 });
        add(b + B / 2 + sw, 0.12, hat(), { bus: 'drums', gain: 0.12 * k, pan: 0.25 });
        break;
      case 'trap': {
        const steps = i % 4 === 3 ? 6 : 2; // a hat roll at the end of every bar
        for (let q = 0; q < steps; q++) add(b + (q * B) / steps, 0.04, hat(), { bus: 'drums', gain: (steps > 2 ? 0.08 : 0.12) * k, pan: 0.2 });
        break;
      }
      case 'disco':
        add(b + B / 2, 0.22, hat(true), { bus: 'drums', gain: 0.18 * k, pan: 0.25 });
        [0, 1, 3].forEach((q) => add(b + (q * B) / 4, 0.05, hat(), { bus: 'drums', gain: 0.07 * k, pan: -0.25 }));
        break;
      default:
        break;
    }
    if (MU.cowbell) {
      // drift-phonk riff: 8ths, the chord root an octave up, accent pattern per bar
      const cf = note(root + 24);
      [0, 0.5].forEach((q, j) => {
        const step = (i % 4) * 2 + j;
        if ([0, 2, 3, 5, 6].includes(step)) add(b + q * B, 0.3, cowbell(step === 5 ? cf * 1.335 : cf), { bus: 'music', gain: 0.16 * k, pan: 0.15, send: 0.2 });
      });
    }
    const f = note(root - 12);
    switch (MU.bass) {
      case 'offbeat':
        add(b + B / 2 + sw, 0.3, bass(f, 0.18), { bus: 'bass', gain: 0.5 * k });
        break;
      case 'rolling':
        [1, 2, 3].forEach((q) => add(b + (q * B) / 4, 0.12, bass(f, 0.08), { bus: 'bass', gain: 0.38 * k }));
        break;
      case 'long':
        if (i % 2 === 0) add(b, B * 2, bass(f, B * 1.8), { bus: 'bass', gain: 0.42 * k });
        break;
      case 'octave':
        [0, 1, 2, 3].forEach((q) => add(b + (q * B) / 4 + (q % 2 ? sw : 0), 0.14, bass(q % 2 ? f * 2 : f, 0.09), { bus: 'bass', gain: 0.36 * k }));
        break;
      case '808':
        if (i % 4 === 0) add(b, B * 3.5, sub808(f, B * 3.2), { bus: 'bass', gain: 0.7 * k });
        break;
      default:
        break;
    }
  }

  const S1 = T.s1;
  const S2 = T.s2;
  const S3 = T.s3;
  // showcase chord bed: F → G → Am → F … every two bars, resolving to Am under the end titles
  const PROG = H.prog;
  const CHORDS = [];
  for (let t = S3.hit, i = 0; t < S3.lockup[0] - 0.5; t += 2, i++) CHORDS.push([t, PROG[i % PROG.length]]);
  CHORDS.push([S3.lockup[0], H.end]);
  const chordAt = (t) => [...CHORDS].reverse().find(([t0]) => t >= t0)?.[1] || CHORDS[0][1];

  if (CONFIG.mode === 'media') {
    const M = T.m;
    const CH = H.prog;
    // a long end card (e.g. a spoken call to action) keeps the music going under it
    const until = M.endCard[1] - M.endCard[0] > 4 ? M.end - 0.8 : M.lockup[0];
    for (let t0 = 0.2, i = 0; t0 < until; t0 += 2, i++) {
      const len = Math.min(2.15, until - t0);
      add(t0, len, pad(CH[i % 4].map(note), len, 0.15, 0.25, 520, 1300), { bus: 'music', gain: (0.22) * PAD, send: 0.55 });
    }
    add(0, 0.7, riser(0.7, 150, 1400), { bus: 'fx', gain: 0.35 * FX, send: 0.4 });
    add(0.2, 1.1, impact, { bus: 'fx', gain: 0.7 * FX, send: 0.5 });
    beats(0.2, until).forEach((b, i) => groove(b, i, { k: 0.85 }));
    M.items.forEach((it, i) => {
      add(it.start - 0.05, 0.28, whoosh(0.28), { bus: 'fx', gain: 0.22, pan: i % 2 ? 0.4 : -0.4 });
      if (it.kind === 'video') add(it.start, 0.35, whoosh(0.35, false), { bus: 'fx', gain: 0.12, pan: 0.2 });
      // an accented slide (e.g. the price) lands on a hit
      if (it.hit) add(it.start + (it.caption?.delay || 0.12) + 0.3, 1.1, impact, { bus: 'fx', gain: 0.6 * FX, send: 0.5 });
    });
    add(M.endCard[0] - 0.05, 1.2, impact, { bus: 'fx', gain: 0.65 * FX, send: 0.5 });
    add(M.endCard[0], 0.5, crash, { bus: 'fx', gain: 0.16 * FX, send: 0.4 });
    [81, 84, 88, 93].forEach((mm, i) => add(M.lockup[0] + 0.08 + i * 0.09, 0.7, bell(note(mm)), { bus: 'music', gain: 0.08 * BELL, send: 0.65 }));
  } else {
  // ── scene 1: ambience + typing ─────────────────────────────
  add(0, S2.drop + 0.12, pad(H.intro.map(note), S2.drop + 0.12, 0.9, 0.12, 250, 1100), { bus: 'music', gain: 0.3 * PAD, send: 0.5 });
  const drone = note(H.intro[0] - 12);
  add(0, S2.drop, (t) => Math.sin(TAU * drone * t) * Math.min(1, t / 1.0) * 0.5, { bus: 'bass', gain: 0.25 });
  typeTimes().forEach((tt) => add(tt, 0.03, keyClick, { bus: 'ui', gain: 0.13 + 0.06 * rand(), pan: (rand() - 0.5) * 0.5 }));
  add(S1.enter, 0.4, kick(0.6, 12), { bus: 'drums', key: true, gain: 0.45 });
  add(S1.enter, 0.05, uiClick, { bus: 'ui', gain: 0.35, send: 0.3 });
  S1.lines.forEach((t, i) => i % 2 === 1 && add(t, 0.15, pop(900 + i * 70), { bus: 'fx', gain: 0.15, pan: 0.3 - i * 0.08, send: 0.4 }));
  S1.checks.slice(0, CONFIG.terminal?.todos?.length ?? 4).forEach((t, i) => add(t, 0.05, uiClick, { bus: 'ui', gain: 0.16, pan: -0.2 + i * 0.12, send: 0.3 }));
  // product mode has its own drop (P.drop, same moment) — don't stack two
  const storeDrop = CONFIG.mode !== 'product';
  if (storeDrop) add(S2.drop - 0.75, 0.75, riser(0.75, 160, 1500), { bus: 'fx', gain: 0.4 * FX, send: 0.4 });

  // ── scene 2: drop + groove (groove runs on through scene 3) ──
  if (storeDrop) {
    add(S2.drop, 1.6, impact, { bus: 'fx', gain: 0.95 * FX, send: 0.5 });
    add(S2.drop, 1.6, crash, { bus: 'fx', gain: 0.22 * FX, send: 0.4 });
    add(S2.drop, 0.5, stab(H.stab.map(note), 0.18), { bus: 'music', gain: 0.55, send: 0.45 });
  }
  S2.tra.forEach((t, i) => {
    add(t, 0.35, snare(180 + i * 25, 3200 + i * 500), { bus: 'drums', gain: [0.85, 0.75, 1.0][i], pan: [-0.25, 0.25, 0][i], send: 0.35 });
    add(t, 0.25, clap, { bus: 'drums', gain: 0.35, send: 0.4 });
  });
  const gap = (b) => b > S2.roll[0] - 0.05 && b < S3.hit - 0.01; // break for the snare roll
  beats(S2.drop, S3.lockup[0]).forEach((b, i) => {
    if (gap(b)) return;
    const inS2 = b < S2.end;
    groove(b, i, { k: inS2 ? 1 : 0.85, root: inS2 ? H.roots[i % 4] : chordAt(b)[0], kickOn: b > S2.drop + 0.01 });
  });
  S2.headers.slice(1).forEach((t, i) => add(t - 0.1, 0.32, whoosh(0.32), { bus: 'fx', gain: 0.3, pan: i ? 0.5 : -0.5 }));
  [S2.hero, S2.heroImg, S2.strip, S2.cards[0]].forEach((t, i) => add(t - 0.06, 0.26, whoosh(0.26, false), { bus: 'fx', gain: 0.14, pan: [-0.5, 0.5, 0, 0][i] }));
  S2.badges.forEach((t, i) => add(t, 0.2, pop(620 + i * 110), { bus: 'fx', gain: 0.3, pan: [-0.6, 0.6, -0.6, 0.6][i], send: 0.35 }));
  add(S2.mega[0] - 0.05, 0.35, whoosh(0.35, false), { bus: 'fx', gain: 0.22, pan: 0.3 });
  add(S2.card[0] - 0.3, 0.45, whoosh(0.45), { bus: 'fx', gain: 0.42 });
  add(S2.impact, 1.0, impact, { bus: 'fx', gain: 0.55 * FX, send: 0.5 });
  add(S2.impact, 0.6, stab([...H.prog[0], H.prog[0][0] + 12].map(note), 0.22), { bus: 'music', gain: 0.42 * FX, send: 0.5 });
  S2.roll.forEach((t, i) => add(t, 0.25, snare(200 + i * 18, 3500 + i * 300), { bus: 'drums', gain: 0.4 + i * 0.06, send: 0.3 }));
  add(S3.hit - 0.8, 0.8, riser(0.8, 300, 2400), { bus: 'fx', gain: 0.45 * FX, send: 0.4 });

  // ── product mode: hero + real product page ─────────────────
  if (CONFIG.mode === 'product' && T.p) {
    const P = T.p;
    add(P.drop, 1.5, impact, { bus: 'fx', gain: 0.9 * FX, send: 0.5 });
    add(P.drop, 1.5, crash, { bus: 'fx', gain: 0.22 * FX, send: 0.45 });
    add(P.drop - 0.7, 0.7, riser(0.7, 180, 1500), { bus: 'fx', gain: 0.35 * FX, send: 0.4 });
    add(P.start, P.pageIn[0] - P.start, pad(H.intro.map(note), P.pageIn[0] - P.start, 0.2, 0.25, 520, 1300), { bus: 'music', gain: 0.2 * PAD, send: 0.55 });
    add(P.image - 0.05, 0.45, whoosh(0.45, false), { bus: 'fx', gain: 0.28 });
    add(P.title, 0.18, pop(720), { bus: 'fx', gain: 0.2, send: 0.35 });
    add(P.price, 0.7, bell(note(81)), { bus: 'music', gain: 0.1 * BELL, send: 0.6 });
    P.specs.forEach((t, i) => add(t, 0.16, pop(640 + i * 90), { bus: 'fx', gain: 0.15, pan: -0.4 + i * 0.25, send: 0.3 }));
    add(P.gallery, 0.3, whoosh(0.3), { bus: 'fx', gain: 0.16, pan: 0.2 });
    add(P.heroOut[0], 0.4, whoosh(0.4, false), { bus: 'fx', gain: 0.24 });
    add(P.pageIn[0], 0.45, whoosh(0.45), { bus: 'fx', gain: 0.3 });
    add(P.closeClick, 0.06, uiClick, { bus: 'ui', gain: 0.35, send: 0.2 });
    add(P.out[0], 0.4, whoosh(0.4, false), { bus: 'fx', gain: 0.2 });
  }

  // ── scene 3: showcase ──────────────────────────────────────
  add(S3.hit, 1.4, impact, { bus: 'fx', gain: 0.7 * FX, send: 0.6 });
  add(S3.hit, 1.8, crash, { bus: 'fx', gain: 0.2 * FX, send: 0.5 });
  // chord bed for the showcase: F → G → Am → F, resolving to Am under the end titles
  CHORDS.forEach(([t0, notes], i) => {
    const t1 = i + 1 < CHORDS.length ? CHORDS[i + 1][0] + 0.05 : DURATION;
    const last = i === CHORDS.length - 1;
    add(t0, t1 - t0, pad(notes.map(note), t1 - t0, 0.08, last ? 0.8 : 0.15, 600 + i * 120, 1500 + i * 200), { bus: 'music', gain: (last ? 0.28 : 0.24) * PAD, send: 0.55 });
  });
  S3.pins.forEach((t, i) => add(t, 0.2, pop(880 + i * 120), { bus: 'fx', gain: 0.22, pan: [-0.6, -0.6, 0.6][i], send: 0.4 }));
  add(S3.scroll[0], 0.6, whoosh(0.6), { bus: 'fx', gain: 0.12 });
  add(S3.modal[0] - 0.14, 0.36, whoosh(0.36), { bus: 'fx', gain: 0.28 });
  // product mode schedules its own close click at the same time — click once
  const pClicks = CONFIG.mode === 'product' && T.p ? [T.p.closeClick] : [];
  [S3.quickClick, S3.addClick, S3.closeClick].filter((t) => !pClicks.includes(t)).forEach((t) => add(t, 0.06, uiClick, { bus: 'ui', gain: 0.42, send: 0.2 }));
  [0, 1].forEach((i) => add(S3.addClick + 0.06 + i * 0.09, 0.8, bell(note(86 + i * 5)), { bus: 'music', gain: 0.1 * BELL, pan: 0.3, send: 0.6 }));
  add(S3.cart[0] - 0.05, 0.4, whoosh(0.4), { bus: 'fx', gain: 0.26, pan: 0.6 });
  add(S3.cartOut[0], 0.3, whoosh(0.3, false), { bus: 'fx', gain: 0.2, pan: 0.6 });
  add(S3.quickClick + 0.05, 0.9, bell(note(79)), { bus: 'music', gain: 0.09 * BELL, send: 0.6 });
  add(S3.modalOut[0], 0.3, whoosh(0.3, false), { bus: 'fx', gain: 0.2 });
  // Shop page + AJAX filter (short fill into the page change, crash on the downbeat)
  [0, 1, 2, 3].forEach((i) => add(S3.shopClick - 0.25 + i * 0.125, 0.22, snare(210 + i * 15, 3600), { bus: 'drums', gain: 0.32 + i * 0.06, send: 0.3 }));
  add(S3.nav[0] + 0.2, 1.4, crash, { bus: 'fx', gain: 0.14 * FX, send: 0.5 });
  add(S3.shopClick, 0.06, uiClick, { bus: 'ui', gain: 0.42, send: 0.2 });
  add(S3.nav[0], 0.45, whoosh(0.45), { bus: 'fx', gain: 0.24 });
  add(S3.scroll3[0], 0.7, whoosh(0.7), { bus: 'fx', gain: 0.11 });
  add(S3.filterClick, 0.06, uiClick, { bus: 'ui', gain: 0.42, send: 0.2 });
  add(S3.filter[0], 0.32, whoosh(0.32, false), { bus: 'fx', gain: 0.16, pan: 0.2 });
  add(S3.filter[1] - 0.05, 0.7, bell(note(83)), { bus: 'music', gain: 0.09 * BELL, pan: 0.2, send: 0.6 });
  // extra stores: new tab + page switch, crash on the downbeat
  S3.extra.forEach((e) => {
    add(e.tab[0], 0.06, uiClick, { bus: 'ui', gain: 0.3, pan: -0.3, send: 0.2 });
    add(e.switch[0] - 0.05, 0.45, whoosh(0.45), { bus: 'fx', gain: 0.3, pan: 0.3 });
    add(e.switch[0] + 0.2, 1.4, crash, { bus: 'fx', gain: 0.15 * FX, send: 0.5 });
    add(e.scroll[0], 0.8, whoosh(0.8), { bus: 'fx', gain: 0.11 });
  });
  add(S3.psi[0], 0.2, pop(760), { bus: 'fx', gain: 0.26, pan: -0.5, send: 0.4 });
  [0, 1, 2, 3].forEach((i) => add(S3.psi[1] - 0.3 + i * 0.1, 0.5, bell(note(84 + [0, 4, 7, 12][i])), { bus: 'music', gain: 0.07 * BELL, pan: -0.5 + i * 0.1, send: 0.6 }));
  add(S3.lockup[0], 0.7, kick(1.2, 5), { bus: 'drums', key: true, gain: 0.9 });
  add(S3.lockup[0], 0.6, impact, { bus: 'fx', gain: 0.4 * FX, send: 0.6 });
  [81, 84, 88, 93].forEach((m, i) => add(S3.lockup[0] + 0.06 + i * 0.08, 0.6, bell(note(m)), { bus: 'music', gain: 0.09 * BELL, send: 0.7 }));
  }

  // ── reverb (Freeverb-style combs + allpasses), summed into `out` ──
  function reverb(input, spread, out) {
    const combs = [1557, 1617, 1491, 1422, 1277, 1356].map((d) => ({ buf: new Float32Array(Math.round(((d + spread) * SR) / 44100)), i: 0, lp: 0 }));
    const aps = [556, 441, 341].map((d) => ({ buf: new Float32Array(Math.round(((d + spread) * SR) / 44100)), i: 0 }));
    for (let n = 0; n < N; n++) {
      let acc = 0;
      for (const c of combs) {
        const y = c.buf[c.i];
        c.lp = y * 0.65 + c.lp * 0.35;
        c.buf[c.i] = input[n] + c.lp * 0.8;
        c.i = (c.i + 1) % c.buf.length;
        acc += y;
      }
      for (const a of aps) {
        const b = a.buf[a.i];
        const y = -acc + b;
        a.buf[a.i] = acc + b * 0.5;
        a.i = (a.i + 1) % a.buf.length;
        acc = y;
      }
      out[n] += acc * 0.06;
    }
    return out;
  }

  // ── bus processing: EQ → reverb return → kick ducking → bus comp ──
  const duck = Math.max(0, Math.min(1, MU.duck ?? 0));
  // release follows the tempo so the pump breathes with the groove
  const duckRelease = Math.max(80, Math.min(260, BEAT * 1000 * 0.4));
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  const out = {};
  for (const name of BUSES) {
    const B = bus[name];
    if (!B) {
      if (stems) out[name] = { L: new Float32Array(N), R: new Float32Array(N) };
      continue;
    }
    const P = BUS_FX[name];
    eq(B, SR, P.eq);
    if (B.SL) {
      eq({ L: B.SL, R: B.SR }, SR, RETURN_EQ);
      reverb(B.SL, 0, B.L);
      reverb(B.SR, 23, B.R);
      B.SL = B.SR = null;
    }
    if (P.duck && duck > 0) compress(B, SR, { key: SC, threshold: -14, ratio: 4, knee: 6, attack: 2, release: duckRelease, range: duck * 12 });
    if (P.comp) compress(B, SR, P.comp);
    for (let i = 0; i < N; i++) {
      L[i] += B.L[i];
      R[i] += B.R[i];
    }
    if (stems) out[name] = { L: B.L, R: B.R };
    delete bus[name];
  }

  // ── master chain (flavour from the music preset), edge fades ──
  const m = master({ L, R }, SR, MU.master || 'clean', { fadeIn: 0.01, fadeOut: 0.4 });
  if (!stems) return { L, R, sampleRate: SR };
  return { L, R, sampleRate: SR, stems: out, master: { flavour: m.flavour.label, lufs: m.lufs, truePeak: m.truePeak, limiterGR: m.limiterGR } };
}

// 16-bit PCM WAV (default) or 32-bit float with { float: true } — use float
// for stems, which are pre-master and can exceed full scale.
export function toWav({ L, R, sampleRate }, { float = false } = {}) {
  const n = L.length;
  const bps = float ? 4 : 2; // bytes per sample
  const block = 2 * bps;
  const buf = Buffer.alloc(44 + n * block);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * block, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(float ? 3 : 1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * block, 28);
  buf.writeUInt16LE(block, 32);
  buf.writeUInt16LE(bps * 8, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * block, 40);
  for (let i = 0; i < n; i++) {
    if (float) {
      buf.writeFloatLE(L[i], 44 + i * 8);
      buf.writeFloatLE(R[i], 48 + i * 8);
    } else {
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
      buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
    }
  }
  return buf;
}
