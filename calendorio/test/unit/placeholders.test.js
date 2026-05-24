import { describe, it, expect } from 'vitest';
import { expandPlaceholders } from '../../src/frontend/js/util/placeholders.js';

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

  describe('multi-operation expressions', () => {
    it('evaluates multiply then add', () => {
      // displayIndex=2, 2*3+2=8
      expect(expandPlaceholders('Item {{%d * 3 + 2}}', 2, 1, date)).toBe('Item 8');
    });

    it('evaluates add then multiply (no left-to-right override)', () => {
      // displayIndex=2, 2+3*2=8 (multiplication first)
      expect(expandPlaceholders('Item {{%d + 3 * 2}}', 2, 1, date)).toBe('Item 8');
    });

    it('respects parentheses over precedence', () => {
      // displayIndex=2, (2+3)*2=10
      expect(expandPlaceholders('Item {{(%d + 3) * 2}}', 2, 1, date)).toBe('Item 10');
    });

    it('handles deeply nested parentheses', () => {
      // displayIndex=3, ((3+1)*2)%5 = 8%5 = 3
      expect(expandPlaceholders('Item {{((%d + 1) * 2) % 5}}', 3, 1, date)).toBe('Item 3');
    });
  });

  describe('unary minus', () => {
    it('negates a number', () => {
      // displayIndex=3, -3 = -3
      expect(expandPlaceholders('Item {{-%d}}', 3, 1, date)).toBe('Item -3');
    });

    it('negates a parenthesized expression', () => {
      // displayIndex=2, -(2+3) = -5
      expect(expandPlaceholders('Item {{-(%d + 3)}}', 2, 1, date)).toBe('Item -5');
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

  describe('function calls — name lookups', () => {
    it('day_name(n) returns full weekday (0=Monday)', () => {
      expect(expandPlaceholders('{{day_name(0)}}', 1, 1, date)).toBe('Monday');
      expect(expandPlaceholders('{{day_name(1)}}', 1, 1, date)).toBe('Tuesday');
      expect(expandPlaceholders('{{day_name(4)}}', 1, 1, date)).toBe('Friday');
      expect(expandPlaceholders('{{day_name(6)}}', 1, 1, date)).toBe('Sunday');
    });

    it('day_name_short(n) returns short weekday', () => {
      expect(expandPlaceholders('{{day_name_short(0)}}', 1, 1, date)).toBe('Mon');
      expect(expandPlaceholders('{{day_name_short(2)}}', 1, 1, date)).toBe('Wed');
      expect(expandPlaceholders('{{day_name_short(6)}}', 1, 1, date)).toBe('Sun');
    });

    it('day_short_name(n) is an alias for day_name_short', () => {
      expect(expandPlaceholders('{{day_short_name(0)}}', 1, 1, date)).toBe('Mon');
      expect(expandPlaceholders('{{day_short_name(4)}}', 1, 1, date)).toBe('Fri');
    });

    it('month_name(n) returns full month (0=January)', () => {
      expect(expandPlaceholders('{{month_name(0)}}', 1, 1, date)).toBe('January');
      expect(expandPlaceholders('{{month_name(3)}}', 1, 1, date)).toBe('April');
      expect(expandPlaceholders('{{month_name(11)}}', 1, 1, date)).toBe('December');
    });

    it('month_name_short(n) returns short month', () => {
      expect(expandPlaceholders('{{month_name_short(0)}}', 1, 1, date)).toBe('Jan');
      expect(expandPlaceholders('{{month_name_short(5)}}', 1, 1, date)).toBe('Jun');
      expect(expandPlaceholders('{{month_name_short(11)}}', 1, 1, date)).toBe('Dec');
    });

    it('accepts arithmetic expressions as arguments', () => {
      // displayIndex=1, (1+1)%7 = 2 → Wednesday
      expect(expandPlaceholders('{{day_name_short((%d + 1) % 7)}}', 1, 1, date)).toBe('Wed');
    });

    it('accepts %d directly as argument', () => {
      // displayIndex=3 → 3%12=3 → April
      expect(expandPlaceholders('{{month_name(%d)}}', 3, 1, date)).toBe('April');
    });

    it('handles complex nested expressions', () => {
      // displayIndex=5, (5*2+1)%7 = 11%7 = 4 → Friday
      expect(expandPlaceholders('{{day_name(%d * 2 + 1)}}', 5, 1, date)).toBe('Friday');
    });
  });

  describe('function calls — formatting', () => {
    it('yyyy(n) formats as year', () => {
      // displayIndex=1, 2026+1=2027
      expect(expandPlaceholders('{{yyyy(2026 + %d)}}', 1, 1, date)).toBe('2027');
      expect(expandPlaceholders('{{yyyy(2030)}}', 1, 1, date)).toBe('2030');
    });

    it('yy(n) formats as 2-digit year (auto mod 100)', () => {
      expect(expandPlaceholders('{{yy(2027)}}', 1, 1, date)).toBe('27');
      expect(expandPlaceholders('{{yy(2100)}}', 1, 1, date)).toBe('00');
      expect(expandPlaceholders('{{yy(5)}}', 1, 1, date)).toBe('05');
    });

    it('mm(n) formats as zero-padded month (1-based mod 12)', () => {
      expect(expandPlaceholders('{{mm(1)}}', 1, 1, date)).toBe('01');
      expect(expandPlaceholders('{{mm(12)}}', 1, 1, date)).toBe('12');
      expect(expandPlaceholders('{{mm(3)}}', 1, 1, date)).toBe('03');
    });

    it('m(n) formats as month number (1-based mod 12)', () => {
      expect(expandPlaceholders('{{m(1)}}', 1, 1, date)).toBe('1');
      expect(expandPlaceholders('{{m(12)}}', 1, 1, date)).toBe('12');
    });

    it('dd(n) formats as zero-padded day (1-based mod 31)', () => {
      expect(expandPlaceholders('{{dd(5)}}', 1, 1, date)).toBe('05');
      expect(expandPlaceholders('{{dd(31)}}', 1, 1, date)).toBe('31');
    });

    it('d(n) formats as day number (1-based mod 31)', () => {
      expect(expandPlaceholders('{{d(5)}}', 1, 1, date)).toBe('5');
      expect(expandPlaceholders('{{d(31)}}', 1, 1, date)).toBe('31');
    });

    it('week_number(n) formats as plain integer', () => {
      expect(expandPlaceholders('{{week_number(16)}}', 1, 1, date)).toBe('16');
      expect(expandPlaceholders('{{week_number(%d + 10)}}', 5, 1, date)).toBe('15');
    });
  });

  describe('weekStartDay parameter', () => {
    it('default (0=Monday): day_name(0) = Monday', () => {
      expect(expandPlaceholders('{{day_name(0)}}', 1, 1, date)).toBe('Monday');
      expect(expandPlaceholders('{{day_name(0)}}', 1, 1, date, 0)).toBe('Monday');
    });

    it('weekStartDay=6 (Sunday): day_name(0) = Sunday', () => {
      expect(expandPlaceholders('{{day_name(0)}}', 1, 1, date, 6)).toBe('Sunday');
      expect(expandPlaceholders('{{day_name(1)}}', 1, 1, date, 6)).toBe('Monday');
      expect(expandPlaceholders('{{day_name(6)}}', 1, 1, date, 6)).toBe('Saturday');
    });

    it('weekStartDay=5 (Saturday): day_name(0) = Saturday', () => {
      expect(expandPlaceholders('{{day_name(0)}}', 1, 1, date, 5)).toBe('Saturday');
    });

    it('affects day_name_short and day_short_name equally', () => {
      expect(expandPlaceholders('{{day_name_short(0)}}', 1, 1, date, 6)).toBe('Sun');
      expect(expandPlaceholders('{{day_short_name(0)}}', 1, 1, date, 6)).toBe('Sun');
    });

    it('does NOT affect named {{day_name}} (always uses actual date)', () => {
      // Wednesday regardless of weekStartDay
      expect(expandPlaceholders('{{day_name}}', 1, 1, date, 6)).toBe('Wednesday');
      expect(expandPlaceholders('{{day_name}}', 1, 1, date, 0)).toBe('Wednesday');
    });

    it('does not affect month functions', () => {
      expect(expandPlaceholders('{{month_name(0)}}', 1, 1, date, 6)).toBe('January');
    });
  });

  describe('smart modulus (auto-wrap)', () => {
    it('wraps day_name index > 6', () => {
      expect(expandPlaceholders('{{day_name(7)}}', 1, 1, date)).toBe('Monday');    // 7%7=0
      expect(expandPlaceholders('{{day_name(10)}}', 1, 1, date)).toBe('Thursday'); // 10%7=3
    });

    it('wraps negative day_name index', () => {
      expect(expandPlaceholders('{{day_name(-1)}}', 1, 1, date)).toBe('Sunday');   // eucMod(-1,7)=6
      expect(expandPlaceholders('{{day_name(-7)}}', 1, 1, date)).toBe('Monday');   // eucMod(-7,7)=0
    });

    it('wraps month_name index > 11', () => {
      expect(expandPlaceholders('{{month_name(12)}}', 1, 1, date)).toBe('January'); // 12%12=0
      expect(expandPlaceholders('{{month_name(14)}}', 1, 1, date)).toBe('March');   // 14%12=2
    });

    it('wraps negative month_name index', () => {
      expect(expandPlaceholders('{{month_name(-1)}}', 1, 1, date)).toBe('December'); // eucMod(-1,12)=11
    });

    it('wraps m/mm past 12 (1-based)', () => {
      expect(expandPlaceholders('{{m(13)}}', 1, 1, date)).toBe('1');   // 13 wraps to 1
      expect(expandPlaceholders('{{mm(13)}}', 1, 1, date)).toBe('01');
      expect(expandPlaceholders('{{m(0)}}', 1, 1, date)).toBe('12');   // 0 wraps to 12
      expect(expandPlaceholders('{{mm(0)}}', 1, 1, date)).toBe('12');
    });

    it('wraps d/dd past 31 (1-based)', () => {
      expect(expandPlaceholders('{{d(32)}}', 1, 1, date)).toBe('1');   // 32 wraps to 1
      expect(expandPlaceholders('{{dd(32)}}', 1, 1, date)).toBe('01');
      expect(expandPlaceholders('{{d(0)}}', 1, 1, date)).toBe('31');   // 0 wraps to 31
      expect(expandPlaceholders('{{dd(0)}}', 1, 1, date)).toBe('31');
    });

    it('wraps yy past 100', () => {
      expect(expandPlaceholders('{{yy(100)}}', 1, 1, date)).toBe('00');
      expect(expandPlaceholders('{{yy(2100)}}', 1, 1, date)).toBe('00');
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

    it('combines function call and bare %d', () => {
      const result = expandPlaceholders('Day {{day_name(%d % 7)}} (#%d)', 3, 1, date);
      expect(result).toBe('Day Thursday (#3)');
    });

    it('combines function call and named placeholder', () => {
      const result = expandPlaceholders('{{month_name(3)}} {{yyyy}}', 1, 1, date);
      expect(result).toBe('April 2026');
    });
  });

  describe('security', () => {
    it('rejects eval attempts', () => {
      expect(expandPlaceholders('{{eval("alert(1)")}}', 1, 1, date)).toBe('{{eval("alert(1)")}}');
    });

    it('rejects Function constructor', () => {
      expect(expandPlaceholders('{{Function("return 1")()}}', 1, 1, date)).toBe('{{Function("return 1")()}}');
    });

    it('rejects unknown function names', () => {
      expect(expandPlaceholders('{{foo(1)}}', 1, 1, date)).toBe('{{foo(1)}}');
    });

    it('rejects variable access', () => {
      expect(expandPlaceholders('{{window}}', 1, 1, date)).toBe('{{window}}');
    });

    it('rejects string concatenation', () => {
      expect(expandPlaceholders('{{"a" + "b"}}', 1, 1, date)).toBe('{{"a" + "b"}}');
    });

    it('rejects dot property access', () => {
      expect(expandPlaceholders('{{console.log(1)}}', 1, 1, date)).toBe('{{console.log(1)}}');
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

    it('handles division by zero gracefully', () => {
      expect(expandPlaceholders('{{%d / 0}}', 3, 1, date)).toBe('0');
      expect(expandPlaceholders('{{%d % 0}}', 3, 1, date)).toBe('0');
    });

    it('handles expression with only a literal number', () => {
      expect(expandPlaceholders('{{42}}', 1, 1, date)).toBe('42');
    });
  });
});
