import { describe, it, expect } from 'vitest';
import { ndayWindowStart, addDays } from '../../src/frontend/js/util/date.js';

// ndayWindowStart uses a module-level sessionToday (date when the module was loaded).
// Since Vitest loads the module once per run, sessionToday is "today" for all tests.
// We derive expected values relative to that same anchor.
const sessionToday = new Date();
sessionToday.setHours(0, 0, 0, 0);

/** Helper: day offset from sessionToday. */
function day(offset) {
  return addDays(sessionToday, offset);
}

function dayOffset(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return Math.round((d - sessionToday) / 86400000);
}

describe('ndayWindowStart', () => {
  describe('shift=0 (backward-compatible with old fixedWindowStart)', () => {
    it('returns sessionToday when anchorDate is today', () => {
      const start = ndayWindowStart(sessionToday, 5);
      expect(dayOffset(start)).toBe(0);
    });

    it('returns sessionToday for any day in the first block', () => {
      expect(dayOffset(ndayWindowStart(day(0), 5))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(1), 5))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(4), 5))).toBe(0);
    });

    it('jumps to next block at boundary', () => {
      expect(dayOffset(ndayWindowStart(day(5), 5))).toBe(5);
      expect(dayOffset(ndayWindowStart(day(9), 5))).toBe(5);
      expect(dayOffset(ndayWindowStart(day(10), 5))).toBe(10);
    });

    it('handles negative offsets (past dates)', () => {
      expect(dayOffset(ndayWindowStart(day(-1), 5))).toBe(-5);
      expect(dayOffset(ndayWindowStart(day(-5), 5))).toBe(-5);
      expect(dayOffset(ndayWindowStart(day(-6), 5))).toBe(-10);
    });

    it('works with different block sizes', () => {
      expect(dayOffset(ndayWindowStart(day(0), 3))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(2), 3))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(3), 3))).toBe(3);
      expect(dayOffset(ndayWindowStart(day(6), 7))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(7), 7))).toBe(7);
    });
  });

  describe('shift slides all blocks', () => {
    it('shift=1 slides all blocks forward by 1', () => {
      // Blocks: [1,5], [6,10], [11,15], ...
      expect(dayOffset(ndayWindowStart(day(0), 5, 1))).toBe(-4); // day 0 is in block [-4, 0]
      expect(dayOffset(ndayWindowStart(day(1), 5, 1))).toBe(1);  // day 1 starts a new block
      expect(dayOffset(ndayWindowStart(day(5), 5, 1))).toBe(1);
      expect(dayOffset(ndayWindowStart(day(6), 5, 1))).toBe(6);
    });

    it('shift=-1 slides all blocks back by 1', () => {
      // Blocks: [-1,3], [4,8], [9,13], ...
      expect(dayOffset(ndayWindowStart(day(0), 5, -1))).toBe(-1);
      expect(dayOffset(ndayWindowStart(day(3), 5, -1))).toBe(-1);
      expect(dayOffset(ndayWindowStart(day(4), 5, -1))).toBe(4);
    });

    it('preserves relative position after shift+navigate', () => {
      // Simulates: currentDate=day(2), shift=0 -> position in block
      const block0 = ndayWindowStart(day(2), 5, 0);
      const pos0 = dayOffset(day(2)) - dayOffset(block0); // position 2

      // After shift+1 and navigate+1: currentDate=day(3), shift=1
      const block1 = ndayWindowStart(day(3), 5, 1);
      const pos1 = dayOffset(day(3)) - dayOffset(block1);

      expect(pos0).toBe(pos1); // same relative position
    });

    it('large shift values work correctly', () => {
      const start = ndayWindowStart(day(12), 5, 100);
      // Blocks with shift=100: ..., [96,100], [101,105], [106,110], [111,115], ...
      // day 12: shiftedDiff = 12-100 = -88, windowOffset = floor(-88/5)*5 = -90
      // start = session + (-90 + 100) = session + 10
      expect(dayOffset(start)).toBe(10);
    });
  });

  describe('block size = 1', () => {
    it('always returns the anchor date itself', () => {
      expect(dayOffset(ndayWindowStart(day(0), 1))).toBe(0);
      expect(dayOffset(ndayWindowStart(day(5), 1))).toBe(5);
      expect(dayOffset(ndayWindowStart(day(-3), 1))).toBe(-3);
    });

    it('shift offsets by exactly shift days', () => {
      expect(dayOffset(ndayWindowStart(day(5), 1, 2))).toBe(5);
      expect(dayOffset(ndayWindowStart(day(5), 1, -1))).toBe(5);
    });
  });
});
