"""
Event factory — mirrors JS frontend/js/shared/event-factory.js.
"""

import uuid
from datetime import datetime

from consts import DEFAULT_EVENT


def now_iso():
    return datetime.utcnow().isoformat() + "Z"


def generate_id():
    return str(uuid.uuid4())


def create_event(overrides=None):
    """Create a fully-formed event from defaults + overrides (mirrors JS createEvent)."""
    now = now_iso()
    overrides = overrides or {}
    return {
        **DEFAULT_EVENT,
        'id': generate_id(),
        'created_at': now,
        'updated_at': now,
        **overrides,
        'extra_data': {**DEFAULT_EVENT.get('extra_data', {}), **overrides.get('extra_data', {})},
    }
