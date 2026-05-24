"""
iCalendar (RFC 5545) generator.

Converts Calendorio events to .ics text. Reverse of ical_parser.py.
Pure functions — no side effects.
Mirrors JS frontend/js/extensions/ical_generator.js.
"""

import uuid
from datetime import datetime


# ── Text escaping (RFC 5545 §3.3.11) ──

def _escape_text(s):
    if not s:
        return ''
    return s.replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')


# ── Date/time formatting ──

def _to_ical_dt(iso_str, all_day):
    """Convert Calendorio ISO datetime to iCal format."""
    clean = iso_str.replace('-', '').replace(':', '')
    if all_day:
        return clean[:8]
    return clean[:13] + '00'


def _to_ical_duration(minutes):
    """Convert minutes to iCal DURATION."""
    if minutes <= 0:
        return 'PT0M'
    if minutes % 10080 == 0:
        return f'P{minutes // 10080}W'
    if minutes % 1440 == 0:
        return f'P{minutes // 1440}D'
    h, m = divmod(minutes, 60)
    if h and m:
        return f'PT{h}H{m}M'
    if h:
        return f'PT{h}H'
    return f'PT{m}M'


# ── RRULE generation ──

DAY_ABBREV = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']


# ── Main generator ──

def generate_ics(events):
    """Generate .ics text from a list of Calendorio event dicts."""
    lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calendorio//EN', 'CALSCALE:GREGORIAN']
    for ev in events:
        lines.append('BEGIN:VEVENT')
        lines.append(f"UID:{ev.get('id', str(uuid.uuid4()))}")
        stamp = (ev.get('updated_at') or datetime.utcnow().isoformat() + 'Z').replace('-', '').replace(':', '').split('.')[0]
        lines.append(f'DTSTAMP:{stamp[:15]}Z')
        if ev.get('start'):
            dt_val = _to_ical_dt(ev['start'], ev.get('all_day'))
            lines.append(f"DTSTART;VALUE=DATE:{dt_val}" if ev.get('all_day') else f"DTSTART:{dt_val}")
        db = ev.get('defined_by', [])
        is_start_end = (isinstance(db, (list, tuple)) and len(db) == 2
                        and db[0] == 'start' and db[1] == 'end')
        if is_start_end and ev.get('end'):
            dt_val = _to_ical_dt(ev['end'], ev.get('all_day'))
            lines.append(f"DTEND;VALUE=DATE:{dt_val}" if ev.get('all_day') else f"DTEND:{dt_val}")
        elif ev.get('duration_minutes'):
            lines.append(f"DURATION:{_to_ical_duration(ev['duration_minutes'])}")
        elif ev.get('end'):
            dt_val = _to_ical_dt(ev['end'], ev.get('all_day'))
            lines.append(f"DTEND;VALUE=DATE:{dt_val}" if ev.get('all_day') else f"DTEND:{dt_val}")
        if ev.get('title'):
            lines.append(f"SUMMARY:{_escape_text(ev['title'])}")
        if ev.get('description'):
            lines.append(f"DESCRIPTION:{_escape_text(ev['description'])}")
        if ev.get('location'):
            lines.append(f"LOCATION:{_escape_text(ev['location'])}")
        if ev.get('web_link'):
            lines.append(f"URL:{ev['web_link']}")
        rec = ev.get('recurrence')
        if rec and rec.get('type'):
            freq_map = {'daily': 'DAILY', 'weekly': 'WEEKLY', 'monthly': 'MONTHLY', 'yearly': 'YEARLY'}
            parts = [f"FREQ={freq_map.get(rec['type'], 'DAILY')}"]
            if rec.get('interval', 1) > 1:
                parts.append(f"INTERVAL={rec['interval']}")
            if rec.get('days_of_week'):
                parts.append(f"BYDAY={','.join(DAY_ABBREV[d] for d in rec['days_of_week'])}")
            if rec.get('end_type') == 'count' and rec.get('end_count'):
                parts.append(f"COUNT={rec['end_count']}")
            elif rec.get('end_type') == 'date' and rec.get('end_date'):
                parts.append(f"UNTIL={rec['end_date'].replace('-', '')}")
            lines.append(f"RRULE:{';'.join(parts)}")
            for ex in rec.get('exceptions') or []:
                ex_val = ex.replace('-', '')
                lines.append(f"EXDATE;VALUE=DATE:{ex_val}" if ev.get('all_day') else f"EXDATE:{ex_val}T000000")
        for reminder in ev.get('reminders') or []:
            rtype = reminder.get('type', 'at_time_of_event')
            mul = {'minutes_before': 1, 'hours_before': 60, 'days_before': 1440, 'weeks_before': 10080}
            mins = (reminder.get('value', 0) or 0) * mul.get(rtype, 0)
            trigger = 'PT0M' if mins == 0 else f"-{_to_ical_duration(mins)}"
            lines.extend(['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', f'TRIGGER:{trigger}', 'END:VALARM'])
        lines.append('END:VEVENT')
    lines.append('END:VCALENDAR')
    return '\r\n'.join(lines) + '\r\n'
