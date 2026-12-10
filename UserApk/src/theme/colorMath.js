/**
 * Colour helpers for the theme. The admin picks ONE colour per module (and one brand colour); everything else a screen needs
 * (a darker shade, a pale tint, readable text on it, a text-safe shade for the page) is worked out here, so any colour the admin
 * picks stays readable in light and dark mode.
 */
export const HEX = /^#[0-9a-fA-F]{6}$/;

const toRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

/** `hex` moved `t` (0..1) of the way towards `other`. */
export const mix = (hex, other, t) => {
  const a = toRgb(hex);
  const b = toRgb(other);
  return toHex(a.map((v, i) => v + (b[i] - v) * t));
};

/** The colour as rgba() with this opacity. */
export const alpha = (hex, a) => `rgba(${toRgb(hex).join(', ')}, ${a})`;

const luminance = hex =>
  toRgb(hex)
    .map(v => v / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

/** WCAG contrast ratio of two colours (1..21). */
export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

export const INK_DARK = '#111827';
export const INK_LIGHT = '#FFFFFF';

/** Text on a fill of this colour: white while it reads (>= 4.5:1, red, violet, navy), else dark (yellow, lime, orange). The admin preview uses the same rule. */
export const readableOn = hex => {
  if (contrast(hex, INK_LIGHT) >= 4.5) return INK_LIGHT;
  // a mid grey reads only with pure black
  return contrast(hex, INK_DARK) >= 4.5 ? INK_DARK : '#000000';
};

/** The colour itself if it already reads as text on every one of `bgs` (>= 4.5:1), else the nearest shade of it that does (darker on a light page, lighter on a dark one). */
export const inkOn = (hex, ...bgs) => {
  const towards = luminance(bgs[0]) > 0.4 ? '#000000' : '#FFFFFF';
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const c = mix(hex, towards, t);
    if (bgs.every(bg => contrast(c, bg) >= 4.5)) return c;
  }
  return towards;
};
