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
 * Safe integer arithmetic evaluator.
 * Supports: integer literals, +, -, *, /, % (modulo), parentheses, unary -.
 * No eval, no Function constructor.
 *
 * @param {string} expr - expression string containing only [\d\s+\-*/%()]
 * @returns {number}
 * @throws {Error} if the expression is syntactically invalid
 */
function evalArithmetic(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/\d/.test(ch)) {
      let num = '';
      while (i < expr.length && /\d/.test(expr[i])) num += expr[i++];
      tokens.push({ t: 'n', v: parseInt(num, 10) });
      continue;
    }
    if ('+-*/%()'.includes(ch)) { tokens.push({ t: 'o', v: ch }); i++; continue; }
    throw new Error(`Invalid character: ${ch}`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() { return parseAddSub(); }

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek()?.v === '+' || peek()?.v === '-') {
      const op = consume().v;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    while (peek()?.v === '*' || peek()?.v === '/' || peek()?.v === '%') {
      const op = consume().v;
      const right = parseUnary();
      if (op === '*') { left = left * right; }
      else if (op === '/') { left = right === 0 ? 0 : Math.trunc(left / right); }
      else { left = right === 0 ? 0 : ((left % right) + right) % right; }
    }
    return left;
  }

  function parseUnary() {
    if (peek()?.v === '-') { consume(); return -parsePrimary(); }
    if (peek()?.v === '+') { consume(); return parsePrimary(); }
    return parsePrimary();
  }

  function parsePrimary() {
    const t = peek();
    if (!t) throw new Error('Unexpected end of expression');
    if (t.t === 'n') { consume(); return t.v; }
    if (t.v === '(') {
      consume();
      const val = parseExpr();
      if (consume()?.v !== ')') throw new Error('Expected closing parenthesis');
      return val;
    }
    throw new Error(`Unexpected token: ${t.v}`);
  }

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error('Unexpected tokens after expression');
  return result;
}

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
      // Validate: only digits, arithmetic operators, parentheses, whitespace
      if (/^[\d\s+\-*/%()]+$/.test(substituted)) {
        try {
          return String(Math.trunc(evalArithmetic(substituted)));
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
