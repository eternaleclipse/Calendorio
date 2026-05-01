// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Validates that every built-in extension:
 *   1. Exports an `activate` function
 *   2. Declares only dependencies that exist as files
 *
 * Does NOT call activate() — that would require a full app environment.
 * The dynamic import itself is a meaningful test: it validates the entire
 * import graph (every transitive import must resolve).
 */

const EXT_DIR = path.resolve(process.cwd(), 'frontend', 'js', 'extensions');

const extFiles = fs.readdirSync(EXT_DIR).filter(f => f.endsWith('.js'));
const extNames = new Set(extFiles.map(f => f.replace(/\.js$/, '')));

describe('built-in extensions', () => {
  for (const file of extFiles) {
    const name = file.replace(/\.js$/, '');

    it(`${name}: imports without errors and exports activate (if extension)`, async () => {
      const url = 'file://' + path.join(EXT_DIR, file);
      const mod = await import(url);
      // Files in the extensions directory may be helper modules (e.g.
      // search_panel_ui) rather than extensions. True extensions export
      // activate(); helpers are validated by their import graph resolving.
      if (typeof mod.activate !== 'undefined') {
        expect(typeof mod.activate).toBe('function');
      }
    });

    it(`${name}: declared dependencies exist as extension files`, async () => {
      const url = 'file://' + path.join(EXT_DIR, file);
      const mod = await import(url);
      if (!mod.dependencies) return; // no dependencies declared — OK
      expect(Array.isArray(mod.dependencies)).toBe(true);
      for (const dep of mod.dependencies) {
        expect(extNames.has(dep), `dependency "${dep}" of "${name}" not found`).toBe(true);
      }
    });
  }
});
