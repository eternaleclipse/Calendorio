import { describe, it, expect } from 'vitest';
import { formatLine } from '../../src/utils/log-ops.js';

describe('formatLine', () => {
  it('produces "[timestamp] [LEVEL  ] [module] message" shape', () => {
    const line = formatLine('INFO', 'mod', 'hello');
    // Timestamp: YYYY-MM-DD HH:MM:SS.mmm  (23 chars inside the brackets)
    expect(line).toMatch(
      /^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}\] \[INFO   \] \[mod\] hello$/,
    );
  });

  it('pads short level tags to width 7', () => {
    expect(formatLine('OK', 'mod', 'm')).toContain('[OK     ]');     // 2 + 5 spaces
    expect(formatLine('WARN', 'mod', 'm')).toContain('[WARN   ]');   // 4 + 3 spaces
    expect(formatLine('DETAIL', 'mod', 'm')).toContain('[DETAIL ]'); // 6 + 1 space
  });

  it('leaves level tags of length ≥ 7 unpadded', () => {
    expect(formatLine('VERYLONG', 'mod', 'm')).toContain('[VERYLONG]');
  });

  it('preserves the message verbatim (special chars, double spaces)', () => {
    const msg = '  GET /api/file?path=x  ';
    const line = formatLine('INFO', 'http', msg);
    expect(line.endsWith(msg)).toBe(true);
  });

  it('preserves module name verbatim', () => {
    expect(formatLine('INFO', 'my-mod', 'm')).toContain('[my-mod]');
  });
});
