// Import a folder of photos / clips / music into a media-mode project:
// normalize everything to the target format with ffmpeg, write a manifest and
// (optionally) a project JSON. The scenes only ever read the normalized files.
import { mkdir, readdir, writeFile, copyFile, stat } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { probe } from '../render/ffmpeg.js';
import { slug } from '../config.js';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.bmp', '.tif', '.tiff']);
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg']);

const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

async function listFiles(dir) {
  const out = [];
  async function walk(d) {
    for (const name of await readdir(d)) {
      if (name.startsWith('.')) continue;
      const file = path.join(d, name);
      const s = await stat(file);
      if (s.isDirectory()) await walk(file);
      else out.push(file);
    }
  }
  await walk(dir);
  return out.sort(natural);
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
}

export function classifyFiles(files) {
  const images = [];
  const videos = [];
  const audio = [];
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (IMAGE_EXT.has(ext)) images.push(file);
    else if (VIDEO_EXT.has(ext)) videos.push(file);
    else if (AUDIO_EXT.has(ext)) audio.push(file);
  }
  return { images, videos, audio };
}

async function processImage(src, out, ext) {
  const target = out.endsWith('.png') ? out : out.replace(/\.(tif|tiff|bmp)$/i, '.jpg');
  // cap the longest side (a full-page screenshot can be 1480×7000+)
  const fit = "scale=w='if(gt(iw,ih),min(2560,iw),-2)':h='if(gt(iw,ih),-2,min(2560,ih))':flags=lanczos";
  const args = ext === '.png'
    ? ['-i', src, '-frames:v', '1', '-vf', fit, target]
    : ['-i', src, '-frames:v', '1', '-vf', `${fit},format=yuvj420p`, '-q:v', '2', target];
  await runFfmpeg(args);
  const p = await probe(target);
  return { file: path.basename(target), width: p.width, height: p.height };
}

async function processVideo(src, out, maxSeconds = 8) {
  // Playwright's Chromium has no H.264 decoder: normalise clips to VP9/WebM.
  await runFfmpeg([
    '-i', src, '-t', String(maxSeconds),
    '-vf', "scale='min(1920,iw)':-2:flags=lanczos,fps=30",
    '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '32', '-g', '15', // short GOP: cheap, exact seeks per frame
    '-row-mt', '1', '-cpu-used', '4', '-pix_fmt', 'yuv420p',
    out,
  ]);
  const duration = (await probe(out)).duration;
  const poster = out.replace(/\.webm$/, '-poster.jpg');
  await runFfmpeg(['-ss', String(Math.min(0.4, duration / 3)), '-i', out, '-frames:v', '1', '-q:v', '3', poster]);
  const p = await probe(out);
  return { file: path.basename(out), poster: path.basename(poster), duration, width: p.width, height: p.height };
}

export async function importMedia({ dir, workDir, name, format = 'reels', title, subtitle, cta, url, music, force = false, maxVideoSeconds = 8 }) {
  const files = await listFiles(dir);
  const { images, videos, audio } = classifyFiles(files);
  if (!images.length && !videos.length) throw new Error(`No images or videos found in ${dir}`);
  if (images.length + videos.length > 24) throw new Error('Too many files (max 24 images + videos)');
  const mediaDir = path.join(workDir, 'media');
  await mkdir(mediaDir, { recursive: true });

  const items = [];
  let i = 0;
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (IMAGE_EXT.has(ext)) {
      i++;
      const out = path.join(mediaDir, `img-${String(i).padStart(2, '0')}${ext === '.png' ? '.png' : '.jpg'}`);
      const meta = await processImage(file, out, ext);
      items.push({ kind: 'image', ...meta, at: i, source: path.basename(file) });
    } else if (VIDEO_EXT.has(ext)) {
      i++;
      const out = path.join(mediaDir, `clip-${String(i).padStart(2, '0')}.webm`);
      const meta = await processVideo(file, out, maxVideoSeconds);
      items.push({ kind: 'video', ...meta, at: i, source: path.basename(file) });
    }
  }

  let audioFile = null;
  const musicSrc = music || audio[0] || null;
  if (musicSrc) {
    const ext = path.extname(musicSrc).toLowerCase() || '.mp3';
    const out = path.join(mediaDir, `music${ext}`);
    await copyFile(musicSrc, out);
    audioFile = path.basename(out);
  }

  const manifest = {
    createdAt: new Date().toISOString(),
    title: title || path.basename(dir),
    subtitle: subtitle || '',
    cta: cta || 'Shop now',
    url: url || null,
    items,
    images: items.filter((x) => x.kind === 'image'),
    videos: items.filter((x) => x.kind === 'video'),
    audio: audioFile,
  };
  await writeFile(path.join(mediaDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  const projectFile = path.join(path.dirname(path.dirname(workDir)), 'projects', `${slug(name)}.json`);
  if (force || !(await stat(projectFile).then(() => true, () => false))) {
    const project = {
      name: slug(name),
      mode: 'media',
      format,
      prompt: title || manifest.title || `Promo from ${path.basename(dir)}`,
      media: {
        title: manifest.title,
        subtitle: manifest.subtitle,
        cta: manifest.cta,
        url: manifest.url,
        audio: audioFile,
      },
      lockup: { title: manifest.title, tagline: manifest.subtitle || manifest.cta },
      social: { caption: manifest.title ? `${manifest.title}\n\n${manifest.subtitle || ''}`.trim() : null },
    };
    await mkdir(path.dirname(projectFile), { recursive: true });
    await writeFile(projectFile, JSON.stringify(project, null, 2) + '\n');
  }
  return { manifest, projectFile, images: images.length, videos: videos.length, audio: audioFile };
}
