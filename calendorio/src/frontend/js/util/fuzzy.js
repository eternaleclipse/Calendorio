/**
 * Fuzzy search utility (no external dependencies).
 *
 * Usage:
 *   fuzzyMatch('Calendar App', 'cal ap')  // true
 *   fuzzyScore('Calendar App', 'cal') // lower = better
 */

/**
 * Returns true if all characters of query appear in str in order (case-insensitive).
 * @param {string} str
 * @param {string} query
 */
export function fuzzyMatch(str, query) {
  if (!query) return true;
  const s = str.toLowerCase();
  const q = query.toLowerCase();
  let si = 0;
  for (let qi = 0; qi < q.length; qi++) {
    si = s.indexOf(q[qi], si);
    if (si === -1) return false;
    si++;
  }
  return true;
}

/**
 * Returns a numeric score for how well query matches str (lower = better match).
 * Returns Infinity if no match.
 * @param {string} str
 * @param {string} query
 */
export function fuzzyScore(str, query) {
  if (!query) return 0;
  const s = str.toLowerCase();
  const q = query.toLowerCase();

  // Exact contiguous substring is best
  if (s.includes(q)) return -(q.length * 10);

  let score = 0;
  let si = 0;
  let lastIdx = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const idx = s.indexOf(q[qi], si);
    if (idx === -1) return Infinity;
    score += (idx - lastIdx - 1); // gap penalty
    lastIdx = idx;
    si = idx + 1;
  }
  return score;
}

/**
 * Filter and sort an array by fuzzy match, returning only matches.
 * @param {string[]} items
 * @param {string} query
 * @param {function} [getStr] - extract string from item (default: identity)
 */
export function fuzzyFilter(items, query, getStr = x => x) {
  if (!query) return items;
  return items
    .map(item => ({ item, score: fuzzyScore(getStr(item), query) }))
    .filter(({ score }) => score !== Infinity)
    .sort((a, b) => a.score - b.score)
    .map(({ item }) => item);
}

/**
 * Wrap matched characters in <mark> tags for highlighting.
 * Falls back to escaping if no match.
 * @param {string} str
 * @param {string} query
 * @param {boolean} useRegex
 */
export function highlightFuzzy(str, query, useRegex = false) {
  if (!query) return escapeHTML(str);
  if (useRegex) {
    try {
      const re = new RegExp(`(${query})`, 'gi');
      return escapeHTML(str).replace(re, '<mark>$1</mark>');
    } catch {
      return escapeHTML(str);
    }
  }
  // Fuzzy highlight: wrap each matched character
  const s = str.toLowerCase();
  const q = query.toLowerCase();
  const matchIndices = new Set();
  let si = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const idx = s.indexOf(q[qi], si);
    if (idx === -1) break;
    matchIndices.add(idx);
    si = idx + 1;
  }
  if (matchIndices.size === 0) return escapeHTML(str);
  let result = '';
  let inMark = false;
  for (let i = 0; i < str.length; i++) {
    const ch = escapeHTML(str[i]);
    if (matchIndices.has(i) && !inMark) {
      result += '<mark>' + ch;
      inMark = true;
    } else if (!matchIndices.has(i) && inMark) {
      result += '</mark>' + ch;
      inMark = false;
    } else {
      result += ch;
    }
  }
  if (inMark) result += '</mark>';
  return result;
}

function escapeHTML(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
