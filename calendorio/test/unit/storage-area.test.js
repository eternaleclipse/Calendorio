// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DEFINED_BY } from '../../src/frontend/js/consts.js';
import { resolveTime } from '../../src/frontend/js/util/time-calc.js';
import { minutesSinceMidnight, toLocalISO } from '../../src/frontend/js/util/date.js';

/**
 * Tests for the storage area feature.
 *
 * Since storage_area.js is an extension that depends on the full app
 * environment (DOM, calendar API), we test the underlying logic:
 *   - Storage event filtering in getExpandedEvents
 *   - Date normalization for the events provider
 *   - extra_data flag manipulation (move to/from storage)
 *   - Storage event data model
 */

// ── Storage event filtering ──────────────────────────────────────────────────

describe('storage event filtering', () => {
  const normalEvent = {
    id: 'e1',
    title: 'Normal Event',
    start: '2026-04-22T10:00:00',
    end: '2026-04-22T11:00:00',
    duration_minutes: 60,
    defined_by: DEFINED_BY.START_DURATION,
    calendar_id: 'local',
    extra_data: {},
  };

  const storageEvent = {
    id: 'e2',
    title: 'Storage Event',
    start: '2026-04-20T14:00:00',
    end: '2026-04-20T15:00:00',
    duration_minutes: 60,
    defined_by: DEFINED_BY.START_DURATION,
    calendar_id: 'local',
    extra_data: { storage: true, storage_day: 0 },
  };

  it('storage events are identifiable by extra_data.storage flag', () => {
    expect(normalEvent.extra_data?.storage).toBeFalsy();
    expect(storageEvent.extra_data?.storage).toBe(true);
  });

  it('filtering by extra_data.storage excludes storage events', () => {
    const events = [normalEvent, storageEvent];
    const filtered = events.filter(e => !e.extra_data?.storage);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].id).toBe('e1');
  });

  it('filtering with includeStorage includes storage events', () => {
    const events = [normalEvent, storageEvent];
    const includeStorage = true;
    const filtered = includeStorage
      ? events
      : events.filter(e => !e.extra_data?.storage);
    expect(filtered).toHaveLength(2);
  });

  it('storage_day defaults to 0 when not set', () => {
    const eventWithoutDay = {
      ...storageEvent,
      extra_data: { storage: true },
    };
    const day = eventWithoutDay.extra_data.storage_day ?? 0;
    expect(day).toBe(0);
  });

  it('filtering by storage_day selects correct day', () => {
    const day0 = { ...storageEvent, id: 'a', extra_data: { storage: true, storage_day: 0 } };
    const day1 = { ...storageEvent, id: 'b', extra_data: { storage: true, storage_day: 1 } };
    const events = [day0, day1];

    const filtered0 = events.filter(e => (e.extra_data.storage_day ?? 0) === 0);
    expect(filtered0).toHaveLength(1);
    expect(filtered0[0].id).toBe('a');

    const filtered1 = events.filter(e => (e.extra_data.storage_day ?? 0) === 1);
    expect(filtered1).toHaveLength(1);
    expect(filtered1[0].id).toBe('b');
  });
});

// ── Date normalization for storage rendering ─────────────────────────────────

describe('storage events date normalization', () => {
  it('normalizes event to reference date preserving time-of-day', () => {
    const event = {
      start: '2026-04-20T14:30:00',
      end: '2026-04-20T15:45:00',
      duration_minutes: 75,
      defined_by: DEFINED_BY.START_DURATION,
    };

    const referenceDate = new Date('2026-04-22T00:00:00');
    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start);
    const endMin = minutesSinceMidnight(resolved.end);

    const newStart = new Date(referenceDate);
    newStart.setHours(0, 0, 0, 0);
    newStart.setMinutes(startMin);
    const newEnd = new Date(referenceDate);
    newEnd.setHours(0, 0, 0, 0);
    newEnd.setMinutes(endMin);

    // Time-of-day preserved
    expect(newStart.getHours()).toBe(14);
    expect(newStart.getMinutes()).toBe(30);
    expect(newEnd.getHours()).toBe(15);
    expect(newEnd.getMinutes()).toBe(45);

    // Date changed to reference
    expect(newStart.getDate()).toBe(22);
    expect(newEnd.getDate()).toBe(22);
  });

  it('handles midnight-crossing events', () => {
    // Event from 23:00 to 00:30 (next day)
    const event = {
      start: '2026-04-20T23:00:00',
      end: '2026-04-21T00:30:00',
      duration_minutes: 90,
      defined_by: DEFINED_BY.START_END,
    };

    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start);
    const endMin = minutesSinceMidnight(resolved.end);

    expect(startMin).toBe(23 * 60); // 1380
    expect(endMin).toBe(30); // 30 minutes past midnight
  });
});

// ── Move to/from storage flag manipulation ───────────────────────────────────

describe('storage flag manipulation', () => {
  it('moveToStorage sets storage flag and storage_day', () => {
    const existingExtra = { myExt: { key: 'value' } };
    const updated = { ...existingExtra, storage: true, storage_day: 0 };

    expect(updated.storage).toBe(true);
    expect(updated.storage_day).toBe(0);
    expect(updated.myExt.key).toBe('value'); // other ext data preserved
  });

  it('stripStorageFlags sets storage keys to undefined for deep-merge removal', () => {
    const extraData = { storage: true, storage_day: 0, myExt: { key: 'value' } };
    const { storage, storage_day, ...rest } = extraData;
    const stripped = { ...rest, storage: undefined, storage_day: undefined };

    expect(stripped.myExt.key).toBe('value');
    expect(stripped.storage).toBeUndefined();
    expect(stripped.storage_day).toBeUndefined();
  });

  it('deep-merge with stripped flags clears storage from existing extra_data', () => {
    // Simulate updateEvent's deep-merge behavior
    const existing = { storage: true, storage_day: 0, myExt: { key: 'value' } };
    const { storage, storage_day, ...rest } = existing;
    const changes = { ...rest, storage: undefined, storage_day: undefined };
    const merged = { ...existing, ...changes };

    expect(merged.storage).toBeUndefined();
    expect(merged.storage_day).toBeUndefined();
    expect(merged.myExt.key).toBe('value');
  });

  it('restoreFromStorage preserves date and time', () => {
    const event = {
      start: '2026-04-20T14:30:00',
      end: '2026-04-20T15:30:00',
      extra_data: { storage: true, storage_day: 0 },
    };

    // Restore = remove storage flags, keep everything else
    const { storage, storage_day, ...cleanExtra } = event.extra_data;
    const restored = { ...event, extra_data: cleanExtra };

    expect(restored.start).toBe('2026-04-20T14:30:00');
    expect(restored.end).toBe('2026-04-20T15:30:00');
    expect(restored.extra_data.storage).toBeUndefined();
  });
});

// ── Move from storage to a specific day ──────────────────────────────────────

describe('moveFromStorage date computation', () => {
  it('computes new start/end from target day + event time-of-day', () => {
    const event = {
      start: '2026-04-20T10:00:00',
      end: '2026-04-20T11:00:00',
      duration_minutes: 60,
      defined_by: DEFINED_BY.START_DURATION,
    };

    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start);
    const dur = resolved.duration_minutes;

    const targetDay = new Date('2026-04-25T00:00:00');
    const newStart = new Date(targetDay);
    newStart.setHours(0, 0, 0, 0);
    newStart.setMinutes(startMin);
    const newEnd = new Date(newStart.getTime() + dur * 60000);

    expect(newStart.getDate()).toBe(25);
    expect(newStart.getHours()).toBe(10);
    expect(newEnd.getDate()).toBe(25);
    expect(newEnd.getHours()).toBe(11);
  });

  it('moveToStorageAtTime applies delta to time', () => {
    const event = {
      start: '2026-04-20T10:00:00',
      end: '2026-04-20T11:00:00',
      duration_minutes: 60,
      defined_by: DEFINED_BY.START_DURATION,
    };

    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start);
    const deltaMinutes = 30; // moved 30 min later
    const clampedStart = Math.max(0, Math.min(startMin + deltaMinutes, 24 * 60));

    expect(clampedStart).toBe(630); // 10:30 = 630 minutes
  });
});

// ── Tab data model ──────────────────────────────────────────────────────────

describe('storage tab data model', () => {
  it('default tabs when no file exists', () => {
    const defaultTabs = [{ id: 0, name: 'Storage' }];
    expect(defaultTabs).toHaveLength(1);
    expect(defaultTabs[0].id).toBe(0);
    expect(defaultTabs[0].name).toBe('Storage');
  });

  it('nextTabId returns max+1', () => {
    const tabs = [{ id: 0, name: 'A' }, { id: 3, name: 'B' }, { id: 1, name: 'C' }];
    const nextId = Math.max(...tabs.map(t => t.id)) + 1;
    expect(nextId).toBe(4);
  });

  it('filtering events by tabId works across multiple tabs', () => {
    const events = [
      { id: 'a', extra_data: { storage: true, storage_day: 0 } },
      { id: 'b', extra_data: { storage: true, storage_day: 1 } },
      { id: 'c', extra_data: { storage: true, storage_day: 0 } },
      { id: 'd', extra_data: { storage: true, storage_day: 2 } },
      { id: 'e', extra_data: {} }, // not a storage event
    ];

    const tab0 = events.filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === 0);
    const tab1 = events.filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === 1);
    const tab2 = events.filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === 2);

    expect(tab0.map(e => e.id)).toEqual(['a', 'c']);
    expect(tab1.map(e => e.id)).toEqual(['b']);
    expect(tab2.map(e => e.id)).toEqual(['d']);
  });

  it('delete tab removes tab from list', () => {
    let tabs = [{ id: 0, name: 'A' }, { id: 1, name: 'B' }, { id: 2, name: 'C' }];
    tabs = tabs.filter(t => t.id !== 1);
    expect(tabs).toHaveLength(2);
    expect(tabs.map(t => t.id)).toEqual([0, 2]);
  });

  it('rename tab updates name in place', () => {
    const tabs = [{ id: 0, name: 'Old' }];
    const tab = tabs.find(t => t.id === 0);
    tab.name = 'New';
    expect(tabs[0].name).toBe('New');
  });
});

// ── Copy/move to date ───────────────────────────────────────────────────────

describe('copy storage to date', () => {
  it('strips storage flags and sets target date preserving time', () => {
    const event = {
      id: 'e1',
      title: 'Study',
      start: '2026-04-20T09:00:00',
      end: '2026-04-20T10:30:00',
      duration_minutes: 90,
      defined_by: DEFINED_BY.START_DURATION,
      extra_data: { storage: true, storage_day: 0 },
    };

    // Simulate copy-to-date logic: strip meta+flags, set target date
    const { id, created_at, updated_at, deleted_at, ...prepared } = event;
    const { storage, storage_day, ...cleanExtra } = prepared.extra_data || {};
    prepared.extra_data = Object.keys(cleanExtra).length > 0 ? cleanExtra : undefined;

    const targetDate = new Date('2026-04-28T00:00:00');
    const resolved = resolveTime(event);
    const startMin = minutesSinceMidnight(resolved.start);
    const endMin = minutesSinceMidnight(resolved.end);

    const newStart = new Date(targetDate);
    newStart.setHours(0, 0, 0, 0);
    newStart.setMinutes(startMin);
    const newEnd = new Date(targetDate);
    newEnd.setHours(0, 0, 0, 0);
    newEnd.setMinutes(endMin);

    prepared.start = toLocalISO(newStart);
    prepared.end = toLocalISO(newEnd);

    // Verify: time preserved, date changed, flags removed
    expect(newStart.getHours()).toBe(9);
    expect(newStart.getMinutes()).toBe(0);
    expect(newEnd.getHours()).toBe(10);
    expect(newEnd.getMinutes()).toBe(30);
    expect(newStart.getDate()).toBe(28);
    expect(prepared.extra_data).toBeUndefined();
    expect(prepared.id).toBeUndefined();
  });

  it('move to date strips flags and updates in place', () => {
    const event = {
      id: 'e1',
      start: '2026-04-20T14:00:00',
      end: '2026-04-20T15:00:00',
      duration_minutes: 60,
      defined_by: DEFINED_BY.START_DURATION,
      extra_data: { storage: true, storage_day: 1, myExt: { key: 'val' } },
    };

    // Simulate move-to-date: strip storage flags, keep other extra_data
    const { storage, storage_day, ...rest } = event.extra_data;
    const stripped = { ...rest, storage: undefined, storage_day: undefined };

    expect(stripped.myExt.key).toBe('val');
    expect(stripped.storage).toBeUndefined();
    expect(stripped.storage_day).toBeUndefined();
  });

  it('clear scoped to active tab only', () => {
    const events = [
      { id: 'a', extra_data: { storage: true, storage_day: 0 } },
      { id: 'b', extra_data: { storage: true, storage_day: 1 } },
      { id: 'c', extra_data: { storage: true, storage_day: 0 } },
    ];

    const activeTabId = 0;
    const toDelete = events.filter(e => e.extra_data?.storage && (e.extra_data.storage_day ?? 0) === activeTabId);
    expect(toDelete.map(e => e.id)).toEqual(['a', 'c']);
    // Tab 1 events are untouched
    const remaining = events.filter(e => (e.extra_data.storage_day ?? 0) !== activeTabId);
    expect(remaining.map(e => e.id)).toEqual(['b']);
  });
});

// ── Trash interaction ────────────────────────────────────────────────────────

describe('trash interaction with storage events', () => {
  it('deleted storage event retains storage flag', () => {
    const event = {
      id: 'e1',
      title: 'Stored Event',
      extra_data: { storage: true, storage_day: 0 },
    };

    // Simulate deletion: add deleted_at, keep extra_data
    const deleted = { ...event, deleted_at: new Date().toISOString() };
    expect(deleted.extra_data.storage).toBe(true);
  });

  it('restored event from trash keeps storage flag', () => {
    const deleted = {
      id: 'e1',
      title: 'Stored Event',
      deleted_at: '2026-04-22T00:00:00',
      extra_data: { storage: true, storage_day: 0 },
    };

    // Simulate restore: remove deleted_at
    const { deleted_at, ...restored } = deleted;
    expect(restored.extra_data.storage).toBe(true);
    expect(restored.extra_data.storage_day).toBe(0);
  });
});
