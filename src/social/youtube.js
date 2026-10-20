import { createReadStream, readFileSync } from 'node:fs';
import { request, fileSize, redact, wait } from './http.js';

const OAUTH = 'https://oauth2.googleapis.com/token';
const canRefresh = (c) => !!(c.clientId && c.clientSecret && c.refreshToken);

// Prefer a fresh token from the refresh flow when it is configured: a pasted
// YT_ACCESS_TOKEN lives ~1 h and would fail long after it was set.
async function token(creds, { force = false } = {}) {
  if (!force && creds.accessToken && !(canRefresh(creds) && !creds.__refreshed)) return creds.accessToken;
  if (!canRefresh(creds)) {
    if (creds.accessToken) return creds.accessToken;
    throw new Error('YouTube: set YT_ACCESS_TOKEN, or YT_CLIENT_ID + YT_CLIENT_SECRET + YT_REFRESH_TOKEN');
  }
  const body = await request(OAUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: creds.clientId, client_secret: creds.clientSecret, refresh_token: creds.refreshToken, grant_type: 'refresh_token' }),
  });
  if (!body.access_token) throw new Error('YouTube: could not refresh the access token');
  creds.accessToken = body.access_token;
  creds.__refreshed = true;
  return body.access_token;
}

async function initUpload(creds, plan, size) {
  const call = (access) =>
    fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      headers: {
        Authorization: `Bearer ${access}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4',
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({
        snippet: { title: plan.title, description: plan.description, tags: plan.tags, categoryId: plan.categoryId },
        status: { privacyStatus: plan.privacy, selfDeclaredMadeForKids: !!plan.madeForKids },
      }),
    });
  let res = await call(await token(creds));
  if (res.status === 401 && canRefresh(creds)) res = await call(await token(creds, { force: true })); // expired token
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(redact(`YouTube upload init → ${res.status}: ${text.slice(0, 400)}`));
  }
  const location = res.headers.get('location');
  if (!location) throw new Error('YouTube: no resumable upload URL returned');
  return location;
}

// Resumable upload that really resumes: after a dropped connection or a 5xx,
// ask the server how much it has (Content-Range: bytes */size → 308 Range)
// and continue from there instead of starting over.
export async function resumableUpload(location, file, { retries = 5, backoffMs = 2000, fetchImpl = fetch } = {}) {
  const size = fileSize(file);
  let start = 0;
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetchImpl(location, {
        method: 'PUT',
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': String(size - start),
          ...(start > 0 ? { 'Content-Range': `bytes ${start}-${size - 1}/${size}` } : {}),
        },
        body: createReadStream(file, { start }),
        duplex: 'half',
      });
      if (res.status === 200 || res.status === 201) return res.json().catch(() => ({}));
      if (res.status < 500 && res.status !== 308) {
        const text = await res.text().catch(() => '');
        throw Object.assign(new Error(redact(`YouTube upload → ${res.status}: ${text.slice(0, 300)}`)), { fatal: true });
      }
    } catch (e) {
      if (e.fatal) throw e;
    }
    if (attempt >= retries) throw new Error(`YouTube upload failed after ${retries + 1} attempts`);
    await wait(backoffMs * 2 ** attempt);
    const status = await fetchImpl(location, { method: 'PUT', headers: { 'Content-Length': '0', 'Content-Range': `bytes */${size}` } }).catch(() => null);
    if (status && (status.status === 200 || status.status === 201)) return status.json().catch(() => ({}));
    const range = status?.headers?.get('range'); // "bytes=0-12345"
    start = range ? Number(range.split('-')[1]) + 1 : 0;
  }
}

export async function publishYouTube({ file, plan, creds, thumbnail }) {
  const location = await initUpload(creds, plan, fileSize(file));
  const body = await resumableUpload(location, file);
  if (!body.id) throw new Error('YouTube: upload finished without a video id');
  const warnings = [];
  if (thumbnail) {
    // custom thumbnails need a verified channel; a failure here must not fail the post
    try {
      await request(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(body.id)}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await token(creds)}`, 'Content-Type': 'image/jpeg' },
        body: readFileSync(thumbnail),
      });
    } catch (e) {
      warnings.push(`thumbnail not set (${e.message.split('\n')[0]})`);
    }
  }
  return { id: body.id, url: `https://youtu.be/${body.id}`, warnings };
}
