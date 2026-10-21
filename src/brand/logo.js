// Brand logo markup for the scenes (browser-safe, no imports). The logo URL
// comes from the resolved style (PRESETS.style.logo = `${site.base}logo.ext`).

const attr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const isJpeg = (src) => /\.jpe?g(\?|$)/i.test(src || '');

/**
 * Logo on a dark end card. Dark logos (drawn for a white header) become a
 * white silhouette; light / colourful ones are shown as they are; JPEGs (no
 * alpha) are inverted and screen-blended so their white box disappears.
 */
export function lockupLogo(style, cls = 'lk-logo') {
  const src = style?.logo;
  if (!src) return '';
  const mode = isJpeg(src) ? 'jpeg' : style.logoTone === 'dark' ? 'dark' : 'light';
  return `<img class="${cls} ${cls}--${mode}" src="${attr(src)}" alt="" decoding="sync">`;
}

/**
 * Monochrome, accent-tinted watermark (CSS mask over the logo's alpha).
 * JPEG logos fall back to an inverted, screen-blended image.
 */
export function watermarkLogo(style, cls = 'wm-logo') {
  const src = style?.logo;
  if (!src) return '';
  if (isJpeg(src)) return `<img class="${cls} ${cls}--jpeg" src="${attr(src)}" alt="" decoding="sync">`;
  const u = `url(&quot;${attr(src)}&quot;)`;
  return `<i class="${cls}" style="-webkit-mask-image:${u};mask-image:${u}"></i>`;
}
