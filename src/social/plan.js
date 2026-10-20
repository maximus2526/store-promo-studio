// Captions and per-platform publish plans. Pure functions: no network, no
// filesystem, so the text/limits can be unit-tested.
export const PLATFORM_SPECS = {
  youtube: {
    label: 'YouTube',
    ratio: 'any', // 16:9 videos and 9:16 Shorts are both uploaded
    format: 'landscape',
    maxDuration: 12 * 60,
    captionLimit: 5000,
    titleLimit: 100,
  },
  instagram: {
    label: 'Instagram Reels',
    ratio: '9:16',
    format: 'reels',
    maxDuration: 15 * 60,
    captionLimit: 2200,
    titleLimit: 0,
  },
  facebook: {
    label: 'Facebook',
    ratio: 'any',
    format: 'landscape',
    maxDuration: 4 * 60 * 60,
    captionLimit: 63206,
    titleLimit: 0,
  },
  tiktok: {
    label: 'TikTok',
    ratio: '9:16',
    format: 'reels',
    maxDuration: 10 * 60,
    captionLimit: 2200,
    titleLimit: 0,
  },
};

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
// limits are counted in code points (never split an emoji / surrogate pair)
export const trim = (s, n) => {
  const cps = [...String(s)];
  return n > 0 && cps.length > n ? cps.slice(0, n - 1).join('').replace(/\s+\S*$/, '') + '…' : String(s);
};
// YouTube counts its 5000 description limit in UTF-8 bytes (Cyrillic = 2 bytes)
export const limitBytes = (s, max) => {
  let out = String(s);
  if (Buffer.byteLength(out) <= max) return out;
  const cps = [...out];
  while (cps.length && Buffer.byteLength(cps.join('') + '…') > max) cps.pop();
  return cps.join('').replace(/\s+\S*$/, '') + '…';
};
// YouTube rejects "<" and ">" in titles and descriptions
const noAngles = (s) => String(s).replace(/</g, '‹').replace(/>/g, '›');
const brandName = (config) => config.brand?.name || 'Store';

export function defaultCaption(config, product = {}) {
  const brand = brandName(config);
  const title = product.title || config.lockup?.title || config.name;
  const tagline = config.lockup?.tagline || 'A complete WooCommerce store built by AI.';
  const price = product.price ? ` — ${product.price}` : '';
  return config.social?.caption || `${title}${price}\n\n${brand}: ${tagline}`;
}

export function captionFor(platform, config, product = {}) {
  const spec = PLATFORM_SPECS[platform];
  if (!spec) throw new Error(`Unknown platform "${platform}"`);
  const social = config.social || {};
  const tags = clean(social.hashtags || '');
  const links = clean(social.links || '');
  const body = [defaultCaption(config, product), links, tags].filter(Boolean).join('\n\n');
  return trim(body, spec.captionLimit);
}

export function titleFor(platform, config, product = {}) {
  const spec = PLATFORM_SPECS[platform];
  const over = config.social?.platforms?.[platform]?.title;
  const brand = brandName(config);
  const title = clean(over || product.title || config.lockup?.title || config.name);
  const suffix = product.price ? ` — ${product.price}` : ` — ${brand}`;
  return trim(title.includes(brand) || !suffix ? title : `${title}${suffix}`, spec?.titleLimit || 100);
}

export function buildPlatformPlan({ platform, config, product, file, probe, videoUrl }) {
  const spec = PLATFORM_SPECS[platform];
  if (!spec) throw new Error(`Unknown platform "${platform}"`);
  const conf = config.social?.platforms?.[platform] || {};
  if (conf.enabled === false) return null;
  const warnings = [];
  let status = 'ready';
  if (!file) {
    status = 'missing';
    warnings.push(`render the ${spec.format} cut first`);
  } else if (probe) {
    const portrait = probe.height > probe.width;
    if (spec.ratio === '9:16' && !portrait) {
      status = 'mismatch';
      warnings.push(`expected a vertical 9:16 file, got ${probe.width}×${probe.height}`);
    }
    if (spec.ratio === '16:9' && portrait) {
      status = 'mismatch';
      warnings.push(`expected a 16:9 file, got ${probe.width}×${probe.height}`);
    }
    if (probe.duration > spec.maxDuration + 0.5) {
      status = 'mismatch';
      warnings.push(`video is ${probe.duration.toFixed(1)}s, ${spec.label} allows ${spec.maxDuration}s`);
    }
  }
  const caption = captionFor(platform, config, product);
  const out = { enabled: true, label: spec.label, file: file || null, caption, status, warnings };
  if (platform === 'youtube') {
    out.title = trim(noAngles(titleFor('youtube', config, product)), 100);
    out.description = limitBytes(noAngles(caption), 5000);
    out.tags = config.social?.platforms?.youtube?.tags || [brandName(config), 'store', 'shopping', 'ecommerce'];
    out.categoryId = String(config.social?.platforms?.youtube?.categoryId || '22');
    out.privacy = config.social?.platforms?.youtube?.privacy || 'public';
    out.madeForKids = !!config.social?.platforms?.youtube?.madeForKids;
  }
  if (platform === 'facebook') {
    out.title = titleFor('facebook', config, product);
    out.description = caption;
    out.privacy = config.social?.platforms?.facebook?.privacy || 'public';
  }
  if (platform === 'instagram') {
    out.shareToFeed = config.social?.platforms?.instagram?.shareToFeed !== false;
    out.videoUrl = videoUrl || config.social?.platforms?.instagram?.videoUrl || null;
    if (!out.videoUrl) warnings.push('Instagram needs a public video URL (--video-url or social.platforms.instagram.videoUrl)');
  }
  if (platform === 'tiktok') {
    out.title = titleFor('tiktok', config, product);
    out.privacy = config.social?.platforms?.tiktok?.privacy || 'SELF_ONLY'; // unaudited TikTok apps may only post privately
    out.disableComment = !!config.social?.platforms?.tiktok?.disableComment;
    out.disableDuet = !!config.social?.platforms?.tiktok?.disableDuet;
    out.disableStitch = !!config.social?.platforms?.tiktok?.disableStitch;
  }
  return out;
}

export function buildPlan({ config, product, files = {}, probes = {}, videoUrl, projectFormat = 'landscape', platforms }) {
  const wanted = platforms?.length ? platforms : Object.keys(PLATFORM_SPECS);
  const out = { project: config.name, mode: config.mode, title: titleFor('youtube', config, product), platforms: {} };
  for (const platform of wanted) {
    const spec = PLATFORM_SPECS[platform];
    if (!spec) continue;
    const file = files[spec.format] || files[projectFormat] || null;
    const plan = buildPlatformPlan({
      platform,
      config,
      product,
      file,
      probe: probes[file] || null,
      videoUrl,
    });
    if (plan) out.platforms[platform] = plan;
  }
  return out;
}
