// Cloud generation endpoints. Each adapter takes a normalised job and returns
// [{ data | url | b64, ext }]. Model ids are defaults only — every provider
// renames models over time, so `--model` / job.model always wins.
// Untested against live APIs: request shapes follow each provider's public docs.
import { call, poll, sizeFor, dataUri } from './util.js';

const need = (v, msg) => {
  if (!v) throw new Error(msg);
  return v;
};

// ── OpenAI Images (gpt-image-1) ───────────────────────────────────────────
async function openaiImage(job, creds) {
  const key = need(creds.openai, 'OpenAI: set OPENAI_API_KEY');
  const s = sizeFor(job.aspect);
  const size = s.name === 'landscape' ? '1536x1024' : s.name === 'portrait' ? '1024x1536' : '1024x1024';
  const headers = { Authorization: `Bearer ${key}` };
  let data;
  if (job.image) {
    // image edit / variation guided by a reference image
    const form = new FormData();
    form.append('model', job.model || 'gpt-image-1');
    form.append('prompt', job.prompt);
    form.append('size', size);
    form.append('n', String(job.count));
    const img = await dataUri(job.image);
    form.append('image', new Blob([Buffer.from(img.b64, 'base64')], { type: img.mime }), 'reference.png');
    data = await call('https://api.openai.com/v1/images/edits', { headers, body: form, timeoutMs: 300000 });
  } else {
    data = await call('https://api.openai.com/v1/images/generations', {
      headers,
      json: { model: job.model || 'gpt-image-1', prompt: job.prompt, n: job.count, size, quality: job.options?.quality || 'high' },
      timeoutMs: 300000,
    });
  }
  return (data.data || []).map((d) => (d.b64_json ? { b64: d.b64_json, ext: 'png' } : { url: d.url }));
}

// ── Google Gemini API: Imagen (images) and Veo (video) ────────────────────
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
async function googleImage(job, creds) {
  const key = need(creds.google, 'Google: set GEMINI_API_KEY');
  const model = job.model || 'imagen-4.0-generate-001';
  const data = await call(`${GEMINI}/models/${model}:predict`, {
    headers: { 'x-goog-api-key': key },
    json: { instances: [{ prompt: job.prompt }], parameters: { sampleCount: job.count, aspectRatio: sizeFor(job.aspect).ratio } },
    timeoutMs: 300000,
  });
  return (data.predictions || []).map((p) => ({ b64: p.bytesBase64Encoded, ext: (p.mimeType || 'image/png').split('/')[1].replace('jpeg', 'jpg') }));
}
async function googleVideo(job, creds) {
  const key = need(creds.google, 'Google: set GEMINI_API_KEY');
  const model = job.model || 'veo-3.0-generate-001';
  const instance = { prompt: job.prompt };
  if (job.image) {
    const img = await dataUri(job.image);
    instance.image = { bytesBase64Encoded: img.b64, mimeType: img.mime };
  }
  const op = await call(`${GEMINI}/models/${model}:predictLongRunning`, {
    headers: { 'x-goog-api-key': key },
    json: { instances: [instance], parameters: { aspectRatio: sizeFor(job.aspect).ratio, ...(job.negative ? { negativePrompt: job.negative } : {}) } },
  });
  const done = await poll(
    async () => {
      const st = await call(`${GEMINI}/${op.name}`, { method: 'GET', headers: { 'x-goog-api-key': key } });
      if (st.error) throw new Error(`Veo: ${st.error.message}`);
      return st.done ? st : undefined;
    },
    { everyMs: 10000, label: 'Veo' },
  );
  const samples = done.response?.generateVideoResponse?.generatedSamples || [];
  return samples.map((s) => ({ url: s.video.uri, headers: { 'x-goog-api-key': key } }));
}

// ── Stability AI (Stable Image Core / Ultra) ──────────────────────────────
async function stabilityImage(job, creds) {
  const key = need(creds.stability, 'Stability: set STABILITY_API_KEY');
  const tier = job.model || 'core'; // core | ultra | sd3
  const out = [];
  for (let i = 0; i < job.count; i++) {
    const form = new FormData();
    form.append('prompt', job.prompt);
    if (job.negative) form.append('negative_prompt', job.negative);
    form.append('aspect_ratio', sizeFor(job.aspect).ratio);
    form.append('output_format', 'png');
    if (job.image) {
      const img = await dataUri(job.image);
      form.append('image', new Blob([Buffer.from(img.b64, 'base64')], { type: img.mime }), 'reference.png');
      form.append('strength', String(job.options?.strength ?? 0.6));
    }
    const res = await call(`https://api.stability.ai/v2beta/stable-image/generate/${tier}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: 'image/*' },
      body: form,
      raw: true,
      timeoutMs: 300000,
    });
    out.push({ data: Buffer.from(await res.arrayBuffer()), ext: 'png' });
  }
  return out;
}

// ── Replicate: any hosted model (FLUX, SDXL, Kling, MiniMax, Wan, LTX…) ───
async function replicate(job, creds) {
  const key = need(creds.replicate, 'Replicate: set REPLICATE_API_TOKEN');
  const model = job.model || (job.kind === 'video' ? 'minimax/video-01' : 'black-forest-labs/flux-schnell');
  const s = sizeFor(job.aspect);
  const input = { prompt: job.prompt, aspect_ratio: s.ratio, ...(job.kind === 'image' ? { num_outputs: job.count } : {}), ...(job.options || {}) };
  if (job.negative) input.negative_prompt = job.negative;
  if (job.image) input[job.kind === 'video' ? 'first_frame_image' : 'image'] = (await dataUri(job.image)).uri;
  if (job.duration && job.kind === 'video') input.duration = job.duration;
  const [owner, name] = model.split(':')[0].split('/');
  const headers = { Authorization: `Bearer ${key}`, Prefer: 'wait=60' };
  const url = model.includes(':') ? 'https://api.replicate.com/v1/predictions' : `https://api.replicate.com/v1/models/${owner}/${name}/predictions`;
  let pred = await call(url, { headers, json: model.includes(':') ? { version: model.split(':')[1], input } : { input } });
  pred = await poll(
    async () => {
      if (pred.status === 'succeeded') return pred;
      if (pred.status === 'failed' || pred.status === 'canceled') throw new Error(`Replicate: ${pred.status} (${pred.error || 'no detail'})`);
      pred = await call(pred.urls.get, { method: 'GET', headers: { Authorization: `Bearer ${key}` } });
      return undefined;
    },
    { everyMs: 5000, label: 'Replicate' },
  );
  return [].concat(pred.output || []).filter((u) => typeof u === 'string').map((url) => ({ url }));
}

// ── fal.ai: queue API for image and video models ──────────────────────────
async function fal(job, creds) {
  const key = need(creds.fal, 'fal.ai: set FAL_KEY');
  const model = job.model || (job.kind === 'video' ? (job.image ? 'fal-ai/kling-video/v2.1/standard/image-to-video' : 'fal-ai/kling-video/v2.1/standard/text-to-video') : 'fal-ai/flux/schnell');
  const s = sizeFor(job.aspect);
  const input = { prompt: job.prompt, ...(job.options || {}) };
  if (job.kind === 'image') Object.assign(input, { image_size: s.name === 'landscape' ? 'landscape_16_9' : s.name === 'portrait' ? 'portrait_16_9' : 'square_hd', num_images: job.count });
  else Object.assign(input, { aspect_ratio: s.ratio, ...(job.duration ? { duration: String(job.duration) } : {}) });
  if (job.negative) input.negative_prompt = job.negative;
  if (job.image) input.image_url = (await dataUri(job.image)).uri;
  const headers = { Authorization: `Key ${key}` };
  const q = await call(`https://queue.fal.run/${model}`, { headers, json: input });
  await poll(
    async () => {
      const st = await call(q.status_url, { method: 'GET', headers });
      if (st.status === 'COMPLETED') return true;
      if (st.status === 'FAILED' || st.error) throw new Error(`fal.ai: ${st.error || 'failed'}`);
      return undefined;
    },
    { everyMs: 4000, label: 'fal.ai' },
  );
  const r = await call(q.response_url, { method: 'GET', headers });
  const urls = [...(r.images || []).map((i) => i.url), r.image?.url, r.video?.url, ...(r.videos || []).map((v) => v.url)].filter(Boolean);
  return urls.map((url) => ({ url }));
}

// ── Runway (Gen-4 image→video; text→image) ────────────────────────────────
const RUNWAY = 'https://api.dev.runwayml.com/v1';
async function runway(job, creds) {
  const key = need(creds.runway, 'Runway: set RUNWAYML_API_SECRET');
  const headers = { Authorization: `Bearer ${key}`, 'X-Runway-Version': '2024-11-06' };
  const s = sizeFor(job.aspect);
  let task;
  if (job.kind === 'video') {
    need(job.image, 'Runway video needs a start image (--image file); generate one first with --kind image');
    task = await call(`${RUNWAY}/image_to_video`, {
      headers,
      json: { model: job.model || 'gen4_turbo', promptImage: (await dataUri(job.image)).uri, promptText: job.prompt, ratio: s.name === 'portrait' ? '720:1280' : '1280:720', duration: job.duration && job.duration > 5 ? 10 : 5 },
    });
  } else {
    task = await call(`${RUNWAY}/text_to_image`, {
      headers,
      json: { model: job.model || 'gen4_image', promptText: job.prompt, ratio: s.name === 'portrait' ? '1080:1920' : s.name === 'square' ? '1024:1024' : '1920:1080' },
    });
  }
  const done = await poll(
    async () => {
      const st = await call(`${RUNWAY}/tasks/${task.id}`, { method: 'GET', headers });
      if (st.status === 'SUCCEEDED') return st;
      if (st.status === 'FAILED' || st.status === 'CANCELLED') throw new Error(`Runway: ${st.status} (${st.failure || 'no detail'})`);
      return undefined;
    },
    { everyMs: 6000, label: 'Runway' },
  );
  return (done.output || []).map((url) => ({ url }));
}

// ── Luma Dream Machine (Ray 2 video, Photon images) ───────────────────────
const LUMA = 'https://api.lumalabs.ai/dream-machine/v1';
async function luma(job, creds) {
  const key = need(creds.luma, 'Luma: set LUMAAI_API_KEY');
  const headers = { Authorization: `Bearer ${key}` };
  const ratio = sizeFor(job.aspect).ratio;
  const body =
    job.kind === 'video'
      ? { prompt: job.prompt, model: job.model || 'ray-2', aspect_ratio: ratio, ...(job.duration ? { duration: `${job.duration}s` } : {}) }
      : { prompt: job.prompt, model: job.model || 'photon-1', aspect_ratio: ratio };
  if (job.imageUrl) {
    // Luma pulls keyframes from a public URL (no uploads / data URIs)
    if (job.kind === 'video') body.keyframes = { frame0: { type: 'image', url: job.imageUrl } };
    else body.image_ref = [{ url: job.imageUrl }];
  }
  const gen = await call(`${LUMA}/generations${job.kind === 'image' ? '/image' : ''}`, { headers, json: body });
  const done = await poll(
    async () => {
      const st = await call(`${LUMA}/generations/${gen.id}`, { method: 'GET', headers });
      if (st.state === 'completed') return st;
      if (st.state === 'failed') throw new Error(`Luma: ${st.failure_reason || 'failed'}`);
      return undefined;
    },
    { everyMs: 6000, label: 'Luma' },
  );
  const url = job.kind === 'video' ? done.assets?.video : done.assets?.image;
  return url ? [{ url }] : [];
}

export const CLOUD = {
  openai: { label: 'OpenAI Images', kinds: ['image'], env: ['OPENAI_API_KEY'], run: openaiImage, model: 'gpt-image-1' },
  google: { label: 'Google Gemini API (Imagen / Veo)', kinds: ['image', 'video'], env: ['GEMINI_API_KEY'], run: (j, c) => (j.kind === 'video' ? googleVideo(j, c) : googleImage(j, c)), model: 'imagen-4.0-generate-001 / veo-3.0-generate-001' },
  stability: { label: 'Stability AI (Stable Image)', kinds: ['image'], env: ['STABILITY_API_KEY'], run: stabilityImage, model: 'core | ultra | sd3' },
  replicate: { label: 'Replicate (any model)', kinds: ['image', 'video'], env: ['REPLICATE_API_TOKEN'], run: replicate, model: 'black-forest-labs/flux-schnell / minimax/video-01' },
  fal: { label: 'fal.ai (queue)', kinds: ['image', 'video'], env: ['FAL_KEY'], run: fal, model: 'fal-ai/flux/schnell / fal-ai/kling-video/…' },
  runway: { label: 'Runway (Gen-4)', kinds: ['image', 'video'], env: ['RUNWAYML_API_SECRET'], run: runway, model: 'gen4_image / gen4_turbo (image→video)' },
  luma: { label: 'Luma Dream Machine', kinds: ['image', 'video'], env: ['LUMAAI_API_KEY'], run: luma, model: 'photon-1 / ray-2' },
};
