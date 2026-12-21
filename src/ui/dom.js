// Small rendering helpers. Every string that came from a web page goes through esc().

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

const SAFE_COLOR = /^#[0-9a-f]{3,8}$/i;
export function color(c, fallback = '#78716c') {
  return SAFE_COLOR.test(String(c)) ? c : fallback;
}

const HEIGHTS = { lg: [7, 12, 17, 22, 26], sm: [4, 6, 8, 10, 12] };

/** Phone-reception style confidence bars. tone 'weak' paints lit bars amber. */
export function bars(n, size = 'lg', tone = 'ok') {
  const hs = HEIGHTS[size] || HEIGHTS.lg;
  const lit = Math.max(0, Math.min(5, Number(n) || 0));
  const cells = hs.map((h, i) => `<i class="bar${i < lit ? ' on' : ''}${i < lit && tone === 'weak' ? ' weak' : ''}" style="height:${h}px"></i>`).join('');
  return `<span class="bars ${size}" role="img" aria-label="${lit} of 5 evidence bars">${cells}</span>`;
}

/** Monogram tile in the vendor's brand color. */
export function tile(v, size = 'md') {
  return `<span class="tile ${size}" style="background:${color(v && v.color)}">${esc(v && v.mono)}</span>`;
}

/** In-house can't be told apart from a vendor SDK running on their servers. */
export const INHOUSE_CAVEAT = "Could also be a vendor's server-side SDK, which isn't visible from the browser.";

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
