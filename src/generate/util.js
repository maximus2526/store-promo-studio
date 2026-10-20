// Shared plumbing for generation providers: JSON calls with timeouts and
// redacted errors, polling, downloads, data URIs and aspect-ratio sizing.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const SECRET_RE = /(key|token|secret|authorization|api[-_]?key)=([^&\s"']+)/gi;
export const redact = (s) =>
  String(s ?? '')
    .replace(SECRET_RE, '$1=***')
    .replace(/(Bearer|Token|Key)\s+[A-Za-z0-9._:-]+/g, '$1 ***');

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// JSON request; non-2xx → Error with a short, redacted body excerpt
export async function call(url, { method = 'POST', headers = {}, body, json, timeoutMs = 120000, raw = false } = {}) {
  const h = { ...headers };
  let payload = body;
  if (json !== undefined) {
    h['Content-Type'] ||= 'application/json';
    payload = JSON.stringify(json);
  }
  let res;
  try {
    res = await fetch(url, { method, headers: h, body: payload, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new Error(redact(`${method} ${url.split('?')[0]} failed: ${e.message}`));
  }
  if (raw) {
    if (!res.ok) throw new Error(redact(`${method} ${url.split('?')[0]} → ${res.status}: ${(await res.text().catch(() => '')).slice(0, 400)}`));
    return res;
  }
  const text = await res.text();
  let data = text;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {}
  if (!res.ok) throw new Error(redact(`${method} ${url.split('?')[0]} → ${res.status}: ${(typeof data === 'string' ? data : JSON.stringify(data)).slice(0, 400)}`));
  return data;
}

// Poll fn() until it returns a non-undefined value (or throws).
export async function poll(fn, { everyMs = 4000, timeoutMs = 15 * 60 * 1000, label = 'job' } = {}) {
  const start = Date.now();
  for (;;) {
    const v = await fn();
    if (v !== undefined) return v;
    if (Date.now() - start > timeoutMs) throw new Error(`${label}: still running after ${Math.round(timeoutMs / 60000)} min`);
    await wait(everyMs);
  }
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
export const extFor = (mime, fallback) => EXT[String(mime || '').split(';')[0].trim()] || fallback;

export async function download(url, headers = {}) {
  const res = await call(url, { method: 'GET', headers, raw: true, timeoutMs: 10 * 60 * 1000 });
  const mime = res.headers.get('content-type') || '';
  const guess = (/\.(png|jpe?g|webp|gif|mp4|webm|mov)(\?|$)/i.exec(url)?.[1] || '').toLowerCase().replace('jpeg', 'jpg');
  return { data: Buffer.from(await res.arrayBuffer()), ext: extFor(mime, guess || 'bin') };
}

export async function dataUri(file) {
  const ext = path.extname(file).slice(1).toLowerCase();
  const mime = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[ext] || 'application/octet-stream';
  return { uri: `data:${mime};base64,${(await readFile(file)).toString('base64')}`, mime, b64: (await readFile(file)).toString('base64') };
}

// Aspect ratio → canonical name and a pixel size close to `area` (multiple of 64)
export function sizeFor(aspect = '16:9', area = 1024 * 1024) {
  const [w, h] = String(aspect).split(':').map(Number);
  const r = w > 0 && h > 0 ? w / h : 16 / 9;
  const W = Math.round(Math.sqrt(area * r) / 64) * 64;
  const H = Math.round(Math.sqrt(area / r) / 64) * 64;
  const name = r > 1.2 ? 'landscape' : r < 0.83 ? 'portrait' : 'square';
  return { width: W, height: H, ratio: `${w}:${h}`, name };
}

export async function save(dir, base, items) {
  const files = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const got = it.data ? it : it.url ? await download(it.url, it.headers) : it.b64 ? { data: Buffer.from(it.b64, 'base64'), ext: it.ext || 'png' } : null;
    if (!got) continue;
    const file = path.join(dir, `${base}${items.length > 1 ? `-${i + 1}` : ''}.${got.ext || it.ext || 'bin'}`);
    await writeFile(file, got.data);
    files.push(file);
  }
  return files;
}
