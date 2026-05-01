import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { getExtensionUrls, resolveUserExtDir } from '../../utils/extensions-loader.js';

/**
 * Tests for the extension dependency resolver and URL builder.
 * Uses temp directories with stub extension files to exercise the loader
 * without depending on the real extension set.
 */

let tmpDir;
let appDir;
let dataDir;
let extDir;

function stubExtension(name, { dependencies = null, optionalDependencies = null } = {}) {
  let src = 'export function activate() {}\n';
  if (optionalDependencies) {
    const optDepList = optionalDependencies.map(d => `'${d}'`).join(', ');
    src = `export const optionalDependencies = [${optDepList}];\n` + src;
  }
  if (dependencies) {
    const depList = dependencies.map(d => `'${d}'`).join(', ');
    src = `export const dependencies = [${depList}];\n` + src;
  }
  fs.writeFileSync(path.join(extDir, name + '.js'), src);
}

function writeExtensionsJson(entries) {
  fs.writeFileSync(
    path.join(dataDir, 'extensions.json'),
    JSON.stringify({ version: 1, extensions: entries }),
  );
}

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ext-loader-test-'));
  appDir = path.join(tmpDir, 'app');
  dataDir = path.join(tmpDir, 'data');
  extDir = path.join(appDir, 'frontend', 'js', 'extensions');
  fs.mkdirSync(extDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('getExtensionUrls', () => {
  it('loads a single root with no dependencies', () => {
    stubExtension('alpha');
    writeExtensionsJson(['alpha']);

    const result = getExtensionUrls(dataDir, appDir);
    expect(result).toHaveLength(1);
    expect(result[0].entry).toBe('alpha');
    expect(result[0].url).toContain('alpha.js');
  });

  it('resolves transitive dependencies in topological order', () => {
    stubExtension('root', { dependencies: ['mid'] });
    stubExtension('mid', { dependencies: ['leaf'] });
    stubExtension('leaf');
    writeExtensionsJson(['root']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);

    expect(entries).toContain('root');
    expect(entries).toContain('mid');
    expect(entries).toContain('leaf');
    // leaf before mid, mid before root
    expect(entries.indexOf('leaf')).toBeLessThan(entries.indexOf('mid'));
    expect(entries.indexOf('mid')).toBeLessThan(entries.indexOf('root'));
  });

  it('skips unknown extensions with a warning', () => {
    stubExtension('known');
    writeExtensionsJson(['known', 'unknown_ext']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('known');
    expect(entries).not.toContain('unknown_ext');
  });

  it('handles missing dependencies gracefully', () => {
    stubExtension('top', { dependencies: ['missing'] });
    writeExtensionsJson(['top']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('top');
    expect(entries).not.toContain('missing');
  });

  it('handles extension with no dependencies declaration', () => {
    stubExtension('simple');
    writeExtensionsJson(['simple']);

    const result = getExtensionUrls(dataDir, appDir);
    expect(result).toHaveLength(1);
    expect(result[0].entry).toBe('simple');
  });

  it('handles empty extensions.json gracefully', () => {
    writeExtensionsJson([]);
    const result = getExtensionUrls(dataDir, appDir);
    expect(result).toEqual([]);
  });

  it('handles missing extensions.json gracefully', () => {
    const result = getExtensionUrls(dataDir, appDir);
    expect(result).toEqual([]);
  });

  it('loads extensions in priority order for ties', () => {
    // Extensions with no explicit priority sort alphabetically
    stubExtension('beta');
    stubExtension('alpha');
    stubExtension('gamma');
    stubExtension('root', { dependencies: ['alpha', 'beta', 'gamma'] });
    writeExtensionsJson(['root']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    // alpha, beta, gamma are all at default priority, sorted alphabetically
    const alphaBetaGamma = entries.filter(e => e !== 'root');
    expect(alphaBetaGamma).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('handles circular dependencies without crashing', () => {
    stubExtension('a', { dependencies: ['b'] });
    stubExtension('b', { dependencies: ['a'] });
    writeExtensionsJson(['a']);

    // Should not throw — falls back to priority order
    const result = getExtensionUrls(dataDir, appDir);
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  it('returns file:// URLs', () => {
    stubExtension('ext');
    writeExtensionsJson(['ext']);

    const result = getExtensionUrls(dataDir, appDir);
    expect(result[0].url).toMatch(/^file:\/\//);
    expect(result[0].url).toContain('ext.js');
  });

  it('discovers user extensions from user ext directory', () => {
    stubExtension('builtin');
    writeExtensionsJson(['builtin']);

    const userExtDir = path.join(tmpDir, 'user-extensions');
    fs.mkdirSync(userExtDir, { recursive: true });
    fs.writeFileSync(path.join(userExtDir, 'custom.js'), 'export function activate() {}');

    // Write settings.json with user_extensions_dir pointing to our temp dir
    fs.writeFileSync(
      path.join(dataDir, 'settings.json'),
      JSON.stringify({ user_extensions_dir: userExtDir }),
    );

    const result = getExtensionUrls(dataDir, appDir);
    const urls = result.map(r => r.url);
    expect(urls.some(u => u.includes('custom.js'))).toBe(true);
  });

  it('resolveUserExtDir returns configured directory', () => {
    const userExtDir = path.join(tmpDir, 'my-extensions');
    fs.writeFileSync(
      path.join(dataDir, 'settings.json'),
      JSON.stringify({ user_extensions_dir: userExtDir }),
    );
    expect(resolveUserExtDir(dataDir)).toBe(userExtDir);
  });

  it('resolveUserExtDir falls back to sibling extensions dir', () => {
    // No settings.json → default to <dataDir>/../extensions
    expect(resolveUserExtDir(dataDir)).toBe(path.join(path.dirname(dataDir), 'extensions'));
  });

  it('does not duplicate extensions already in dependency tree', () => {
    stubExtension('shared');
    stubExtension('a', { dependencies: ['shared'] });
    stubExtension('b', { dependencies: ['shared'] });
    stubExtension('root', { dependencies: ['a', 'b'] });
    writeExtensionsJson(['root']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    const sharedCount = entries.filter(e => e === 'shared').length;
    expect(sharedCount).toBe(1);
  });

  it('optional dep present — affects load order', () => {
    stubExtension('provider');
    stubExtension('consumer', { optionalDependencies: ['provider'] });
    writeExtensionsJson(['provider', 'consumer']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries.indexOf('provider')).toBeLessThan(entries.indexOf('consumer'));
  });

  it('optional dep absent — not auto-added', () => {
    stubExtension('optional_target');
    stubExtension('solo', { optionalDependencies: ['optional_target'] });
    writeExtensionsJson(['solo']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('solo');
    expect(entries).not.toContain('optional_target');
  });

  it('optional dep not available — no error', () => {
    stubExtension('resilient', { optionalDependencies: ['nonexistent'] });
    writeExtensionsJson(['resilient']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('resilient');
  });

  it('mixed hard and optional deps', () => {
    stubExtension('hard_dep');
    stubExtension('opt_dep');
    stubExtension('main_ext', { dependencies: ['hard_dep'], optionalDependencies: ['opt_dep'] });
    writeExtensionsJson(['opt_dep', 'main_ext']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('hard_dep'); // auto-added by hard dep
    expect(entries.indexOf('hard_dep')).toBeLessThan(entries.indexOf('main_ext'));
    expect(entries.indexOf('opt_dep')).toBeLessThan(entries.indexOf('main_ext'));
  });
});
