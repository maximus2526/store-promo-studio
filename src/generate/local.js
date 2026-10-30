// Local generation endpoints: nothing leaves the machine and nothing costs
// per call. ComfyUI runs any workflow (FLUX, SDXL, Wan 2.x, LTX-Video,
// HunyuanVideo…); AUTOMATIC1111 / Forge for quick SD images; "custom" for
// your own HTTP server (diffusers script, Ollama-style wrapper, …).
// Untested against live servers: request shapes follow each project's API.
import { readFile } from 'node:fs/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { call, poll, sizeFor, dataUri, download } from './util.js';
import { kenburnsArgs, ffmpeg } from './fit.js';

const trimUrl = (u) => String(u).replace(/\/+$/, '');

// ── ComfyUI ───────────────────────────────────────────────────────────────
// Export your workflow with "Save (API format)" and put placeholders in its
// inputs: {{prompt}} {{negative}} {{width}} {{height}} {{seed}} {{frames}}
// {{fps}} {{image}}. Numbers are substituted as numbers.
export function fillWorkflow(workflow, vars) {
  const walk = (v) => {
    if (typeof v === 'string') {
      const whole = /^\{\{(\w+)\}\}$/.exec(v);
      if (whole && whole[1] in vars) return vars[whole[1]];
      return v.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(workflow);
}

async function comfy(job, creds) {
  const base = trimUrl(job.endpoint || creds.comfyui || 'http://127.0.0.1:8188');
  const wfFile = job.workflow || (job.kind === 'video' ? creds.comfyuiVideoWorkflow : creds.comfyuiImageWorkflow);
  if (!wfFile) throw new Error('ComfyUI: pass --workflow <api-format.json> (or set COMFYUI_IMAGE_WORKFLOW / COMFYUI_VIDEO_WORKFLOW)');
  const s = sizeFor(job.aspect, job.kind === 'video' ? 832 * 480 : 1024 * 1024);
  let image = '';
  if (job.image) {
    // upload the reference image so a LoadImage node can use {{image}}
    const img = await dataUri(job.image);
    const form = new FormData();
    form.append('image', new Blob([Buffer.from(img.b64, 'base64')], { type: img.mime }), `sps-${Date.now()}.png`);
    form.append('overwrite', 'true');
    const up = await call(`${base}/upload/image`, { body: form });
    image = up.name;
  }
  const out = [];
  for (let i = 0; i < job.count; i++) {
    const vars = {
      prompt: job.prompt,
      negative: job.negative || '',
      width: s.width,
      height: s.height,
      seed: (job.seed ?? Math.floor(Math.random() * 2 ** 31)) + i,
      frames: Math.round((job.duration || 5) * (job.fps || 16)) + 1,
      fps: job.fps || 16,
      image,
    };
    const workflow = fillWorkflow(JSON.parse(await readFile(wfFile, 'utf8')), vars);
    const { prompt_id: id } = await call(`${base}/prompt`, { json: { prompt: workflow, client_id: 'store-promo-studio' } });
    const hist = await poll(
      async () => {
        const h = await call(`${base}/history/${id}`, { method: 'GET' });
        const entry = h[id];
        if (entry?.status?.status_str === 'error') throw new Error(`ComfyUI: workflow failed (${JSON.stringify(entry.status.messages || []).slice(0, 300)})`);
        return entry?.outputs && Object.keys(entry.outputs).length ? entry : undefined;
      },
      { everyMs: 2000, timeoutMs: 60 * 60 * 1000, label: 'ComfyUI' },
    );
    for (const node of Object.values(hist.outputs)) {
      for (const f of [...(node.images || []), ...(node.gifs || []), ...(node.videos || [])]) {
        if (f.type === 'temp') continue; // previews
        const q = new URLSearchParams({ filename: f.filename, subfolder: f.subfolder || '', type: f.type || 'output' });
        out.push(await download(`${base}/view?${q}`));
      }
    }
  }
  return out;
}

// ── AUTOMATIC1111 / Forge WebUI (started with --api) ──────────────────────
async function a1111(job, creds) {
  if (job.kind !== 'image') throw new Error('AUTOMATIC1111/Forge: images only (use ComfyUI for local video)');
  const base = trimUrl(job.endpoint || creds.a1111 || 'http://127.0.0.1:7860');
  const s = sizeFor(job.aspect, 1024 * 1024);
  const body = {
    prompt: job.prompt,
    negative_prompt: job.negative || '',
    width: s.width,
    height: s.height,
    batch_size: job.count,
    steps: job.options?.steps ?? 28,
    cfg_scale: job.options?.cfg ?? 6,
    sampler_name: job.options?.sampler || 'DPM++ 2M',
    ...(job.seed != null ? { seed: job.seed } : {}),
    ...(job.model ? { override_settings: { sd_model_checkpoint: job.model } } : {}),
  };
  let data;
  if (job.image) {
    body.init_images = [(await dataUri(job.image)).b64];
    body.denoising_strength = job.options?.strength ?? 0.55;
    data = await call(`${base}/sdapi/v1/img2img`, { json: body, timeoutMs: 30 * 60 * 1000 });
  } else {
    data = await call(`${base}/sdapi/v1/txt2img`, { json: body, timeoutMs: 30 * 60 * 1000 });
  }
  return (data.images || []).map((b64) => ({ b64, ext: 'png' }));
}

// ── custom HTTP endpoint (your own local or private server) ──────────────
// POST <endpoint> with JSON { kind, prompt, negative, aspect, width, height,
// count, duration, image (data URI) }. Respond with an image/video body, or
// JSON { files: [{ url } | { b64, ext }] }.
async function custom(job, creds) {
  const url = job.endpoint || creds.custom;
  if (!url) throw new Error('custom: pass --endpoint http://host:port/path (or set GEN_ENDPOINT)');
  const s = sizeFor(job.aspect);
  const res = await call(url, {
    headers: creds.customToken ? { Authorization: `Bearer ${creds.customToken}` } : {},
    json: { kind: job.kind, prompt: job.prompt, negative: job.negative || '', aspect: s.ratio, width: s.width, height: s.height, count: job.count, duration: job.duration, image: job.image ? (await dataUri(job.image)).uri : null, model: job.model || null, options: job.options || {} },
    raw: true,
    timeoutMs: 60 * 60 * 1000,
  });
  const type = res.headers.get('content-type') || '';
  if (/^(image|video)\//.test(type)) return [{ data: Buffer.from(await res.arrayBuffer()), ext: type.split('/')[1].split(';')[0].replace('jpeg', 'jpg') }];
  const json = await res.json();
  return (json.files || []).map((f) => (f.url ? { url: f.url } : { b64: f.b64, ext: f.ext || (job.kind === 'video' ? 'mp4' : 'png') }));
}

// ── Ken Burns (offline): a still becomes a camera-move clip with ffmpeg ──────
// No model, no key, no cost: the free fallback for "animate this picture".
async function kenburns(job) {
  if (!job.image) throw new Error('kenburns: pass --image <still> (it animates an existing picture)');
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-kb-'));
  try {
    const s = sizeFor(job.aspect, 1920 * 1080);
    const out = path.join(dir, 'clip.mp4');
    const area = s.width >= s.height ? [1920, 1080] : [1080, s.height > s.width * 1.5 ? 1920 : 1350];
    const size = s.ratio === '1:1' ? [1080, 1080] : s.ratio === '9:16' ? [1080, 1920] : s.ratio === '4:5' ? [1080, 1350] : area;
    await ffmpeg(kenburnsArgs({ input: job.image, output: out, width: size[0], height: size[1], seconds: job.duration || 5, move: job.move || 'push-in' }));
    return [{ data: await readFile(out), ext: 'mp4' }];
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export const LOCAL = {
  kenburns: { label: 'Ken Burns (offline, ffmpeg): animates a still with a camera move', kinds: ['video'], env: [], local: true, run: kenburns, model: 'ffmpeg zoompan (use --move)' },
  comfyui: { label: 'ComfyUI (local, any workflow — FLUX, SDXL, Wan, LTX-Video…)', kinds: ['image', 'video'], env: ['COMFYUI_URL'], local: true, run: comfy, model: 'from your workflow' },
  a1111: { label: 'AUTOMATIC1111 / Forge WebUI (local, --api)', kinds: ['image'], env: ['A1111_URL'], local: true, run: a1111, model: 'current checkpoint (or --model)' },
  custom: { label: 'Custom HTTP endpoint (local or private server)', kinds: ['image', 'video'], env: ['GEN_ENDPOINT'], local: true, run: custom, model: 'whatever your server runs' },
};
