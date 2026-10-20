import { createReadStream, statSync } from 'node:fs';
import { openAsBlob } from 'node:fs';

const TOKEN_RE = /(access_token|accessToken|token|Authorization)=([^&\s"']+)/gi;

export function redact(text) {
  return String(text ?? '')
    .replace(TOKEN_RE, '$1=***')
    .replace(/("(?:access_token|refresh_token|client_secret)"\s*:\s*")[^"]+/gi, '$1***')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/g, 'Bearer ***');
}

// API calls (not uploads) fail after 60 s instead of hanging on a stalled socket
export async function request(url, options = {}) {
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(options.timeoutMs ?? 60000), ...options });
  } catch (e) {
    throw new Error(redact(`${options.method || 'GET'} ${url.split('?')[0]} failed: ${e.message}`));
  }
  const text = await res.text();
  let body = text;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {}
  if (!res.ok) {
    const detail = typeof body === 'string' ? body.slice(0, 400) : JSON.stringify(body).slice(0, 400);
    throw new Error(redact(`${options.method || 'GET'} ${url.split('?')[0]} → ${res.status}: ${detail}`));
  }
  return body;
}

export function fileSize(file) {
  return statSync(file).size;
}

// Streams a local file to a resumable upload URL without loading it in memory.
export async function putFile(url, file, headers = {}) {
  const size = fileSize(file);
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(size), ...headers },
    body: createReadStream(file),
    duplex: 'half',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(redact(`Upload → ${res.status}: ${text.slice(0, 300)}`));
  }
  return res;
}

// Uploads a local file as the given byte ranges (inclusive), one PUT each.
export async function putFileRanges(url, file, ranges) {
  const size = fileSize(file);
  if (ranges.length === 1 && ranges[0][0] === 0 && ranges[0][1] === size - 1) {
    await putFile(url, file, { 'Content-Range': `bytes 0-${size - 1}/${size}` });
    return;
  }
  const { open } = await import('node:fs/promises');
  const fh = await open(file, 'r');
  try {
    for (const [start, end] of ranges) {
      const buf = Buffer.alloc(end - start + 1);
      await fh.read(buf, 0, buf.length, start);
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buf.length), 'Content-Range': `bytes ${start}-${end}/${size}` },
        body: buf,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(redact(`Chunk upload → ${res.status}: ${text.slice(0, 300)}`));
      }
    }
  } finally {
    await fh.close();
  }
}

export async function multipart(url, fields, fileField, file) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, String(v));
  const blob = await openAsBlob(file, { type: 'video/mp4' });
  form.append(fileField, blob, file.split('/').pop());
  const res = await fetch(url, { method: 'POST', body: form });
  const text = await res.text();
  let body = text;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {}
  if (!res.ok) throw new Error(redact(`Upload → ${res.status}: ${String(typeof body === 'string' ? body : JSON.stringify(body)).slice(0, 400)}`));
  return body;
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
