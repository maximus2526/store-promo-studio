// Fail fast with an actionable message instead of breaking 60 seconds into a render.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

export function checkNode(min = 20) {
  const major = +process.versions.node.split('.')[0];
  if (major < min) throw new Error(`Node ${min}+ is required (you have ${process.versions.node})`);
}

export function checkFfmpeg() {
  const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error('ffmpeg is not installed or not on PATH. Install it (brew install ffmpeg) and retry.');
  const p = spawnSync('ffprobe', ['-version'], { encoding: 'utf8' });
  if (p.error || p.status !== 0) throw new Error('ffprobe is not installed or not on PATH. It ships with ffmpeg.');
}

export function checkChromium() {
  let file = '';
  try {
    file = chromium.executablePath();
  } catch {
    file = '';
  }
  if (file && existsSync(file)) return;
  // headless renders use the smaller headless_shell build
  const m = /[\\/]chromium-(\d+)[\\/]/.exec(file || '');
  if (m) {
    const cache = file.slice(0, m.index);
    const exe = process.platform === 'darwin' ? 'chrome-mac/headless_shell' : process.platform === 'win32' ? 'chrome-win/headless_shell.exe' : 'chrome-linux/headless_shell';
    if (existsSync(path.join(cache, `chromium_headless_shell-${m[1]}`, exe))) return;
  }
  throw new Error('Playwright Chromium is missing. Run: npx playwright install chromium-headless-shell');
}

export function preflight({ ffmpeg = false, browser = false } = {}) {
  checkNode();
  if (ffmpeg) checkFfmpeg();
  if (browser) checkChromium();
}
