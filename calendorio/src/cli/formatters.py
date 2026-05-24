"""
Display formatters and datetime parsing for CLI output.
"""

import argparse
from datetime import datetime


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
