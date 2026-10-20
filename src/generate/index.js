// AI image / video generation: one job format for cloud and local providers.
// Results land in work/<name>/gen/ with a manifest, and can be imported into a
// media project (`generate … --import`) like your own photos and clips.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { CLOUD } from './cloud.js';
import { LOCAL } from './local.js';
import { save, redact } from './util.js';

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
    const note = p.local ? (creds[name] ? `endpoint ${creds[name]}` : 'default local endpoint') : ready ? 'key set' : `set ${p.env.join(' / ')}`;
    return { name, label: p.label, kinds: p.kinds, model: p.model, local: !!p.local, ready, note };
  });
}

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'gen';

export function normaliseJob(job, defaults = {}) {
  const j = { ...defaults, ...job };
  if (!j.provider || !PROVIDERS[j.provider]) throw new Error(`generate: unknown provider "${j.provider}" (use: ${Object.keys(PROVIDERS).join(' | ')})`);
  if (!['image', 'video'].includes(j.kind)) throw new Error('generate: kind must be "image" or "video"');
  if (!PROVIDERS[j.provider].kinds.includes(j.kind)) throw new Error(`generate: ${j.provider} does not do ${j.kind} (it does: ${PROVIDERS[j.provider].kinds.join(', ')})`);
  if (!j.prompt) throw new Error('generate: a prompt is required');
  j.count = Math.max(1, Math.min(8, Math.round(Number(j.count) || 1)));
  if (j.kind === 'video') j.count = Math.min(j.count, 2);
  j.aspect ||= '16:9';
  return j;
}

/** Run one job, save its files into outDir and append them to outDir/manifest.json. */
export async function runJob(job, { outDir, root, log = console.log }) {
  const creds = loadGenCredentials(root);
  const provider = PROVIDERS[job.provider];
  await mkdir(outDir, { recursive: true });
  const started = Date.now();
  log(`▶ ${provider.label}: ${job.kind}${job.count > 1 ? ` ×${job.count}` : ''} · ${job.aspect}${job.model ? ` · ${job.model}` : ''}${job.image ? ' · from image' : ''}`);
  let items;
  try {
    items = await provider.run(job, creds);
  } catch (e) {
    throw new Error(redact(e.message));
  }
  if (!items?.length) throw new Error(`${job.provider}: finished without any output`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  const files = await save(outDir, `${stamp}-${job.provider}-${job.kind}-${slugify(job.prompt)}`, items);
  const manifestFile = path.join(outDir, 'manifest.json');
  const manifest = await readFile(manifestFile, 'utf8').then(JSON.parse, () => ({ items: [] }));
  for (const f of files) {
    manifest.items.push({
      file: path.basename(f),
      kind: job.kind,
      provider: job.provider,
      model: job.model || provider.model,
      prompt: job.prompt,
      negative: job.negative || null,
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
