// Frame-accurate capture: N headless Chromium instances render frames in
// parallel and frames are streamed in order into ffmpeg (image2pipe → H.264,
// 60 fps CFR). One browser per worker: pages sharing one browser serialise on
// its compositor, so 6 pages in one browser were slower than 3 (measured
// 17.7 vs 38.4 screenshots/s on a 10-core Mac).
import os from 'node:os';
import { launch, openStage } from './browser.js';
import { run, write } from './ffmpeg.js';

const finite = (n, fallback = 0) => (Number.isFinite(+n) ? +n : fallback);

// Sub-frames for output frame f: with motion blur, the first and last sample
// of the shutter are taken first; if they are byte-identical nothing moved
// during the shutter, so the samples in between are skipped and reused.
export async function frameSamples(shoot, sub) {
  if (sub === 1) return { still: false, frames: [await shoot(0)] };
  const a = await shoot(0);
  const b = await shoot(sub - 1);
  if (a.equals(b)) return { still: true, frames: Array(sub).fill(a) };
  const mid = [];
  for (let k = 1; k < sub - 1; k++) mid.push(await shoot(k));
  return { still: false, frames: [a, ...mid, b] };
}

// Motion blur: each output frame averages `blur` sub-frames spread over a
// 180° shutter (half a frame interval), like a real camera.
export async function renderVideo({
  out, fps, width, height, from, to, workers, crf = 18, preset = 'medium', blur = 4, shutter = 0.5,
  frameFormat = 'jpeg', jpegQuality = 95, onProgress, monitor, project,
}) {
  fps = finite(fps, 60);
  from = finite(from, 0);
  to = finite(to, 0);
  if (fps <= 0) throw new Error('video: fps must be greater than 0');
  if (!(from >= 0) || !(to > from)) throw new Error(`video: invalid range ${from}s → ${to}s (use --from <s> --to <s>)`);
  const first = Math.round(from * fps);
  const last = Math.round(to * fps); // exclusive
  const total = last - first;
  if (total <= 0) throw new Error('video: the selected range is shorter than one frame');
  workers = Math.max(1, Math.min(Math.round(finite(workers, Math.min(6, os.cpus().length - 2))), total));

  const browsers = [];
  let stages;
  try {
    // allSettled: if one launch fails, the ones that did start must still be closed
    const launched = await Promise.allSettled(Array.from({ length: workers }, () => launch()));
    browsers.push(...launched.filter((r) => r.status === 'fulfilled').map((r) => r.value));
    const failed = launched.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
    stages = await Promise.all(browsers.map((b) => openStage(b, { width, height, project })));
  } catch (e) {
    await Promise.all(browsers.map((b) => b.close())); // a scene error while loading must not leave Chromium running
    throw e;
  }

  const sub = Math.max(1, Math.round(finite(blur, 1)));
  const subTime = (f, k) => (sub === 1 ? f / fps : (f + (k / (sub - 1) - 0.5) * shutter) / fps);
  const blurFilter = sub > 1 ? ['-vf', `tmix=frames=${sub},select='eq(mod(n,${sub}),${sub - 1})',setpts=N/(${fps}*TB)`] : [];
  const codec = frameFormat === 'jpeg' ? 'mjpeg' : 'png';
  const enc = run([
    '-f', 'image2pipe', '-framerate', String(fps * sub), '-c:v', codec, '-i', '-', ...blurFilter,
    '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-tune', 'animation',
    '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-r', String(fps), '-movflags', '+faststart', out,
  ], { stdin: true });

  const started = Date.now();
  let stopped = false;
  let aborted = false;
  let still = 0; // output frames whose shutter saw no motion
  enc.done.catch(() => {}); // a stopped render kills ffmpeg on purpose

  // Workers pull the next frame as soon as they are free (no lockstep batches
  // waiting for the slowest page); the writer feeds ffmpeg strictly in order.
  // Workers stay at most AHEAD frames in front of the writer to bound memory.
  const AHEAD = workers * 4;
  const ready = new Map();
  let nextJob = 0;
  let written = 0;
  let failure = null;
  let wakeWriter = () => {};
  let wakeWorkers = [];
  const notifyWriter = () => wakeWriter();
  const release = () => {
    const w = wakeWorkers;
    wakeWorkers = [];
    w.forEach((r) => r());
  };
  const halted = () => failure || stopped || monitor?.stopped;

  const work = async (stage) => {
    while (!halted()) {
      const i = nextJob++;
      if (i >= total) return;
      while (i - written >= AHEAD && !halted()) await new Promise((r) => wakeWorkers.push(r));
      if (halted()) return;
      const f = first + i;
      const shoot = (k) => stage.frame(Math.min(to, Math.max(0, subTime(f, k))), frameFormat === 'jpeg' ? 'jpeg' : 'png', jpegQuality);
      const r = await frameSamples(shoot, sub);
      if (r.still) still++;
      ready.set(i, r.frames);
      notifyWriter();
    }
  };
  const pool = Promise.all(stages.map((s) => work(s).catch((e) => { failure ||= e; notifyWriter(); release(); })));
  let poolDone = false;
  pool.then(() => { poolDone = true; notifyWriter(); });

  try {
    while (written < total) {
      if (monitor?.stopped) {
        stopped = true;
        break;
      }
      if (failure) throw failure;
      const frames = ready.get(written);
      if (!frames) {
        if (poolDone) break; // only after a stop/failure: the loop above reports it
        await new Promise((r) => {
          wakeWriter = r;
          // a stop pressed in the window must not wait for the next frame
          setTimeout(r, 250).unref?.();
        });
        continue;
      }
      ready.delete(written);
      for (const buf of frames) await write(enc.proc.stdin, buf);
      written++;
      release();
      const secs = (Date.now() - started) / 1000;
      onProgress?.(written, total, secs);
      monitor?.frame(frames[frames.length - 1]);
      monitor?.progress(written, total, secs);
    }
    if (failure) throw failure;
    const errs = stages.flatMap((s) => s.errors);
    if (errs.length) throw new Error(`Scene errors during render:\n${errs.join('\n')}`);
  } catch (e) {
    aborted = true;
    failure ||= e;
    enc.proc.kill('SIGKILL');
    throw e;
  } finally {
    stopped ||= !aborted && written < total;
    release();
    notifyWriter();
    await pool;
    if (stopped || aborted) enc.proc.kill('SIGKILL');
    else enc.proc.stdin.end();
    await Promise.all(browsers.map((b) => b.close()));
  }
  if (stopped) return { stopped: true, frames: 0, seconds: (Date.now() - started) / 1000 };
  await enc.done;
  return { frames: total, still, seconds: (Date.now() - started) / 1000 };
}

export async function renderStills({ times, width, height, outDir, project, query = '', prefix = 'still' }) {
  const { writeFile } = await import('node:fs/promises');
  const browser = await launch();
  try {
    const stage = await openStage(browser, { width, height, project, query });
    const files = [];
    for (const t of times) {
      const file = `${outDir}/${prefix}-${t.toFixed(2)}s.png`;
      await writeFile(file, await stage.frame(t, 'png'));
      files.push(file);
    }
    return files;
  } finally {
    await browser.close();
  }
}
