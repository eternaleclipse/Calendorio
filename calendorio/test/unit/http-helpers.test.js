import { describe, it, expect } from 'vitest';
import path from 'path';
import { safePath } from '../../src/browser/http-helpers.js';

// Absolute base path — safePath does no I/O, so the directory need not exist.
const BASE = path.resolve('/tmp/calendorio-safepath-test');

describe('safePath — rejection cases', () => {
  it('rejects empty / null / undefined relative', () => {
    expect(safePath(BASE, '')).toBeNull();
    expect(safePath(BASE, null)).toBeNull();
    expect(safePath(BASE, undefined)).toBeNull();
  });

  it('rejects relative containing a null byte', () => {
    expect(safePath(BASE, 'foo\0bar')).toBeNull();
  });

  it('rejects relative containing ".."', () => {
    expect(safePath(BASE, '..')).toBeNull();
    expect(safePath(BASE, '../escape')).toBeNull();
    expect(safePath(BASE, '../../etc/passwd')).toBeNull();
    expect(safePath(BASE, 'sub/../foo')).toBeNull();
  });

  it('rejects absolute path that escapes the base', () => {
    expect(safePath(BASE, '/etc/passwd')).toBeNull();
  });

  it('rejects sibling-prefix attack (base + suffix is a different dir)', () => {
    // resolved = BASE + '-evil', which starts with BASE textually but is not inside it
    expect(safePath(BASE, BASE + '-evil/file')).toBeNull();
  });
});

describe('safePath — accept cases', () => {
  it('accepts a simple filename', () => {
    expect(safePath(BASE, 'foo.txt')).toBe(path.join(BASE, 'foo.txt'));
  });

  it('accepts a nested relative path', () => {
    expect(safePath(BASE, 'sub/foo.txt')).toBe(path.join(BASE, 'sub/foo.txt'));
  });

  it('accepts an absolute path that resolves inside the base', () => {
    const inside = path.join(BASE, 'inside.txt');
    expect(safePath(BASE, inside)).toBe(inside);
  });

  it('accepts "." (resolves to the base itself)', () => {
    expect(safePath(BASE, '.')).toBe(BASE);
  });
});
