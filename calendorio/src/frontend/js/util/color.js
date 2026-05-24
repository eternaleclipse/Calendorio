/**
 * Shared color utilities.
 */

/** Default fallback color when no calendar/event color is set. */
export const DEFAULT_COLOR = '#4a9eff';

/**
 * Determine if white or black text has better contrast against a background color.
 * @param {string} hex - hex color like '#4a9eff'
 * @returns {string} '#1a1a2e' (dark) or '#ffffff' (light)
 */
export function getContrastColor(hex) {
  if (!hex || hex.length < 7) return '#ffffff';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#1a1a2e' : '#ffffff';
}

/**
 * Darken a hex color by a factor (0-1).
 * @param {string} hex
 * @param {number} factor
 * @returns {string}
 */
export function darken(hex, factor) {
  if (!hex || hex.length < 7) return hex;
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * (1 - factor));
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * (1 - factor));
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * (1 - factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
