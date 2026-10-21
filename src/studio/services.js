// Local services for the Studio "System" page: ComfyUI (live progress over its
// WebSocket, queue, GPU, history, models, workflows), AUTOMATIC1111/Forge,
// Ollama / LM Studio, and the machine itself (CPU, RAM, disk, ffmpeg, Chromium).
// The browser never talks to these servers directly: they send no CORS headers,
// and proxying keeps everything on the Studio's own origin.
import { EventEmitter } from 'node:events';
import { readdir, readFile, stat, statfs, mkdir, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const CLIENT_ID = 'store-promo-studio'; // same id the generate CLI submits with, so its progress reaches us
const trim = (u) => String(u || '').replace(/\/+$/, '');

async function fetchJson(url, { method = 'GET', body, timeout = 2500 } = {}) {
  const r = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  const text = await r.text();
  return text ? JSON.parse(text) : {};
}
export const errText = (e) => (e?.name === 'TimeoutError' ? 'не відповідає' : e?.cause?.code === 'ECONNREFUSED' ? 'не запущено' : String(e?.message || e).split('\n')[0]);

// ── non-secret local settings (providers.local.json) ────────────────────
// URLs and workflow paths are editable from the UI; keys are never sent back.
export const SETTING_KEYS = ['comfyui', 'comfyuiImageWorkflow', 'comfyuiVideoWorkflow', 'a1111', 'llmBaseUrl', 'llmModel'];
const SECRET_KEYS = ['openai', 'google', 'stability', 'replicate', 'fal', 'runway', 'luma', 'customToken', 'anthropic'];
const ENV = { comfyui: 'COMFYUI_URL', comfyuiImageWorkflow: 'COMFYUI_IMAGE_WORKFLOW', comfyuiVideoWorkflow: 'COMFYUI_VIDEO_WORKFLOW', a1111: 'A1111_URL', llmBaseUrl: 'LLM_BASE_URL', llmModel: 'LLM_MODEL' };

function readLocal(root) {
  try {
    return JSON.parse(readFileSync(path.join(root, 'providers.local.json'), 'utf8'));
  } catch {
    return {};
  }
}
export function localSettings(root) {
  const file = readLocal(root);
  const settings = {};
  for (const k of SETTING_KEYS) settings[k] = { value: process.env[ENV[k]] || file[k] || '', env: ENV[k], fromEnv: !!process.env[ENV[k]] };
  const keys = Object.fromEntries(SECRET_KEYS.map((k) => [k, !!file[k]]));
  return { settings, keys };
}
export async function saveLocalSettings(root, patch) {
  const file = readLocal(root);
  for (const k of SETTING_KEYS) {
    if (!(k in patch)) continue;
    const v = String(patch[k] ?? '').trim();
    if (v.length > 500 || /[\n\r]/.test(v)) throw new Error(`bad value for ${k}`);
    if (['comfyui', 'a1111', 'llmBaseUrl'].includes(k) && v && !/^https?:\/\/[^\s]+$/.test(v)) throw new Error(`${k}: needs an http(s) URL`);
    if (v) file[k] = v;
    else delete file[k];
  }
  await writeFile(path.join(root, 'providers.local.json'), JSON.stringify(file, null, 2) + '\n', { mode: 0o600 });
}

// ── ComfyUI ─────────────────────────────────────────────────────────────
export function createComfy(root) {
  const bus = new EventEmitter();
  bus.setMaxListeners(100);
  const base = () => trim(localSettings(root).settings.comfyui.value || 'http://127.0.0.1:8188');
  let ws = null;
  let wsBase = null;
  let retry = null;
  let lastEmit = 0;
  const state = {
    connected: false,
    queueRemaining: null,
    run: null, // { promptId, node, nodeType, value, max, done, total, startedAt, cached }
    last: null, // { promptId, status, at, error, seconds }
    previewSeq: 0,
  };
  let preview = null; // { buf, type }
  let graph = {}; // node id → class_type of the running prompt

  const emit = (force = false) => {
    const now = Date.now();
    if (!force && now - lastEmit < 150) return; // sampler steps can arrive very fast
    lastEmit = now;
    bus.emit('state', snapshot());
  };
  const snapshot = () => ({ ...state, base: base(), run: state.run && { ...state.run } });

  async function loadGraph(promptId) {
    try {
      const q = await fetchJson(`${base()}/queue`);
      const item = (q.queue_running || []).find((x) => x[1] === promptId);
      graph = item ? Object.fromEntries(Object.entries(item[2] || {}).map(([id, n]) => [id, n.class_type])) : {};
      if (state.run?.promptId === promptId) {
        state.run.total = Object.keys(graph).length || null;
        if (state.run.node) state.run.nodeType = graph[state.run.node] || state.run.nodeType;
        emit(true);
      }
    } catch {}
  }

  function onMessage(m) {
    const d = m.data || {};
    switch (m.type) {
      case 'status':
        state.queueRemaining = d.status?.exec_info?.queue_remaining ?? state.queueRemaining;
        return emit(true);
      case 'execution_start':
        state.run = { promptId: d.prompt_id, node: null, nodeType: null, value: 0, max: 0, done: 0, total: null, cached: 0, startedAt: Date.now() };
        graph = {};
        loadGraph(d.prompt_id);
        return emit(true);
      case 'execution_cached':
        if (state.run) {
          state.run.cached = (d.nodes || []).length;
          state.run.done += state.run.cached;
        }
        return emit(true);
      case 'executing':
        if (!state.run || (d.prompt_id && d.prompt_id !== state.run.promptId)) {
          state.run = { promptId: d.prompt_id, node: null, nodeType: null, value: 0, max: 0, done: 0, total: null, cached: 0, startedAt: Date.now() };
          loadGraph(d.prompt_id);
        }
        if (d.node == null) return finish('success');
        if (state.run.node) state.run.done += 1;
        Object.assign(state.run, { node: d.node, nodeType: graph[d.node] || null, value: 0, max: 0 });
        return emit(true);
      case 'progress':
        if (!state.run) state.run = { promptId: d.prompt_id, node: d.node, nodeType: graph[d.node] || null, done: 0, total: null, cached: 0, startedAt: Date.now() };
        Object.assign(state.run, { value: d.value, max: d.max, node: d.node ?? state.run.node });
        if (d.node && graph[d.node]) state.run.nodeType = graph[d.node];
        return emit();
      case 'execution_success':
        return finish('success');
      case 'execution_error':
        return finish('error', [d.node_type, d.exception_message].filter(Boolean).join(': ').slice(0, 400));
      case 'execution_interrupted':
        return finish('interrupted');
    }
  }
  function finish(status, error) {
    const r = state.run;
    if (!r && status === 'success') return;
    state.last = { promptId: r?.promptId, status, error: error || null, at: Date.now(), seconds: r ? (Date.now() - r.startedAt) / 1000 : null };
    state.run = null;
    emit(true);
    bus.emit('finished', state.last);
  }
  function onBinary(buf) {
    // [u32 event][u32 image type][image] — event 1 is the sampler preview
    if (buf.length < 8 || buf.readUInt32BE(0) !== 1) return;
    preview = { type: buf.readUInt32BE(4) === 2 ? 'image/png' : 'image/jpeg', buf: buf.subarray(8) };
    state.previewSeq += 1;
    bus.emit('preview', state.previewSeq);
  }

  function connect() {
    if (ws || !bus.listenerCount('state')) return;
    wsBase = base();
    const url = `${wsBase.replace(/^http/, 'ws')}/ws?clientId=${CLIENT_ID}`;
    let sock;
    try {
      sock = new WebSocket(url);
    } catch {
      return schedule();
    }
    ws = sock;
    // every handler checks it still owns `ws`: a socket being dropped must not touch the new one
    sock.binaryType = 'arraybuffer';
    sock.onopen = () => {
      if (ws !== sock) return;
      state.connected = true;
      emit(true);
    };
    sock.onmessage = (e) => {
      if (ws !== sock) return;
      if (typeof e.data === 'string') {
        try {
          onMessage(JSON.parse(e.data));
        } catch {}
      } else onBinary(Buffer.from(e.data));
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      ws = null;
      markDisconnected();
      schedule();
    };
    sock.onerror = () => {};
  }
  function markDisconnected() {
    if (!state.connected && !state.run) return;
    state.connected = false;
    state.run = null;
    emit(true);
  }
  function schedule() {
    clearTimeout(retry);
    if (bus.listenerCount('state')) retry = setTimeout(connect, 4000);
  }
  function drop() {
    const sock = ws;
    ws = null;
    try {
      sock?.close();
    } catch {}
    markDisconnected();
  }

  // SSE subscriber: keeps the socket open only while someone is watching
  function subscribe(onState, onPreview) {
    bus.on('state', onState);
    bus.on('preview', onPreview);
    if (ws && wsBase !== base()) drop(); // address changed in settings
    connect();
    onState(snapshot());
    return () => {
      bus.off('state', onState);
      bus.off('preview', onPreview);
      // a page reload drops and re-adds its streams within a moment: don't churn the socket
      setTimeout(() => {
        if (!bus.listenerCount('state')) {
          clearTimeout(retry);
          drop();
        }
      }, 3000);
    };
  }

  async function status() {
    const b = base();
    try {
      const [sys, q] = await Promise.all([fetchJson(`${b}/system_stats`), fetchJson(`${b}/queue`)]);
      return {
        online: true, base: b,
        version: sys.system?.comfyui_version || null, python: sys.system?.python_version?.split(' ')[0] || null, torch: sys.system?.pytorch_version || null,
        ram: sys.system?.ram_total ? { total: sys.system.ram_total, free: sys.system.ram_free } : null,
        devices: (sys.devices || []).map((d) => ({ name: d.name, type: d.type, vramTotal: d.vram_total, vramFree: d.vram_free, torchTotal: d.torch_vram_total, torchFree: d.torch_vram_free })),
        running: (q.queue_running || []).map((x) => ({ number: x[0], id: x[1], nodes: Object.keys(x[2] || {}).length, client: x[3]?.client_id || null })),
        pending: (q.queue_pending || []).sort((a, z) => a[0] - z[0]).map((x) => ({ number: x[0], id: x[1], nodes: Object.keys(x[2] || {}).length, client: x[3]?.client_id || null })),
        live: snapshot(),
      };
    } catch (e) {
      return { online: false, base: b, error: errText(e), live: snapshot() };
    }
  }

  async function history(max = 24) {
    const h = await fetchJson(`${base()}/history?max_items=${max}`, { timeout: 5000 });
    return Object.entries(h)
      .map(([id, e]) => {
        const msgs = e.status?.messages || [];
        const ts = (name) => msgs.find((m) => m[0] === name)?.[1]?.timestamp || null;
        const start = ts('execution_start');
        const end = ts('execution_success') || ts('execution_error') || ts('execution_interrupted');
        const files = [];
        for (const out of Object.values(e.outputs || {})) {
          for (const f of [...(out.images || []), ...(out.gifs || []), ...(out.videos || [])]) {
            if (f.type === 'temp') continue;
            files.push({ filename: f.filename, subfolder: f.subfolder || '', type: f.type || 'output' });
          }
        }
        const err = msgs.find((m) => m[0] === 'execution_error')?.[1];
        return {
          id, number: e.prompt?.[0] ?? 0, status: e.status?.status_str || (e.status?.completed ? 'success' : 'unknown'),
          started: start, seconds: start && end ? (end - start) / 1000 : null, nodes: Object.keys(e.prompt?.[2] || {}).length,
          client: e.prompt?.[3]?.client_id || null, error: err ? `${err.node_type}: ${err.exception_message}`.slice(0, 300) : null, files,
        };
      })
      .sort((a, z) => z.number - a.number);
  }

  // model folders: newer ComfyUI has /models, older ones only /object_info
  async function models() {
    const b = base();
    const wanted = ['checkpoints', 'diffusion_models', 'unet', 'loras', 'vae', 'text_encoders', 'clip', 'clip_vision', 'upscale_models', 'controlnet'];
    try {
      const folders = await fetchJson(`${b}/models`);
      const out = {};
      for (const f of wanted.filter((x) => folders.includes(x))) {
        const list = await fetchJson(`${b}/models/${f}`).catch(() => []);
        if (list.length) out[f] = list;
      }
      return out;
    } catch {
      const info = await fetchJson(`${b}/object_info`, { timeout: 8000 });
      const opt = (node, input) => info[node]?.input?.required?.[input]?.[0];
      return Object.fromEntries(
        Object.entries({ checkpoints: opt('CheckpointLoaderSimple', 'ckpt_name'), loras: opt('LoraLoader', 'lora_name'), vae: opt('VAELoader', 'vae_name'), unet: opt('UNETLoader', 'unet_name'), upscale_models: opt('UpscaleModelLoader', 'model_name') }).filter(([, v]) => Array.isArray(v) && v.length),
      );
    }
  }

  // views and actions are plain proxies
  const VIEW_TYPES = new Set(['output', 'input', 'temp']);
  function viewUrl(q) {
    const filename = String(q.get('filename') || '');
    const subfolder = String(q.get('subfolder') || '');
    const type = String(q.get('type') || 'output');
    if (!filename || /[\\/]|\.\./.test(filename) || /\.\./.test(subfolder) || !VIEW_TYPES.has(type)) throw new Error('bad file');
    return `${base()}/view?${new URLSearchParams({ filename, subfolder, type })}`;
  }
  const action = {
    interrupt: () => fetchJson(`${base()}/interrupt`, { method: 'POST', body: {} }),
    clear: () => fetchJson(`${base()}/queue`, { method: 'POST', body: { clear: true } }),
    remove: (id) => fetchJson(`${base()}/queue`, { method: 'POST', body: { delete: [String(id)] } }),
    free: () => fetchJson(`${base()}/free`, { method: 'POST', body: { unload_models: true, free_memory: true } }),
  };

  // copy one ComfyUI output into a project's gen/ folder (shows up under Assets)
  async function importOutput(q, project) {
    const r = await fetch(viewUrl(q), { signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(`ComfyUI: ${r.status}`);
    const dir = path.join(root, 'work', project, 'gen');
    await mkdir(dir, { recursive: true });
    const name = `comfy-${Date.now()}-${String(q.get('filename')).replace(/[^\w.-]+/g, '_')}`;
    await writeFile(path.join(dir, name), Buffer.from(await r.arrayBuffer()));
    return `work/${project}/gen/${name}`;
  }

  return { bus, base, status, history, models, viewUrl, action, importOutput, subscribe, preview: () => preview, snapshot };
}

// workflows the generate command can run: examples/comfyui + comfyui-workflows/
export async function listWorkflows(root) {
  const out = [];
  for (const dir of ['comfyui-workflows', 'examples/comfyui']) {
    for (const f of await readdir(path.join(root, dir)).catch(() => [])) {
      if (!f.endsWith('.json')) continue;
      const file = `${dir}/${f}`;
      try {
        const text = await readFile(path.join(root, file), 'utf8');
        const wf = JSON.parse(text);
        const api = wf && typeof wf === 'object' && !Array.isArray(wf) && Object.values(wf).some((n) => n?.class_type);
        const types = api ? [...new Set(Object.values(wf).map((n) => n.class_type))] : [];
        const placeholders = [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))];
        const video = /VHS_VideoCombine|SaveVideo|SaveAnimated|Wan|LTXV|Hunyuan|CreateVideo/i.test(types.join(' ')) || placeholders.includes('frames');
        out.push({ file, name: f.replace(/\.(api\.)?json$/, ''), api, kind: video ? 'video' : 'image', nodes: api ? Object.keys(wf).length : 0, placeholders, types: types.slice(0, 40) });
      } catch (e) {
        out.push({ file, name: f, api: false, error: e.message });
      }
    }
  }
  return out;
}

// ── other local servers ─────────────────────────────────────────────────
export async function otherServices(root) {
  const s = localSettings(root).settings;
  const a1111 = trim(s.a1111.value || 'http://127.0.0.1:7860');
  const llm = trim(s.llmBaseUrl.value);
  const ollama = /:11434/.test(llm) ? llm.replace(/\/v1$/, '') : 'http://127.0.0.1:11434';
  const lmstudio = /:1234/.test(llm) ? llm.replace(/\/v1$/, '') : 'http://127.0.0.1:1234';
  const probe = async (name, label, url, fn) => {
    try {
      return { name, label, url, online: true, ...(await fn()) };
    } catch (e) {
      return { name, label, url, online: false, error: errText(e) };
    }
  };
  return Promise.all([
    probe('a1111', 'AUTOMATIC1111 / Forge', a1111, async () => {
      const p = await fetchJson(`${a1111}/sdapi/v1/progress?skip_current_image=true`, { timeout: 1500 });
      return { busy: !!p.state?.job_count, progress: p.progress || 0, eta: p.eta_relative || 0, job: p.state?.job || '', step: p.state?.sampling_step, steps: p.state?.sampling_steps };
    }),
    probe('ollama', 'Ollama', ollama, async () => {
      const [ps, tags] = await Promise.all([fetchJson(`${ollama}/api/ps`, { timeout: 1500 }), fetchJson(`${ollama}/api/tags`, { timeout: 1500 })]);
      return { loaded: (ps.models || []).map((m) => ({ name: m.name, vram: m.size_vram, until: m.expires_at })), models: (tags.models || []).map((m) => m.name) };
    }),
    probe('lmstudio', 'LM Studio', lmstudio, async () => {
      const m = await fetchJson(`${lmstudio}/v1/models`, { timeout: 1500 });
      return { models: (m.data || []).map((x) => x.id) };
    }),
  ]);
}

// ── the machine ─────────────────────────────────────────────────────────
const run = (cmd, args) =>
  new Promise((resolve) => execFile(cmd, args, { timeout: 8000 }, (err, stdout) => resolve(err ? null : String(stdout))));
let toolsCache = null;
async function tools(root) {
  if (toolsCache) return toolsCache;
  const ff = await run('ffmpeg', ['-hide_banner', '-version']);
  // renders use Playwright's headless shell; either build counts
  let chromium = null;
  try {
    const { chromium: c } = await import('playwright');
    const exe = c.executablePath();
    const dir = path.dirname(exe.split(`${path.sep}chrome-`)[0]);
    const builds = (await readdir(dir).catch(() => [])).filter((n) => /^chromium(_headless_shell)?-\d+$/.test(n));
    chromium = (await stat(exe).catch(() => null)) ? path.basename(exe.split(`${path.sep}chrome-`)[0]) : builds[0] || null;
  } catch {}
  toolsCache = { ffmpeg: ff ? ff.split('\n')[0].replace(/^ffmpeg version\s*/, '').split(' ')[0] : null, chromium };
  return toolsCache;
}
async function dirSize(dir) {
  const out = await run('du', ['-sk', dir]);
  return out ? +out.split(/\s/)[0] * 1024 : 0;
}
// macOS keeps "free" memory near zero (file cache); inactive + purgeable pages are available too
async function availableMemory() {
  if (process.platform !== 'darwin') return os.freemem();
  const out = await run('vm_stat', []);
  if (!out) return os.freemem();
  const page = +(/page size of (\d+)/.exec(out)?.[1] || 4096);
  const pages = (name) => +(new RegExp(`Pages ${name}:\\s+(\\d+)`).exec(out)?.[1] || 0);
  return (pages('free') + pages('inactive') + pages('speculative') + pages('purgeable')) * page;
}
export async function systemInfo(root) {
  const [t, fsInfo, work, out] = await Promise.all([tools(root), statfs(root).catch(() => null), dirSize(path.join(root, 'work')), dirSize(path.join(root, 'out'))]);
  return {
    node: process.version, platform: `${os.platform()} ${os.arch()}`, cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model || '',
    load: os.loadavg(), mem: { total: os.totalmem(), free: await availableMemory() }, uptime: process.uptime(),
    disk: fsInfo ? { total: fsInfo.blocks * fsInfo.bsize, free: fsInfo.bavail * fsInfo.bsize } : null,
    usage: { work, out }, tools: t,
  };
}
