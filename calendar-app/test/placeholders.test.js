import { describe, it, expect } from 'vitest';
import { expandPlaceholders } from '../frontend/js/util/placeholders.js';

describe('expandPlaceholders', () => {
  // Wednesday, 2026-04-15
  const date = new Date(2026, 3, 15);

  describe('bare %d', () => {
    it('replaces with display index (default startingIndex=1)', () => {
      expect(expandPlaceholders('Lesson %d', 1, 1, date)).toBe('Lesson 1');
      expect(expandPlaceholders('Lesson %d', 3, 1, date)).toBe('Lesson 3');
    });

    it('applies startingIndex offset', () => {
      // nthOccurrence=1, startingIndex=5 → displayIndex = (1-1)+5 = 5
      expect(expandPlaceholders('Lesson %d', 1, 5, date)).toBe('Lesson 5');
      // nthOccurrence=3, startingIndex=5 → displayIndex = (3-1)+5 = 7
      expect(expandPlaceholders('Lesson %d', 3, 5, date)).toBe('Lesson 7');
    });
  });

  describe('arithmetic expressions {{%d + N}}', () => {
    it('evaluates addition', () => {
      expect(expandPlaceholders('Item {{%d + 2}}', 1, 1, date)).toBe('Item 3');
    });

    it('evaluates subtraction', () => {
      expect(expandPlaceholders('Item {{%d - 1}}', 3, 1, date)).toBe('Item 2');
    });

    it('evaluates multiplication', () => {
      expect(expandPlaceholders('Item {{%d * 2}}', 2, 1, date)).toBe('Item 4');
    });

    it('evaluates modulo', () => {
      expect(expandPlaceholders('Item {{%d % 3}}', 5, 1, date)).toBe('Item 2');
    });

    it('combines with startingIndex', () => {
      // nthOccurrence=3, startingIndex=5 → displayIndex=7, 7+2=9
      expect(expandPlaceholders('Item {{%d + 2}}', 3, 5, date)).toBe('Item 9');
    });

    it('truncates to integer', () => {
      expect(expandPlaceholders('Item {{%d / 2}}', 3, 1, date)).toBe('Item 1');
    });

    it('handles parentheses', () => {
      expect(expandPlaceholders('Item {{(%d + 3) % 7}}', 4, 1, date)).toBe('Item 0');
    });
  });

  describe('named placeholders', () => {
    it('expands {{week_number}}', () => {
      const result = expandPlaceholders('Week {{week_number}}', 1, 1, date);
      expect(result).toMatch(/^Week \d+$/);
    });

    it('expands {{yyyy}}', () => {
      expect(expandPlaceholders('Year {{yyyy}}', 1, 1, date)).toBe('Year 2026');
    });

    it('expands {{yy}}', () => {
      expect(expandPlaceholders('Year {{yy}}', 1, 1, date)).toBe('Year 26');
    });

    it('expands {{mm}} with zero-padding', () => {
      expect(expandPlaceholders('Month {{mm}}', 1, 1, date)).toBe('Month 04');
    });

    it('expands {{m}} without padding', () => {
      expect(expandPlaceholders('Month {{m}}', 1, 1, date)).toBe('Month 4');
    });

    it('expands {{dd}} with zero-padding', () => {
      expect(expandPlaceholders('Day {{dd}}', 1, 1, date)).toBe('Day 15');
    });

    it('expands {{d}} without padding', () => {
      expect(expandPlaceholders('Day {{d}}', 1, 1, date)).toBe('Day 15');
    });

    it('expands {{day_name}}', () => {
      expect(expandPlaceholders('{{day_name}}', 1, 1, date)).toBe('Wednesday');
    });

    it('expands {{day_short_name}}', () => {
      expect(expandPlaceholders('{{day_short_name}}', 1, 1, date)).toBe('Wed');
    });
  });

  describe('mixed placeholders', () => {
    it('combines %d and named', () => {
      const result = expandPlaceholders('Lesson %d on {{day_name}}', 3, 1, date);
      expect(result).toBe('Lesson 3 on Wednesday');
    });

    it('combines arithmetic and named', () => {
      const result = expandPlaceholders('Week {{week_number}} - Item {{%d + 2}}', 1, 1, date);
      expect(result).toMatch(/^Week \d+ - Item 3$/);
    });
  });

  describe('edge cases', () => {
    it('returns empty/null title unchanged', () => {
      expect(expandPlaceholders('', 1, 1, date)).toBe('');
      expect(expandPlaceholders(null, 1, 1, date)).toBe(null);
    });

    it('returns title without placeholders unchanged', () => {
      expect(expandPlaceholders('Regular Event', 1, 1, date)).toBe('Regular Event');
    });

    it('leaves unknown {{expressions}} unchanged', () => {
      expect(expandPlaceholders('{{unknown}}', 1, 1, date)).toBe('{{unknown}}');
    });

    it('handles date passed as string', () => {
      expect(expandPlaceholders('{{yyyy}}', 1, 1, '2026-04-15')).toBe('2026');
    });
  });
});
