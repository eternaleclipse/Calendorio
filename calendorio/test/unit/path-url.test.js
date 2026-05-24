import { describe, it, expect } from 'vitest';
import { pathToUrlSegment } from '../../src/utils/path-url.js';

describe('pathToUrlSegment', () => {
  it('converts a single backslash', () => {
    expect(pathToUrlSegment('a\\b')).toBe('a/b');
  });

  it('converts multiple backslashes', () => {
    expect(pathToUrlSegment('a\\b\\c\\d')).toBe('a/b/c/d');
  });

  it('leaves forward slashes alone', () => {
    expect(pathToUrlSegment('a/b/c')).toBe('a/b/c');
  });

  it('handles mixed separators', () => {
    expect(pathToUrlSegment('a\\b/c\\d')).toBe('a/b/c/d');
  });

  it('handles empty string', () => {
    expect(pathToUrlSegment('')).toBe('');
  });

  it('leaves a leading slash intact', () => {
    expect(pathToUrlSegment('/abs\\path')).toBe('/abs/path');
  });
});
