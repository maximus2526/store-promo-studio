// AI image / video generation: one job format for cloud and local providers.
// Results land in work/<name>/gen/ with a manifest, and can be imported into a
// media project (`generate … --import`) like your own photos and clips.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CLOUD } from './cloud.js';
import { LOCAL } from './local.js';
import { save, redact, wait } from './util.js';
import { buildPrompt } from './prompts.js';
import { fitArgs, ffmpeg } from './fit.js';
import { FORMATS } from '../config.js';

export const PROVIDERS = { ...LOCAL, ...CLOUD };

// Keys/endpoints from the environment, then providers.local.json (git-ignored).
export function loadGenCredentials(root) {
  let file = {};
  try {
    file = JSON.parse(readFileSync(path.join(root, 'providers.local.json'), 'utf8'));
  } catch {}
  const e = process.env;
  return {
    openai: e.OPENAI_API_KEY || file.openai || '',
    google: e.GEMINI_API_KEY || e.GOOGLE_API_KEY || file.google || '',
    stability: e.STABILITY_API_KEY || file.stability || '',
    replicate: e.REPLICATE_API_TOKEN || file.replicate || '',
    fal: e.FAL_KEY || file.fal || '',
    runway: e.RUNWAYML_API_SECRET || file.runway || '',
    luma: e.LUMAAI_API_KEY || file.luma || '',
    comfyui: e.COMFYUI_URL || file.comfyui || '',
    comfyuiImageWorkflow: e.COMFYUI_IMAGE_WORKFLOW || file.comfyuiImageWorkflow || '',
    comfyuiVideoWorkflow: e.COMFYUI_VIDEO_WORKFLOW || file.comfyuiVideoWorkflow || '',
    a1111: e.A1111_URL || file.a1111 || '',
    custom: e.GEN_ENDPOINT || file.custom || '',
    customToken: e.GEN_ENDPOINT_TOKEN || file.customToken || '',
  };
}

// which providers look usable right now (keys present / local defaults)
export function providerStatus(creds) {
  return Object.entries(PROVIDERS).map(([name, p]) => {
    const keyName = { openai: 'openai', google: 'google', stability: 'stability', replicate: 'replicate', fal: 'fal', runway: 'runway', luma: 'luma' }[name];
    const ready = p.local ? true : !!creds[keyName];
    const note = name === 'kenburns' ? 'offline, needs ffmpeg' : p.local ? (creds[name] ? `endpoint ${creds[name]}` : 'default local endpoint') : ready ? 'key set' : `set ${p.env.join(' / ')}`;
    return { name, label: p.label, kinds: p.kinds, model: p.model, local: !!p.local, ready, note };
  });
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gen';

// Cloud providers with a key first (best quality first), then your own local
// server, then the offline Ken Burns clip for "animate this still".
const AUTO = { image: ['openai', 'google', 'fal', 'replicate', 'stability', 'runway', 'luma', 'comfyui', 'a1111', 'custom'], video: ['google', 'fal', 'runway', 'luma', 'replicate', 'comfyui', 'custom', 'kenburns'] };

// Providers that can run this job right now, in preference order.
export function candidates(job, creds) {
  const status = Object.fromEntries(providerStatus(creds).map((p) => [p.name, p]));
  return AUTO[job.kind].filter((n) => {
    const p = status[n];
    if (!p || !p.ready || !p.kinds.includes(job.kind)) return false;
    if (n === 'kenburns') return !!job.image; // nothing to animate otherwise
    // a local server only counts when the user configured it
    if (p.local && !creds[n] && !(n === 'comfyui' && (creds.comfyuiImageWorkflow || creds.comfyuiVideoWorkflow || job.workflow))) return false;
    return true;
  });
}

const FIT = Object.keys(FORMATS);
const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v));

export function normaliseJob(job, defaults = {}) {
  const j = { ...defaults, ...job };
  j.provider ||= 'auto';
  if (j.provider !== 'auto' && !PROVIDERS[j.provider]) throw new Error(`generate: unknown provider "${j.provider}" (use: auto | ${Object.keys(PROVIDERS).join(' | ')})`);
  if (!['image', 'video'].includes(j.kind)) throw new Error('generate: kind must be "image" or "video"');
  if (j.provider !== 'auto' && !PROVIDERS[j.provider].kinds.includes(j.kind)) throw new Error(`generate: ${j.provider} does not do ${j.kind} (it does: ${PROVIDERS[j.provider].kinds.join(', ')})`);
  if (!j.prompt && j.provider === 'kenburns') j.prompt = `${j.move || 'push-in'} clip`; // it only animates the picture
  if (!j.prompt) throw new Error('generate: a prompt is required');
  if (typeof j.fallback === 'string') j.fallback = j.fallback.split(',').map((x) => x.trim()).filter(Boolean);
  for (const f of j.fallback || []) if (!PROVIDERS[f]) throw new Error(`generate: unknown fallback provider "${f}"`);
  if (j.fit && !FORMATS[j.fit]) throw new Error(`generate: unknown fit "${j.fit}" (use: ${FIT.join(' | ')})`);
  buildPrompt(j); // validates look / move now, not after a paid call
  j.count = Math.max(1, Math.min(8, Math.round(Number(j.count) || 1)));
  if (j.kind === 'video') j.count = Math.min(j.count, 2);
  j.retries = Math.max(0, Math.min(5, Math.round(num(j.retries) ?? 2)));
  j.aspect ||= '16:9';
  return j;
}

// errors worth another attempt: rate limits, 5xx, timeouts, dropped connections
export const isTransient = (e) => /\b(429|500|502|503|504)\b|timed? ?out|timeout|ECONNRESET|ETIMEDOUT|fetch failed|overloaded|rate.?limit/i.test(String(e?.message || e));

async function withRetry(fn, { retries, log, label, sleep = wait }) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt >= retries || !isTransient(e)) throw e;
      const ms = 2000 * 2 ** attempt;
      log(`  ↻ ${label}: ${redact(e.message).slice(0, 120)} — retry ${attempt + 1}/${retries} in ${ms / 1000}s`);
      await sleep(ms);
    }
  }
}

// cover-crop every saved file to a project format; originals go to raw/
async function fitFiles(files, format, outDir) {
  const { rename, mkdir: mk } = await import('node:fs/promises');
  const f = FORMATS[format];
  const rawDir = path.join(outDir, 'raw');
  await mk(rawDir, { recursive: true });
  const out = [];
  for (const file of files) {
    const video = /\.(mp4|webm|mov)$/i.test(file);
    const raw = path.join(rawDir, path.basename(file));
    await rename(file, raw);
    const dest = video ? file.replace(/\.\w+$/, '.mp4') : file.replace(/\.\w+$/, '.png');
    await ffmpeg(fitArgs({ input: raw, output: dest, width: f.width, height: f.height, video }));
    out.push(dest);
  }
  return out;
}

/** Run one job, save its files into outDir and append them to outDir/manifest.json. */
export async function runJob(job, { outDir, root, log = console.log, sleep } = {}) {
  const creds = loadGenCredentials(root);
  await mkdir(outDir, { recursive: true });
  const started = Date.now();
  const text = buildPrompt(job);
  // the provider chain: the chosen one (or every ready one for "auto"), then the fallbacks
  const chain = [...(job.provider === 'auto' ? candidates(job, creds) : [job.provider]), ...(job.fallback || [])].filter((n, i, a) => a.indexOf(n) === i && PROVIDERS[n].kinds.includes(job.kind));
  if (!chain.length) throw new Error(`generate: no provider is ready for ${job.kind}${job.kind === 'video' ? ' (set a key, or pass --image to animate a still with kenburns)' : ''} — see \`node cli.js generate --list\``);
  let items;
  let used;
  const errors = [];
  for (const name of chain) {
    const provider = PROVIDERS[name];
    log(`▶ ${provider.label}: ${job.kind}${job.count > 1 ? ` ×${job.count}` : ''} · ${job.aspect}${job.model ? ` · ${job.model}` : ''}${job.image ? ' · from image' : ''}${job.look ? ` · ${job.look}` : ''}${job.move ? ` · ${job.move}` : ''}`);
    try {
      items = await withRetry(() => provider.run({ ...job, ...text, provider: name }, creds), { retries: job.retries ?? 2, log, label: name, sleep });
      if (!items?.length) throw new Error('finished without any output');
      used = name;
      break;
    } catch (e) {
      errors.push(`${name}: ${redact(e.message)}`);
      if (chain.indexOf(name) < chain.length - 1) log(`  ! ${errors.at(-1).slice(0, 160)} — trying ${chain[chain.indexOf(name) + 1]}`);
    }
  }
  if (!used) throw new Error(errors.length === 1 ? errors[0] : `all providers failed:\n  ${errors.join('\n  ')}`);
  const provider = PROVIDERS[used];
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  let files = await save(outDir, `${stamp}-${used}-${job.kind}-${slugify(job.prompt)}`, items);
  if (job.fit) files = await fitFiles(files, job.fit, outDir);
  const manifestFile = path.join(outDir, 'manifest.json');
  const manifest = await readFile(manifestFile, 'utf8').then(JSON.parse, () => ({ items: [] }));
  for (const f of files) {
    manifest.items.push({
      file: path.basename(f),
      kind: job.kind,
      provider: used,
      model: job.model || provider.model,
      prompt: job.prompt,
      negative: text.negative || null,
      look: job.look || null,
      move: job.move || null,
      fit: job.fit || null,
      aspect: job.aspect,
      source: job.image ? path.basename(job.image) : null,
      at: new Date().toISOString(),
      seconds: Math.round((Date.now() - started) / 1000),
    });
  }
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2));
  files.forEach((f) => log(`  ✓ ${f}`));
  return files;
}
