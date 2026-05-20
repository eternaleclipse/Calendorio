/**
 * Build-time extension manifest generator for Cordova.
 *
 * Scans frontend/js/extensions/ for built-in extensions, resolves
 * dependencies via topological sort (same algorithm as utils/extensions-loader.js),
 * and outputs a JSON array of { entry, url, cssUrl } with relative URLs
 * suitable for the Cordova WebView.
 *
 * Usage: node build-extension-manifest.js
 * Output: JSON array to stdout
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { EXTENSION_LOAD_ORDER, EXTENSION_DEFAULT_PRIORITY } from '../utils/consts.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.join(__dirname, '..', 'frontend', 'js', 'extensions');

// ── Discovery ───────────────────────────────────────────────────────────────

function discoverExtensions() {
  return fs.readdirSync(EXT_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(EXT_DIR, d.name, 'config.json')))
    .map(d => d.name);
}

function readConfig(name) {
  const configPath = path.join(EXT_DIR, name, 'config.json');
  try {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    return {
      dependencies: Array.isArray(config.dependencies) ? config.dependencies : [],
      optionalDependencies: Array.isArray(config.optionalDependencies) ? config.optionalDependencies : [],
    };
  } catch {
    return { dependencies: [], optionalDependencies: [] };
  }
}

// ── Topological sort (Kahn's algorithm, same as extensions-loader.js) ───────

function sortByLoadOrder(names) {
  return [...names].sort((a, b) => {
    const pa = EXTENSION_LOAD_ORDER[a] ?? EXTENSION_DEFAULT_PRIORITY;
    const pb = EXTENSION_LOAD_ORDER[b] ?? EXTENSION_DEFAULT_PRIORITY;
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });
}

function resolveFromRoots(roots, available) {
  const toLoad = new Set();
  const deps = new Map();
  const optDeps = new Map();

  function collect(name) {
    if (toLoad.has(name) || !available.has(name)) return;
    toLoad.add(name);
    const config = readConfig(name);
    deps.set(name, config.dependencies);
    optDeps.set(name, config.optionalDependencies);
    for (const dep of config.dependencies) collect(dep);
  }

  for (const root of roots) {
    if (available.has(root)) collect(root);
  }

  // Kahn's algorithm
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
      // Cycle — append remaining in priority order
      const stuck = sortByLoadOrder([...remaining]);
      console.warn(`[manifest] Dependency cycle among: ${stuck.join(', ')}`);
      resolved.push(...stuck);
      break;
    }

    resolved.push(...sortByLoadOrder(ready));
    for (const name of sortByLoadOrder(ready)) remaining.delete(name);
  }

  return resolved;
}

// ── Build manifest ──────────────────────────────────────────────────────────

function buildManifest() {
  const available = new Set(discoverExtensions());
  const sorted = resolveFromRoots(['meta_base'], available);

  return sorted.map(name => {
    const folder = path.join(EXT_DIR, name);
    const hasMain = fs.existsSync(path.join(folder, 'main.js'));
    const hasCss = fs.existsSync(path.join(folder, 'style.css'));
    return {
      entry: name,
      url: hasMain ? `js/extensions/${name}/main.js` : null,
      cssUrl: hasCss ? `js/extensions/${name}/style.css` : null,
    };
  });
}

const manifest = buildManifest();
console.log(JSON.stringify(manifest, null, 2));
