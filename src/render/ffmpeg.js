import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

export function run(args, { stdin = false, quiet = true } = {}) {
  const proc = spawn('ffmpeg', ['-hide_banner', '-loglevel', quiet ? 'error' : 'info', '-y', ...args], {
    stdio: [stdin ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
  if (stdin) proc.stdin.on('error', () => {}); // EPIPE is surfaced by write()
  const done = new Promise((resolve, reject) => {
    proc.on('error', (e) => reject(new Error(`Cannot start ffmpeg: ${e.message}. Install it and make sure it is on PATH.`)));
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
  return { proc, done };
}

// Writes a buffer to the encoder and resolves once it has been flushed. The
// callback also reports EPIPE/other stream errors, so a dead encoder fails the
// render instead of waiting forever for a 'drain' event that never comes.
export function write(stream, buf) {
  return new Promise((resolve, reject) => {
    if (!stream || stream.destroyed || stream.writableEnded) return reject(new Error('Encoder input closed — ffmpeg stopped'));
    try {
      stream.write(buf, (err) => (err ? reject(err) : resolve()));
    } catch (e) {
      reject(e);
    }
  });
}

// ffprobe metadata for validation and social platform checks.
export function probe(file) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file]);
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(new Error(`Cannot start ffprobe: ${e.message}`)));
    p.on('close', (code) => {
      if (code !== 0) return reject(new Error(`ffprobe exited with ${code}: ${err.trim()}`));
      try {
        const j = JSON.parse(out);
        const v = j.streams?.find((s) => s.codec_type === 'video');
        resolve({
          duration: Number(j.format?.duration || v?.duration || 0),
          size: Number(j.format?.size || 0),
          width: v?.width || 0,
          height: v?.height || 0,
          codec: v?.codec_name || '',
          fps: v?.r_frame_rate ? v.r_frame_rate.split('/').reduce((a, b) => (b ? a / b : a)) : 0,
        });
      } catch (e) {
        reject(e);
      }
    });
  });
}

export async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}
