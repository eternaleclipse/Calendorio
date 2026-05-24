import { describe, it, expect } from 'vitest';
import {
  fuzzyMatch, fuzzyScore, fuzzyFilter, highlightFuzzy,
} from '../../src/frontend/js/util/fuzzy.js';

describe('fuzzyMatch', () => {
  it('matches when all chars appear in order', () => {
    expect(fuzzyMatch('Calendar App', 'cal ap')).toBe(true);
  });

  it('rejects when chars are missing', () => {
    expect(fuzzyMatch('Calendar', 'caz')).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(fuzzyMatch('Hello World', 'hw')).toBe(true);
    expect(fuzzyMatch('Hello World', 'HW')).toBe(true);
  });

  it('empty query matches anything', () => {
    expect(fuzzyMatch('anything', '')).toBe(true);
  });

  it('single char matches', () => {
    expect(fuzzyMatch('abc', 'b')).toBe(true);
    expect(fuzzyMatch('abc', 'z')).toBe(false);
  });

  it('rejects when chars appear in wrong order', () => {
    expect(fuzzyMatch('abc', 'ba')).toBe(false);
  });
});

describe('fuzzyScore', () => {
  it('returns 0 for empty query', () => {
    expect(fuzzyScore('anything', '')).toBe(0);
  });

  it('returns Infinity for no match', () => {
    expect(fuzzyScore('abc', 'xyz')).toBe(Infinity);
  });

  it('exact contiguous substring gets best (negative) score', () => {
    const score = fuzzyScore('Calendar App', 'calendar');
    expect(score).toBeLessThan(0);
  });

  it('contiguous match scores better than scattered', () => {
    const contiguous = fuzzyScore('Calendar', 'cal');
    const scattered = fuzzyScore('c.a.l...endar', 'cal');
    expect(contiguous).toBeLessThan(scattered);
  });

  it('longer contiguous match gets better (more negative) score', () => {
    const short = fuzzyScore('Calendar', 'ca');
    const long = fuzzyScore('Calendar', 'calen');
    expect(long).toBeLessThan(short);
  });
});

describe('fuzzyFilter', () => {
  it('returns all items for empty query', () => {
    const items = ['a', 'b', 'c'];
    expect(fuzzyFilter(items, '')).toEqual(items);
  });

  it('filters out non-matching items', () => {
    const items = ['apple', 'banana', 'apricot'];
    const result = fuzzyFilter(items, 'ap');
    expect(result).toContain('apple');
    expect(result).toContain('apricot');
    expect(result).not.toContain('banana');
  });

  it('sorts by score (best match first)', () => {
    const items = ['a_p_p_l_e', 'apple', 'application'];
    const result = fuzzyFilter(items, 'apple');
    // exact contiguous 'apple' should be first
    expect(result[0]).toBe('apple');
  });

  it('works with custom getStr accessor', () => {
    const items = [
      { name: 'Search' },
      { name: 'Open settings' },
      { name: 'Quit' },
    ];
    const result = fuzzyFilter(items, 'se', item => item.name);
    expect(result.length).toBe(2);
    expect(result.map(r => r.name)).toContain('Search');
    expect(result.map(r => r.name)).toContain('Open settings');
  });
});

describe('highlightFuzzy', () => {
  it('returns escaped string for empty query', () => {
    expect(highlightFuzzy('hello', '')).toBe('hello');
  });

  it('wraps matched chars in <mark> tags', () => {
    const result = highlightFuzzy('Calendar', 'cl');
    expect(result).toContain('<mark>');
    expect(result).toContain('C');
  });

  it('escapes HTML special characters', () => {
    const result = highlightFuzzy('<script>', '');
    expect(result).toBe('&lt;script&gt;');
  });

  it('escapes HTML in matched content too', () => {
    const result = highlightFuzzy('a<b', 'a');
    expect(result).toContain('&lt;');
    expect(result).toContain('<mark>');
  });

  it('handles regex mode', () => {
    const result = highlightFuzzy('hello world', 'world', true);
    expect(result).toBe('hello <mark>world</mark>');
  });

  it('handles invalid regex gracefully', () => {
    const result = highlightFuzzy('hello', '[invalid', true);
    expect(result).toBe('hello');
  });

  it('groups consecutive matched chars into single mark tag', () => {
    const result = highlightFuzzy('abcdef', 'abc');
    // 'abc' are consecutive → one <mark>abc</mark> block
    expect(result).toBe('<mark>abc</mark>def');
  });
});
