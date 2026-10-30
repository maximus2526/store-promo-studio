// Store Promo Studio — local web UI server (node cli.js studio).
// Serves the single-page app in studio/, the scene preview, captures and
// renders, plus a small JSON API: projects, catalog (looks, templates,
// providers), LLM director, jobs (capture/render/social/publish/generate via
// the CLI) with live progress over Server-Sent Events.
// Local only: binds 127.0.0.1, and every write needs the X-Studio header so a
// random web page can't drive it through your browser (no CORS answered).
import http from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, readdir, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { resolveConfig, configFromPrompt, slug, FORMATS } from '../config.js';
import { resolvePresets, catalog, STYLES, BUNDLES, MUSIC, MOTION, TRANSITIONS, TEXT_FX, QUALITY, BACKGROUNDS } from '../presets/index.js';
import { listTemplates } from '../templates/index.js';
import { providerStatus, loadGenCredentials } from '../generate/index.js';
import { LOOKS, MOVES } from '../generate/prompts.js';
import { PLATFORM_SPECS } from '../social/plan.js';
import { createQueue } from './jobs.js';
import { createComfy, errText, listWorkflows, otherServices, systemInfo, localSettings, saveLocalSettings } from './services.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
};
// what the browser may read from the repo
const PUBLIC_PREFIXES = ['studio/', 'src/', 'node_modules/@fontsource/', 'work/', 'out/', 'examples/'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const stripNulls = (v) => (isObj(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, stripNulls(x)])) : v);
export function deepMerge(base, patch) {
  if (!isObj(patch)) return patch === undefined ? base : patch;
  if (!isObj(base)) return stripNulls(patch); // nothing to delete under a new key
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) out[k] = v === null ? undefined : deepMerge(base[k], v);
  return out;
}

export async function startStudio({ root, port = 5180, open = true, log = console.log } = {}) {
  const queue = createQueue(root);
  const comfy = createComfy(root);
  const exists = (p) => stat(p).then(() => true, () => false);
  const json = (res, code, data) => {
    res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(data));
  };
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > 4 * 1024 * 1024) {
          reject(new Error('body too large'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          reject(new Error('invalid JSON body'));
        }
      });
    });

  // ── projects ──────────────────────────────────────────────────────────
  async function projectFiles() {
    const files = [path.join(root, 'promo.config.json')];
    for (const f of await readdir(path.join(root, 'projects')).catch(() => [])) if (f.endsWith('.json')) files.push(path.join(root, 'projects', f));
    const out = [];
    for (const file of files) {
      try {
        const raw = JSON.parse(await readFile(file, 'utf8'));
        const cfg = resolveConfig(raw);
        out.push({ file, raw, cfg });
      } catch (e) {
        out.push({ file, error: e.message });
      }
    }
    return out;
  }
  async function findProject(name) {
    const all = await projectFiles();
    const p = all.find((x) => x.cfg?.name === name);
    if (!p) throw Object.assign(new Error(`project "${name}" not found`), { code: 404 });
    return p;
  }
  // out/<name>[-<format>].<ext>: only real format suffixes, so a variant
  // project <name>-<look> doesn't count as this project's output
  const outputOf = (name, file, ext) => new RegExp(`^${name}(-(${Object.keys(FORMATS).join('|')}))?\\.(${ext})$`).test(file);
  async function outputs(name) {
    const out = [];
    for (const f of await readdir(path.join(root, 'out')).catch(() => [])) {
      if (outputOf(name, f, 'mp4')) {
        const s = await stat(path.join(root, 'out', f));
        out.push({ file: `out/${f}`, size: s.size, mtime: s.mtimeMs });
      }
    }
    return out.sort((a, b) => b.mtime - a.mtime);
  }
  async function listDir(rel, filter = () => true) {
    const dir = path.join(root, rel);
    const names = await readdir(dir).catch(() => []);
    const out = [];
    for (const n of names.filter(filter)) {
      const s = await stat(path.join(dir, n)).catch(() => null);
      if (s?.isFile()) out.push({ file: `${rel}/${n}`, size: s.size, mtime: s.mtimeMs });
    }
    return out.sort((a, b) => b.mtime - a.mtime);
  }
  async function readJson(rel) {
    return JSON.parse(await readFile(path.join(root, rel), 'utf8'));
  }
  async function layouts(cfg) {
    const sites = [];
    for (let i = 0; i < (cfg.sites || []).length; i++) {
      const l = await readJson(`work/${cfg.name}/site${i}/layout.json`).catch(() => null);
      if (!l) return null;
      sites.push(l);
    }
    return sites;
  }
  async function projectSummary(p) {
    if (p.error) return { file: path.relative(root, p.file), error: p.error };
    const { cfg, raw } = p;
    const site0 = await readJson(`work/${cfg.name}/site0/layout.json`).catch(() => null);
    const outs = await outputs(cfg.name);
    let look = null;
    try {
      const r = resolvePresets(raw, site0);
      look = { preset: r.bundle, style: r.style.name, accent: r.style.accent, accent2: r.style.accent2, ink: r.style.ink, music: r.music.name, motion: r.motion.name, transition: r.transition?.name, textFx: r.textFx?.name };
    } catch {}
    return {
      name: cfg.name, file: path.relative(root, p.file), mode: cfg.mode, format: cfg.format?.name, prompt: cfg.prompt,
      template: raw.template || null, sites: (cfg.sites || []).map((s) => s.url), captured: !!site0, prepared: await exists(path.join(root, 'work', cfg.name, 'config.json')), title: site0?.title || null,
      brandKit: site0?.brandKit || null, look, outputs: outs, updated: outs[0]?.mtime || null,
    };
  }

  async function comfyApi(req, res, url, what, method) {
    if (method === 'GET') {
      if (what === 'status') return json(res, 200, await comfy.status());
      if (what === 'history') return json(res, 200, await comfy.history(Math.min(+url.searchParams.get('max') || 24, 100)));
      if (what === 'models') return json(res, 200, await comfy.models());
      if (what === 'workflows') return json(res, 200, await listWorkflows(root));
      if (what === 'preview') {
        const p = comfy.preview();
        if (!p) return json(res, 404, { error: 'no preview yet' });
        res.writeHead(200, { 'content-type': p.type, 'cache-control': 'no-store' });
        return res.end(p.buf);
      }
      if (what === 'view') {
        const r = await fetch(comfy.viewUrl(url.searchParams), { signal: AbortSignal.timeout(60000) });
        if (!r.ok) return json(res, r.status, { error: `ComfyUI: ${r.status}` });
        res.writeHead(200, { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'cache-control': 'max-age=60' });
        return res.end(Buffer.from(await r.arrayBuffer()));
      }
      if (what === 'events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        const off = comfy.subscribe(
          (state) => res.write(`data: ${JSON.stringify({ type: 'state', state })}\n\n`),
          (seq) => res.write(`data: ${JSON.stringify({ type: 'preview', seq })}\n\n`),
        );
        req.on('close', off);
        return;
      }
    }
    if (method === 'POST') {
      const b = await readBody(req);
      if (what === 'import') {
        if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(b.project || '')) return json(res, 400, { error: 'bad project name' });
        const file = await comfy.importOutput(new URLSearchParams({ filename: b.filename || '', subfolder: b.subfolder || '', type: b.type || 'output' }), b.project);
        return json(res, 200, { file });
      }
      if (what === 'remove') return json(res, 200, await comfy.action.remove(b.id));
      if (comfy.action[what]) return json(res, 200, await comfy.action[what]());
    }
    return json(res, 404, { error: 'unknown ComfyUI endpoint' });
  }

  // ── API ───────────────────────────────────────────────────────────────
  async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean).slice(1); // after "api"
    const method = req.method;
    if (method !== 'GET' && req.headers['x-studio'] !== '1') return json(res, 403, { error: 'missing X-Studio header' });

    if (parts[0] === 'catalog' && method === 'GET') {
      let director = [];
      try {
        const d = await import('../director/index.js');
        director = d.listDirectorProviders ? await d.listDirectorProviders({ root }) : [];
      } catch {}
      return json(res, 200, {
        catalog: catalog(),
        styles: Object.fromEntries(Object.entries(STYLES).map(([k, v]) => [k, { label: v.label, desc: v.desc, accent: v.accent, accent2: v.accent2, ink: v.ink, display: v.display, background: v.background, auto: !!v.auto }])),
        bundles: BUNDLES, music: Object.fromEntries(Object.entries(MUSIC).map(([k, v]) => [k, { label: v.label, desc: v.desc, bpm: v.bpm }])),
        motion: MOTION, transitions: TRANSITIONS, textFx: TEXT_FX, quality: QUALITY, backgrounds: BACKGROUNDS,
        templates: listTemplates(),
        generate: providerStatus(loadGenCredentials(root)),
        looks: Object.fromEntries(Object.entries(LOOKS).map(([k, v]) => [k, v.label])),
        moves: Object.fromEntries(Object.entries(MOVES).map(([k, v]) => [k, v.label])),
        director,
        platforms: PLATFORM_SPECS,
      });
    }

    if (parts[0] === 'projects') {
      if (!parts[1] && method === 'GET') {
        const all = await projectFiles();
        return json(res, 200, await Promise.all(all.map(projectSummary)));
      }
      if (!parts[1] && method === 'POST') {
        // new project from a prompt with URLs (store/product) or a media montage
        const b = await readBody(req);
        let raw;
        if (b.mode === 'media') {
          const name = slug(b.name || b.title || 'montage');
          raw = { name, mode: 'media', format: b.format || 'reels', prompt: b.title || b.prompt || name, media: { title: b.title || name, subtitle: b.subtitle || '', cta: b.cta || 'Shop now', url: b.url || null } };
        } else {
          raw = configFromPrompt(String(b.prompt || ''), { name: b.name && slug(b.name) });
          if (b.mode === 'product') {
            raw.mode = 'product';
            raw.product = b.productUrl ? { url: b.productUrl } : {};
          }
          if (b.format) raw.format = b.format;
        }
        for (const k of ['template', 'preset', 'style', 'music', 'motion', 'transition', 'textFx', 'quality']) if (b[k]) raw[k] = b[k];
        resolveConfig(raw); // validate names before writing
        const file = path.join(root, 'projects', `${raw.name}.json`);
        if ((await exists(file)) && !b.overwrite) return json(res, 409, { error: `projects/${raw.name}.json already exists` });
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, JSON.stringify(raw, null, 2) + '\n');
        return json(res, 201, { name: raw.name, file: path.relative(root, file) });
      }
      const p = await findProject(parts[1]);
      const name = p.cfg.name;
      if (!parts[2] && method === 'GET') {
        const sites = await layouts(p.cfg);
        let resolvedLook = null;
        try {
          resolvedLook = resolvePresets(p.raw, sites?.[0]);
        } catch (e) {
          resolvedLook = { error: e.message };
        }
        return json(res, 200, {
          ...(await projectSummary(p)),
          raw: p.raw,
          resolved: { ...p.cfg, sites: p.cfg.sites },
          // what the video actually shows: site-derived copy + template, written by prepare
          effective: await readJson(`work/${name}/config.json`).then((c) => ({ ...c, media: undefined })).catch(() => null),
          look: resolvedLook,
          layout: sites?.[0] ? { title: sites[0].title, description: sites[0].description, brandKit: sites[0].brandKit || null, product: sites[0].product ? { title: sites[0].product.title, price: sites[0].product.price } : null } : null,
          stills: await listDir(`work/${name}/stills`, (n) => n.endsWith('.png')),
          gen: await listDir(`work/${name}/gen`, (n) => !n.endsWith('.json') && n !== 'sheet.jpg' && n !== 'raw'),
          genSheet: await listDir(`work/${name}/gen`, (n) => n === 'sheet.jpg'),
          presetsPreview: await listDir(`out/presets/${name}`),
          exports: await listDir('out/export', (n) => outputOf(name, n, 'gif|webm|jpg')),
          variantsSheet: await listDir('out/variants', (n) => n === `${name}.png`),
          social: await readJson(`out/social/${name}/plan.json`).catch(() => null),
          publishResults: await readJson(`out/social/${name}/publish-results.json`).catch(() => null),
        });
      }
      if (!parts[2] && method === 'PUT') {
        const b = await readBody(req);
        const raw = b.raw || b;
        resolveConfig(raw); // refuse to save something the renderer can't read
        await writeFile(p.file, JSON.stringify(raw, null, 2) + '\n');
        return json(res, 200, { ok: true });
      }
      if (parts[2] === 'patch' && method === 'POST') {
        // merge a partial config (UI form, director suggestion) into the project
        const b = await readBody(req);
        const raw = deepMerge(p.raw, b.patch || {});
        resolveConfig(raw);
        await writeFile(p.file, JSON.stringify(raw, null, 2) + '\n');
        return json(res, 200, { ok: true, raw });
      }
      if (parts[2] === 'direct' && method === 'POST') {
        const b = await readBody(req);
        let d;
        try {
          d = await import('../director/index.js');
        } catch {
          return json(res, 501, { error: 'director module not available' });
        }
        const sites = (await layouts(p.cfg)) || [];
        const r = await d.direct({ config: { ...p.cfg, prompt: b.prompt || p.cfg.prompt }, sites, provider: b.provider, model: b.model, language: p.cfg.language, root });
        if (b.apply) {
          const raw = d.applyDirectorPatch ? d.applyDirectorPatch(p.raw, r.patch || {}) : deepMerge(p.raw, r.patch || {});
          resolveConfig(raw);
          await writeFile(p.file, JSON.stringify(raw, null, 2) + '\n');
        }
        return json(res, 200, r);
      }
      if (parts[2] === 'apply-director' && method === 'POST') {
        // director patches use null for "keep", unlike /patch where null deletes
        const { applyDirectorPatch } = await import('../director/index.js');
        const b = await readBody(req);
        const raw = applyDirectorPatch(p.raw, b.patch || {}, { only: Array.isArray(b.only) ? b.only.map(String) : null });
        resolveConfig(raw);
        await writeFile(p.file, JSON.stringify(raw, null, 2) + '\n');
        return json(res, 200, { ok: true });
      }
      if (parts[2] === 'brand' && method === 'GET') {
        return json(res, 200, await readJson(`work/${name}/site0/brand.json`).catch(() => null));
      }
      return json(res, 404, { error: 'unknown project endpoint' });
    }

    if (parts[0] === 'jobs') {
      if (!parts[1] && method === 'GET') return json(res, 200, queue.list());
      if (!parts[1] && method === 'POST') {
        const b = await readBody(req);
        // publishing for real must be explicit in the request
        if (b.command === 'publish' && (b.args || []).includes('--yes')) {
          if (b.confirm !== 'publish') return json(res, 400, { error: 'publishing needs confirm: "publish"' });
          // never "all platforms" by accident: real publishing names them explicitly
          const i = b.args.indexOf('--platforms');
          if (i < 0 || !String(b.args[i + 1] || '').trim()) return json(res, 400, { error: 'choose at least one platform' });
        }
        const target = b.project ? path.relative(root, (await findProject(b.project)).file) : undefined;
        return json(res, 201, queue.add({ project: b.project, target, command: b.command, args: b.args || [], label: b.label }));
      }
      if (parts[1] && parts[2] === 'stop' && method === 'POST') return json(res, 200, { ok: queue.stop(parts[1]) });
      if (parts[1] && parts[2] === 'events' && method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        const send = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
        const j = queue.get(parts[1]);
        if (j) send({ type: 'status', job: j });
        queue.bus.on(parts[1], send);
        req.on('close', () => queue.bus.off(parts[1], send));
        return;
      }
      if (parts[1] && method === 'GET') {
        const j = queue.get(parts[1]);
        return j ? json(res, 200, j) : json(res, 404, { error: 'no such job' });
      }
    }
    // ── machine + local AI services ─────────────────────────────────────
    if (parts[0] === 'system' && method === 'GET') {
      const [system, services, comfyStatus] = await Promise.all([systemInfo(root), otherServices(root), comfy.status()]);
      const jobs = queue.list();
      return json(res, 200, { system, services, comfy: comfyStatus, jobs: { running: jobs.filter((j) => j.status === 'running'), queued: jobs.filter((j) => j.status === 'queued').length, failed: jobs.filter((j) => j.status === 'failed').length, done: jobs.filter((j) => j.status === 'done').length } });
    }
    if (parts[0] === 'settings') {
      if (method === 'GET') return json(res, 200, localSettings(root));
      if (method === 'PUT') {
        await saveLocalSettings(root, await readBody(req));
        return json(res, 200, localSettings(root));
      }
    }
    if (parts[0] === 'comfy') {
      try {
        return await comfyApi(req, res, url, parts[1], method);
      } catch (e) {
        if (res.headersSent) return res.end();
        return json(res, 503, { error: `ComfyUI (${comfy.base()}): ${errText(e)}` });
      }
    }
    if (parts[0] === 'events' && method === 'GET') {
      // all job status changes (queue view)
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      const send = (j) => res.write(`data: ${JSON.stringify(j)}\n\n`);
      queue.bus.on('any', send);
      req.on('close', () => queue.bus.off('any', send));
      return;
    }
    return json(res, 404, { error: 'unknown endpoint' });
  }

  // ── static files (with byte ranges for video) ─────────────────────────
  async function serveFile(req, res, rel) {
    // normalise first: "%2F.." survives URL parsing, so check the prefixes on the resolved path
    const file = path.resolve(root, rel);
    rel = path.relative(root, file).split(path.sep).join('/');
    if (rel.startsWith('..') || path.isAbsolute(rel) || !PUBLIC_PREFIXES.some((p) => rel.startsWith(p))) return json(res, 403, { error: 'forbidden' });
    const s = await stat(file).catch(() => null);
    if (!s?.isFile()) return json(res, 404, { error: 'not found' });
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      // "bytes=-500" is the last 500 bytes
      let start = m[1] ? +m[1] : Math.max(0, s.size - +m[2]);
      let end = m[1] && m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1;
      if (start >= s.size || start > end) {
        res.writeHead(416, { 'content-range': `bytes */${s.size}` });
        return res.end();
      }
      res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${start}-${end}/${s.size}`, 'content-length': end - start + 1 });
      return createReadStream(file, { start, end }).pipe(res);
    }
    // captured SVGs come from other sites: never let one run script on the studio origin
    const csp = /\.svg$/i.test(file) ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox" } : {};
    res.writeHead(200, { ...csp, 'content-type': type, 'content-length': s.size, 'accept-ranges': 'bytes', 'cache-control': rel.startsWith('studio/') || rel.startsWith('src/') ? 'no-cache' : 'max-age=5' });
    createReadStream(file).pipe(res);
  }

  const server = http.createServer(async (req, res) => {
    try {
      // DNS-rebinding guard: a page on another domain resolving to 127.0.0.1 gets nothing
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host || '')) return json(res, 421, { error: 'wrong host' });
      const url = new URL(req.url, 'http://studio.local');
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith('/api/')) return await api(req, res, url);
      if (pathname === '/' || pathname === '/index.html') return await serveFile(req, res, 'studio/index.html');
      return await serveFile(req, res, pathname.replace(/^\/+/, ''));
    } catch (e) {
      if (!res.headersSent) json(res, e.code === 404 ? 404 : 400, { error: e.message });
      else res.end();
    }
  });
  const url = await listenWithFallbackLocal(server, port);
  log(`▶ Store Promo Studio: ${url}`);
  if (open) {
    const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    try {
      const child = spawn(opener, [url], { stdio: 'ignore', detached: true });
      child.on('error', () => {});
      child.unref();
    } catch {}
  }
  return { url, server, queue };
}

// like monitor's listenWithFallback, but bound to 127.0.0.1 only
function listenWithFallbackLocal(server, port, tries = 20) {
  return new Promise((resolve, reject) => {
    const attempt = (p, left) => {
      const onError = (e) => {
        server.removeListener('listening', onListening);
        if (e.code === 'EADDRINUSE' && left > 0) return attempt(p + 1, left - 1);
        reject(e);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve(`http://localhost:${p}/`);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    };
    attempt(port, tries);
  });
}

