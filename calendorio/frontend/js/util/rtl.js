/**
 * RTL text direction detection.
 *
 * Scans the first strongly-directional character in a string.
 * Neutral characters (whitespace, digits, punctuation) are skipped.
 */

// Strongly RTL Unicode blocks:
//   U+0590–U+05FF  Hebrew
//   U+0600–U+08FF  Arabic, Syriac, Arabic Supplement, Thaana, N'Ko,
//                  Arabic Extended-A, and related scripts
const RTL_RANGE = /[\u0590-\u05FF\u0600-\u08FF]/;

// Characters without inherent direction to skip over:
//   whitespace, digits, ASCII punctuation, Latin-1 non-letter supplement
const NEUTRAL = /[\s\d\u0000-\u0040\u005B-\u0060\u007B-\u00BF]/;

/**
 * Return 'rtl' if the first strongly-directional character in str is a
 * right-to-left character; otherwise 'ltr'.
 *
 * @param {string} str
 * @returns {'rtl' | 'ltr'}
 */
export function getTextDir(str) {
  if (!str) return 'ltr';
  for (const ch of str) {
    if (NEUTRAL.test(ch)) continue;
    return RTL_RANGE.test(ch) ? 'rtl' : 'ltr';
  }
  return 'ltr';
}
