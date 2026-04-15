#!/usr/bin/env python3
"""
Calendorio CLI -- command-line interface for the Calendorio calendar app.

Reads and writes the same JSON files as the Electron GUI. No server needed.
Uses advisory file locking to coordinate with the GUI.

Config:  ~/.config/calendorio/config.json  (data_dir, default_timezone)
Data:    <data_dir>/events.json, groups.json, settings.json, deleted/

Usage:
    calendorio list [--from DATE] [--to DATE] [--group NAME]
    calendorio add TITLE --start DATETIME [--end DATETIME | --duration MINUTES] [--group NAME]
    calendorio edit ID [--title TITLE] [--start DATETIME] [--end DATETIME] [...]
    calendorio delete ID
    calendorio restore ID
    calendorio groups [list | add NAME | edit ID | delete ID]
    calendorio settings [show | set KEY VALUE]
    calendorio trash [list | empty | restore ID]
    calendorio config [show | set KEY VALUE]
"""

import argparse
import json
import os
import sys
import uuid
import fcntl
from datetime import datetime, timedelta
from pathlib import Path

# ── Config resolution ──

CONFIG_DIR = Path.home() / ".config" / "calendorio"
CONFIG_PATH = CONFIG_DIR / "config.json"
DEFAULT_DATA_DIR = Path.home() / ".calendorio" / "data"


def load_config():
    """Load config from ~/.config/calendorio/config.json."""
    if CONFIG_PATH.exists():
        try:
            return json.loads(CONFIG_PATH.read_text())
        except (json.JSONDecodeError, OSError) as e:
            print(f"Warning: failed to read config: {e}", file=sys.stderr)
    return {}


def get_data_dir():
    """Resolve data directory: env var > config > default."""
    env = os.environ.get("CALENDAR_DATA_DIR")
    if env:
        return Path(env)
    config = load_config()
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

    # -- Groups --

    def load_groups(self):
        return read_json(self._path("groups.json")).get("groups", [])

    def save_groups(self, groups):
        write_json_atomic(self._path("groups.json"), {"groups": groups, "version": 1})

    def load_deleted_groups(self):
        return read_json(self._path("deleted/groups.json")).get("groups", [])

    def save_deleted_groups(self, groups):
        write_json_atomic(self._path("deleted/groups.json"), {"groups": groups, "version": 1})

    # -- Settings --

    def load_settings(self):
        data = read_json(self._path("settings.json"))
        data.pop("version", None)
        return data

    def save_settings(self, settings):
        write_json_atomic(self._path("settings.json"), {**settings, "version": 1})

    # -- Helpers --

    def find_group_by_name(self, name):
        """Find a group by name (case-insensitive)."""
        for g in self.load_groups():
            if g["name"].lower() == name.lower():
                return g
        return None


# ── Formatters ──

def format_event_short(event, groups=None):
    """One-line event summary."""
    title = event.get("title") or "(no title)"
    start = event.get("start", "?")[:16].replace("T", " ")
    end = event.get("end", "?")[:16].replace("T", " ")
    group_name = ""
    if groups and event.get("group_id"):
        g = next((g for g in groups if g["id"] == event["group_id"]), None)
        if g:
            group_name = f" [{g['name']}]"
    all_day = " (all-day)" if event.get("all_day") else ""
    return f"{event['id'][:8]}  {start} - {end}{all_day}  {title}{group_name}"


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
    """List events, optionally filtered by date range and group."""
    events = data.load_events()
    groups = data.load_groups()

    # Filter by date range
    if args.from_date:
        start = parse_datetime(args.from_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) >= start]
    if args.to_date:
        end = parse_datetime(args.to_date)
        events = [e for e in events if e.get("start") and datetime.fromisoformat(e["start"]) <= end]

    # Filter by group
    if args.group:
        group = data.find_group_by_name(args.group)
        if not group:
            print(f"Group not found: {args.group}", file=sys.stderr)
            return 1
        events = [e for e in events if e.get("group_id") == group["id"]]

    # Sort by start time
    events.sort(key=lambda e: e.get("start") or "")

    if not events:
        print("No events found.")
        return 0

    for event in events:
        print(format_event_short(event, groups))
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

    group_id = None
    if args.group:
        group = data.find_group_by_name(args.group)
        if not group:
            print(f"Group not found: {args.group}", file=sys.stderr)
            return 1
        group_id = group["id"]

    now = now_iso()
    event = {
        "id": generate_id(),
        "title": args.title,
        "group_id": group_id,
        "start": to_local_iso(start),
        "end": to_local_iso(end),
        "duration_minutes": duration,
        "defined_by": defined_by,
        "start_tz": None,
        "end_tz": None,
        "all_day": args.all_day or False,
        "color": None,
        "description": args.description or "",
        "location": None,
        "web_link": None,
        "reminders": None,
        "recurrence": None,
        "group_event_id": None,
        "is_break": False,
        "multi_day_display": "inline",
        "created_at": now,
        "updated_at": now,
    }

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
    if args.group is not None:
        group = data.find_group_by_name(args.group)
        if not group:
            print(f"Group not found: {args.group}", file=sys.stderr)
            return 1
        event["group_id"] = group["id"]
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


def cmd_groups(args, data):
    """List, add, edit, or delete groups."""
    sub = args.groups_action or "list"

    if sub == "list":
        groups = data.load_groups()
        if not groups:
            print("No groups.")
            return 0
        for g in sorted(groups, key=lambda x: x.get("sort_order", 0)):
            vis = "visible" if g.get("visible", True) else "hidden"
            print(f"  {g['id'][:8]}  {g.get('path') or g['name']}  ({vis})  {g.get('default_color', '')}")
        return 0

    elif sub == "add":
        name = args.name
        if not name:
            print("Group name required.", file=sys.stderr)
            return 1
        groups = data.load_groups()
        new_group = {
            "id": generate_id(),
            "name": name,
            "parent_id": None,
            "path": name,
            "default_color": args.color or "#4a9eff",
            "default_reminders": None,
            "sort_order": len(groups),
            "visible": True,
        }
        groups.append(new_group)
        data.save_groups(groups)
        print(f"Created group: {new_group['id'][:8]}  {name}")
        return 0

    elif sub == "delete":
        groups = data.load_groups()
        matches = [g for g in groups if g["id"].startswith(args.id)]
        if len(matches) != 1:
            print("Group not found or ambiguous ID.", file=sys.stderr)
            return 1
        group = matches[0]
        groups.remove(group)
        group["deleted_at"] = now_iso()
        deleted = data.load_deleted_groups()
        deleted.append(group)
        data.save_groups(groups)
        data.save_deleted_groups(deleted)
        print(f"Deleted group: {group['id'][:8]}  {group['name']}")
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
        groups = data.load_deleted_groups()
        if not events and not groups:
            print("Trash is empty.")
            return 0
        if events:
            print(f"Events ({len(events)}):")
            for e in events:
                print(f"  {e['id'][:8]}  {e.get('title', '')}  (deleted {e.get('deleted_at', '?')[:16]})")
        if groups:
            print(f"Groups ({len(groups)}):")
            for g in groups:
                print(f"  {g['id'][:8]}  {g.get('name', '')}  (deleted {g.get('deleted_at', '?')[:16]})")
        return 0

    elif sub == "empty":
        data.save_deleted_events([])
        data.save_deleted_groups([])
        print("Trash emptied.")
        return 0

    elif sub == "restore":
        return cmd_restore(args, data)

    return 0


def cmd_config(args, data):
    """Show or modify the config file."""
    config = load_config()

    if args.config_action == "set":
        key, value = args.key, args.value
        config[key] = value
        CONFIG_DIR.mkdir(parents=True, exist_ok=True)
        CONFIG_PATH.write_text(json.dumps(config, indent=2))
        print(f"Set {key} = {value}")
        return 0

    # Default: show
    print(f"Config file: {CONFIG_PATH}")
    print(f"Data directory: {get_data_dir()}")
    for k, v in sorted(config.items()):
        print(f"  {k}: {json.dumps(v)}")
    return 0


# ── Argument parser ──

def build_parser():
    parser = argparse.ArgumentParser(
        prog="calendorio",
        description="Calendorio -- personal calendar CLI",
    )
    sub = parser.add_subparsers(dest="command", help="Available commands")

    # list
    p_list = sub.add_parser("list", aliases=["ls"], help="List events")
    p_list.add_argument("--from", dest="from_date", help="Start date (YYYY-MM-DD or YYYY-MM-DDTHH:MM)")
    p_list.add_argument("--to", dest="to_date", help="End date")
    p_list.add_argument("--group", "-g", help="Filter by group name")

    # add
    p_add = sub.add_parser("add", help="Add a new event")
    p_add.add_argument("title", help="Event title")
    p_add.add_argument("--start", "-s", required=True, help="Start datetime")
    p_add.add_argument("--end", "-e", help="End datetime")
    p_add.add_argument("--duration", "-d", type=int, help="Duration in minutes")
    p_add.add_argument("--group", "-g", help="Group name")
    p_add.add_argument("--all-day", action="store_true", help="Mark as all-day event")
    p_add.add_argument("--description", help="Event description")

    # edit
    p_edit = sub.add_parser("edit", help="Edit an event (by ID prefix)")
    p_edit.add_argument("id", help="Event ID (prefix match)")
    p_edit.add_argument("--title", "-t", help="New title")
    p_edit.add_argument("--start", "-s", help="New start datetime")
    p_edit.add_argument("--end", "-e", help="New end datetime")
    p_edit.add_argument("--duration", "-d", type=int, help="New duration in minutes")
    p_edit.add_argument("--group", "-g", help="New group name")
    p_edit.add_argument("--description", help="New description")

    # delete
    p_del = sub.add_parser("delete", aliases=["rm"], help="Delete an event (soft-delete to trash)")
    p_del.add_argument("id", help="Event ID (prefix match)")

    # restore
    p_restore = sub.add_parser("restore", help="Restore an event from trash")
    p_restore.add_argument("id", help="Event ID (prefix match)")

    # groups
    p_groups = sub.add_parser("groups", help="Manage calendar groups")
    g_sub = p_groups.add_subparsers(dest="groups_action")
    g_sub.add_parser("list", help="List groups")
    g_add = g_sub.add_parser("add", help="Add a group")
    g_add.add_argument("name", help="Group name")
    g_add.add_argument("--color", help="Default color (hex)")
    g_del = g_sub.add_parser("delete", help="Delete a group")
    g_del.add_argument("id", help="Group ID (prefix match)")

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
    c_sub = p_config.add_subparsers(dest="config_action")
    c_sub.add_parser("show", help="Show config")
    c_set = c_sub.add_parser("set", help="Set a config value")
    c_set.add_argument("key", help="Config key (e.g. data_dir, default_timezone)")
    c_set.add_argument("value", help="Config value")

    return parser


# ── Main ──

def main():
    parser = build_parser()
    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return 0

    data = CalendarData()

    commands = {
        "list": cmd_list, "ls": cmd_list,
        "add": cmd_add,
        "edit": cmd_edit,
        "delete": cmd_delete, "rm": cmd_delete,
        "restore": cmd_restore,
        "groups": cmd_groups,
        "settings": cmd_settings,
        "trash": cmd_trash,
        "config": cmd_config,
    }

    handler = commands.get(args.command)
    if handler:
        return handler(args, data) or 0
    else:
        parser.print_help()
        return 1


if __name__ == "__main__":
    sys.exit(main())
