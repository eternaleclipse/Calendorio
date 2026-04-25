import { getSettings } from '../state.js';

export const WEEKDAY_FULL   = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAY_SHORT  = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NARROW = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

export const WEEKDAY_BY_FORMAT = { full: WEEKDAY_FULL, short: WEEKDAY_SHORT, narrow: WEEKDAY_NARROW };
export const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
export const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
export const MONTH_NARROW = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

export const MONTH_BY_FORMAT = { full: MONTH_FULL, short: MONTH_SHORT, narrow: MONTH_NARROW };

/**
 * Get Monday-based weekday index (0=Mon, 6=Sun).
 */
export function weekday(date) {
  return (date.getDay() + 6) % 7;
}

/**
 * Strip time from a date, returning midnight of that day.
 */
export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Get the start of the week (Monday) for a given date, respecting weekStartDay.
 * @param {Date} date
 * @param {number} weekStartDay - 0=Monday, 6=Sunday
 * @returns {Date}
 */
export function startOfWeek(date, weekStartDay = 0) {
  const d = startOfDay(date);
  const dayIdx = weekday(d);
  const diff = (dayIdx - weekStartDay + 7) % 7;
  d.setDate(d.getDate() - diff);
  return d;
}

/**
 * Add days to a date.
 */
export function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

/**
 * Return an array of `count` consecutive days starting from `start` (normalized to midnight).
 */
export function consecutiveDays(start, count) {
  return Array.from({ length: count }, (_, i) => addDays(startOfDay(start), i));
}

/**
 * Check if two dates are the same calendar day.
 */
export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

/**
 * Check if a date is today.
 */
export function isToday(date) {
  return isSameDay(date, new Date());
}

/**
 * Format time as HH:MM.
 * @param {Date} date
 * @param {'24h'|'12h'} format
 */
export function formatTime(date, format = '24h') {
  const h = date.getHours();
  const m = date.getMinutes();
  if (format === '12h') {
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Month name by 0-based index (0=January, 11=December).
 * @param {number} index
 * @param {'full'|'short'|'narrow'} [format='full']
 */
export function monthName(index, format = 'full') {
  return (MONTH_BY_FORMAT[format] ?? MONTH_FULL)[index];
}

/**
 * Format a date for display: "April 2026".
 */
export function formatMonthYear(date) {
  return `${monthName(date.getMonth())} ${date.getFullYear()}`;
}

export function formatWeekRange(startDate, days = 7) {
  const end = addDays(startDate, days - 1);
  const sMonth = monthName(startDate.getMonth());
  const eMonth = monthName(end.getMonth());
  if (startDate.getMonth() === end.getMonth()) {
    return `${sMonth} ${startDate.getDate()} \u2013 ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${sMonth} ${startDate.getDate()} \u2013 ${eMonth} ${end.getDate()}, ${end.getFullYear()}`;
}

export function formatDayHeader(date) {
  return `${monthName(date.getMonth())} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Weekday name by Monday-based index (0=Mon, 6=Sun).
 * @param {number} index
 * @param {'full'|'short'|'narrow'} [format='short']
 */
export function weekdayName(index, format = 'short') {
  return (WEEKDAY_BY_FORMAT[format] ?? WEEKDAY_SHORT)[index];
}

/**
 * Weekday name for a Date in the given format.
 * @param {Date} date
 * @param {'full'|'short'|'narrow'} [format='short']
 */
export function formatWeekday(date, format = 'short') {
  return weekdayName(weekday(date), format);
}

/**
 * Short weekday name (alias for formatWeekday with 'short').
 */
export function weekdayShort(date) {
  return weekdayName(weekday(date));
}

/**
 * ISO week number.
 */
export function weekNumber(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

/**
 * Parse an ISO datetime-local string into a Date.
 */
export function parseLocalISO(str) {
  if (!str) return null;
  return new Date(str);
}

/**
 * Convert a Date to ISO datetime-local string (YYYY-MM-DDTHH:MM).
 */
export function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const h = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${h}:${min}`;
}

/**
 * Convert a Date to ISO date string (YYYY-MM-DD).
 */
export function toDateISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Get minutes since midnight for a date.
 */
export function minutesSinceMidnight(date) {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Build the full date format string from settings (e.g. "DD-MM-YYYY").
 * Reads date_format_order and date_format_sep via getSettings().
 */
export function getDateFormat() {
  const order = getSettings('date_format_order', 'YYYY/MM/DD');
  const sep = getSettings('date_format_sep', '/');
  return order.replace(/\//g, sep);
}

/**
 * Format a Date according to a format string like "YYYY/MM/DD" or "DD-MM-YYYY".
 */
export function formatDateByFormat(date, fmt) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return fmt
    .replace('YYYY', y)
    .replace('MM', m)
    .replace('DD', d);
}

// Session-stable "today" for fixed-window mode — computed once, never shifts at midnight
const sessionToday = new Date();
sessionToday.setHours(0, 0, 0, 0);

/**
 * Compute the start of a stable N-day window containing anchorDate.
 * Blocks are aligned to the session start date, shifted by `shift` days.
 * With shift=0: [session, session+N), [session+N, session+2N), ...
 * With shift=S: each block slides S days forward.
 */
export function ndayWindowStart(anchorDate, numDays, shift = 0) {
  const anchor = startOfDay(anchorDate);
  const dayDiff = Math.floor((anchor - sessionToday) / 86400000);
  const shiftedDiff = dayDiff - shift;
  const windowOffset = Math.floor(shiftedDiff / numDays) * numDays;
  return addDays(sessionToday, windowOffset + shift);
}

/**
 * Parse a date string according to a format string like "YYYY/MM/DD".
 * Returns a Date or null if parsing fails.
 */
export function parseDateByFormat(str, fmt) {
  const sep = fmt.replace(/[YMD]/g, '').charAt(0) || '/';
  const parts = fmt.split(sep);
  const vals = str.split(sep);
  if (vals.length !== 3) return null;
  const idx = { YYYY: -1, MM: -1, DD: -1 };
  parts.forEach((p, i) => { if (idx[p] !== undefined) idx[p] = i; });
  if (idx.YYYY < 0 || idx.MM < 0 || idx.DD < 0) return null;
  const y = parseInt(vals[idx.YYYY]);
  const m = parseInt(vals[idx.MM]);
  const d = parseInt(vals[idx.DD]);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, m - 1, d);
  if (isNaN(date.getTime())) return null;
  return date;
}
