import { request, fileSize, putFileRanges, wait } from './http.js';

const API = 'https://open.tiktokapis.com/v2/post/publish';
const MB = 1024 * 1024;

// TikTok Content Posting API chunking: a file up to 64 MB goes in one chunk;
// larger files use chunks of 5–64 MB where total_chunk_count = floor(size /
// chunk_size) and the remainder is folded into the last chunk (≤128 MB).
export function tiktokChunks(size, chunkSize = 10 * MB) {
  if (size <= 64 * MB) return { chunkSize: size, count: 1, ranges: [[0, size - 1]] };
  const count = Math.floor(size / chunkSize);
  const ranges = [];
  for (let i = 0; i < count; i++) {
    const start = i * chunkSize;
    ranges.push([start, i === count - 1 ? size - 1 : start + chunkSize - 1]);
  }
  return { chunkSize, count, ranges };
}

const auth = (creds) => ({ Authorization: `Bearer ${creds.accessToken}`, 'Content-Type': 'application/json; charset=UTF-8' });

export async function publishTikTok({ file, plan, creds, pollMs = 5000, maxWaitMs = 10 * 60 * 1000 }) {
  if (!creds.accessToken) throw new Error('TikTok: set TIKTOK_ACCESS_TOKEN');

  // the creator decides which privacy levels are allowed (unaudited apps: SELF_ONLY only)
  const creator = await request(`${API}/creator_info/query/`, { method: 'POST', headers: auth(creds), body: '{}' });
  const allowed = creator?.data?.privacy_level_options || [];
  const privacy = plan.privacy || 'SELF_ONLY';
  if (allowed.length && !allowed.includes(privacy)) {
    throw new Error(`TikTok: privacy "${privacy}" is not allowed for this account/app (allowed: ${allowed.join(', ')}). Set social.platforms.tiktok.privacy.`);
  }

  const size = fileSize(file);
  const chunks = tiktokChunks(size);
  const init = await request(`${API}/video/init/`, {
    method: 'POST',
    headers: auth(creds),
    body: JSON.stringify({
      post_info: {
        // on TikTok the "title" is the post caption (hashtags and links included)
        title: plan.caption || plan.title || '',
        privacy_level: privacy,
        disable_comment: !!plan.disableComment,
        disable_duet: !!plan.disableDuet,
        disable_stitch: !!plan.disableStitch,
      },
      source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunks.chunkSize, total_chunk_count: chunks.count },
    }),
  });
  const uploadUrl = init?.data?.upload_url;
  const publishId = init?.data?.publish_id;
  if (!uploadUrl || !publishId) throw new Error(`TikTok: no upload URL returned (${init?.error?.message || 'unknown error'})`);
  await putFileRanges(uploadUrl, file, chunks.ranges);

  // uploaded ≠ published: TikTok processes the post asynchronously
  const started = Date.now();
  for (;;) {
    const st = await request(`${API}/status/fetch/`, { method: 'POST', headers: auth(creds), body: JSON.stringify({ publish_id: publishId }) });
    const status = st?.data?.status;
    if (status === 'PUBLISH_COMPLETE' || status === 'SEND_TO_USER_INBOX') {
      const postId = st?.data?.publicaly_available_post_id?.[0] || null;
      return { publishId, status, postId, url: null };
    }
    if (status === 'FAILED') throw new Error(`TikTok: publishing failed (${st?.data?.fail_reason || 'unknown reason'})`);
    if (Date.now() - started > maxWaitMs) throw new Error(`TikTok: still ${status || 'processing'} after ${Math.round(maxWaitMs / 60000)} min (publish_id ${publishId})`);
    await wait(pollMs);
  }
}
