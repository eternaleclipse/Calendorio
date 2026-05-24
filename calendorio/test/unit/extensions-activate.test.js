// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Validates that every built-in extension folder:
 *   1. Has a valid config.json with correct schema
 *   2. Exports an `activate` function from main.js (if main.js exists)
 *   3. Declares only dependencies that exist as extension folders
 *   4. Has valid style.css if present
 *
 * Does NOT call activate() — that would require a full app environment.
 * The dynamic import itself is a meaningful test: it validates the entire
 * import graph (every transitive import must resolve).
 */

const EXT_DIR = path.resolve(process.cwd(), 'src', 'frontend', 'js', 'extensions');

const extFolders = fs.readdirSync(EXT_DIR, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(EXT_DIR, d.name, 'config.json')))
  .map(d => d.name);
const extNames = new Set(extFolders);

describe('built-in extensions', () => {
  for (const name of extFolders) {
    const folder = path.join(EXT_DIR, name);
    const configPath = path.join(folder, 'config.json');
    const mainPath = path.join(folder, 'main.js');
    const hasMain = fs.existsSync(mainPath);

    it(`${name}: has valid config.json`, () => {
      const raw = fs.readFileSync(configPath, 'utf-8');
      const config = JSON.parse(raw);
      expect(typeof config.name).toBe('string');
      if (config.dependencies !== undefined) {
        expect(Array.isArray(config.dependencies)).toBe(true);
        for (const dep of config.dependencies) {
          expect(typeof dep).toBe('string');
        }
      }
      if (config.optionalDependencies !== undefined) {
        expect(Array.isArray(config.optionalDependencies)).toBe(true);
        for (const dep of config.optionalDependencies) {
          expect(typeof dep).toBe('string');
        }
      }
      if (config.version !== undefined) {
        expect(typeof config.version).toBe('string');
      }
      if (config.minCalendorioVersion !== undefined) {
        expect(typeof config.minCalendorioVersion).toBe('string');
      }
    });

    if (hasMain) {
      it(`${name}: imports without errors and exports activate`, async () => {
        const url = 'file://' + mainPath;
        const mod = await import(url);
        // All main.js files should export activate
        expect(typeof mod.activate).toBe('function');
      });
    } else {
      it(`${name}: has no main.js (deps-only extension)`, () => {
        // Verify it has dependencies — a deps-only extension without deps is pointless
        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        expect(config.dependencies?.length).toBeGreaterThan(0);
      });
    }

    it(`${name}: declared dependencies exist as extension folders`, () => {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      for (const dep of config.dependencies ?? []) {
        expect(extNames.has(dep), `dependency "${dep}" of "${name}" not found`).toBe(true);
      }
      for (const dep of config.optionalDependencies ?? []) {
        expect(extNames.has(dep), `optional dependency "${dep}" of "${name}" not found`).toBe(true);
      }
    });

    it(`${name}: style.css is valid if present`, () => {
      const cssPath = path.join(folder, 'style.css');
      if (fs.existsSync(cssPath)) {
        const content = fs.readFileSync(cssPath, 'utf-8');
        expect(typeof content).toBe('string');
        expect(content.length).toBeGreaterThan(0);
      }
    });
  }
});
