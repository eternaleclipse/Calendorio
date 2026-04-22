/**
 * iCalendar (RFC 5545) generator.
 *
 * Converts Calendorio events to .ics text. Reverse of ical_parser.js.
 * Pure functions — no DOM, no side effects, testable in Node.
 */

// ── Text escaping (RFC 5545 §3.3.11) ────────────────────────────────────────

function escapeText(str) {
  if (!str) return '';
  return str
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

// ── Line folding (RFC 5545 §3.1) ────────────────────────────────────────────

/** Fold lines longer than 75 octets. Uses CRLF + space continuation. */
function foldLine(line) {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) {
    parts.push(' ' + line.slice(i, i + 74));
  }
  return parts.join('\r\n');
}

// ── Date/time formatting ─────────────────────────────────────────────────────

/**
 * Convert a Calendorio ISO datetime (YYYY-MM-DDTHH:MM) to iCal format.
 * All-day: YYYYMMDD with VALUE=DATE parameter.
 * Timed: YYYYMMDDTHHMMSS (local time, no Z — Calendorio stores local times).
 */
function toICalDateTime(isoStr, allDay) {
  if (!isoStr) return null;
  const clean = isoStr.replace(/[-:]/g, '');  // YYYY-MM-DDTHH:MM → YYYYMMDDTHHMM
  if (allDay) return clean.slice(0, 8);       // YYYYMMDD
  return clean.slice(0, 13) + '00';           // YYYYMMDDTHHMMSS
}

/**
 * Convert minutes to an iCal DURATION value.
 * Examples: 90 → PT1H30M, 1440 → P1D, 10080 → P1W
 */
function toICalDuration(minutes) {
  if (minutes <= 0) return 'PT0M';
  if (minutes % 10080 === 0) return `P${minutes / 10080}W`;
  if (minutes % 1440 === 0)  return `P${minutes / 1440}D`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `PT${h}H${m}M`;
  if (h > 0) return `PT${h}H`;
  return `PT${m}M`;
}

// ── RRULE generation ─────────────────────────────────────────────────────────

/** Calendorio days_of_week (0=Mon, 6=Sun) → RFC day abbreviations. */
const DAY_ABBREV = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function toRRule(recurrence) {
  if (!recurrence || !recurrence.type) return null;

  const freqMap = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' };
  const parts = [`FREQ=${freqMap[recurrence.type] || 'DAILY'}`];

  if (recurrence.interval && recurrence.interval > 1) {
    parts.push(`INTERVAL=${recurrence.interval}`);
  }

  if (recurrence.days_of_week?.length) {
    parts.push(`BYDAY=${recurrence.days_of_week.map(d => DAY_ABBREV[d]).join(',')}`);
  }

  if (recurrence.end_type === 'count' && recurrence.end_count) {
    parts.push(`COUNT=${recurrence.end_count}`);
  } else if (recurrence.end_type === 'date' && recurrence.end_date) {
    parts.push(`UNTIL=${recurrence.end_date.replace(/-/g, '')}`);
  }

  return parts.join(';');
}

// ── VALARM generation ────────────────────────────────────────────────────────

/** Convert a Calendorio reminder to minutes-before. */
function reminderToMinutes(reminder) {
  if (!reminder || reminder.type === 'at_time_of_event') return 0;
  const mul = { minutes_before: 1, hours_before: 60, days_before: 1440, weeks_before: 10080 };
  return (reminder.value ?? 0) * (mul[reminder.type] || 1);
}

function toVAlarm(reminder) {
  const minutes = reminderToMinutes(reminder);
  const trigger = minutes === 0 ? 'PT0M' : `-${toICalDuration(minutes)}`;
  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Reminder',
    `TRIGGER:${trigger}`,
    'END:VALARM',
  ];
}

// ── VEVENT generation ────────────────────────────────────────────────────────

function eventToVEvent(event) {
  const lines = ['BEGIN:VEVENT'];

  // UID — use event.id
  lines.push(`UID:${event.id || crypto.randomUUID?.() || Date.now()}`);

  // DTSTAMP
  const stamp = (event.updated_at || new Date().toISOString()).replace(/[-:]/g, '').replace(/\.\d+/, '');
  lines.push(`DTSTAMP:${stamp.slice(0, 15)}Z`);

  // DTSTART
  if (event.start) {
    const dtVal = toICalDateTime(event.start, event.all_day);
    lines.push(event.all_day ? `DTSTART;VALUE=DATE:${dtVal}` : `DTSTART:${dtVal}`);
  }

  // DTEND or DURATION based on defined_by
  const definedBy = event.defined_by;
  const isStartEnd = Array.isArray(definedBy) && definedBy[0] === 'start' && definedBy[1] === 'end';

  if (isStartEnd && event.end) {
    const dtVal = toICalDateTime(event.end, event.all_day);
    lines.push(event.all_day ? `DTEND;VALUE=DATE:${dtVal}` : `DTEND:${dtVal}`);
  } else if (event.duration_minutes) {
    lines.push(`DURATION:${toICalDuration(event.duration_minutes)}`);
  } else if (event.end) {
    // Fallback: emit DTEND if we have it
    const dtVal = toICalDateTime(event.end, event.all_day);
    lines.push(event.all_day ? `DTEND;VALUE=DATE:${dtVal}` : `DTEND:${dtVal}`);
  }

  // SUMMARY
  if (event.title) lines.push(foldLine(`SUMMARY:${escapeText(event.title)}`));

  // DESCRIPTION
  if (event.description) lines.push(foldLine(`DESCRIPTION:${escapeText(event.description)}`));

  // LOCATION
  if (event.location) lines.push(foldLine(`LOCATION:${escapeText(event.location)}`));

  // URL
  if (event.web_link) lines.push(`URL:${event.web_link}`);

  // RRULE
  if (event.recurrence) {
    const rrule = toRRule(event.recurrence);
    if (rrule) lines.push(`RRULE:${rrule}`);

    // EXDATE entries
    if (event.recurrence.exceptions?.length) {
      for (const exDate of event.recurrence.exceptions) {
        const exVal = exDate.replace(/-/g, '');
        lines.push(event.all_day ? `EXDATE;VALUE=DATE:${exVal}` : `EXDATE:${exVal}T000000`);
      }
    }
  }

  // VALARM
  if (event.reminders?.length) {
    for (const reminder of event.reminders) {
      lines.push(...toVAlarm(reminder));
    }
  }

  lines.push('END:VEVENT');
  return lines;
}

// ── Main entry point ─────────────────────────────────────────────────────────

/**
 * Convert an array of Calendorio events to an .ics string.
 * Filters out recurrence instances — only base events are exported.
 *
 * @param {Array<Object>} events - Calendorio event objects
 * @returns {string} .ics file content
 */
export function generateICS(events) {
  // Filter out expanded recurrence instances
  const baseEvents = events.filter(e => !e._isRecurrenceInstance);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Calendorio//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const event of baseEvents) {
    lines.push(...eventToVEvent(event));
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
