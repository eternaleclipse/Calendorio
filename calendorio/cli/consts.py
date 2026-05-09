"""
Event schema constants — mirrors JS frontend/js/shared/consts.js.

Validated by test/unit/event-schema.test.js — keep keys in sync.
"""

LOCAL_CALENDAR_ID = 'local-default'
LOCAL_CALENDAR_NAME = 'Local'

DEFINED_BY = {
    'START_DURATION': ('start', 'duration'),
    'START_END':      ('start', 'end'),
    'END_DURATION':   ('end', 'duration'),
}

DEFAULT_EVENT = {
    'title':             '',
    'calendar_id':       LOCAL_CALENDAR_ID,
    'start':             None,
    'end':               None,
    'duration_minutes':  None,
    'defined_by':        list(DEFINED_BY['START_DURATION']),
    'start_tz':          None,
    'end_tz':            None,
    'all_day':           False,
    'color':             None,
    'font_color':        None,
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
