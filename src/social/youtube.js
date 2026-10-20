import { request, putFile, redact } from './http.js';

async function token(creds) {
  if (creds.accessToken) return creds.accessToken;
  if (!(creds.clientId && creds.clientSecret && creds.refreshToken)) {
    throw new Error('YouTube: set YT_ACCESS_TOKEN, or YT_CLIENT_ID + YT_CLIENT_SECRET + YT_REFRESH_TOKEN');
  }
  const body = await request('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: creds.refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!body.access_token) throw new Error('YouTube: could not refresh the access token');
  creds.accessToken = body.access_token;
  return body.access_token;
}

export async function publishYouTube({ file, plan, creds }) {
  const access = await token(creds);
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': 'video/mp4',
    },
    body: JSON.stringify({
      snippet: {
        title: plan.title,
        description: plan.description,
        tags: plan.tags,
        categoryId: plan.categoryId,
      },
      status: { privacyStatus: plan.privacy, selfDeclaredMadeForKids: !!plan.madeForKids },
    }),
  });
  if (!init.ok) {
    const text = await init.text().catch(() => '');
    throw new Error(redact(`YouTube upload init → ${init.status}: ${text.slice(0, 400)}`));
  }
  const location = init.headers.get('location');
  if (!location) throw new Error('YouTube: no resumable upload URL returned');
  const uploaded = await putFile(location, file);
  const body = await uploaded.json().catch(() => ({}));
  if (!body.id) throw new Error('YouTube: upload finished without a video id');
  return { id: body.id, url: `https://youtu.be/${body.id}` };
}
