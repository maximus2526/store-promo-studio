import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from '../src/config.js';
import { buildPlan, captionFor, titleFor, PLATFORM_SPECS, defaultCaption } from '../src/social/plan.js';

const config = (over = {}) => resolveConfig({ prompt: 'Build a store', sites: [{ url: 'https://my-store.com' }], ...over });
const product = { title: 'Kuro Forged Shears', price: '€89.00' };

test('caption includes links and hashtags, respects platform limits', () => {
  const c = captionFor('instagram', config({ social: { hashtags: '#a #b', links: 'https://shop.test' } }), product);
  assert.match(c, /Kuro Forged Shears/);
  assert.match(c, /#a #b/);
  assert.match(c, /https:\/\/shop\.test/);
  assert.ok(c.length <= PLATFORM_SPECS.instagram.captionLimit);
});

test('long captions are trimmed per platform', () => {
  const c = config({ social: { caption: 'x'.repeat(9000) } });
  const ig = captionFor('instagram', c, {});
  const yt = captionFor('youtube', c, {});
  assert.ok(ig.length <= 2200);
  assert.ok(yt.length <= 5000);
});

test('default caption falls back to the lockup', () => {
  const c = config({ lockup: { title: 'MCP Woodmart', tagline: 'Built by AI.' } });
  assert.equal(defaultCaption(c), 'MCP Woodmart\n\nWoodmart: Built by AI.');
});

test('a project brand replaces Woodmart in captions, titles and tags', () => {
  const c = { name: 'trailgear', brand: { name: 'Trailgear' }, social: {} };
  const item = { title: 'Kuro Forged Shears' };
  const p = buildPlan({ config: c, product: item, files: { landscape: '/tmp/a.mp4' }, probes: {} });
  assert.doesNotMatch(defaultCaption(c, item), /Woodmart/i);
  assert.doesNotMatch(p.title, /Woodmart/i);
  assert.doesNotMatch(p.platforms.youtube.title, /Woodmart/i);
  assert.deepEqual(p.platforms.youtube.tags, ['Trailgear', 'store', 'shopping', 'ecommerce']);
});

test('youtube title is capped and tags come from config', () => {
  const c = config({ social: { platforms: { youtube: { title: 'T'.repeat(200), tags: ['a', 'b'] } } } });
  const p = buildPlan({ config: c, product: {}, files: { landscape: '/tmp/a.mp4' }, probes: {}, projectFormat: 'landscape' });
  assert.ok(p.platforms.youtube.title.length <= 100);
  assert.deepEqual(p.platforms.youtube.tags, ['a', 'b']);
});

test('plan picks the right cut and flags missing video', () => {
  const c = config();
  const p = buildPlan({
    config: c,
    product,
    files: { landscape: '/tmp/wide.mp4', reels: '/tmp/tall.mp4' },
    probes: { '/tmp/wide.mp4': { width: 1920, height: 1080, duration: 16 }, '/tmp/tall.mp4': { width: 1080, height: 1920, duration: 16 } },
  });
  assert.equal(p.platforms.youtube.file, '/tmp/wide.mp4');
  assert.equal(p.platforms.tiktok.file, '/tmp/tall.mp4');
  assert.equal(p.platforms.youtube.status, 'ready');
  assert.ok(p.platforms.instagram.warnings.some((w) => /public video URL/.test(w)));

  const missing = buildPlan({ config: c, product, files: {}, probes: {} });
  assert.equal(missing.platforms.youtube.status, 'missing');
});

test('a horizontal file is a mismatch for vertical platforms', () => {
  const c = config();
  const p = buildPlan({
    config: c,
    product,
    files: { reels: '/tmp/wide.mp4' },
    probes: { '/tmp/wide.mp4': { width: 1920, height: 1080, duration: 16 } },
    projectFormat: 'reels',
  });
  assert.equal(p.platforms.tiktok.status, 'mismatch');
  assert.ok(p.platforms.tiktok.warnings[0].includes('9:16'));
});

test('disabled platforms are omitted', () => {
  const c = config({ social: { platforms: { youtube: { enabled: false } } } });
  const p = buildPlan({ config: c, product, files: {}, probes: {} });
  assert.equal(p.platforms.youtube, undefined);
  assert.ok(p.platforms.tiktok);
});

test('a vertical file is fine for YouTube Shorts', () => {
  const c = config();
  const p = buildPlan({
    config: c,
    product,
    files: { reels: '/tmp/tall.mp4' },
    probes: { '/tmp/tall.mp4': { width: 1080, height: 1920, duration: 12 } },
    projectFormat: 'reels',
  });
  assert.equal(p.platforms.youtube.file, '/tmp/tall.mp4');
  assert.equal(p.platforms.youtube.status, 'ready');
  assert.equal(p.platforms.instagram.status !== 'missing', true);
});

// ── TikTok upload flow (network stubbed) ─────────────────────
import { tiktokChunks, publishTikTok } from '../src/social/tiktok.js';
import { publishKit } from '../src/social/index.js';
import { mkdtemp, writeFile as writeFileFs, readFile as readFileFs } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const MB = 1024 * 1024;

test('TikTok chunks: one chunk ≤64 MB, floor(count) with remainder in the last chunk', () => {
  assert.deepEqual(tiktokChunks(30 * MB), { chunkSize: 30 * MB, count: 1, ranges: [[0, 30 * MB - 1]] });
  const c = tiktokChunks(75 * MB);
  assert.equal(c.count, 7); // floor(75 / 10), not ceil = 8
  assert.equal(c.ranges.length, 7);
  assert.deepEqual(c.ranges.at(-1), [60 * MB, 75 * MB - 1]); // last chunk carries the 5 MB remainder
  for (let i = 1; i < c.ranges.length; i++) assert.equal(c.ranges[i][0], c.ranges[i - 1][1] + 1);
});

function stubFetch(handler) {
  const calls = [];
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const body = handler(String(url), opts, calls);
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: 200 });
  };
  return { calls, restore: () => (globalThis.fetch = orig) };
}

async function tempVideo(bytes = 1024) {
  const dir = await mkdtemp(path.join(tmpdir(), 'sps-'));
  const file = path.join(dir, 'v.mp4');
  await writeFileFs(file, Buffer.alloc(bytes));
  return { dir, file };
}

test('TikTok posts the full caption, checks privacy and waits for PUBLISH_COMPLETE', async () => {
  const { file } = await tempVideo();
  let polls = 0;
  const f = stubFetch((url) => {
    if (url.endsWith('/creator_info/query/')) return { data: { privacy_level_options: ['SELF_ONLY', 'PUBLIC_TO_EVERYONE'] } };
    if (url.endsWith('/video/init/')) return { data: { upload_url: 'https://upload.test/x', publish_id: 'p_1' } };
    if (url.startsWith('https://upload.test')) return '';
    if (url.endsWith('/status/fetch/')) return { data: { status: ++polls < 2 ? 'PROCESSING_UPLOAD' : 'PUBLISH_COMPLETE', publicaly_available_post_id: ['742'] } };
    throw new Error(`unexpected ${url}`);
  });
  try {
    const caption = 'Kuro Forged Shears — hand forged.\n\n#shears #craft https://shop.test';
    const r = await publishTikTok({ file, plan: { caption, title: 'short title', privacy: 'SELF_ONLY' }, creds: { accessToken: 't' }, pollMs: 1 });
    const init = JSON.parse(f.calls.find((c) => c.url.endsWith('/video/init/')).opts.body);
    assert.equal(init.post_info.title, caption);
    assert.equal(init.source_info.total_chunk_count, 1);
    assert.equal(polls, 2);
    assert.equal(r.status, 'PUBLISH_COMPLETE');
    assert.equal(r.postId, '742');
    assert.equal(r.url, null); // publish_id is not a video id
  } finally {
    f.restore();
  }
});

test('TikTok refuses a privacy level the account does not allow, before uploading', async () => {
  const { file } = await tempVideo();
  const f = stubFetch((url) => {
    if (url.endsWith('/creator_info/query/')) return { data: { privacy_level_options: ['SELF_ONLY'] } };
    throw new Error(`should not reach ${url}`);
  });
  try {
    await assert.rejects(
      publishTikTok({ file, plan: { caption: 'x', privacy: 'PUBLIC_TO_EVERYONE' }, creds: { accessToken: 't' } }),
      /not allowed.*SELF_ONLY/,
    );
    assert.equal(f.calls.length, 1);
  } finally {
    f.restore();
  }
});

test('TikTok reports a failed publish instead of success', async () => {
  const { file } = await tempVideo();
  const f = stubFetch((url) => {
    if (url.endsWith('/creator_info/query/')) return { data: { privacy_level_options: ['SELF_ONLY'] } };
    if (url.endsWith('/video/init/')) return { data: { upload_url: 'https://upload.test/x', publish_id: 'p_2' } };
    if (url.startsWith('https://upload.test')) return '';
    if (url.endsWith('/status/fetch/')) return { data: { status: 'FAILED', fail_reason: 'duration_check' } };
  });
  try {
    await assert.rejects(publishTikTok({ file, plan: { caption: 'x' }, creds: { accessToken: 't' }, pollMs: 1 }), /publishing failed \(duration_check\)/);
  } finally {
    f.restore();
  }
});

async function kit(platforms, previous) {
  const { dir, file } = await tempVideo();
  await writeFileFs(path.join(dir, 'plan.json'), JSON.stringify({ platforms }));
  if (previous) await writeFileFs(path.join(dir, 'publish-results.json'), JSON.stringify({ results: previous }));
  return { dir, file };
}

test('publish --yes skips platforms that were already published (no duplicate posts)', async () => {
  const { dir, file } = await kit({});
  const plan = { youtube: { label: 'YouTube', file, status: 'ready', warnings: [], title: 't', caption: 'c' } };
  await writeFileFs(path.join(dir, 'plan.json'), JSON.stringify({ platforms: plan }));
  await writeFileFs(path.join(dir, 'publish-results.json'), JSON.stringify({ results: { youtube: { ok: true, url: 'https://youtu.be/abc', at: '2026-10-20' } } }));
  const f = stubFetch((url) => {
    throw new Error(`must not upload again: ${url}`);
  });
  try {
    const r = await publishKit({ config: { name: 'x' }, outDir: dir, dryRun: false });
    assert.equal(r.youtube.reason, 'already published');
    assert.equal(f.calls.length, 0);
    const saved = JSON.parse(await readFileFs(path.join(dir, 'publish-results.json'), 'utf8'));
    assert.equal(saved.results.youtube.url, 'https://youtu.be/abc'); // history kept
  } finally {
    f.restore();
  }
});

test('dry run does not claim Instagram would publish without a public video URL', async () => {
  const { dir, file } = await kit({});
  const plan = { instagram: { label: 'Instagram Reels', file, status: 'ready', warnings: [], caption: 'c', videoUrl: null } };
  await writeFileFs(path.join(dir, 'plan.json'), JSON.stringify({ platforms: plan }));
  const r = await publishKit({ config: { name: 'x' }, outDir: dir, dryRun: true });
  assert.equal(r.instagram.ok, false);
  assert.equal(r.instagram.reason, 'no public video url');
});

// ── limits, credentials, resumable upload ────────────────────
import { trim, limitBytes, buildPlatformPlan } from '../src/social/plan.js';
import { loadCredentials } from '../src/social/index.js';
import { resumableUpload } from '../src/social/youtube.js';

test('trimming never splits an emoji and YouTube descriptions fit 5000 UTF-8 bytes', () => {
  const t = trim('ab😀😀😀😀', 4);
  assert.ok(!/[\uD800-\uDBFF]$/.test(t.replace('…', '')), 'dangling surrogate');
  const uk = 'Тактичне спорядження '.repeat(400); // ~8000 chars, ~15000 bytes
  assert.ok(Buffer.byteLength(limitBytes(uk, 5000)) <= 5000);
  const yt = buildPlatformPlan({ platform: 'youtube', config: config({ social: { caption: uk }, lockup: { title: 'A <b>bold</b> title' } }), product: {}, file: null, probe: null });
  assert.ok(Buffer.byteLength(yt.description) <= 5000);
  assert.doesNotMatch(yt.title + yt.description, /[<>]/);
});

test('platform-specific Meta tokens win over the shared META_ACCESS_TOKEN', () => {
  const keep = { ...process.env };
  Object.assign(process.env, { META_ACCESS_TOKEN: 'user', FB_ACCESS_TOKEN: 'page', IG_ACCESS_TOKEN: '' });
  try {
    const c = loadCredentials('/nonexistent');
    assert.equal(c.facebook.accessToken, 'page');
    assert.equal(c.instagram.accessToken, 'user');
  } finally {
    process.env = keep;
  }
});

test('YouTube upload resumes from the server-acknowledged byte after a dropped connection', async () => {
  const { file } = await tempVideo(1000);
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(opts.headers['Content-Range'] || 'full');
    if (calls.length === 1) throw new Error('socket hang up');
    if (opts.headers['Content-Range'] === 'bytes */1000') return new Response(null, { status: 308, headers: { range: 'bytes=0-399' } });
    return new Response(JSON.stringify({ id: 'vid1' }), { status: 200 });
  };
  const body = await resumableUpload('https://upload.test/s', file, { backoffMs: 1, fetchImpl });
  assert.equal(body.id, 'vid1');
  assert.deepEqual(calls, ['full', 'bytes */1000', 'bytes 400-999/1000']);
});
