// Social kit: captions, thumbnails, a per-platform plan and the upload adapters.
// `social` never publishes; `publish` is dry-run unless --yes is passed.
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { ROOT } from '../render/browser.js';
import { probe } from '../render/ffmpeg.js';
import { PLATFORM_SPECS, buildPlan, captionFor, titleFor } from './plan.js';
import { publishYouTube } from './youtube.js';
import { publishFacebook } from './facebook.js';
import { publishInstagram } from './instagram.js';
import { publishTikTok } from './tiktok.js';
import { redact } from './http.js';

const exists = (f) => stat(f).then((s) => s.isFile(), () => false);
const safeName = (s) => String(s).replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
const rel = (p) => path.relative(ROOT, p);

async function loadProduct(work) {
  try {
    const layout = JSON.parse(await readFile(path.join(work, 'site0', 'layout.json'), 'utf8'));
    return layout.product || {};
  } catch {
    return {};
  }
}

function runNode(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(ROOT, 'cli.js'), ...args], { cwd: ROOT, stdio: 'inherit' });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`cli.js ${args.join(' ')} exited with ${code}`))));
  });
}

export function loadCredentials(root = ROOT) {
  let file = {};
  try {
    file = JSON.parse(readFileSync(path.join(root, 'social.local.json'), 'utf8'));
  } catch {}
  const env = process.env;
  return {
    youtube: {
      accessToken: env.YT_ACCESS_TOKEN || file.youtube?.accessToken || '',
      clientId: env.YT_CLIENT_ID || file.youtube?.clientId || '',
      clientSecret: env.YT_CLIENT_SECRET || file.youtube?.clientSecret || '',
      refreshToken: env.YT_REFRESH_TOKEN || file.youtube?.refreshToken || '',
    },
    facebook: {
      pageId: env.FB_PAGE_ID || file.facebook?.pageId || '',
      accessToken: env.FB_ACCESS_TOKEN || file.facebook?.accessToken || env.META_ACCESS_TOKEN || '', // Page token first
    },
    instagram: {
      userId: env.IG_USER_ID || file.instagram?.userId || '',
      accessToken: env.IG_ACCESS_TOKEN || file.instagram?.accessToken || env.META_ACCESS_TOKEN || '',
    },
    tiktok: {
      accessToken: env.TIKTOK_ACCESS_TOKEN || file.tiktok?.accessToken || '',
    },
  };
}

async function thumbnail(file, out, at, width, height) {
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-ss', String(at), '-i', file, '-frames:v', '1',
      '-vf', `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`, '-q:v', '3', out,
    ], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg thumbnail exited with ${code}`))));
  });
}

export async function buildSocialKit({ config, work, outDir, formats, projectFormat, render = false, videoForFormat, project }) {
  if (config.social?.enabled === false) throw new Error('social is disabled for this project (config.social.enabled = false)');
  const product = await loadProduct(work);
  const enabled = Object.keys(PLATFORM_SPECS).filter((p) => config.social?.platforms?.[p]?.enabled !== false);
  const needed = [...new Set(enabled.map((p) => PLATFORM_SPECS[p].format))];

  // Render missing cuts when asked, otherwise tell the user exactly what to run.
  for (const fmt of needed) {
    if (await exists(formats[fmt] || videoForFormat(fmt))) continue;
    if (render) {
      console.log(`▶ ${fmt} cut is missing — rendering it now (this can take a while)…`);
      await runNode(['all', project, '--format', fmt, '--no-window']);
    }
  }

  const files = {};
  const probes = {};
  for (const fmt of needed) {
    const file = formats[fmt] || videoForFormat(fmt);
    if (await exists(file)) {
      files[fmt] = file;
      probes[file] = await probe(file);
    }
  }

  const plan = buildPlan({ config, product, files, probes, videoUrl: config.social?.platforms?.instagram?.videoUrl, projectFormat });
  plan.createdAt = new Date().toISOString();
  plan.assets = Object.fromEntries(needed.map((f) => [f, files[f] ? { file: files[f], ...probes[files[f]] } : { file: null }]));
  plan.captionsDir = 'captions';

  await mkdir(outDir, { recursive: true });
  await mkdir(path.join(outDir, 'captions'), { recursive: true });

  for (const [platform, p] of Object.entries(plan.platforms)) {
    if (p.caption) await writeFile(path.join(outDir, 'captions', `${platform}.txt`), `${p.title ? `${p.title}\n\n` : ''}${p.caption}\n`);
    if (p.file && p.status === 'ready') {
      const dims = platform === 'youtube' || platform === 'facebook' ? [1280, 720] : [1080, 1920];
      const at = Math.min(config.social?.thumbnailAt ?? 1.5, Math.max(0.2, probes[p.file].duration - 0.3));
      const thumb = path.join(outDir, `thumb-${platform}.jpg`);
      try {
        await thumbnail(p.file, thumb, at, dims[0], dims[1]);
        p.thumbnail = rel(thumb);
      } catch (e) {
        p.warnings.push(`thumbnail failed: ${e.message.split('\n')[0]}`);
      }
    }
  }

  await writeFile(path.join(outDir, 'plan.json'), JSON.stringify(plan, null, 2));

  console.log(`✓ Social kit → ${rel(outDir)}`);
  for (const [platform, p] of Object.entries(plan.platforms)) {
    const mark = p.status === 'ready' ? '✓' : '!';
    const file = p.file ? rel(p.file) : `missing ${PLATFORM_SPECS[platform].format} cut`;
    console.log(`  ${mark} ${p.label}: ${file}${p.warnings.length ? ` — ${p.warnings.join('; ')}` : ''}`);
  }
  console.log(`\nNext: node cli.js publish ${project} (dry run), then add --yes to post.`);
  return plan;
}

export async function publishKit({ config, outDir, platforms, videoUrl, dryRun = true, force = false }) {
  const file = path.join(outDir, 'plan.json');
  let plan;
  try {
    plan = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    throw new Error(`No social kit at ${rel(file)} — run: node cli.js social ${config.name}`);
  }
  const wanted = platforms?.length ? platforms : Object.keys(plan.platforms);
  const creds = loadCredentials();
  // earlier successful uploads: re-running `publish --yes` after a partial
  // failure must not post the same video twice (use --force to repost)
  const resultsFile = path.join(outDir, 'publish-results.json');
  const previous = await readFile(resultsFile, 'utf8').then((t) => JSON.parse(t).results || {}, () => ({}));
  const results = {};
  let did = 0;

  for (const platform of wanted) {
    const p = plan.platforms[platform];
    if (!p) {
      console.log(`! ${platform}: not in the plan (enabled platforms: ${Object.keys(plan.platforms).join(', ')})`);
      continue;
    }
    if (platform === 'instagram' && videoUrl) p.videoUrl = videoUrl;
    console.log(`\n▶ ${p.label}`);
    console.log(`  file: ${p.file ? rel(path.resolve(ROOT, p.file)) : 'missing'}`);
    if (p.title) console.log(`  title: ${p.title}`);
    if (p.caption) console.log(`  caption: ${p.caption.split('\n')[0]}`);
    if (p.thumbnail) console.log(`  thumbnail: ${rel(path.resolve(ROOT, p.thumbnail))}`);
    p.warnings.forEach((w) => console.log(`  ! ${w}`));
    const prev = previous[platform];
    if (prev?.ok && !prev.dryRun && !force) {
      console.log(`  already published${prev.url ? `: ${prev.url}` : ''}${prev.at ? ` (${prev.at})` : ''} — skipped; add --force to post again`);
      results[platform] = { ...prev, skipped: true, reason: 'already published' };
      continue;
    }
    if (p.status !== 'ready') {
      console.log(`  skipped (${p.status})`);
      results[platform] = { ok: false, skipped: true, reason: p.status };
      continue;
    }
    // checked before the dry run, so a dry run reports what --yes would really do
    if (platform === 'instagram' && !p.videoUrl) {
      console.log('  skipped: Instagram needs --video-url <public mp4 url>');
      results[platform] = { ok: false, skipped: true, reason: 'no public video url' };
      continue;
    }
    if (dryRun) {
      console.log('  would publish (dry run)');
      results[platform] = { ok: true, dryRun: true };
      continue;
    }

    try {
      let r;
      if (platform === 'youtube') r = await publishYouTube({ file: path.resolve(ROOT, p.file), plan: p, creds: creds.youtube, thumbnail: p.thumbnail && path.resolve(ROOT, p.thumbnail) });
      else if (platform === 'facebook') r = await publishFacebook({ file: path.resolve(ROOT, p.file), plan: p, creds: creds.facebook });
      else if (platform === 'instagram') r = await publishInstagram({ plan: p, creds: creds.instagram });
      else if (platform === 'tiktok') r = await publishTikTok({ file: path.resolve(ROOT, p.file), plan: p, creds: creds.tiktok });
      results[platform] = { ok: true, at: new Date().toISOString(), ...r };
      did++;
      console.log(`  ✓ published${r.url ? `: ${r.url}` : ''}`);
      (r.warnings || []).forEach((w) => console.log(`  ! ${w}`));
    } catch (e) {
      results[platform] = { ok: false, error: redact(e.message) };
      console.log(`  ✕ ${redact(e.message)}`);
    }
  }

  if (dryRun) {
    console.log('\nDry run — nothing was uploaded. Add --yes to publish.');
  } else {
    // keep earlier successes for platforms that weren't part of this run
    const merged = { ...previous };
    for (const [k, v] of Object.entries(results)) if (!(v.skipped && v.reason === 'already published')) merged[k] = v;
    await writeFile(resultsFile, JSON.stringify({ at: new Date().toISOString(), results: merged }, null, 2));
    console.log(`\n${did ? `✓ ${did} published` : 'Nothing published'} · results in ${rel(resultsFile)}`);
  }
  return results;
}

export { captionFor, titleFor, PLATFORM_SPECS };
