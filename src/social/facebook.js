import { multipart } from './http.js';

const VERSION = 'v21.0';

export async function publishFacebook({ file, plan, creds }) {
  if (!creds.pageId || !creds.accessToken) throw new Error('Facebook: set FB_PAGE_ID and META_ACCESS_TOKEN');
  const body = await multipart(
    `https://graph-video.facebook.com/${VERSION}/${encodeURIComponent(creds.pageId)}/videos`,
    {
      access_token: creds.accessToken,
      title: plan.title,
      description: plan.description,
      published: 'true',
    },
    'source',
    file,
  );
  if (!body.id) throw new Error('Facebook: upload finished without a video id');
  return { id: body.id, url: `https://www.facebook.com/${creds.pageId}/videos/${body.id}` };
}
