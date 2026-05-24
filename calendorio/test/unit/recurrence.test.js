import { describe, it, expect } from 'vitest';
import { expandRecurrence } from '../../src/frontend/js/util/recurrence.js';
import { DEFINED_BY } from '../../src/frontend/js/consts.js';

function makeEvent(overrides = {}) {
  return {
    id: 'evt-1',
    title: 'Test Event',
    start: '2026-04-13T09:00',
    end: '2026-04-13T10:00',
    duration_minutes: 60,
    defined_by: DEFINED_BY.START_DURATION,
    all_day: false,
    color: null,
    recurrence: null,
    ...overrides,
  };
}

function range(startStr, endStr) {
  return [new Date(startStr), new Date(endStr)];
}

describe('expandRecurrence', () => {
  it('returns the event itself if no recurrence', () => {
    const event = makeEvent();
    const result = expandRecurrence(event, ...range('2026-04-01', '2026-04-30'));
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('evt-1');
  });

  it('expands daily recurrence within range', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 1, end_type: 'never' },
    });
    const [start, end] = range('2026-04-13', '2026-04-16');
    const result = expandRecurrence(event, start, end);
    expect(result).toHaveLength(3); // 13, 14, 15
    expect(result[0]._recurrenceDate).toBe('2026-04-13');
    expect(result[1]._recurrenceDate).toBe('2026-04-14');
    expect(result[2]._recurrenceDate).toBe('2026-04-15');
  });

  it('respects daily interval', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 2, end_type: 'never' },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    // 13, 15, 17, 19
    expect(result).toHaveLength(4);
    expect(result[0]._recurrenceDate).toBe('2026-04-13');
    expect(result[1]._recurrenceDate).toBe('2026-04-15');
    expect(result[2]._recurrenceDate).toBe('2026-04-17');
    expect(result[3]._recurrenceDate).toBe('2026-04-19');
  });

  it('expands weekly recurrence', () => {
    const event = makeEvent({
      recurrence: { type: 'weekly', interval: 1, end_type: 'never' },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-05-11'));
    // Apr 13, Apr 20, Apr 27, May 4
    expect(result).toHaveLength(4);
  });

  it('expands weekly with specific days_of_week', () => {
    // Mon=0, Wed=2, Fri=4. Event starts on Mon Apr 13
    const event = makeEvent({
      recurrence: {
        type: 'weekly', interval: 1,
        days_of_week: [0, 2, 4], // Mon, Wed, Fri
        end_type: 'never',
      },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    // Apr 13 (Mon), Apr 15 (Wed), Apr 17 (Fri) = 3 occurrences
    expect(result).toHaveLength(3);
    expect(result[0]._recurrenceDate).toBe('2026-04-13');
    expect(result[1]._recurrenceDate).toBe('2026-04-15');
    expect(result[2]._recurrenceDate).toBe('2026-04-17');
  });

  it('expands monthly recurrence', () => {
    const event = makeEvent({
      recurrence: { type: 'monthly', interval: 1, end_type: 'never' },
    });
    const result = expandRecurrence(event, ...range('2026-04-01', '2026-07-01'));
    // Apr 13, May 13, Jun 13
    expect(result).toHaveLength(3);
    expect(result[0]._recurrenceDate).toBe('2026-04-13');
    expect(result[1]._recurrenceDate).toBe('2026-05-13');
    expect(result[2]._recurrenceDate).toBe('2026-06-13');
  });

  it('expands yearly recurrence', () => {
    const event = makeEvent({
      recurrence: { type: 'yearly', interval: 1, end_type: 'never' },
    });
    const result = expandRecurrence(event, ...range('2026-01-01', '2029-01-01'));
    // 2026, 2027, 2028
    expect(result).toHaveLength(3);
  });

  it('respects end_type count', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 1, end_type: 'count', end_count: 5 },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-12-31'));
    expect(result).toHaveLength(5);
  });

  it('respects end_type date', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 1, end_type: 'date', end_date: '2026-04-15' },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    // 13, 14, 15
    expect(result).toHaveLength(3);
  });

  it('respects exception dates', () => {
    const event = makeEvent({
      recurrence: {
        type: 'daily', interval: 1, end_type: 'never',
        exceptions: ['2026-04-14', '2026-04-16'],
      },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-18'));
    // 13, (skip 14), 15, (skip 16), 17
    expect(result).toHaveLength(3);
    expect(result.map(r => r._recurrenceDate)).toEqual([
      '2026-04-13', '2026-04-15', '2026-04-17',
    ]);
  });

  it('marks instances with recurrence metadata', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 1, end_type: 'count', end_count: 2 },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    for (const inst of result) {
      expect(inst._isRecurrenceInstance).toBe(true);
      expect(inst._recurrenceParentId).toBe('evt-1');
      expect(inst._recurrenceDate).toBeDefined();
    }
  });

  it('preserves event duration in instances', () => {
    const event = makeEvent({
      start: '2026-04-13T14:00',
      end: '2026-04-13T15:30',
      duration_minutes: 90,
      recurrence: { type: 'daily', interval: 1, end_type: 'count', end_count: 2 },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    expect(result).toHaveLength(2);
    // Second instance should be 14:00-15:30 on Apr 14
    expect(result[1].start).toBe('2026-04-14T14:00');
    expect(result[1].end).toBe('2026-04-14T15:30');
  });

  it('applies starting_index for placeholder expansion', () => {
    const event = makeEvent({
      title: 'Lesson %d',
      recurrence: {
        type: 'daily', interval: 1, end_type: 'count', end_count: 3,
        starting_index: 5,
      },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    expect(result).toHaveLength(3);
    // nthOccurrence=1,2,3 with startingIndex=5 → display: 5,6,7
    expect(result[0].title).toBe('Lesson 5');
    expect(result[1].title).toBe('Lesson 6');
    expect(result[2].title).toBe('Lesson 7');
  });

  it('exceptions increment count but produce no instance', () => {
    const event = makeEvent({
      title: 'Item %d',
      recurrence: {
        type: 'daily', interval: 1, end_type: 'count', end_count: 5,
        exceptions: ['2026-04-14', '2026-04-16'],
      },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    // 5 total slots, 2 exceptions → 3 instances
    expect(result).toHaveLength(3);
    // Occurrence indices should skip the exception slots:
    // slot 1 (Apr 13) → Item 1, slot 3 (Apr 15) → Item 3, slot 5 (Apr 17) → Item 5
    expect(result[0].title).toBe('Item 1');
    expect(result[1].title).toBe('Item 3');
    expect(result[2].title).toBe('Item 5');
  });

  it('carries parent event fields (location, web_link, reminders) to instances', () => {
    const event = makeEvent({
      location: 'Room 101',
      web_link: 'https://example.com',
      reminders: [{ type: 'minutes_before', value: 15 }],
      recurrence: { type: 'daily', interval: 1, end_type: 'count', end_count: 2 },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    for (const inst of result) {
      expect(inst.location).toBe('Room 101');
      expect(inst.web_link).toBe('https://example.com');
      expect(inst.reminders).toEqual([{ type: 'minutes_before', value: 15 }]);
    }
  });

  it('sets _recurrenceOccurrenceIndex starting at 1', () => {
    const event = makeEvent({
      recurrence: { type: 'daily', interval: 1, end_type: 'count', end_count: 3 },
    });
    const result = expandRecurrence(event, ...range('2026-04-13', '2026-04-20'));
    expect(result[0]._recurrenceOccurrenceIndex).toBe(1);
    expect(result[1]._recurrenceOccurrenceIndex).toBe(2);
    expect(result[2]._recurrenceOccurrenceIndex).toBe(3);
  });
});
