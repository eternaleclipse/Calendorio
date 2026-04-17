const { contextBridge } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { acquireLock, releaseLock } = require('./utils/lock');
const {
  getConfigCandidates,
  getDefaultConfigPath,
  DATA_DIR_ENV_VAR,
  getDefaultDataDir,
  getDefaultInitialConfig,
  SEED_FILES,
  DATA_FILES_TO_WATCH,
} = require('./utils/consts');

// ── Config ──────────────────────────────────────────────────────────────────

function findConfigPath() {
  for (const candidate of getConfigCandidates()) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function loadConfig() {
  const found = findConfigPath();
  if (!found) return {};
  try {
    return JSON.parse(fs.readFileSync(found, 'utf-8'));
  } catch (e) {
    console.warn('Failed to read config file:', e.message);
    return {};
  }
}

function saveConfig(config) {
  const configPath = getDefaultConfigPath();
  const configDir = path.dirname(configPath);
  if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
}

// Create default config at the preferred location if none exists
if (!findConfigPath()) {
  saveConfig(getDefaultInitialConfig());
}

const config = loadConfig();

// ── Data directory ────────────────────────────────────────────────────────────

const dataDir = process.env[DATA_DIR_ENV_VAR]
  || config.data_dir
  || getDefaultDataDir();

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

ensureDir(dataDir);
ensureDir(path.join(dataDir, 'deleted'));

// Seed data files that don't exist yet
for (const [file, content] of Object.entries(SEED_FILES)) {
  const filePath = path.join(dataDir, file);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

// ── File watching ─────────────────────────────────────────────────────────────

let watchers = {};
let changeCallbacks = [];
// Suppress self-triggered change events from our own writes
const recentWrites = new Map(); // file basename -> timestamp
const WRITE_SUPPRESS_MS = 1000;

/**
 * Start watching data files for external changes.
 * Called explicitly by the refresh_watcher extension via storageBackend.startWatching().
 */
function startWatching() {
  for (const file of DATA_FILES_TO_WATCH) {
    const filePath = path.join(dataDir, file);
    if (fs.existsSync(filePath) && !watchers[file]) {
      try {
        watchers[file] = fs.watch(filePath, (eventType) => {
          if (eventType !== 'change') return;
          const lastWrite = recentWrites.get(file);
          if (lastWrite && Date.now() - lastWrite < WRITE_SUPPRESS_MS) return;
          for (const cb of changeCallbacks) cb(file);
        });
      } catch (e) {
        // Watch not supported or file issue — skip silently
      }
    }
  }
}

// ── Extension URL resolution ─────────────────────────────────────────────────

/**
 * Read extensions.json and resolve each entry to a file:// URL that the
 * renderer can dynamically import.
 *
 * Entry formats:
 *   "name"         → built-in: <appDir>/frontend/js/extensions/<name>.js
 *   "./rel.js"     → user extension relative to dataDir
 *   "/abs/path.js" → absolute path
 *
 * @returns {Array<{entry: string, url: string}>}
 */
// Built-in extensions always loaded (migrated into extensions.json if missing)
const ALWAYS_LOAD_EXTENSIONS = ['search_panel'];

function getExtensionUrls() {
  let entries = [];
  const extPath = path.join(dataDir, 'extensions.json');
  try {
    const raw = fs.readFileSync(extPath, 'utf-8');
    const parsed = JSON.parse(raw);
    entries = parsed.extensions ?? [];
    // Migrate: add any missing always-load extensions to the front of the list
    const missing = ALWAYS_LOAD_EXTENSIONS.filter(e => !entries.includes(e));
    if (missing.length > 0) {
      entries = [...missing, ...entries];
      try {
        fs.writeFileSync(extPath, JSON.stringify({ ...parsed, extensions: entries }, null, 2), 'utf-8');
      } catch (writeErr) {
        console.warn('Could not update extensions.json:', writeErr.message);
      }
    }
  } catch (e) {
    console.warn('Could not read extensions.json:', e.message);
    entries = [...ALWAYS_LOAD_EXTENSIONS];
  }

  return entries.map((entry) => {
    let absPath;
    if (entry.startsWith('./') || entry.startsWith('../')) {
      // Relative to data directory
      absPath = path.resolve(dataDir, entry);
    } else if (path.isAbsolute(entry)) {
      absPath = entry;
    } else {
      // Named built-in extension
      absPath = path.join(__dirname, 'frontend', 'js', 'extensions', entry + '.js');
    }
    const url = 'file://' + absPath.replace(/\\/g, '/');
    return { entry, url };
  });
}

// ── contextBridge ─────────────────────────────────────────────────────────────

contextBridge.exposeInMainWorld('storageBackend', {
  // Platform info
  getPlatform: () => process.platform,

  // Data directory
  getDataDir: () => dataDir,

  // Config
  getConfig: () => ({ ...config }),
  saveConfig: (newConfig) => {
    Object.assign(config, newConfig);
    saveConfig(config);
  },
  getDefaultTimezone: () => {
    if (config.default_timezone && config.default_timezone !== 'auto') {
      return config.default_timezone;
    }
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  },

  // File I/O
  readFile: (relativePath) => {
    const filePath = path.join(dataDir, relativePath);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf-8');
  },

  writeFileAtomic: async (relativePath, data) => {
    const filePath = path.join(dataDir, relativePath);
    const tmpPath = filePath + '.tmp';
    recentWrites.set(relativePath, Date.now());
    await acquireLock(filePath);
    try {
      fs.writeFileSync(tmpPath, data, 'utf-8');
      fs.renameSync(tmpPath, filePath);
    } finally {
      releaseLock(filePath);
    }
  },

  // File watching — started explicitly by the refresh_watcher extension
  startWatching: () => startWatching(),

  onFileChanged: (callback) => {
    changeCallbacks.push(callback);
  },

  removeFileChangedListener: (callback) => {
    changeCallbacks = changeCallbacks.filter(cb => cb !== callback);
  },

  // Extension loading
  getExtensionUrls: () => getExtensionUrls(),

  // Notifications
  notify: (title, body, options = {}) => {
    const { execFile } = require('child_process');
    const args = [];
    if (options.replaceId != null) {
      args.push('-r', String(options.replaceId));
    }
    if (options.expireMs != null) {
      args.push('-t', String(options.expireMs));
    }
    args.push(title);
    args.push(body);
    execFile('/usr/bin/notify-send', args, (err) => {
      if (err) console.warn('notify-send failed:', err.message);
    });
  },
});
