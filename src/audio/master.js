// Mastering flavours shared by the synthesized soundtrack (offline chain in
// JS) and external audio — a user's own track or a voiceover mix — via an
// equivalent ffmpeg -af filter string.
import { compress, copy, dbToGain, eq, limit, loudness, saturate, scale, tilt, truePeak, width } from './dsp.js';

// The chain runs at a fixed reference level so thresholds mean the same for
// every preset: the pre-master mix is first normalised to REF LUFS.
export const REF_LUFS = -20;

// comp thresholds are dBFS at the reference level; tilt in dB (+ = brighter);
// width is the side gain above 120 Hz; sat 0…1; maxLimit caps limiter push (dB).
export const MASTER = {
  clean: {
    label: 'Clean', desc: 'Transparent: gentle glue, no colour',
    hp: 25, tilt: 0, eq: [],
    comp: { threshold: -15, ratio: 1.5, knee: 8, attack: 30, release: 250 },
    width: 1, sat: 0.2, lufs: -14, ceiling: -1, maxLimit: 6,
  },
  punchy: {
    label: 'Punchy', desc: 'Slow-attack comp lets kicks through, firm low end, a touch of air',
    hp: 28, tilt: 0.5, eq: [{ type: 'lowshelf', f: 80, q: 0.7, gain: 1.5 }, { type: 'peaking', f: 320, q: 1, gain: -1 }],
    comp: { threshold: -16, ratio: 2.5, knee: 6, attack: 25, release: 120 },
    width: 1.05, sat: 0.3, lufs: -14, ceiling: -1, maxLimit: 7,
  },
  warm: {
    label: 'Warm', desc: 'Darker tilt, rounder lows, more saturation, slow comp',
    hp: 25, tilt: -1.5, eq: [{ type: 'lowshelf', f: 160, q: 0.7, gain: 1 }, { type: 'peaking', f: 3200, q: 1.2, gain: -1 }],
    comp: { threshold: -16, ratio: 2, knee: 8, attack: 35, release: 280 },
    width: 1, sat: 0.45, lufs: -14, ceiling: -1, maxLimit: 6,
  },
  wide: {
    label: 'Wide', desc: 'Open top end and a wider stereo image (low end stays mono)',
    hp: 25, tilt: 1, eq: [{ type: 'highshelf', f: 9000, q: 0.7, gain: 1 }],
    comp: { threshold: -15, ratio: 1.8, knee: 8, attack: 30, release: 200 },
    width: 1.3, sat: 0.2, lufs: -14, ceiling: -1, maxLimit: 6,
  },
  broadcast: {
    label: 'Broadcast', desc: 'Dense and consistent: firmer comp, presence, tighter lows, slightly narrower',
    hp: 40, tilt: 0, eq: [{ type: 'peaking', f: 250, q: 0.9, gain: -1.5 }, { type: 'peaking', f: 2500, q: 0.9, gain: 1 }],
    comp: { threshold: -19, ratio: 3, knee: 6, attack: 8, release: 90 },
    width: 0.92, sat: 0.25, lufs: -14, ceiling: -1, maxLimit: 8,
  },
};

export const resolveMaster = (flavour) => {
  const name = typeof flavour === 'string' ? flavour : flavour?.name;
  const base = MASTER[name] || MASTER.clean;
  return typeof flavour === 'object' && flavour ? { ...base, ...flavour } : base;
};

/**
 * Offline master chain on a stereo { L, R } in place:
 * reference gain → HP → tilt/flavour EQ → comp → width → saturation →
 * true-peak limiter at `ceiling` pushed to `lufs` (capped by maxLimit) → edge fades.
 * Returns { flavour, lufs, truePeak, limiterGR }.
 */
export function master(st, sr, flavour = 'clean', { fadeIn = 0.01, fadeOut = 0.4 } = {}) {
  const M = resolveMaster(flavour);
  const l0 = loudness(st, sr);
  if (!Number.isFinite(l0)) return { flavour: M, lufs: -Infinity, truePeak: -Infinity, limiterGR: 0 };
  scale(st, dbToGain(REF_LUFS - l0));
  eq(st, sr, [{ type: 'highpass', f: M.hp, q: Math.SQRT1_2 }, ...tilt(M.tilt), ...M.eq]);
  compress(st, sr, M.comp);
  width(st, sr, M.width, { monoBelow: 120 });
  saturate(st, M.sat);

  // gain into the limiter: aim at the target, never push more than maxLimit dB
  const tp0 = truePeak(st);
  const gMax = M.ceiling - tp0 + M.maxLimit;
  let gDb = Math.min(gMax, M.lufs - loudness(st, sr));
  let out = null;
  let meas = -Infinity;
  let gr = 0;
  for (let it = 0; it < 3; it++) {
    out = scale(copy(st), dbToGain(gDb));
    gr = limit(out, sr, { ceiling: M.ceiling, lookahead: 2, release: 80 }).maxGR;
    meas = loudness(out, sr);
    const err = M.lufs - meas;
    if (Math.abs(err) < 0.25 || gDb >= gMax - 1e-6) break;
    gDb = Math.min(gMax, gDb + err);
  }
  st.L.set(out.L);
  st.R.set(out.R);

  const N = st.L.length;
  const dur = N / sr;
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    const f = Math.min(1, fadeIn > 0 ? t / fadeIn : 1, fadeOut > 0 ? (dur - t) / fadeOut : 1);
    if (f < 1) {
      st.L[i] *= Math.max(0, f);
      st.R[i] *= Math.max(0, f);
    }
  }
  return { flavour: M, lufs: meas, truePeak: truePeak(st), limiterGR: gr };
}

// ffmpeg biquad-family filters for an EQ band list
function ffBand(b) {
  const w = (b.q ?? Math.SQRT1_2).toFixed(3);
  if (b.type === 'highpass') return `highpass=f=${b.f}:t=q:w=${w}`;
  if (b.type === 'lowpass') return `lowpass=f=${b.f}:t=q:w=${w}`;
  if (!b.gain) return null;
  if (b.type === 'peaking') return `equalizer=f=${b.f}:t=q:w=${w}:g=${b.gain}`;
  if (b.type === 'lowshelf') return `bass=g=${b.gain}:f=${b.f}:t=q:w=${w}`;
  if (b.type === 'highshelf') return `treble=g=${b.gain}:f=${b.f}:t=q:w=${w}`;
  return null;
}

/**
 * ffmpeg -af chain mastering an external track or a voiceover mix with the
 * same flavour: level to the reference → HP → EQ → acompressor → width →
 * level to the target → alimiter at the ceiling. Pass the input's measured
 * integrated loudness (e.g. analyzeTrack(file).lufs) as `lufs` so the
 * compressor works at the same level as the synth chain; without it the
 * input is assumed to be around −14 LUFS. The CLI's loudnorm in mux still
 * does the exact −14 LUFS / −1 dBTP pass afterwards.
 */
export function masterFilter(flavour = 'clean', { lufs = -14, stereo = true } = {}) {
  const M = resolveMaster(flavour);
  const pre = Number.isFinite(lufs) ? REF_LUFS - lufs : REF_LUFS + 14;
  const C = M.comp;
  const parts = [
    `volume=${pre.toFixed(2)}dB`,
    ffBand({ type: 'highpass', f: M.hp }),
    ...[...tilt(M.tilt), ...M.eq].map(ffBand),
    `acompressor=threshold=${C.threshold}dB:ratio=${C.ratio}:attack=${C.attack}:release=${C.release}:knee=${Math.min(8, Math.max(1, dbToGain(C.knee / 2))).toFixed(2)}:makeup=1`,
    stereo && M.width !== 1 ? `extrastereo=m=${M.width}:c=false` : null,
    // approximate level after the comp, then push into the limiter like the JS chain
    `volume=${(M.lufs - REF_LUFS + Math.min(3, (C.ratio - 1) * 1.5)).toFixed(2)}dB`,
    `alimiter=limit=${dbToGain(M.ceiling - 0.3).toFixed(4)}:attack=2:release=80:level=disabled`,
  ];
  return parts.filter(Boolean).join(',');
}
