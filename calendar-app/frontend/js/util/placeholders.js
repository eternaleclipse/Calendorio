/**
 * Occurrence placeholder expansion for recurring event titles.
 *
 * Supports:
 *   %d                 → 1-based occurrence index (adjusted by starting_index)
 *   {{%d + 2}}         → arithmetic on %d (only +, -, *, /, %, integers, parens)
 *   {{week_number}}    → ISO week number of the occurrence date
 *   {{yyyy}}           → full 4-digit year
 *   {{yy}}             → 2-digit year
 *   {{mm}}             → zero-padded month (01–12)
 *   {{m}}              → month number (1–12)
 *   {{dd}}             → zero-padded day of month (01–31)
 *   {{d}}              → day of month (1–31)
 *   {{day_name}}       → full weekday name (e.g. "Tuesday")
 *   {{day_short_name}} → short weekday name (e.g. "Tue")
 */

import { weekNumber } from './date.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad2(n) { return String(n).padStart(2, '0'); }

const NAMED = {
  week_number: (d) => String(weekNumber(d)),
  yyyy:        (d) => String(d.getFullYear()),
  yy:          (d) => String(d.getFullYear()).slice(-2),
  mm:          (d) => pad2(d.getMonth() + 1),
  m:           (d) => String(d.getMonth() + 1),
  dd:          (d) => pad2(d.getDate()),
  d:           (d) => String(d.getDate()),
  day_name:    (d) => DAY_NAMES[d.getDay()],
  day_short_name: (d) => DAY_SHORT[d.getDay()],
};

/**
 * Expand placeholders in a recurring event title.
 *
 * @param {string} title - raw title from event
 * @param {number} occurrenceIndex - 1-based occurrence count (before starting_index offset)
 * @param {number} startingIndex - starting_index from recurrence rule (default 1)
 * @param {Date} date - the occurrence date
 * @returns {string} expanded title
 */
export function expandPlaceholders(title, occurrenceIndex, startingIndex = 1, date) {
  if (!title) return title;
  if (!title.includes('%d') && !title.includes('{{')) return title;

  const d = date instanceof Date ? date : new Date(date);
  const idx = occurrenceIndex + startingIndex - 1;

  // Replace {{...}} blocks first (handles both named and arithmetic)
  let result = title.replace(/\{\{([^}]+)\}\}/g, (original, expr) => {
    const trimmed = expr.trim();

    // Named placeholder
    if (NAMED[trimmed]) {
      return NAMED[trimmed](d);
    }

    // Arithmetic expression containing %d
    if (trimmed.includes('%d')) {
      const substituted = trimmed.replace(/%d/g, String(idx));
      // Allow only safe characters: digits, operators, spaces, parens
      if (/^[\d\s+\-*/%().]+$/.test(substituted)) {
        try {
          // eslint-disable-next-line no-new-func
          const value = Function(`'use strict'; return (${substituted})`)();
          return String(Math.trunc(value)); // integer only
        } catch {
          return original;
        }
      }
    }

    return original;
  });

  // Replace bare %d (not inside {{ }})
  result = result.replace(/%d/g, String(idx));

  return result;
}
