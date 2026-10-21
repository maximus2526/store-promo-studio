// Web/social extras from a finished promo: an animated GIF (two-pass palette),
// a WebM (VP9 + Opus) for sites and email-friendly players, and a JPEG poster.
// Pure ffmpeg argument builders, so they are testable without ffmpeg.

export const EXPORTS = {
  gif: { ext: 'gif', desc: 'Animated GIF, optimised palette (email, docs, chats)' },
  webm: { ext: 'webm', desc: 'WebM VP9 + Opus (web pages, smaller than MP4 at the same quality)' },
  poster: { ext: 'jpg', desc: 'Poster frame JPEG (video thumbnail, og:image)' },
};

const range = (from, to) => [...(from > 0 ? ['-ss', String(from)] : []), ...(to > from ? ['-t', String(+(to - from).toFixed(3))] : [])];
const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export function exportArgs(kind, { input, output, width, fps = 15, from = 0, to = 0, at = 0, crf = 32 }) {
  if (!input || !output) throw new Error('export: input and output are required');
  switch (kind) {
    case 'gif': {
      const w = even(width || 640);
      // one pass: palettegen on the scaled frames, then paletteuse with light dithering
      const f = `fps=${fps},scale=${w}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
      return [...range(from, to), '-i', input, '-filter_complex', f, '-loop', '0', output];
    }
    case 'webm': {
      const scale = width ? ['-vf', `scale=${even(width)}:-2:flags=lanczos`] : [];
      return [...range(from, to), '-i', input, ...scale, '-c:v', 'libvpx-vp9', '-crf', String(crf), '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2', '-pix_fmt', 'yuv420p', '-c:a', 'libopus', '-b:a', '128k', output];
    }
    case 'poster': {
      const scale = width ? ['-vf', `scale=${even(width)}:-2:flags=lanczos`] : [];
      return ['-ss', String(Math.max(0, at)), '-i', input, ...scale, '-frames:v', '1', '-q:v', '2', output];
    }
    default:
      throw new Error(`export: unknown kind "${kind}" (use: ${Object.keys(EXPORTS).join(' | ')})`);
  }
}
