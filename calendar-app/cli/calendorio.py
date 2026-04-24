#!/usr/bin/env python3
"""
Calendorio CLI -- command-line interface for the Calendorio calendar app.

Reads and writes the same JSON files as the Electron GUI. No server needed.
Uses advisory file locking to coordinate with the GUI.

Config search (first existing wins):
  1. ~/.calendorio.config.json
  2. $XDG_CONFIG_HOME/calendorio/config.json  (if XDG_CONFIG_HOME is set)
  3. ~/.config/calendorio/config.json
Override with: --config PATH

Data directory priority:
  1. --data-dir PATH
  2. CALENDAR_DATA_DIR env var
  3. config.data_dir
  4. ~/.calendorio/data/

Usage:
    calendorio [--config PATH] [--data-dir PATH] <command> [options]
    calendorio list [--from DATE] [--to DATE] [--calendar NAME]
    calendorio add TITLE --start DATETIME [--end DATETIME | --duration MINUTES] [--calendar NAME]
    calendorio edit ID [--title TITLE] [--start DATETIME] [--end DATETIME] [...]
    calendorio delete ID
    calendorio restore ID
    calendorio calendars [list | add NAME | edit ID | delete ID]
    calendorio settings [show | set KEY VALUE]
    calendorio trash [list | empty | restore ID]
    calendorio config [show | set KEY VALUE]
    calendorio import FILE.ics [--calendar NAME]
    calendorio export FILE.ics [--from DATE] [--to DATE] [--calendar NAME]
"""

import argparse
import json
import os
import re
import sys
import uuid
import fcntl
from datetime import datetime, timedelta
from pathlib import Path

# ── Config resolution ──
# Mirrors the JS config search in utils/consts.js: getConfigCandidates().

DEFAULT_CONFIG_PATH = Path.home() / ".config" / "calendorio" / "config.json"
DEFAULT_DATA_DIR = Path.home() / ".calendorio" / "data"


def get_config_candidates():
    """Config file candidates, tried in order (mirrors JS getConfigCandidates)."""
    home = Path.home()
    candidates = [home / ".calendorio.config.json"]
    xdg = os.environ.get("XDG_CONFIG_HOME")
    if xdg:
        candidates.append(Path(xdg) / "calendorio" / "config.json")
    candidates.append(home / ".config" / "calendorio" / "config.json")
    return candidates


def find_config_path():
    """Find the first existing config file, or None."""
    for candidate in get_config_candidates():
        if candidate.exists():
            return candidate
    return None


def load_config(config_path=None):
    """Load config from the given path, or search candidates."""
    path = Path(config_path) if config_path else find_config_path()
    if path and path.exists():
        try:
            return json.loads(path.read_text())
        except (json.JSONDecodeError, OSError) as e:
            print(f"Warning: failed to read config: {e}", file=sys.stderr)
    return {}


def get_data_dir(data_dir_override=None, config_path_override=None):
    """Resolve data directory: --data-dir arg > env var > config > default."""
    if data_dir_override:
        return Path(data_dir_override).expanduser()
    env = os.environ.get("CALENDAR_DATA_DIR")
    if env:
        return Path(env)
    config = load_config(config_path_override)
    if "data_dir" in config:
        return Path(config["data_dir"]).expanduser()
    return DEFAULT_DATA_DIR


# ── JSON file helpers ──

def read_json(path):
    """Read a JSON file, returning parsed data."""
    with open(path, "r") as f:
        return json.load(f)


def write_json_atomic(path, data):
    """Atomic write with advisory file locking."""
    path = Path(path)
    tmp = path.with_suffix(".tmp")
    lock_path = Path(str(path) + ".lock")

    lock_fd = None
    try:
        lock_fd = open(lock_path, "w")
        fcntl.flock(lock_fd, fcntl.LOCK_EX)
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False))
        tmp.rename(path)
    finally:
        if lock_fd:
            fcntl.flock(lock_fd, fcntl.LOCK_UN)
            lock_fd.close()
            try:
                lock_path.unlink()
            except OSError:
                pass


def now_iso():
    return datetime.utcnow().isoformat() + "Z"


def generate_id():
    return str(uuid.uuid4())


# ── Event schema ──
# Mirrors JS DEFAULT_EVENT in frontend/js/shared/consts.js.
# Validated by test/unit/event-schema.test.js — keep keys in sync.

DEFAULT_EVENT = {
    'title':             '',
    'calendar_id':       'local-default',
    'start':             None,
    'end':               None,
    'duration_minutes':  None,
    'defined_by':        ['start', 'duration'],
    'start_tz':          None,
    'end_tz':            None,
    'all_day':           False,
    'color':             None,
    'description':       '',
    'location':          None,
    'web_link':          None,
    'reminders':         None,
    'recurrence':        None,
    'group_event_id':    None,
    'is_break':          False,
    'multi_day_display': 'inline',
    'extra_data':        {},
}


def create_event(overrides=None):
    """Create a fully-formed event from defaults + overrides (mirrors JS createEvent)."""
    now = now_iso()
    event = {
        **DEFAULT_EVENT,
        'id': generate_id(),
        'created_at': now,
        'updated_at': now,
        'extra_data': {},
    }
    if overrides:
        extra = {**event['extra_data'], **(overrides.pop('extra_data', None) or {})}
        event.update(overrides)
        event['extra_data'] = extra
    return event


# ── Data access ──

class CalendarData:
    """Access layer for Calendorio JSON files."""

    def __init__(self, data_dir=None):
        self.data_dir = Path(data_dir or get_data_dir())
        self._ensure_dirs()

    def _ensure_dirs(self):
        self.data_dir.mkdir(parents=True, exist_ok=True)
        (self.data_dir / "deleted").mkdir(exist_ok=True)

    def _path(self, name):
        return self.data_dir / name

    # -- Events --

    def load_events(self):
        return read_json(self._path("events.json")).get("events", [])

    def save_events(self, events):
        write_json_atomic(self._path("events.json"), {"events": events, "version": 1})

    def load_deleted_events(self):
        return read_json(self._path("deleted/events.json")).get("events", [])

    def save_deleted_events(self, events):
        write_json_atomic(self._path("deleted/events.json"), {"events": events, "version": 1})

    # -- Calendars --

    def load_calendars(self):
        return read_json(self._path("calendars.json")).get("calendars", [])

    def save_calendars(self, calendars):
        write_json_atomic(self._path("calendars.json"), {"calendars": calendars, "version": 1})

    def load_deleted_calendars(self):
        return read_json(self._path("deleted/calendars.json")).get("calendars", [])

    def save_deleted_calendars(self, calendars):
        write_json_atomic(self._path("deleted/calendars.json"), {"calendars": calendars, "version": 1})

    # -- Settings --

    def load_settings(self):
        data = read_json(self._path("settings.json"))
        data.pop("version", None)
        return data

    def save_settings(self, settings):
        write_json_atomic(self._path("settings.json"), {**settings, "version": 1})

    # -- Helpers --

    def find_calendar_by_name(self, name):
        """Find a calendar by name (case-insensitive)."""
        for c in self.load_calendars():
            if c["name"].lower() == name.lower():
                return c
        return None


# ── Formatters ──

def format_event_short(event, calendars=None):
    """One-line event summary."""
    title = event.get("title") or "(no title)"
    start = event.get("start", "?")[:16].replace("T", " ")
    end = event.get("end", "?")[:16].replace("T", " ")
    calendar_name = ""
    if calendars and event.get("calendar_id"):
        cal = next((c for c in calendars if c["id"] == event["calendar_id"]), None)
        if cal:
            calendar_name = f" [{cal['name']}]"
    all_day = " (all-day)" if event.get("all_day") else ""
    return f"{event['id'][:8]}  {start} - {end}{all_day}  {title}{calendar_name}"


def parse_datetime(s):
    """Parse a datetime string in various formats."""
    for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d %H:%M", "%Y-%m-%d"]:
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    raise argparse.ArgumentTypeError(f"Cannot parse datetime: {s}")


def to_local_iso(dt):
    """Format datetime as local ISO string (no Z suffix)."""
    return dt.strftime("%Y-%m-%dT%H:%M:%S")


# ── Commands ──

def cmd_list(args, data):
    """List events, optionally filtered by date range and calendar."""
    events = data.load_events()
    calendars = data.load_calendars()

    # Filter by date range
    if args.from_date:
        start = parse_datetime(args.from_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) >= start]
    if args.to_date:
        end = parse_datetime(args.to_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) <= end]

    # Filter by calendar
    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        events = [e for e in events if e.get("calendar_id") == cal["id"]]

    # Sort by start time
    events.sort(key=lambda e: e.get("start") or "")

    if not events:
        print("No events found.")
        return 0

    for event in events:
        print(format_event_short(event, calendars))
    return 0


def cmd_add(args, data):
    """Add a new event."""
    start = parse_datetime(args.start)
    end = None
    duration = None
    defined_by = ["start", "duration"]

    if args.end:
        end = parse_datetime(args.end)
        duration = int((end - start).total_seconds() / 60)
        defined_by = ["start", "end"]
    elif args.duration:
        duration = args.duration
        end = start + timedelta(minutes=duration)
        defined_by = ["start", "duration"]
    else:
        # Default: 1 hour
        duration = 60
        end = start + timedelta(minutes=60)

    calendar_id = None
    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        calendar_id = cal["id"]

    overrides = {
        'title': args.title,
        'start': to_local_iso(start),
        'end': to_local_iso(end),
        'duration_minutes': duration,
        'defined_by': defined_by,
        'all_day': args.all_day or False,
        'description': args.description or '',
    }
    if calendar_id:
        overrides['calendar_id'] = calendar_id
    event = create_event(overrides)

    events = data.load_events()
    events.append(event)
    data.save_events(events)
    print(f"Created event: {event['id'][:8]}  {args.title}")
    return 0


def cmd_edit(args, data):
    """Edit an existing event by ID (prefix match)."""
    events = data.load_events()
    matches = [e for e in events if e["id"].startswith(args.id)]

    if len(matches) == 0:
        print(f"No event found matching: {args.id}", file=sys.stderr)
        return 1
    if len(matches) > 1:
        print(f"Ambiguous ID prefix, matches {len(matches)} events. Use more characters.", file=sys.stderr)
        return 1

    event = matches[0]
    changed = False

    if args.title is not None:
        event["title"] = args.title
        changed = True
    if args.start is not None:
        event["start"] = to_local_iso(parse_datetime(args.start))
        changed = True
    if args.end is not None:
        event["end"] = to_local_iso(parse_datetime(args.end))
        changed = True
    if args.duration is not None:
        event["duration_minutes"] = args.duration
        changed = True
    if args.calendar is not None:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        event["calendar_id"] = cal["id"]
        changed = True
    if args.description is not None:
        event["description"] = args.description
        changed = True

    if changed:
        event["updated_at"] = now_iso()
        data.save_events(events)
        print(f"Updated event: {event['id'][:8]}  {event['title']}")
    else:
        print("No changes specified.")
    return 0


def cmd_delete(args, data):
    """Soft-delete an event (move to trash)."""
    events = data.load_events()
    matches = [e for e in events if e["id"].startswith(args.id)]

    if len(matches) == 0:
        print(f"No event found matching: {args.id}", file=sys.stderr)
        return 1
    if len(matches) > 1:
        print(f"Ambiguous ID prefix. Use more characters.", file=sys.stderr)
        return 1

    event = matches[0]
    events.remove(event)
    event["deleted_at"] = now_iso()

    deleted = data.load_deleted_events()
    deleted.append(event)

    data.save_events(events)
    data.save_deleted_events(deleted)
    print(f"Deleted (trashed): {event['id'][:8]}  {event.get('title', '')}")
    return 0


def cmd_restore(args, data):
    """Restore an event from trash."""
    deleted = data.load_deleted_events()
    matches = [e for e in deleted if e["id"].startswith(args.id)]

    if len(matches) == 0:
        print(f"No deleted event found matching: {args.id}", file=sys.stderr)
        return 1
    if len(matches) > 1:
        print(f"Ambiguous ID prefix. Use more characters.", file=sys.stderr)
        return 1

    event = matches[0]
    deleted.remove(event)
    event.pop("deleted_at", None)
    event["updated_at"] = now_iso()

    events = data.load_events()
    events.append(event)

    data.save_events(events)
    data.save_deleted_events(deleted)
    print(f"Restored: {event['id'][:8]}  {event.get('title', '')}")
    return 0


def cmd_calendars(args, data):
    """List, add, edit, or delete calendars."""
    sub = args.calendars_action or "list"

    if sub == "list":
        calendars = data.load_calendars()
        if not calendars:
            print("No calendars.")
            return 0
        for c in sorted(calendars, key=lambda x: x.get("sort_order", 0)):
            vis = "visible" if c.get("visible", True) else "hidden"
            print(f"  {c['id'][:8]}  {c.get('path') or c['name']}  ({vis})  {c.get('default_color', '')}")
        return 0

    elif sub == "add":
        name = args.name
        if not name:
            print("Calendar name required.", file=sys.stderr)
            return 1
        calendars = data.load_calendars()
        new_calendar = {
            "id": generate_id(),
            "name": name,
            "parent_id": None,
            "path": name,
            "default_color": args.color or "#4a9eff",
            "default_reminders": None,
            "sort_order": len(calendars),
            "visible": True,
        }
        calendars.append(new_calendar)
        data.save_calendars(calendars)
        print(f"Created calendar: {new_calendar['id'][:8]}  {name}")
        return 0

    elif sub == "delete":
        calendars = data.load_calendars()
        matches = [c for c in calendars if c["id"].startswith(args.id)]
        if len(matches) != 1:
            print("Calendar not found or ambiguous ID.", file=sys.stderr)
            return 1
        cal = matches[0]
        calendars.remove(cal)
        cal["deleted_at"] = now_iso()
        deleted = data.load_deleted_calendars()
        deleted.append(cal)
        data.save_calendars(calendars)
        data.save_deleted_calendars(deleted)
        print(f"Deleted calendar: {cal['id'][:8]}  {cal['name']}")
        return 0

    return 0


def cmd_settings(args, data):
    """Show or modify settings."""
    settings = data.load_settings()

    if args.settings_action == "set":
        key, value = args.key, args.value
        # Auto-convert types
        if value.isdigit():
            value = int(value)
        elif value.lower() in ("true", "false"):
            value = value.lower() == "true"
        settings[key] = value
        data.save_settings(settings)
        print(f"Set {key} = {value}")
        return 0

    # Default: show
    for k, v in sorted(settings.items()):
        print(f"  {k}: {json.dumps(v)}")
    return 0


def cmd_trash(args, data):
    """List, empty, or restore trashed items."""
    sub = args.trash_action or "list"

    if sub == "list":
        events = data.load_deleted_events()
        calendars = data.load_deleted_calendars()
        if not events and not calendars:
            print("Trash is empty.")
            return 0
        if events:
            print(f"Events ({len(events)}):")
            for e in events:
                print(f"  {e['id'][:8]}  {e.get('title', '')}  (deleted {e.get('deleted_at', '?')[:16]})")
        if calendars:
            print(f"Calendars ({len(calendars)}):")
            for c in calendars:
                print(f"  {c['id'][:8]}  {c.get('name', '')}  (deleted {c.get('deleted_at', '?')[:16]})")
        return 0

    elif sub == "empty":
        data.save_deleted_events([])
        data.save_deleted_calendars([])
        print("Trash emptied.")
        return 0

    elif sub == "restore":
        return cmd_restore(args, data)

    return 0


def cmd_config(args, data):
    """Show or modify the config file."""
    config_path = find_config_path()
    config = load_config()

    if args.config_action == "set":
        key, value = args.key, args.value
        config[key] = value
        write_path = config_path or DEFAULT_CONFIG_PATH
        write_path.parent.mkdir(parents=True, exist_ok=True)
        write_path.write_text(json.dumps(config, indent=2))
        print(f"Set {key} = {value}")
        return 0

    # Default: show
    print(f"Config file: {config_path or '(none — using defaults)'}")
    print(f"Data directory: {data.data_dir}")
    for k, v in sorted(config.items()):
        print(f"  {k}: {json.dumps(v)}")
    return 0


# ── iCal parsing (minimal RFC 5545 VEVENT subset) ──

def _ical_unfold(text):
    """Join continuation lines (RFC 5545 line unfolding)."""
    return re.sub(r'\r\n', '\n', text).replace('\r', '\n')


def _ical_unfold_lines(text):
    text = _ical_unfold(text)
    return re.sub(r'\n[ \t]', '', text)


def _ical_parse_line(line):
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


def _ical_parse_dt(raw, params=None):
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
        from datetime import timezone
        ss = clean[13:15] or '00'
        utc = datetime(int(y), int(m), int(d), int(hh), int(mm), int(ss), tzinfo=timezone.utc)
        local = utc.astimezone()  # convert to system local timezone
        return local.strftime('%Y-%m-%dT%H:%M'), False
    return f"{y}-{m}-{d}T{hh}:{mm}", False


RFC_DAY_MAP = {'MO': 0, 'TU': 1, 'WE': 2, 'TH': 3, 'FR': 4, 'SA': 5, 'SU': 6}


def _ical_parse_rrule(rrule_str):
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


def _ical_parse_duration(s):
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


def _ical_parse_trigger(s):
    """Parse VALARM TRIGGER → Calendorio reminder dict."""
    if not s:
        return {'type': 'at_time_of_event'}
    mins = abs(_ical_parse_duration(s))
    if mins == 0:
        return {'type': 'at_time_of_event'}
    if mins % 10080 == 0:
        return {'type': 'weeks_before', 'value': mins // 10080}
    if mins % 1440 == 0:
        return {'type': 'days_before', 'value': mins // 1440}
    if mins % 60 == 0:
        return {'type': 'hours_before', 'value': mins // 60}
    return {'type': 'minutes_before', 'value': mins}


def parse_ics(text):
    """Parse .ics text → list of parsed VEVENT dicts."""
    unfolded = _ical_unfold_lines(text)
    tokens = []
    for line in unfolded.split('\n'):
        line = line.strip()
        if not line:
            continue
        parsed = _ical_parse_line(line)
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
            unescape = lambda s: re.sub(r'\\(.)', lambda m: '\n' if m.group(1) in ('n', 'N') else m.group(1), s)
            if name == 'SUMMARY':
                r['summary'] = unescape(value)
            elif name == 'DESCRIPTION':
                r['description'] = unescape(value)
            elif name == 'DTSTART':
                r['dtstart'] = (value, params)
            elif name == 'DTEND':
                r['dtend'] = (value, params)
            elif name == 'DURATION':
                r['duration'] = value
            elif name == 'RRULE':
                r['rrule'] = value
            elif name == 'LOCATION':
                r['location'] = unescape(value)
            elif name == 'URL':
                r['url'] = value
            elif name == 'UID':
                r['uid'] = value
            elif name == 'CATEGORIES':
                r['categories'].extend(c.strip() for c in value.split(','))
            elif name == 'EXDATE':
                for d in value.split(','):
                    iso, _ = _ical_parse_dt(d.strip(), params)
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


def _ical_escape(s):
    """Escape text for iCal values."""
    if not s:
        return ''
    return s.replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')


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


DAY_ABBREV = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']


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
        if isinstance(db, list) and len(db) == 2 and db[0] == 'start' and db[1] == 'end' and ev.get('end'):
            dt_val = _to_ical_dt(ev['end'], ev.get('all_day'))
            lines.append(f"DTEND;VALUE=DATE:{dt_val}" if ev.get('all_day') else f"DTEND:{dt_val}")
        elif ev.get('duration_minutes'):
            lines.append(f"DURATION:{_to_ical_duration(ev['duration_minutes'])}")
        elif ev.get('end'):
            dt_val = _to_ical_dt(ev['end'], ev.get('all_day'))
            lines.append(f"DTEND;VALUE=DATE:{dt_val}" if ev.get('all_day') else f"DTEND:{dt_val}")
        if ev.get('title'):
            lines.append(f"SUMMARY:{_ical_escape(ev['title'])}")
        if ev.get('description'):
            lines.append(f"DESCRIPTION:{_ical_escape(ev['description'])}")
        if ev.get('location'):
            lines.append(f"LOCATION:{_ical_escape(ev['location'])}")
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


def cmd_import(args, data):
    """Import events from an .ics file."""
    ics_path = Path(args.file)
    if not ics_path.exists():
        print(f"File not found: {ics_path}", file=sys.stderr)
        return 1
    ics_text = ics_path.read_text(encoding='utf-8')
    parsed = parse_ics(ics_text)
    if not parsed:
        print("No events found in file.")
        return 0

    calendar_id = 'local-default'
    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        calendar_id = cal['id']

    events = data.load_events()
    count = 0
    for p in parsed:
        if not p['dtstart']:
            continue
        iso, all_day = _ical_parse_dt(p['dtstart'][0], p['dtstart'][1])
        ev = create_event({
            'title': p['summary'],
            'description': p['description'],
            'calendar_id': calendar_id,
            'all_day': all_day,
            'start': iso,
            'location': p['location'],
            'web_link': p['url'],
        })
        if p['dtend']:
            end_iso, _ = _ical_parse_dt(p['dtend'][0], p['dtend'][1])
            ev['end'] = end_iso
            ev['duration_minutes'] = int((datetime.fromisoformat(end_iso) - datetime.fromisoformat(iso)).total_seconds() / 60)
            ev['defined_by'] = ['start', 'end']
        elif p['duration']:
            ev['duration_minutes'] = _ical_parse_duration(p['duration'])
            ev['end'] = to_local_iso(datetime.fromisoformat(iso) + timedelta(minutes=ev['duration_minutes']))
        else:
            ev['duration_minutes'] = 1440 if all_day else 60
            ev['end'] = to_local_iso(datetime.fromisoformat(iso) + timedelta(minutes=ev['duration_minutes']))
        if p['rrule']:
            ev['recurrence'] = _ical_parse_rrule(p['rrule'])
            if p['exdates']:
                ev['recurrence']['exceptions'] = p['exdates']
        if p['valarms']:
            ev['reminders'] = [_ical_parse_trigger(t) for t in p['valarms']]
        events.append(ev)
        count += 1

    data.save_events(events)
    print(f"Imported {count} event(s) from {args.file}")
    return 0


def cmd_export(args, data):
    """Export events to an .ics file."""
    events = data.load_events()
    calendars = data.load_calendars()

    if args.from_date:
        start = parse_datetime(args.from_date)
        events = [e for e in events if e.get('start') and datetime.fromisoformat(e['start']) >= start]
    if args.to_date:
        end = parse_datetime(args.to_date)
        events = [e for e in events if e.get('start') and datetime.fromisoformat(e['start']) <= end]
    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        events = [e for e in events if e.get('calendar_id') == cal['id']]

    ics_text = generate_ics(events)
    Path(args.file).write_text(ics_text, encoding='utf-8')
    print(f"Exported {len(events)} event(s) to {args.file}")
    return 0


# ── Argument parser ──

def build_parser():
    parser = argparse.ArgumentParser(
        prog="calendorio",
        description="Calendorio -- personal calendar CLI",
    )
    parser.add_argument("--config", dest="config_path", metavar="PATH",
                        help="Path to config file (overrides candidate search)")
    parser.add_argument("--data-dir", dest="data_dir", metavar="PATH",
                        help="Path to data directory (highest priority override)")
    sub = parser.add_subparsers(dest="command", help="Available commands")

    # list
    p_list = sub.add_parser("list", aliases=["ls"], help="List events")
    p_list.add_argument("--from", dest="from_date", help="Start date (YYYY-MM-DD or YYYY-MM-DDTHH:MM)")
    p_list.add_argument("--to", dest="to_date", help="End date")
    p_list.add_argument("--calendar", "-c", help="Filter by calendar name")

    # add
    p_add = sub.add_parser("add", help="Add a new event")
    p_add.add_argument("title", help="Event title")
    p_add.add_argument("--start", "-s", required=True, help="Start datetime")
    p_add.add_argument("--end", "-e", help="End datetime")
    p_add.add_argument("--duration", "-d", type=int, help="Duration in minutes")
    p_add.add_argument("--calendar", "-c", help="Calendar name")
    p_add.add_argument("--all-day", action="store_true", help="Mark as all-day event")
    p_add.add_argument("--description", help="Event description")

    # edit
    p_edit = sub.add_parser("edit", help="Edit an event (by ID prefix)")
    p_edit.add_argument("id", help="Event ID (prefix match)")
    p_edit.add_argument("--title", "-t", help="New title")
    p_edit.add_argument("--start", "-s", help="New start datetime")
    p_edit.add_argument("--end", "-e", help="New end datetime")
    p_edit.add_argument("--duration", "-d", type=int, help="New duration in minutes")
    p_edit.add_argument("--calendar", "-c", help="New calendar name")
    p_edit.add_argument("--description", help="New description")

    # delete
    p_del = sub.add_parser("delete", aliases=["rm"], help="Delete an event (soft-delete to trash)")
    p_del.add_argument("id", help="Event ID (prefix match)")

    # restore
    p_restore = sub.add_parser("restore", help="Restore an event from trash")
    p_restore.add_argument("id", help="Event ID (prefix match)")

    # calendars
    p_calendars = sub.add_parser("calendars", help="Manage calendars")
    c_sub = p_calendars.add_subparsers(dest="calendars_action")
    c_sub.add_parser("list", help="List calendars")
    c_add = c_sub.add_parser("add", help="Add a calendar")
    c_add.add_argument("name", help="Calendar name")
    c_add.add_argument("--color", help="Default color (hex)")
    c_del = c_sub.add_parser("delete", help="Delete a calendar")
    c_del.add_argument("id", help="Calendar ID (prefix match)")

    # settings
    p_settings = sub.add_parser("settings", help="Show or modify settings")
    s_sub = p_settings.add_subparsers(dest="settings_action")
    s_sub.add_parser("show", help="Show all settings")
    s_set = s_sub.add_parser("set", help="Set a setting value")
    s_set.add_argument("key", help="Setting key")
    s_set.add_argument("value", help="Setting value")

    # trash
    p_trash = sub.add_parser("trash", help="Manage trash (deleted items)")
    t_sub = p_trash.add_subparsers(dest="trash_action")
    t_sub.add_parser("list", help="List trashed items")
    t_sub.add_parser("empty", help="Permanently delete all trashed items")
    t_restore = t_sub.add_parser("restore", help="Restore an item from trash")
    t_restore.add_argument("id", help="Item ID (prefix match)")

    # config
    p_config = sub.add_parser("config", help="Show or modify CLI/app config")
    cfg_sub = p_config.add_subparsers(dest="config_action")
    cfg_sub.add_parser("show", help="Show config")
    cfg_set = cfg_sub.add_parser("set", help="Set a config value")
    cfg_set.add_argument("key", help="Config key (e.g. data_dir, default_timezone)")
    cfg_set.add_argument("value", help="Config value")

    # import
    p_import = sub.add_parser("import", help="Import events from an .ics file")
    p_import.add_argument("file", help="Path to .ics file")
    p_import.add_argument("--calendar", "-c", help="Target calendar name")

    # export
    p_export = sub.add_parser("export", help="Export events to an .ics file")
    p_export.add_argument("file", help="Output .ics file path")
    p_export.add_argument("--from", dest="from_date", help="Start date filter")
    p_export.add_argument("--to", dest="to_date", help="End date filter")
    p_export.add_argument("--calendar", "-c", help="Filter by calendar name")

    return parser


# ── Main ──

def main():
    parser = build_parser()
    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return 0

    data_dir = get_data_dir(args.data_dir, args.config_path)
    data = CalendarData(data_dir)

    commands = {
        "list": cmd_list, "ls": cmd_list,
        "add": cmd_add,
        "edit": cmd_edit,
        "delete": cmd_delete, "rm": cmd_delete,
        "restore": cmd_restore,
        "calendars": cmd_calendars,
        "settings": cmd_settings,
        "trash": cmd_trash,
        "config": cmd_config,
        "import": cmd_import,
        "export": cmd_export,
    }

    handler = commands.get(args.command)
    if handler:
        return handler(args, data) or 0
    else:
        parser.print_help()
        return 1


if __name__ == "__main__":
    sys.exit(main())
