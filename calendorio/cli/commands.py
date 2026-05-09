"""
CLI command handlers.

Each cmd_* function takes (args, data) and returns an exit code.
"""

import json
import sys
from datetime import datetime, timedelta
from pathlib import Path

from config import find_config_path, load_config, get_default_config_path
from consts import DEFINED_BY, LOCAL_CALENDAR_ID
from event_factory import create_event, now_iso, generate_id
from formatters import format_event_short, parse_datetime, to_local_iso
from ical_parser import ics_to_events
from ical_generator import generate_ics


def cmd_list(args, data):
    """List events, optionally filtered by date range and calendar."""
    events = data.load_events()
    calendars = data.load_calendars()

    if args.from_date:
        start = parse_datetime(args.from_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) >= start]
    if args.to_date:
        end = parse_datetime(args.to_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) <= end]

    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        events = [e for e in events if e.get("calendar_id") == cal["id"]]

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
    defined_by = list(DEFINED_BY['START_DURATION'])

    if args.end:
        end = parse_datetime(args.end)
        duration = int((end - start).total_seconds() / 60)
        defined_by = list(DEFINED_BY['START_END'])
    elif args.duration:
        duration = args.duration
        end = start + timedelta(minutes=duration)
    else:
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
        if value.isdigit():
            value = int(value)
        elif value.lower() in ("true", "false"):
            value = value.lower() == "true"
        settings[key] = value
        data.save_settings(settings)
        print(f"Set {key} = {value}")
        return 0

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
        write_path = config_path or get_default_config_path()
        write_path.parent.mkdir(parents=True, exist_ok=True)
        write_path.write_text(json.dumps(config, indent=2))
        print(f"Set {key} = {value}")
        return 0

    print(f"Config file: {config_path or '(none — using defaults)'}")
    print(f"Data directory: {data.data_dir}")
    for k, v in sorted(config.items()):
        print(f"  {k}: {json.dumps(v)}")
    return 0


def cmd_import(args, data):
    """Import events from an .ics file."""
    ics_path = Path(args.file)
    if not ics_path.exists():
        print(f"File not found: {ics_path}", file=sys.stderr)
        return 1
    ics_text = ics_path.read_text(encoding='utf-8')

    calendar_id = LOCAL_CALENDAR_ID
    if args.calendar:
        cal = data.find_calendar_by_name(args.calendar)
        if not cal:
            print(f"Calendar not found: {args.calendar}", file=sys.stderr)
            return 1
        calendar_id = cal['id']

    new_events = ics_to_events(ics_text, create_event, DEFINED_BY)
    for ev in new_events:
        ev['calendar_id'] = calendar_id

    if not new_events:
        print("No events found in file.")
        return 0

    events = data.load_events()
    events.extend(new_events)
    data.save_events(events)
    print(f"Imported {len(new_events)} event(s) from {args.file}")
    return 0


def cmd_export(args, data):
    """Export events to an .ics file."""
    events = data.load_events()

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
