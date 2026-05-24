import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { getExtensionUrls, resolveUserExtDir } from '../../src/utils/extensions-loader.js';

/**
 * Tests for the folder-based extension dependency resolver and URL builder.
 * Uses temp directories with stub extension folders to exercise the loader.
 */

let tmpDir;
let appDir;
let dataDir;
let extDir;

function stubExtension(name, { dependencies = null, optionalDependencies = null, hasMain = true, hasCss = false, minCalendorioVersion = null } = {}) {
  const folder = path.join(extDir, name);
  fs.mkdirSync(folder, { recursive: true });

  const config = { name };
  if (dependencies) config.dependencies = dependencies;
  if (optionalDependencies) config.optionalDependencies = optionalDependencies;
  if (minCalendorioVersion) config.minCalendorioVersion = minCalendorioVersion;
  fs.writeFileSync(path.join(folder, 'config.json'), JSON.stringify(config, null, 2));

  if (hasMain) {
    fs.writeFileSync(path.join(folder, 'main.js'), 'export function activate() {}\n');
  }
  if (hasCss) {
    fs.writeFileSync(path.join(folder, 'style.css'), '.test { color: red; }\n');
  }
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
    expect(result[0].url).toContain('alpha/main.js');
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
    stubExtension('beta');
    stubExtension('alpha');
    stubExtension('gamma');
    stubExtension('root', { dependencies: ['alpha', 'beta', 'gamma'] });
    writeExtensionsJson(['root']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    const alphaBetaGamma = entries.filter(e => e !== 'root');
    expect(alphaBetaGamma).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('handles circular dependencies without crashing', () => {
    stubExtension('a', { dependencies: ['b'] });
    stubExtension('b', { dependencies: ['a'] });
    writeExtensionsJson(['a']);

    const result = getExtensionUrls(dataDir, appDir);
    expect(result.length).toBeGreaterThanOrEqual(2);
  });

  it('returns file:// URLs pointing to main.js', () => {
    stubExtension('ext');
    writeExtensionsJson(['ext']);

    const result = getExtensionUrls(dataDir, appDir);
    expect(result[0].url).toMatch(/^file:\/\//);
    expect(result[0].url).toContain('ext/main.js');
  });

  it('discovers user extensions from user ext directory', () => {
    stubExtension('builtin');
    writeExtensionsJson(['builtin']);

    const userExtDir = path.join(tmpDir, 'user-extensions');
    const customDir = path.join(userExtDir, 'custom');
    fs.mkdirSync(customDir, { recursive: true });
    fs.writeFileSync(path.join(customDir, 'config.json'), JSON.stringify({ name: 'Custom' }));
    fs.writeFileSync(path.join(customDir, 'main.js'), 'export function activate() {}');

    fs.writeFileSync(
      path.join(dataDir, 'settings.json'),
      JSON.stringify({ user_extensions_dir: userExtDir }),
    );

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).toContain('custom');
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
    expect(entries).toContain('hard_dep');
    expect(entries.indexOf('hard_dep')).toBeLessThan(entries.indexOf('main_ext'));
    expect(entries.indexOf('opt_dep')).toBeLessThan(entries.indexOf('main_ext'));
  });

  it('extension without main.js returns null url', () => {
    stubExtension('meta', { hasMain: false, dependencies: ['leaf'] });
    stubExtension('leaf');
    writeExtensionsJson(['meta']);

    const result = getExtensionUrls(dataDir, appDir);
    const meta = result.find(r => r.entry === 'meta');
    expect(meta.url).toBeNull();
    expect(result.find(r => r.entry === 'leaf').url).toContain('leaf/main.js');
  });

  it('returns cssUrl when style.css exists', () => {
    stubExtension('styled', { hasCss: true });
    stubExtension('plain');
    writeExtensionsJson(['styled', 'plain']);

    const result = getExtensionUrls(dataDir, appDir);
    const styled = result.find(r => r.entry === 'styled');
    const plain = result.find(r => r.entry === 'plain');
    expect(styled.cssUrl).toContain('styled/style.css');
    expect(plain.cssUrl).toBeNull();
  });

  it('skips extension with unsatisfied minCalendorioVersion', () => {
    stubExtension('future', { minCalendorioVersion: '99.0.0' });
    stubExtension('current', { minCalendorioVersion: '0.1.0' });
    writeExtensionsJson(['future', 'current']);

    const result = getExtensionUrls(dataDir, appDir);
    const entries = result.map(r => r.entry);
    expect(entries).not.toContain('future');
    expect(entries).toContain('current');
  });
});
