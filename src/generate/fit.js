// ffmpeg helpers for generated media: cover-crop to a project format (so a
// 1:1 model output fits a 9:16 reel) and an offline Ken Burns clip made from
// a still. Argument builders are pure, so they are testable without ffmpeg.
import { spawn } from 'node:child_process';
import { MOVES } from './prompts.js';

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

// scale to cover width×height, then centre-crop
export function fitArgs({ input, output, width, height, video = false }) {
  if (!input || !output || !(width > 0) || !(height > 0)) throw new Error('fit: input, output, width and height are required');
  const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase:flags=lanczos,crop=${width}:${height}`;
  return video
    ? ['-i', input, '-vf', vf, '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', '-movflags', '+faststart', output]
    : ['-i', input, '-vf', vf, '-frames:v', '1', '-q:v', '2', output];
}

// A still → mp4 with a camera move (zoompan on an upscaled frame so it stays smooth)
export function kenburnsArgs({ input, output, width, height, seconds = 5, fps = 30, move = 'push-in' }) {
  const M = MOVES[move];
  if (!M) throw new Error(`kenburns: unknown move "${move}" (use: ${Object.keys(MOVES).join(' | ')})`);
  const W = even(width);
  const H = even(height);
  const frames = Math.max(2, Math.round(seconds * fps));
  const [z0, z1] = M.zoom;
  const [p0, p1] = M.pan;
  const [t0, t1] = M.tilt || [0, 0];
  const k = `(on/${frames - 1})`;
  const z = `(${z0}+(${z1}-${z0})*${k})`;
  // pan/tilt run over the spare room the zoom leaves (±1 = the full range)
  const x = `(iw-iw/zoom)/2*(1+(${p0}+(${p1}-${p0})*${k}))`;
  const y = `(ih-ih/zoom)/2*(1+(${t0}+(${t1}-${t0})*${k}))`;
  const vf = `scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W * 2}:${H * 2},zoompan=z='${z}':x='${x}':y='${y}':d=${frames}:s=${W}x${H}:fps=${fps},format=yuv420p`;
  return ['-loop', '1', '-i', input, '-vf', vf, '-frames:v', String(frames), '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-movflags', '+faststart', output];
}

export function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(new Error(`ffmpeg not available: ${e.message}`)));
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg failed (${c}): ${err.slice(-300)}`))));
  });
}
