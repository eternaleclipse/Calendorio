"""
Config resolution and data directory resolution.

Mirrors JS utils/config.js.
"""

import json
import os
import sys
from pathlib import Path

DATA_DIR_ENV_VAR = 'CALENDAR_DATA_DIR'


def get_default_config_path():
    return Path.home() / ".config" / "calendorio" / "config.json"


def get_default_data_dir():
    return Path.home() / ".calendorio" / "data"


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


def resolve_data_dir(data_dir_override=None, config_path_override=None):
    """Resolve data directory: --data-dir arg > env var > config > default."""
    if data_dir_override:
        return Path(data_dir_override).expanduser()
    env = os.environ.get(DATA_DIR_ENV_VAR)
    if env:
        return Path(env)
    config = load_config(config_path_override)
    if "data_dir" in config:
        return Path(config["data_dir"]).expanduser()
    return get_default_data_dir()
