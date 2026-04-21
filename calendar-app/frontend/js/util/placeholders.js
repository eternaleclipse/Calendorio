/**
 * Occurrence placeholder expansion for recurring event titles.
 *
 * Supports:
 *   %d                 → 1-based occurrence index (adjusted by starting_index)
 *   {{%d + 2}}         → arithmetic on %d (only +, -, *, /, %, integers, parens)
 *   {{%d * 3 + 2}}     → multi-operation arithmetic
 *   {{(%d + 3) % 7}}   → parenthesized expressions
 *   {{week_number}}    → ISO week number of the occurrence date
 *   {{yyyy}}           → full 4-digit year
 *   {{yy}}             → 2-digit year
 *   {{mm}}             → zero-padded month (01–12)
 *   {{m}}              → month number (1–12)
 *   {{dd}}             → zero-padded day of month (01–31)
 *   {{d}}              → day of month (1–31)
 *   {{day_name}}       → full weekday name (e.g. "Tuesday")
 *   {{day_short_name}} → short weekday name (e.g. "Tue")
 *
 * Function calls (allowlisted — every named placeholder also works as a function):
 *   {{day_name(expr)}}       → full weekday name (0=first day per week_start_day, auto mod 7)
 *   {{day_name_short(expr)}} → short weekday name (same indexing, auto mod 7)
 *   {{day_short_name(expr)}} → alias for day_name_short
 *   {{month_name(expr)}}     → full month name for index (0=Jan, auto mod 12)
 *   {{month_name_short(expr)}} → short month name (0=Jan, auto mod 12)
 *   {{yyyy(expr)}}           → format as year number
 *   {{yy(expr)}}             → last 2 digits (auto mod 100)
 *   {{mm(expr)}}             → zero-padded 2-digit
 *   {{m(expr)}}              → plain integer
 *   {{dd(expr)}}             → zero-padded 2-digit
 *   {{d(expr)}}              → plain integer
 *   {{week_number(expr)}}    → plain integer
 */

import { weekNumber } from './date.js';

// Monday-first arrays (matches app convention: 0=Mon, 6=Sun)
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(n) { return String(n).padStart(2, '0'); }

/** Euclidean modulo — always non-negative (0-based). */
function eucMod(a, m) { return ((a % m) + m) % m; }

/** 1-based euclidean modulo — wraps into range [1..m]. */
function eucMod1(a, m) { return eucMod(a - 1, m) + 1; }

const NAMED = {
  week_number: (d) => String(weekNumber(d)),
  yyyy:        (d) => String(d.getFullYear()),
  yy:          (d) => String(d.getFullYear()).slice(-2),
  mm:          (d) => pad2(d.getMonth() + 1),
  m:           (d) => String(d.getMonth() + 1),
  dd:          (d) => pad2(d.getDate()),
  d:           (d) => String(d.getDate()),
  day_name:    (d) => DAY_NAMES[(d.getDay() + 6) % 7],
  day_short_name: (d) => DAY_SHORT[(d.getDay() + 6) % 7],
};

// Set by expandPlaceholders before parsing — offsets day_name(n) so 0 = first day of week.
let _weekStartDay = 0;

/** Allowlisted functions with smart modulus where applicable. */
const FUNCTIONS = {
  // Day/month name lookups (auto-wrap via euclidean mod, offset by week_start_day)
  day_name:        (n) => DAY_NAMES[eucMod(Math.trunc(n) + _weekStartDay, 7)],
  day_name_short:  (n) => DAY_SHORT[eucMod(Math.trunc(n) + _weekStartDay, 7)],
  day_short_name:  (n) => DAY_SHORT[eucMod(Math.trunc(n) + _weekStartDay, 7)],
  month_name:      (n) => MONTH_NAMES[eucMod(Math.trunc(n), 12)],
  month_name_short:(n) => MONTH_SHORT[eucMod(Math.trunc(n), 12)],
  // Formatting functions (every named placeholder also works as a function)
  // Smart modulus: months 1-based mod 12, days 1-based mod 31, yy mod 100
  yyyy:            (n) => String(Math.trunc(n)),
  yy:              (n) => pad2(eucMod(Math.trunc(n), 100)),
  mm:              (n) => pad2(eucMod1(Math.trunc(n), 12)),
  m:               (n) => String(eucMod1(Math.trunc(n), 12)),
  dd:              (n) => pad2(eucMod1(Math.trunc(n), 31)),
  d:               (n) => String(eucMod1(Math.trunc(n), 31)),
  week_number:     (n) => String(Math.trunc(n)),
};

// ─── Tokenizer ───────────────────────────────────────────────────────────────

const TOKEN = { NUM: 'NUM', OP: 'OP', LPAREN: '(', RPAREN: ')', IDENT: 'IDENT', EOF: 'EOF' };

function tokenize(str) {
  const tokens = [];
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (ch === ' ' || ch === '\t') { i++; continue; }
    if (ch === '(' || ch === ')') { tokens.push({ type: ch, value: ch }); i++; continue; }
    if ('+-*/%'.includes(ch)) { tokens.push({ type: TOKEN.OP, value: ch }); i++; continue; }
    if (ch >= '0' && ch <= '9') {
      let num = '';
      while (i < str.length && str[i] >= '0' && str[i] <= '9') num += str[i++];
      tokens.push({ type: TOKEN.NUM, value: Number(num) });
      continue;
    }
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      let id = '';
      while (i < str.length && /[a-zA-Z_]/.test(str[i])) id += str[i++];
      tokens.push({ type: TOKEN.IDENT, value: id });
      continue;
    }
    return null; // unexpected character → parse failure
  }
  tokens.push({ type: TOKEN.EOF });
  return tokens;
}

// ─── Recursive Descent Parser ────────────────────────────────────────────────
//
// Grammar:
//   expression = term (('+' | '-') term)*
//   term       = unary (('*' | '/' | '%') unary)*
//   unary      = '-' unary | atom
//   atom       = NUMBER | '(' expression ')' | IDENT '(' expression ')'

function parseExpression(tokens, pos) {
  let [left, p] = parseTerm(tokens, pos);
  if (left === null) return [null, p];
  while (p < tokens.length && tokens[p].type === TOKEN.OP && (tokens[p].value === '+' || tokens[p].value === '-')) {
    const op = tokens[p++].value;
    const [right, np] = parseTerm(tokens, p);
    if (right === null) return [null, np];
    left = op === '+' ? left + right : left - right;
    p = np;
  }
  return [left, p];
}

function parseTerm(tokens, pos) {
  let [left, p] = parseUnary(tokens, pos);
  if (left === null) return [null, p];
  while (p < tokens.length && tokens[p].type === TOKEN.OP && '*/%'.includes(tokens[p].value)) {
    const op = tokens[p++].value;
    const [right, np] = parseUnary(tokens, p);
    if (right === null) return [null, np];
    if (op === '*') left = left * right;
    else if (op === '/') left = right === 0 ? 0 : left / right;
    else left = right === 0 ? 0 : left % right;
    p = np;
  }
  return [left, p];
}

function parseUnary(tokens, pos) {
  if (pos < tokens.length && tokens[pos].type === TOKEN.OP && tokens[pos].value === '-') {
    const [val, p] = parseUnary(tokens, pos + 1);
    return val === null ? [null, p] : [-val, p];
  }
  return parseAtom(tokens, pos);
}

function parseAtom(tokens, pos) {
  if (pos >= tokens.length) return [null, pos];
  const tok = tokens[pos];

  // Number literal
  if (tok.type === TOKEN.NUM) return [tok.value, pos + 1];

  // Parenthesized expression
  if (tok.type === TOKEN.LPAREN) {
    const [val, p] = parseExpression(tokens, pos + 1);
    if (val === null || p >= tokens.length || tokens[p].type !== TOKEN.RPAREN) return [null, p];
    return [val, p + 1];
  }

  // Identifier: must be a function call  IDENT '(' expression ')'
  if (tok.type === TOKEN.IDENT) {
    if (pos + 1 >= tokens.length || tokens[pos + 1].type !== TOKEN.LPAREN) return [null, pos];
    const fn = FUNCTIONS[tok.value];
    if (!fn) return [null, pos]; // unknown function
    const [arg, p] = parseExpression(tokens, pos + 2);
    if (arg === null || p >= tokens.length || tokens[p].type !== TOKEN.RPAREN) return [null, p];
    return [fn(arg), p + 1];
  }

  return [null, pos];
}

/**
 * Parse and evaluate an arithmetic/function expression.
 * Returns the result (number or string) or null on failure.
 */
function evaluateExpression(str) {
  const tokens = tokenize(str);
  if (!tokens) return null;
  const [result, pos] = parseExpression(tokens, 0);
  // Ensure we consumed all tokens (except EOF)
  if (result === null || pos >= tokens.length || tokens[pos].type !== TOKEN.EOF) return null;
  return result;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Expand placeholders in a recurring event title.
 *
 * @param {string} title - raw title from event
 * @param {number} nthOccurrence - 1-based position within this series (1 = first occurrence)
 * @param {number} startingIndex - base display number from recurrence rule (default 1, higher after splits)
 * @param {Date} date - the occurrence date
 * @param {number} weekStartDay - 0=Mon (default), 6=Sun — offsets day_name(n) functions
 * @returns {string} expanded title
 *
 * Display formula: displayIndex = (nthOccurrence - 1) + startingIndex
 *   e.g. 3rd occurrence with startingIndex=5 → displayIndex=7
 */
export function expandPlaceholders(title, nthOccurrence, startingIndex = 1, date, weekStartDay = 0) {
  if (!title) return title;
  if (!title.includes('%d') && !title.includes('{{')) return title;

  const d = date instanceof Date ? date : new Date(date);
  const displayIndex = (nthOccurrence - 1) + startingIndex;
  _weekStartDay = weekStartDay;

  // Replace {{...}} blocks first (handles named placeholders, arithmetic, and function calls)
  let result = title.replace(/\{\{([^}]+)\}\}/g, (original, expr) => {
    const trimmed = expr.trim();

    // Named placeholder
    if (NAMED[trimmed]) {
      return NAMED[trimmed](d);
    }

    // Expression: substitute %d with displayIndex, then parse
    const substituted = trimmed.replace(/%d/g, String(displayIndex));
    const value = evaluateExpression(substituted);
    if (value === null) return original;
    return typeof value === 'string' ? value : String(Math.trunc(value));
  });

  // Replace bare %d (not inside {{ }})
  result = result.replace(/%d/g, String(displayIndex));

  return result;
}
