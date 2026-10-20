// Import a folder of photos / clips / music into a media-mode project:
// normalize everything to the target format with ffmpeg, write a manifest and
// (optionally) a project JSON. The scenes only ever read the normalized files.
import { mkdir, readdir, writeFile, copyFile, stat, lstat, rm, rename, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { probe } from '../render/ffmpeg.js';
import { slug } from '../config.js';

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.bmp', '.tif', '.tiff']);
const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi']);
const AUDIO_EXT = new Set(['.mp3', '.wav', '.m4a', '.aac', '.flac', '.ogg']);

const natural = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

// Files and folders (recursively). lstat: a symlinked folder is skipped, so a
// link loop can't recurse forever; a symlinked file is followed.
async function listFiles(inputs) {
  const out = [];
  async function add(file, top) {
    const l = await lstat(file);
    if (l.isSymbolicLink()) {
      const t = await stat(file).catch(() => null);
      if (t?.isFile()) out.push(file);
      return;
    }
    if (l.isDirectory()) {
      for (const name of (await readdir(file)).sort(natural)) if (!name.startsWith('.')) await add(path.join(file, name), false);
    } else if (l.isFile()) out.push(file);
    else if (top) throw new Error(`Not a file or folder: ${file}`);
  }
  for (const input of [].concat(inputs)) await add(input, true);
  return out;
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

export async function importMedia({ dir, inputs, workDir, name, format = 'reels', title, subtitle, cta, url, music, force = false, maxVideoSeconds = 8, log = console.log }) {
  const sources = (inputs?.length ? inputs : [dir]).map((x) => path.resolve(x));
  const files = await listFiles(sources);
  const { images, videos, audio } = classifyFiles(files);
  if (!images.length && !videos.length) throw new Error(`No images or videos found in ${sources.join(', ')}`);
  if (images.length + videos.length > 24) throw new Error('Too many files (max 24 images + videos)');
  const mediaDir = path.join(workDir, 'media');

  // never silently mix two imports that happen to share a project name
  const prev = await readFile(path.join(mediaDir, 'manifest.json'), 'utf8').then(JSON.parse, () => null);
  if (prev?.sources && !force && JSON.stringify(prev.sources) !== JSON.stringify(sources)) {
    throw new Error(`${path.relative(process.cwd(), workDir)} already holds media imported from ${prev.sources.join(', ')} — pass --name <other> or --force`);
  }

  // build into a staging folder and swap it in at the end: a failed import
  // never leaves a manifest pointing at half-overwritten files
  const staging = `${mediaDir}.tmp-${process.pid}`;
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });

  const items = [];
  const skipped = [];
  let audioFile = null;
  let manifest;
  let i = 0;
  try {
    for (const file of files) {
      const ext = path.extname(file).toLowerCase();
      const kind = IMAGE_EXT.has(ext) ? 'image' : VIDEO_EXT.has(ext) ? 'video' : null;
      if (!kind) continue;
      const n = String(i + 1).padStart(2, '0');
      try {
        const meta =
          kind === 'image'
            ? await processImage(file, path.join(staging, `img-${n}${ext === '.png' ? '.png' : '.jpg'}`), ext)
            : await processVideo(file, path.join(staging, `clip-${n}.webm`), maxVideoSeconds);
        i++;
        items.push({ kind, ...meta, at: i, source: path.basename(file) });
      } catch (e) {
        skipped.push(path.basename(file));
        log(`  ! skipped ${path.basename(file)} (${e.message.split('\n')[0]})`);
      }
    }
    if (!items.length) throw new Error('None of the files could be imported');

    const musicSrc = music || audio[0] || null;
    if (musicSrc) {
      const ext = path.extname(musicSrc).toLowerCase() || '.mp3';
      const out = path.join(staging, `music${ext}`);
      await copyFile(musicSrc, out);
      audioFile = path.basename(out);
    }

    manifest = {
      createdAt: new Date().toISOString(),
    sources,
    skipped,
    title: title || path.basename(sources[0]).replace(path.extname(sources[0]), ''),
    subtitle: subtitle || '',
    cta: cta || 'Shop now',
    url: url || null,
    items,
    images: items.filter((x) => x.kind === 'image'),
    videos: items.filter((x) => x.kind === 'video'),
    audio: audioFile,
  };
    await writeFile(path.join(staging, 'manifest.json'), JSON.stringify(manifest, null, 2));
    await rm(mediaDir, { recursive: true, force: true });
    await rename(staging, mediaDir);
  } catch (e) {
    await rm(staging, { recursive: true, force: true });
    throw e;
  }

  const projectFile = path.join(path.dirname(path.dirname(workDir)), 'projects', `${slug(name)}.json`);
  if (force || !(await stat(projectFile).then(() => true, () => false))) {
    const project = {
      name: slug(name),
      mode: 'media',
      format,
      prompt: title || manifest.title || `Promo from ${path.basename(sources[0])}`,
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
