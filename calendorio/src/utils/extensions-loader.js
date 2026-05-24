/**
 * Extension URL resolution.
 *
 * Loading is dependency-driven: extensions.json specifies root extensions to
 * load (typically just "meta_base"), and the dependency resolver pulls in
 * everything they depend on recursively.
 *
 * Each extension is a folder under frontend/js/extensions/<name>/ containing:
 *   config.json  — metadata: dependencies, optionalDependencies, name, etc.
 *   main.js      — optional entry point (export function activate)
 *   style.css    — optional stylesheet, auto-loaded if present
 *
 * Entry formats in extensions.json:
 *   "name"         → built-in: <appDir>/frontend/js/extensions/<name>/main.js
 *   "./rel/"       → user extension folder relative to dataDir
 *   "/abs/path/"   → absolute path to extension folder
 *
 * ES module.
 */

import fs from 'fs';
import path from 'path';
import { APP_VERSION, EXTENSION_LOAD_ORDER, EXTENSION_DEFAULT_PRIORITY } from './consts.js';
import { expandTilde } from './config.js';
import { pathToUrlSegment } from './path-url.js';

/**
 * Discover all built-in extension names by scanning the extensions directory
 * for subdirectories that contain a config.json file.
 * Returns bare names (folder names).
 */
function discoverBuiltInExtensions(appDir) {
  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');
  try {
    return fs.readdirSync(extDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && fs.existsSync(path.join(extDir, d.name, 'config.json')))
      .map(d => d.name);
  } catch {
    return [];
  }
}

/**
 * Sort extension names by EXTENSION_LOAD_ORDER priority.
 * Used as tie-breaker in dependency resolution.
 */
function sortByLoadOrder(names) {
  return [...names].sort((a, b) => {
    const pa = EXTENSION_LOAD_ORDER[a] ?? EXTENSION_DEFAULT_PRIORITY;
    const pb = EXTENSION_LOAD_ORDER[b] ?? EXTENSION_DEFAULT_PRIORITY;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });
}

/**
 * Read extension metadata from config.json.
 * Returns { name, description, version, minCalendorioVersion, dependencies, optionalDependencies }.
 */
function readExtensionConfig(configPath) {
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(raw);
    return {
      name: config.name ?? '',
      description: config.description ?? '',
      version: config.version ?? '0.0.0',
      minCalendorioVersion: config.minCalendorioVersion ?? null,
      dependencies: Array.isArray(config.dependencies) ? config.dependencies : [],
      optionalDependencies: Array.isArray(config.optionalDependencies) ? config.optionalDependencies : [],
    };
  } catch (e) {
    console.warn(`[extensions-loader] Failed to read ${configPath}: ${e.message}`);
    return { name: '', description: '', version: '0.0.0', minCalendorioVersion: null, dependencies: [], optionalDependencies: [] };
  }
}

/**
 * Compare two semver-like version strings (e.g. "0.5.0" >= "0.2.0").
 * Returns true if `current` satisfies `required`.
 */
function versionSatisfies(current, required) {
  const parse = v => (v || '0.0.0').split('.').map(Number);
  const [cMaj, cMin = 0, cPat = 0] = parse(current);
  const [rMaj, rMin = 0, rPat = 0] = parse(required);
  if (cMaj !== rMaj) return cMaj > rMaj;
  if (cMin !== rMin) return cMin > rMin;
  return cPat >= rPat;
}

/**
 * Resolve which extensions to load by walking the dependency tree from roots.
 * Returns a topologically sorted list of extension names.
 *
 * @param {string[]} roots - extensions listed in extensions.json
 * @param {Set<string>} available - set of all discovered built-in names
 * @param {string} appDir - app root directory
 * @returns {string[]} sorted extension names to load
 */
function resolveFromRoots(roots, available, appDir) {
  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');

  // Collect the full set of extensions to load (roots + all transitive deps)
  const toLoad = new Set();
  const deps = new Map();
  const optDeps = new Map();

  function collect(name) {
    if (toLoad.has(name)) return;
    if (!available.has(name)) {
      console.warn(`[extensions-loader] Extension "${name}" not found — skipping`);
      return;
    }

    // Version check
    const configPath = path.join(extDir, name, 'config.json');
    const config = readExtensionConfig(configPath);
    if (config.minCalendorioVersion && !versionSatisfies(APP_VERSION, config.minCalendorioVersion)) {
      console.warn(`[extensions-loader] Extension "${name}" requires Calendorio v${config.minCalendorioVersion} (current: v${APP_VERSION}) — skipping`);
      return;
    }

    toLoad.add(name);
    deps.set(name, config.dependencies);
    optDeps.set(name, config.optionalDependencies);
    for (const dep of config.dependencies) {
      collect(dep);
    }
  }

  for (const root of roots) {
    if (available.has(root)) {
      collect(root);
    }
    // Non-built-in roots (user extensions) are handled separately
  }

  // Topological sort (Kahn's algorithm)
  const resolved = [];
  const remaining = new Set(toLoad);

  while (remaining.size > 0) {
    const ready = [];
    for (const name of remaining) {
      const hardUnmet = (deps.get(name) || []).filter(d => remaining.has(d));
      const optUnmet = (optDeps.get(name) || []).filter(d => remaining.has(d));
      if (hardUnmet.length === 0 && optUnmet.length === 0) ready.push(name);
    }

    if (ready.length === 0) {
      // Cycle detected — append remaining in priority order
      const stuck = sortByLoadOrder([...remaining]);
      console.warn(`[extensions-loader] Dependency cycle among: ${stuck.join(', ')}. Loading in priority order.`);
      resolved.push(...stuck);
      break;
    }

    const sorted = sortByLoadOrder(ready);
    for (const name of sorted) {
      resolved.push(name);
      remaining.delete(name);
    }
  }

  return resolved;
}

/**
 * Resolve the user extensions directory to an absolute path.
 * Reads user_extensions_dir from settings.json, applies tilde expansion,
 * and falls back to <dataDir>/../extensions if not configured.
 */
export function resolveUserExtDir(dataDir) {
  let raw = '';
  try {
    const settings = fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf-8');
    if (settings) raw = expandTilde(JSON.parse(settings).user_extensions_dir || '');
  } catch { /* ignore */ }

  if (!raw) return path.join(path.dirname(dataDir), 'extensions');
  if (!path.isAbsolute(raw)) return path.resolve(path.dirname(dataDir), raw);
  return raw;
}

/**
 * @param {string} dataDir
 * @param {string} appDir  — directory of the app root (where main.js lives)
 * @returns {Array<{entry: string, url: string|null, cssUrl: string|null}>}
 */
export function getExtensionUrls(dataDir, appDir) {
  let entries = [];
  const extPath = path.join(dataDir, 'extensions.json');
  try {
    const raw = fs.readFileSync(extPath, 'utf-8');
    const parsed = JSON.parse(raw);
    entries = parsed.extensions ?? [];
  } catch (e) {
    console.warn('Could not read extensions.json:', e.message);
  }

  const extDir = path.join(appDir, 'frontend', 'js', 'extensions');

  // Build index of available built-in extensions
  const available = new Set(discoverBuiltInExtensions(appDir));

  // Separate user entries (paths) from built-in names
  const isUserEntry = e => e.startsWith('./') || e.startsWith('../') || path.isAbsolute(e);
  const userExtras = entries.filter(isUserEntry);
  const builtInRoots = entries.filter(e => !isUserEntry(e));

  // Resolve built-in load set from roots via dependency tree
  const sorted = resolveFromRoots(builtInRoots, available, appDir);

  // Discover user extensions from the user extensions directory
  const userDirExtras = discoverUserExtensions(resolveUserExtDir(dataDir));

  // Build result: built-ins from folders, then user extensions
  const result = sorted.map(name => {
    const folder = path.join(extDir, name);
    const mainPath = path.join(folder, 'main.js');
    const cssPath = path.join(folder, 'style.css');
    const hasMain = fs.existsSync(mainPath);
    const hasCss = fs.existsSync(cssPath);
    return {
      entry: name,
      url: hasMain ? 'file://' + pathToUrlSegment(mainPath) : null,
      cssUrl: hasCss ? 'file://' + pathToUrlSegment(cssPath) : null,
    };
  });

  // Append user extensions
  for (const extFolder of [...userExtras, ...userDirExtras]) {
    let absFolder;
    if (extFolder.startsWith('./') || extFolder.startsWith('../')) {
      absFolder = path.resolve(dataDir, extFolder);
    } else {
      absFolder = extFolder;
    }
    const mainPath = path.join(absFolder, 'main.js');
    const cssPath = path.join(absFolder, 'style.css');
    const hasMain = fs.existsSync(mainPath);
    const hasCss = fs.existsSync(cssPath);
    result.push({
      entry: path.basename(absFolder),
      url: hasMain ? 'file://' + pathToUrlSegment(mainPath) : null,
      cssUrl: hasCss ? 'file://' + pathToUrlSegment(cssPath) : null,
    });
  }

  return result;
}

/**
 * Discover extension folders in a resolved user extensions directory.
 * Returns absolute paths to folders containing config.json.
 * Silently returns [] if directory doesn't exist.
 */
function discoverUserExtensions(absDir) {
  try {
    return fs.readdirSync(absDir, { withFileTypes: true })
      .filter(d => d.isDirectory() && fs.existsSync(path.join(absDir, d.name, 'config.json')))
      .map(d => path.join(absDir, d.name));
  } catch {
    return [];
  }
}
