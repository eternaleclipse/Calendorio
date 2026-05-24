import { describe, it, expect } from 'vitest';
import {
  resolveTime,
  snapToGrid,
  applyMove,
  applyResizeStart,
  applyResizeEnd,
  computeBreakSegments,
} from '../../src/frontend/js/util/time-calc.js';
import { DEFINED_BY } from '../../src/frontend/js/consts.js';

describe('resolveTime', () => {
  it('computes duration from start + end', () => {
    const result = resolveTime({
      start: '2026-04-12T09:00:00',
      end: '2026-04-12T11:30:00',
      duration_minutes: null,
      defined_by: DEFINED_BY.START_END,
    });
    expect(result.duration_minutes).toBe(150);
    expect(result.start.getHours()).toBe(9);
    expect(result.end.getHours()).toBe(11);
    expect(result.end.getMinutes()).toBe(30);
  });

  it('computes end from start + duration', () => {
    const result = resolveTime({
      start: '2026-04-12T09:00:00',
      end: null,
      duration_minutes: 240,
      defined_by: DEFINED_BY.START_DURATION,
    });
    expect(result.end.getHours()).toBe(13);
    expect(result.end.getMinutes()).toBe(0);
    expect(result.duration_minutes).toBe(240);
  });

  it('computes start from end + duration', () => {
    const result = resolveTime({
      start: null,
      end: '2026-04-12T13:00:00',
      duration_minutes: 240,
      defined_by: DEFINED_BY.END_DURATION,
    });
    expect(result.start.getHours()).toBe(9);
    expect(result.start.getMinutes()).toBe(0);
    expect(result.duration_minutes).toBe(240);
  });

  it('handles zero duration', () => {
    const result = resolveTime({
      start: '2026-04-12T10:00:00',
      end: '2026-04-12T10:00:00',
      duration_minutes: null,
      defined_by: DEFINED_BY.START_END,
    });
    expect(result.duration_minutes).toBe(0);
  });

  it('handles midnight crossing (start + end)', () => {
    const result = resolveTime({
      start: '2026-04-12T22:00:00',
      end: '2026-04-13T02:00:00',
      duration_minutes: null,
      defined_by: DEFINED_BY.START_END,
    });
    expect(result.duration_minutes).toBe(240);
  });

  it('handles midnight crossing (start + duration)', () => {
    const result = resolveTime({
      start: '2026-04-12T23:00:00',
      end: null,
      duration_minutes: 120,
      defined_by: DEFINED_BY.START_DURATION,
    });
    expect(result.end.getDate()).toBe(13);
    expect(result.end.getHours()).toBe(1);
  });

  it('handles midnight crossing (end + duration)', () => {
    const result = resolveTime({
      start: null,
      end: '2026-04-13T01:00:00',
      duration_minutes: 180,
      defined_by: DEFINED_BY.END_DURATION,
    });
    expect(result.start.getDate()).toBe(12);
    expect(result.start.getHours()).toBe(22);
  });

  it('throws on invalid defined_by', () => {
    expect(() => resolveTime({
      start: '2026-04-12T09:00:00',
      end: null,
      duration_minutes: null,
      defined_by: ['start', 'start'],
    })).toThrow();
  });

  it('handles very short duration (1 minute)', () => {
    const result = resolveTime({
      start: '2026-04-12T09:00:00',
      end: null,
      duration_minutes: 1,
      defined_by: DEFINED_BY.START_DURATION,
    });
    expect(result.end.getMinutes()).toBe(1);
    expect(result.duration_minutes).toBe(1);
  });

  it('handles long duration (multi-day)', () => {
    const result = resolveTime({
      start: '2026-04-12T09:00:00',
      end: null,
      duration_minutes: 2880, // 48 hours
      defined_by: DEFINED_BY.START_DURATION,
    });
    expect(result.end.getDate()).toBe(14);
    expect(result.end.getHours()).toBe(9);
  });
});

describe('snapToGrid', () => {
  it('snaps to nearest 15 minutes (round down)', () => {
    const d = new Date('2026-04-12T09:07:00');
    const snapped = snapToGrid(d, 15);
    expect(snapped.getHours()).toBe(9);
    expect(snapped.getMinutes()).toBe(0);
  });

  it('snaps to nearest 15 minutes (round up)', () => {
    const d = new Date('2026-04-12T09:08:00');
    const snapped = snapToGrid(d, 15);
    expect(snapped.getHours()).toBe(9);
    expect(snapped.getMinutes()).toBe(15);
  });

  it('snaps exact boundary unchanged', () => {
    const d = new Date('2026-04-12T09:30:00');
    const snapped = snapToGrid(d, 15);
    expect(snapped.getHours()).toBe(9);
    expect(snapped.getMinutes()).toBe(30);
  });

  it('snaps to 5 minute grid', () => {
    const d = new Date('2026-04-12T09:13:00');
    const snapped = snapToGrid(d, 5);
    expect(snapped.getMinutes()).toBe(15);
  });
});

describe('applyMove', () => {
  it('shifts start and end, keeps duration', () => {
    const resolved = {
      start: new Date('2026-04-12T09:00:00'),
      end: new Date('2026-04-12T11:00:00'),
      duration_minutes: 120,
    };
    const moved = applyMove(resolved, 30);
    expect(moved.start.getHours()).toBe(9);
    expect(moved.start.getMinutes()).toBe(30);
    expect(moved.end.getHours()).toBe(11);
    expect(moved.end.getMinutes()).toBe(30);
    expect(moved.duration_minutes).toBe(120);
  });

  it('handles negative delta', () => {
    const resolved = {
      start: new Date('2026-04-12T09:00:00'),
      end: new Date('2026-04-12T10:00:00'),
      duration_minutes: 60,
    };
    const moved = applyMove(resolved, -60);
    expect(moved.start.getHours()).toBe(8);
    expect(moved.end.getHours()).toBe(9);
  });
});

describe('applyResizeStart', () => {
  it('moves start earlier, increases duration', () => {
    const resolved = {
      start: new Date('2026-04-12T10:00:00'),
      end: new Date('2026-04-12T11:00:00'),
      duration_minutes: 60,
    };
    const resized = applyResizeStart(resolved, new Date('2026-04-12T09:00:00'));
    expect(resized.start.getHours()).toBe(9);
    expect(resized.end.getHours()).toBe(11);
    expect(resized.duration_minutes).toBe(120);
  });

  it('clamps to zero duration when start passes end', () => {
    const resolved = {
      start: new Date('2026-04-12T10:00:00'),
      end: new Date('2026-04-12T11:00:00'),
      duration_minutes: 60,
    };
    const resized = applyResizeStart(resolved, new Date('2026-04-12T12:00:00'));
    expect(resized.duration_minutes).toBe(0);
  });
});

describe('applyResizeEnd', () => {
  it('moves end later, increases duration', () => {
    const resolved = {
      start: new Date('2026-04-12T10:00:00'),
      end: new Date('2026-04-12T11:00:00'),
      duration_minutes: 60,
    };
    const resized = applyResizeEnd(resolved, new Date('2026-04-12T12:30:00'));
    expect(resized.start.getHours()).toBe(10);
    expect(resized.end.getHours()).toBe(12);
    expect(resized.end.getMinutes()).toBe(30);
    expect(resized.duration_minutes).toBe(150);
  });

  it('clamps to zero duration when end passes start', () => {
    const resolved = {
      start: new Date('2026-04-12T10:00:00'),
      end: new Date('2026-04-12T11:00:00'),
      duration_minutes: 60,
    };
    const resized = applyResizeEnd(resolved, new Date('2026-04-12T09:00:00'));
    expect(resized.duration_minutes).toBe(0);
  });
});

describe('computeBreakSegments', () => {
  const h = (h, m = 0) => new Date(`2026-04-12T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
  const brk = (startH, startM, endH, endM) => ({ start: h(startH, startM), end: h(endH, endM) });
  const ms = (minutes) => minutes * 60000;

  describe('forward (start+duration)', () => {
    it('one break in middle — two segments, end pushed later', () => {
      // 9:00 start, 4h duration, break 11:00-11:30
      // Expected: [9:00-11:00, 11:30-13:30]
      const segs = computeBreakSegments(h(9), ms(240), [brk(11, 0, 11, 30)]);
      expect(segs).toHaveLength(2);
      expect(segs[0].segStart).toEqual(h(9));
      expect(segs[0].segEnd).toEqual(h(11));
      expect(segs[1].segStart).toEqual(h(11, 30));
      expect(segs[1].segEnd).toEqual(h(13, 30));
    });

    it('multiple breaks', () => {
      // 9:00 start, 4h, breaks 10:00-10:15 and 12:00-12:30
      // Seg1: 9:00-10:00 (60m), Seg2: 10:15-12:00 (105m), Seg3: 12:30-13:45 (75m)
      const segs = computeBreakSegments(h(9), ms(240), [brk(12, 0, 12, 30), brk(10, 0, 10, 15)]);
      expect(segs).toHaveLength(3);
      expect(segs[0].segEnd).toEqual(h(10));
      expect(segs[1].segStart).toEqual(h(10, 15));
      expect(segs[1].segEnd).toEqual(h(12));
      expect(segs[2].segStart).toEqual(h(12, 30));
      expect(segs[2].segEnd).toEqual(h(13, 45));
    });

    it('break at start pushes everything later', () => {
      // 9:00 start, 2h, break 9:00-9:30
      // Expected: single segment 9:30-11:30
      const segs = computeBreakSegments(h(9), ms(120), [brk(9, 0, 9, 30)]);
      expect(segs).toHaveLength(1);
      expect(segs[0].segStart).toEqual(h(9, 30));
      expect(segs[0].segEnd).toEqual(h(11, 30));
    });

    it('no overlapping breaks — single segment', () => {
      const segs = computeBreakSegments(h(9), ms(120), [brk(14, 0, 14, 30)]);
      expect(segs).toHaveLength(1);
      expect(segs[0].segStart).toEqual(h(9));
      expect(segs[0].segEnd).toEqual(h(11));
    });

    it('empty breaks array — single segment', () => {
      const segs = computeBreakSegments(h(9), ms(60), []);
      expect(segs).toHaveLength(1);
      expect(segs[0].segStart).toEqual(h(9));
      expect(segs[0].segEnd).toEqual(h(10));
    });
  });

  describe('backward (end+duration)', () => {
    it('one break in middle — two segments, start pushed earlier', () => {
      // end 17:00, 4h duration, break 14:00-14:30
      // Expected: [12:30-14:00, 14:30-17:00]
      const segs = computeBreakSegments(h(17), ms(240), [brk(14, 0, 14, 30)], 'backward');
      expect(segs).toHaveLength(2);
      expect(segs[0].segStart).toEqual(h(12, 30));
      expect(segs[0].segEnd).toEqual(h(14));
      expect(segs[1].segStart).toEqual(h(14, 30));
      expect(segs[1].segEnd).toEqual(h(17));
    });

    it('multiple breaks', () => {
      // end 17:00, 4h, breaks 14:00-14:15 and 15:30-16:00
      // From end backward: 16:00-17:00 (60m), 14:15-15:30 (75m), 12:55-14:00 (65m+40m=105m remaining... let me compute)
      // Remaining = 240m. Cursor = 17:00.
      // Break 15:30-16:00: gap 16:00-17:00 = 60m → seg. remaining=180. cursor=15:30
      // Break 14:00-14:15: gap 14:15-15:30 = 75m → seg. remaining=105. cursor=14:00
      // After breaks: 14:00 - 105m = 12:15 → seg [12:15-14:00]
      const segs = computeBreakSegments(h(17), ms(240), [brk(14, 0, 14, 15), brk(15, 30, 16, 0)], 'backward');
      expect(segs).toHaveLength(3);
      expect(segs[0].segStart).toEqual(h(12, 15));
      expect(segs[0].segEnd).toEqual(h(14));
      expect(segs[1].segStart).toEqual(h(14, 15));
      expect(segs[1].segEnd).toEqual(h(15, 30));
      expect(segs[2].segStart).toEqual(h(16));
      expect(segs[2].segEnd).toEqual(h(17));
    });

    it('break at end pushes start earlier', () => {
      // end 17:00, 2h, break 16:30-17:00
      // Expected: single segment 14:30-16:30
      const segs = computeBreakSegments(h(17), ms(120), [brk(16, 30, 17, 0)], 'backward');
      expect(segs).toHaveLength(1);
      expect(segs[0].segStart).toEqual(h(14, 30));
      expect(segs[0].segEnd).toEqual(h(16, 30));
    });

    it('no overlapping breaks — single segment', () => {
      const segs = computeBreakSegments(h(17), ms(120), [brk(8, 0, 8, 30)], 'backward');
      expect(segs).toHaveLength(1);
      expect(segs[0].segStart).toEqual(h(15));
      expect(segs[0].segEnd).toEqual(h(17));
    });
  });
});
