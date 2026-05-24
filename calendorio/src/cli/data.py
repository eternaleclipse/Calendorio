"""
Data access layer for Calendorio JSON files.
"""

from pathlib import Path

from file_ops import read_json, write_json_atomic


class CalendarData:
    """Access layer for Calendorio JSON files."""

    def __init__(self, data_dir):
        self.data_dir = Path(data_dir)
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
