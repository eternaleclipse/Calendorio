"""
JSON file I/O with atomic writes and advisory locking.

Mirrors JS utils/file-ops.js.
"""

import json
import fcntl
from pathlib import Path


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
