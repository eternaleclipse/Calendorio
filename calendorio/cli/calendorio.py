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
import sys

from config import resolve_data_dir
from data import CalendarData
from commands import (cmd_list, cmd_add, cmd_edit, cmd_delete, cmd_restore,
                      cmd_calendars, cmd_settings, cmd_trash, cmd_config,
                      cmd_import, cmd_export)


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


# ── Dispatch ──

COMMANDS = {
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


def main():
    parser = build_parser()
    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        return 0

    data_dir = resolve_data_dir(args.data_dir, args.config_path)
    data = CalendarData(data_dir)

    handler = COMMANDS.get(args.command)
    if handler:
        return handler(args, data) or 0
    else:
        parser.print_help()
        return 1


if __name__ == "__main__":
    sys.exit(main())
