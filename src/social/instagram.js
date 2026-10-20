import { request, wait } from './http.js';

const VERSION = 'v21.0';
const GRAPH = `https://graph.facebook.com/${VERSION}`;

export async function publishInstagram({ plan, creds }) {
  if (!creds.userId || !creds.accessToken) throw new Error('Instagram: set IG_USER_ID and META_ACCESS_TOKEN');
  if (!plan.videoUrl) throw new Error('Instagram: a public video URL is required (--video-url or social.platforms.instagram.videoUrl)');

  const created = await request(`${GRAPH}/${encodeURIComponent(creds.userId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      media_type: 'REELS',
      video_url: plan.videoUrl,
      caption: plan.caption,
      share_to_feed: String(plan.shareToFeed !== false),
      access_token: creds.accessToken,
    }),
  });
  const creationId = created.id;
  if (!creationId) throw new Error('Instagram: no creation id returned');

  // Instagram transcodes the remote file; poll until it is finished.
  for (let i = 0; i < 60; i++) {
    await wait(5000);
    const status = await request(`${GRAPH}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(creds.accessToken)}`);
    if (status.status_code === 'FINISHED') break;
    if (status.status_code === 'ERROR') throw new Error(`Instagram: processing failed (${status.status || 'unknown error'})`);
    if (status.status_code === 'EXPIRED') throw new Error('Instagram: the upload container expired');
    if (i === 59) throw new Error('Instagram: timed out waiting for the video to process');
  }

  const published = await request(`${GRAPH}/${encodeURIComponent(creds.userId)}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ creation_id: creationId, access_token: creds.accessToken }),
  });
  if (!published.id) throw new Error('Instagram: publish finished without a media id');
  // the media id is not the shortcode used in instagram.com/reel/… links
  const info = await request(`${GRAPH}/${published.id}?fields=permalink&access_token=${encodeURIComponent(creds.accessToken)}`).catch(() => ({}));
  return { id: published.id, url: info.permalink || null };
}
