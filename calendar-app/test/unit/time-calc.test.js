import { describe, it, expect } from 'vitest';
import {
  resolveTime,
  snapToGrid,
  applyMove,
  applyResizeStart,
  applyResizeEnd,
} from '../../frontend/js/util/time-calc.js';
import { DEFINED_BY } from '../../frontend/js/consts.js';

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
