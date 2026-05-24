"""
Minimal iCalendar (RFC 5545) parser.

Supports the VEVENT subset: SUMMARY, DESCRIPTION, DTSTART, DTEND, DURATION,
RRULE, EXDATE, LOCATION, URL, VALARM, CATEGORIES, UID.

Pure functions — no side effects, testable in Node and Python.
Mirrors JS frontend/js/extensions/ical_parser.js.
"""

import re
from datetime import datetime, timedelta, timezone

# ── Line unfolding (RFC 5545 §3.1) ──

def _unfold_lines(text):
    """Normalize line endings and join continuation lines."""
    return re.sub(r'\n[ \t]', '', re.sub(r'\r\n', '\n', text).replace('\r', '\n'))


# ── Tokenizer ──

def _parse_line(line):
    """Parse NAME[;PARAM=VALUE]*:VALUE into (name, params, value)."""
    in_quote = False
    colon_idx = -1
    for i, ch in enumerate(line):
        if ch == '"':
            in_quote = not in_quote
        if ch == ':' and not in_quote:
            colon_idx = i
            break
    if colon_idx == -1:
        return None
    head, value = line[:colon_idx], line[colon_idx + 1:]
    parts, current, in_quote = [], '', False
    for ch in head:
        if ch == '"':
            in_quote = not in_quote
        if ch == ';' and not in_quote:
            parts.append(current)
            current = ''
        else:
            current += ch
    parts.append(current)
    name = parts[0].upper()
    params = {}
    for p in parts[1:]:
        eq = p.find('=')
        if eq == -1:
            continue
        pn = p[:eq].upper()
        pv = p[eq + 1:].strip('"')
        params[pn] = pv
    return name, params, value


# ── Date/time parsing ──

def _parse_dt(raw, params=None):
    """Parse iCal date(time) → (iso_string, all_day)."""
    params = params or {}
    is_date = params.get('VALUE') == 'DATE' or len(raw) == 8
    is_utc = raw.endswith('Z')
    clean = raw.rstrip('Z')
    if is_date:
        return f"{clean[:4]}-{clean[4:6]}-{clean[6:8]}T00:00", True
    y, m, d = clean[:4], clean[4:6], clean[6:8]
    hh, mm = clean[9:11], clean[11:13]
    if is_utc:
        ss = clean[13:15] or '00'
        utc = datetime(int(y), int(m), int(d), int(hh), int(mm), int(ss), tzinfo=timezone.utc)
        local = utc.astimezone()
        return local.strftime('%Y-%m-%dT%H:%M'), False
    return f"{y}-{m}-{d}T{hh}:{mm}", False


# ── RRULE parsing ──

RFC_DAY_MAP = {'MO': 0, 'TU': 1, 'WE': 2, 'TH': 3, 'FR': 4, 'SA': 5, 'SU': 6}


def _parse_rrule(rrule_str):
    """Parse RRULE string → Calendorio recurrence dict."""
    parts = {}
    for seg in rrule_str.split(';'):
        eq = seg.find('=')
        if eq == -1:
            continue
        parts[seg[:eq].upper()] = seg[eq + 1:]
    freq_map = {'DAILY': 'daily', 'WEEKLY': 'weekly', 'MONTHLY': 'monthly', 'YEARLY': 'yearly'}
    rec = {
        'type': freq_map.get(parts.get('FREQ', ''), 'daily'),
        'interval': int(parts.get('INTERVAL', 1)),
        'days_of_week': None,
        'end_type': 'never', 'end_count': None, 'end_date': None,
        'exceptions': [],
    }
    if 'BYDAY' in parts:
        rec['days_of_week'] = [RFC_DAY_MAP[d.lstrip('+-0123456789')] for d in parts['BYDAY'].split(',') if d.lstrip('+-0123456789') in RFC_DAY_MAP]
    if 'COUNT' in parts:
        rec['end_type'] = 'count'
        rec['end_count'] = int(parts['COUNT'])
    elif 'UNTIL' in parts:
        rec['end_type'] = 'date'
        u = parts['UNTIL'].rstrip('Z')
        rec['end_date'] = f"{u[:4]}-{u[4:6]}-{u[6:8]}"
    return rec


# ── Duration parsing ──

def _parse_duration(s):
    """Parse iCal DURATION → minutes."""
    if not s:
        return 0
    sign = -1 if s.startswith('-') else 1
    minutes = 0
    for val, mul in [(r'(\d+)W', 10080), (r'(\d+)D', 1440), (r'(\d+)H', 60), (r'(\d+)M(?!O)', 1)]:
        m = re.search(val, s)
        if m:
            minutes += int(m.group(1)) * mul
    return sign * minutes


# ── VALARM trigger parsing ──

def _parse_trigger(s):
    """Parse VALARM TRIGGER → Calendorio reminder dict."""
    if not s:
        return {'type': 'at_time_of_event'}
    mins = abs(_parse_duration(s))
    if mins == 0:
        return {'type': 'at_time_of_event'}
    if mins % 10080 == 0:
        return {'type': 'weeks_before', 'value': mins // 10080}
    if mins % 1440 == 0:
        return {'type': 'days_before', 'value': mins // 1440}
    if mins % 60 == 0:
        return {'type': 'hours_before', 'value': mins // 60}
    return {'type': 'minutes_before', 'value': mins}


# ── Text unescaping ──

def _unescape_text(s):
    """Unescape iCal text values."""
    if not s:
        return ''
    return re.sub(r'\\(.)', lambda m: '\n' if m.group(1) in ('n', 'N') else m.group(1), s)


# ── Main parser ──

def parse_ics(text):
    """Parse .ics text → list of parsed VEVENT dicts."""
    unfolded = _unfold_lines(text)
    tokens = []
    for line in unfolded.split('\n'):
        line = line.strip()
        if not line:
            continue
        parsed = _parse_line(line)
        if parsed:
            tokens.append(parsed)

    events = []
    current = None
    in_alarm = False
    alarm_tokens = None
    for name, params, value in tokens:
        if name == 'BEGIN' and value.upper() == 'VEVENT':
            current = {'tokens': [], 'alarms': []}
            continue
        if name == 'END' and value.upper() == 'VEVENT':
            if current:
                events.append(current)
            current = None
            continue
        if not current:
            continue
        if name == 'BEGIN' and value.upper() == 'VALARM':
            in_alarm = True
            alarm_tokens = []
            continue
        if name == 'END' and value.upper() == 'VALARM':
            if alarm_tokens is not None:
                current['alarms'].append(alarm_tokens)
            in_alarm = False
            alarm_tokens = None
            continue
        if in_alarm:
            if alarm_tokens is not None:
                alarm_tokens.append((name, params, value))
        else:
            current['tokens'].append((name, params, value))

    results = []
    for ev in events:
        r = {'summary': '', 'description': '', 'dtstart': None, 'dtend': None,
             'duration': None, 'rrule': None, 'exdates': [], 'location': None,
             'url': None, 'valarms': [], 'uid': None, 'categories': []}
        for name, params, value in ev['tokens']:
            if name == 'SUMMARY':
                r['summary'] = _unescape_text(value)
            elif name == 'DESCRIPTION':
                r['description'] = _unescape_text(value)
            elif name == 'DTSTART':
                r['dtstart'] = (value, params)
            elif name == 'DTEND':
                r['dtend'] = (value, params)
            elif name == 'DURATION':
                r['duration'] = value
            elif name == 'RRULE':
                r['rrule'] = value
            elif name == 'LOCATION':
                r['location'] = _unescape_text(value)
            elif name == 'URL':
                r['url'] = value
            elif name == 'UID':
                r['uid'] = value
            elif name == 'CATEGORIES':
                r['categories'].extend(c.strip() for c in value.split(','))
            elif name == 'EXDATE':
                for d in value.split(','):
                    iso, _ = _parse_dt(d.strip(), params)
                    r['exdates'].append(iso[:10])
        for alarm in ev['alarms']:
            trigger = None
            for aname, _, avalue in alarm:
                if aname == 'TRIGGER':
                    trigger = avalue
            if trigger is not None:
                r['valarms'].append(trigger)
        results.append(r)
    return results


# ── Parsed VEVENT → Calendorio event ──

def _to_local_iso(dt):
    y, m, d = dt.year, dt.month, dt.day
    hh, mm = dt.hour, dt.minute
    return f"{y:04d}-{m:02d}-{d:02d}T{hh:02d}:{mm:02d}"


def _to_calendorio_event(parsed, create_event, defined_by):
    """Convert a parsed VEVENT dict to a Calendorio event object."""
    if not parsed['dtstart']:
        return None

    iso, all_day = _parse_dt(parsed['dtstart'][0], parsed['dtstart'][1])
    event = create_event({
        'title': parsed['summary'],
        'description': parsed['description'],
        'all_day': all_day,
        'start': iso,
        'location': parsed['location'],
        'web_link': parsed['url'],
    })

    if parsed['dtend']:
        end_iso, _ = _parse_dt(parsed['dtend'][0], parsed['dtend'][1])
        event['end'] = end_iso
        event['duration_minutes'] = int((datetime.fromisoformat(end_iso) - datetime.fromisoformat(iso)).total_seconds() / 60)
        event['defined_by'] = list(defined_by['START_END'])
    elif parsed['duration']:
        event['duration_minutes'] = _parse_duration(parsed['duration'])
        event['end'] = _to_local_iso(datetime.fromisoformat(iso) + timedelta(minutes=event['duration_minutes']))
    else:
        event['duration_minutes'] = 1440 if all_day else 60
        event['end'] = _to_local_iso(datetime.fromisoformat(iso) + timedelta(minutes=event['duration_minutes']))

    if parsed['rrule']:
        event['recurrence'] = _parse_rrule(parsed['rrule'])
        if parsed['exdates']:
            event['recurrence']['exceptions'] = parsed['exdates']
    if parsed['valarms']:
        event['reminders'] = [_parse_trigger(t) for t in parsed['valarms']]

    return event


def ics_to_events(ics_text, create_event, defined_by):
    """Parse .ics text directly into Calendorio event objects."""
    parsed = parse_ics(ics_text)
    return [ev for p in parsed if (ev := _to_calendorio_event(p, create_event, defined_by))]
