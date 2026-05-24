/**
 * Minimal iCalendar (RFC 5545) parser.
 *
 * Supports the VEVENT subset: SUMMARY, DESCRIPTION, DTSTART, DTEND, DURATION,
 * RRULE, EXDATE, LOCATION, URL, VALARM, CATEGORIES, UID.
 *
 * Deferred: VTODO, VJOURNAL, VFREEBUSY, VTIMEZONE, multi-timezone chains.
 *
 * Pure functions — no DOM, no side effects, testable in Node.
 */

// ── Line unfolding (RFC 5545 §3.1) ──────────────────────────────────────────

/** Join continuation lines: lines starting with a space or tab are appended to the previous. */
function unfoldLines(text) {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '');
}

// ── Tokenizer ────────────────────────────────────────────────────────────────

/**
 * Parse a content line into { name, params, value }.
 * Format: NAME[;PARAM=VALUE]*:VALUE
 */
function parseLine(line) {
  // Find the first unquoted colon — colons inside DQUOTE pairs are not separators
  let inQuote = false;
  let colonIdx = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inQuote = !inQuote;
    if (line[i] === ':' && !inQuote) { colonIdx = i; break; }
  }
  if (colonIdx === -1) return null;

  const head = line.slice(0, colonIdx);
  const value = line.slice(colonIdx + 1);

  // Split head by unquoted semicolons
  const parts = [];
  let current = '';
  inQuote = false;
  for (let i = 0; i < head.length; i++) {
    if (head[i] === '"') inQuote = !inQuote;
    if (head[i] === ';' && !inQuote) { parts.push(current); current = ''; }
    else current += head[i];
  }
  parts.push(current);

  const name = parts[0].toUpperCase();
  const params = {};
  for (let i = 1; i < parts.length; i++) {
    const eq = parts[i].indexOf('=');
    if (eq === -1) continue;
    const pName = parts[i].slice(0, eq).toUpperCase();
    let pValue = parts[i].slice(eq + 1);
    if (pValue.startsWith('"') && pValue.endsWith('"')) pValue = pValue.slice(1, -1);
    params[pName] = pValue;
  }

  return { name, params, value };
}

function tokenize(text) {
  const unfolded = unfoldLines(text);
  const tokens = [];
  for (const line of unfolded.split('\n')) {
    if (!line.trim()) continue;
    const token = parseLine(line);
    if (token) tokens.push(token);
  }
  return tokens;
}

// ── VEVENT extraction ────────────────────────────────────────────────────────

function extractVEvents(tokens) {
  const events = [];
  let current = null;
  let inAlarm = false;
  let alarmTokens = null;

  for (const token of tokens) {
    if (token.name === 'BEGIN' && token.value.toUpperCase() === 'VEVENT') {
      current = { tokens: [], alarms: [] };
      continue;
    }
    if (token.name === 'END' && token.value.toUpperCase() === 'VEVENT') {
      if (current) events.push(current);
      current = null;
      continue;
    }
    if (!current) continue;

    if (token.name === 'BEGIN' && token.value.toUpperCase() === 'VALARM') {
      inAlarm = true;
      alarmTokens = [];
      continue;
    }
    if (token.name === 'END' && token.value.toUpperCase() === 'VALARM') {
      if (alarmTokens) current.alarms.push(alarmTokens);
      inAlarm = false;
      alarmTokens = null;
      continue;
    }

    if (inAlarm) { alarmTokens?.push(token); }
    else { current.tokens.push(token); }
  }
  return events;
}

// ── Date/time parsing ────────────────────────────────────────────────────────

/**
 * Parse an iCal date or datetime string.
 * Formats: YYYYMMDD | YYYYMMDDTHHMMSS | YYYYMMDDTHHMMSSZ
 * Returns { isoString, allDay, isUtc }.
 * isoString is in Calendorio's local ISO format: YYYY-MM-DDTHH:MM
 */
export function parseDTValue(raw, params = {}) {
  const isDate = params.VALUE === 'DATE' || raw.length === 8;
  const isUtc = raw.endsWith('Z');
  const clean = raw.replace('Z', '');

  if (isDate) {
    const y = clean.slice(0, 4), m = clean.slice(4, 6), d = clean.slice(6, 8);
    return { isoString: `${y}-${m}-${d}T00:00`, allDay: true, isUtc: false };
  }

  const y = clean.slice(0, 4), m = clean.slice(4, 6), d = clean.slice(6, 8);
  const hh = clean.slice(9, 11), mm = clean.slice(11, 13);

  if (isUtc) {
    const ss = clean.slice(13, 15) || '00';
    const utcDate = new Date(Date.UTC(+y, +m - 1, +d, +hh, +mm, +ss));
    const ly = utcDate.getFullYear();
    const lm = String(utcDate.getMonth() + 1).padStart(2, '0');
    const ld = String(utcDate.getDate()).padStart(2, '0');
    const lhh = String(utcDate.getHours()).padStart(2, '0');
    const lmm = String(utcDate.getMinutes()).padStart(2, '0');
    return { isoString: `${ly}-${lm}-${ld}T${lhh}:${lmm}`, allDay: false, isUtc: true };
  }

  return { isoString: `${y}-${m}-${d}T${hh}:${mm}`, allDay: false, isUtc: false };
}

// ── RRULE parsing ────────────────────────────────────────────────────────────

/** RFC day abbreviations → Calendorio days_of_week (0=Mon, 6=Sun). */
const RFC_DAY_MAP = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };

/**
 * Parse an RRULE string into a Calendorio recurrence object.
 * Example: FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR;COUNT=10
 */
export function parseRRule(rruleStr) {
  const parts = {};
  for (const segment of rruleStr.split(';')) {
    const eq = segment.indexOf('=');
    if (eq === -1) continue;
    parts[segment.slice(0, eq).toUpperCase()] = segment.slice(eq + 1);
  }

  const freqMap = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };
  const type = freqMap[parts.FREQ] || 'daily';

  const recurrence = {
    type,
    interval: parts.INTERVAL ? parseInt(parts.INTERVAL) : 1,
    days_of_week: null,
    end_type: 'never',
    end_count: null,
    end_date: null,
    exceptions: [],
  };

  if (parts.BYDAY) {
    recurrence.days_of_week = parts.BYDAY.split(',')
      .map(d => d.replace(/[+-]?\d+/, '').trim())   // strip ordinal prefixes like 2MO
      .map(d => RFC_DAY_MAP[d])
      .filter(d => d !== undefined);
  }

  if (parts.COUNT) {
    recurrence.end_type = 'count';
    recurrence.end_count = parseInt(parts.COUNT);
  } else if (parts.UNTIL) {
    recurrence.end_type = 'date';
    const u = parts.UNTIL.replace('Z', '');
    recurrence.end_date = `${u.slice(0, 4)}-${u.slice(4, 6)}-${u.slice(6, 8)}`;
  }

  return recurrence;
}

// ── Duration parsing ─────────────────────────────────────────────────────────

/**
 * Parse an iCal DURATION (RFC 5545 dur-value) into minutes.
 * Examples: PT1H30M → 90, P1D → 1440, P1W → 10080, PT45M → 45, P1DT2H → 1560
 */
export function parseDuration(str) {
  if (!str) return 0;
  const sign = str.startsWith('-') ? -1 : 1;
  let minutes = 0;
  const weeks = str.match(/(\d+)W/);
  const days  = str.match(/(\d+)D/);
  const hours = str.match(/(\d+)H/);
  const mins  = str.match(/(\d+)M(?!O)/);  // M but not MO (month abbreviation)
  const secs  = str.match(/(\d+)S/);
  if (weeks) minutes += parseInt(weeks[1]) * 10080;
  if (days)  minutes += parseInt(days[1])  * 1440;
  if (hours) minutes += parseInt(hours[1]) * 60;
  if (mins)  minutes += parseInt(mins[1]);
  if (secs)  minutes += Math.ceil(parseInt(secs[1]) / 60);
  return sign * minutes;
}

// ── VALARM trigger parsing ───────────────────────────────────────────────────

/**
 * Parse a VALARM TRIGGER value into a Calendorio reminder object.
 * Examples: -PT15M → { type: 'minutes_before', value: 15 }
 *           -P1D   → { type: 'days_before', value: 1 }
 *           PT0S   → { type: 'at_time_of_event' }
 */
export function parseTrigger(triggerStr) {
  if (!triggerStr) return { type: 'at_time_of_event' };
  const totalMinutes = Math.abs(parseDuration(triggerStr));
  if (totalMinutes === 0) return { type: 'at_time_of_event' };
  if (totalMinutes % 10080 === 0) return { type: 'weeks_before', value: totalMinutes / 10080 };
  if (totalMinutes % 1440  === 0) return { type: 'days_before',  value: totalMinutes / 1440 };
  if (totalMinutes % 60    === 0) return { type: 'hours_before', value: totalMinutes / 60 };
  return { type: 'minutes_before', value: totalMinutes };
}

// ── Text unescaping ──────────────────────────────────────────────────────────

/** Unescape iCal text values: \\n → newline, \\, → comma, \\\\ → backslash. */
function unescapeText(str) {
  if (!str) return '';
  // Single-pass replacement to handle \\ correctly (e.g. \\n → backslash + "n", not newline)
  return str.replace(/\\(.)/g, (_, c) => (c === 'n' || c === 'N') ? '\n' : c);
}

// ── VEVENT → ParsedVEvent ────────────────────────────────────────────────────

function parseVEvent({ tokens, alarms }) {
  const result = {
    summary:     '',
    description: '',
    dtstart:     null,   // { value, params }
    dtend:       null,   // { value, params } | null
    duration:    null,   // raw string | null
    rrule:       null,   // raw string | null
    exdates:     [],     // ISO date strings
    location:    null,
    url:         null,
    valarms:     [],     // [{ trigger }]
    uid:         null,
    categories:  [],
  };

  for (const { name, params, value } of tokens) {
    switch (name) {
      case 'SUMMARY':     result.summary     = unescapeText(value); break;
      case 'DESCRIPTION': result.description = unescapeText(value); break;
      case 'DTSTART':     result.dtstart     = { value, params };   break;
      case 'DTEND':       result.dtend       = { value, params };   break;
      case 'DURATION':    result.duration    = value;               break;
      case 'RRULE':       result.rrule       = value;               break;
      case 'LOCATION':    result.location    = unescapeText(value); break;
      case 'URL':         result.url         = value;               break;
      case 'UID':         result.uid         = value;               break;
      case 'CATEGORIES':
        result.categories.push(...value.split(',').map(c => unescapeText(c.trim())));
        break;
      case 'EXDATE': {
        // EXDATE can have multiple dates separated by commas
        for (const d of value.split(',')) {
          const parsed = parseDTValue(d.trim(), params);
          result.exdates.push(parsed.isoString.slice(0, 10));  // YYYY-MM-DD
        }
        break;
      }
    }
  }

  // Parse VALARM components
  for (const alarmToks of alarms) {
    let trigger = null;
    for (const tok of alarmToks) {
      if (tok.name === 'TRIGGER') trigger = tok.value;
    }
    if (trigger !== null) result.valarms.push({ trigger });
  }

  return result;
}

// ── Parsed VEVENT → Calendorio event ────────────────────────────────────────

function toLocalISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

function toCalendorioEvent(parsed, { createEvent, DEFINED_BY }) {
  if (!parsed.dtstart) return null;

  const dt = parseDTValue(parsed.dtstart.value, parsed.dtstart.params);
  const event = createEvent({
    title: parsed.summary || '',
    description: parsed.description || '',
    all_day: dt.allDay,
    start: dt.isoString,
    location: parsed.location || null,
    web_link: parsed.url || null,
  });

  if (parsed.dtend) {
    const endDt = parseDTValue(parsed.dtend.value, parsed.dtend.params);
    event.end = endDt.isoString;
    event.duration_minutes = Math.round((new Date(event.end) - new Date(event.start)) / 60000);
    event.defined_by = DEFINED_BY.START_END;
  } else if (parsed.duration) {
    event.duration_minutes = parseDuration(parsed.duration);
    event.end = toLocalISO(new Date(new Date(event.start).getTime() + event.duration_minutes * 60000));
  } else {
    event.duration_minutes = dt.allDay ? 1440 : 60;
    event.end = toLocalISO(new Date(new Date(event.start).getTime() + event.duration_minutes * 60000));
  }

  if (parsed.rrule) {
    event.recurrence = parseRRule(parsed.rrule);
    if (parsed.exdates.length) event.recurrence.exceptions = parsed.exdates;
  }
  if (parsed.valarms.length > 0) {
    event.reminders = parsed.valarms.map(a => parseTrigger(a.trigger));
  }

  return event;
}

// ── Main entry points ────────────────────────────────────────────────────────

/**
 * Parse an .ics string into an array of parsed VEVENT objects.
 *
 * @param {string} icsText - raw .ics file content
 * @returns {Array<Object>} parsed events
 */
export function parseICS(icsText) {
  const tokens = tokenize(icsText);
  const rawEvents = extractVEvents(tokens);
  return rawEvents.map(parseVEvent);
}

/**
 * Parse an .ics string directly into Calendorio event objects.
 *
 * @param {string} icsText - raw .ics file content
 * @param {{ createEvent: Function, DEFINED_BY: Object }} eventFactory - event factory and constants
 * @returns {Array<Object>} Calendorio events (skips entries without DTSTART)
 */
export function icsToEvents(icsText, eventFactory) {
  const parsed = parseICS(icsText);
  return parsed.map(p => toCalendorioEvent(p, eventFactory)).filter(Boolean);
}
