import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { DEFAULT_EVENT } from '../../frontend/js/shared/consts.js';

/**
 * Validates that the Python CLI's DEFAULT_EVENT dict has the same keys
 * as the JS DEFAULT_EVENT in shared/consts.js.
 *
 * JS DEFAULT_EVENT is the single source of truth.
 * If this test fails, update the Python dict in cli/calendorio.py to match.
 */

const PY_CLI_PATH = path.resolve(process.cwd(), 'cli', 'calendorio.py');

describe('event schema consistency', () => {
  const jsKeys = Object.keys(DEFAULT_EVENT).sort();

  it('Python DEFAULT_EVENT has the same keys as JS DEFAULT_EVENT', () => {
    const py = fs.readFileSync(PY_CLI_PATH, 'utf-8');

    // Extract the DEFAULT_EVENT block (from "DEFAULT_EVENT = {" to the closing "}")
    const blockMatch = py.match(/DEFAULT_EVENT\s*=\s*\{([\s\S]*?)\n\}/);
    expect(blockMatch, 'Could not find DEFAULT_EVENT dict in calendorio.py').toBeTruthy();

    // Extract all 'key_name': patterns from the block
    const pyKeysRaw = [...blockMatch[1].matchAll(/'([a-z_]+)'\s*:/g)].map(m => m[1]);
    expect(pyKeysRaw.length, 'No keys extracted from Python DEFAULT_EVENT').toBeGreaterThan(0);

    // Check for accidental duplicate keys in the Python source
    expect(pyKeysRaw.length, 'Duplicate keys in Python DEFAULT_EVENT').toBe(new Set(pyKeysRaw).size);

    const pyKeys = [...pyKeysRaw].sort();
    expect(pyKeys).toEqual(jsKeys);
  });
});
