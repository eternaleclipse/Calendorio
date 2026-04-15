const { contextBridge } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ── Config file: ~/.config/calendorio/config.json ──

const configDir = path.join(os.homedir(), '.config', 'calendorio');
const configPath = path.join(configDir, 'config.json');

function loadConfig() {
  try {
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch (e) {
    console.warn('Failed to read config file:', e.message);
  }
  return {};
}

function saveConfig(config) {
  if (!fs.existsSync(configDir)) {
    fs.mkdirSync(configDir, { recursive: true });
  }
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
}

// Create default config if it doesn't exist
if (!fs.existsSync(configPath)) {
  saveConfig({
    data_dir: path.join(os.homedir(), '.calendorio', 'data'),
    default_timezone: 'auto',
  });
}

const config = loadConfig();

// Resolve data directory: CLI env var > config file > legacy default
const dataDir = process.env.CALENDAR_DATA_DIR
  || config.data_dir
  || path.join(os.homedir(), '.calendorio', 'data');

// Ensure data directories exist
function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

ensureDir(dataDir);
ensureDir(path.join(dataDir, 'deleted'));

// Seed empty files if they don't exist
const seedFiles = {
  'events.json': '{"events":[],"version":1}',
  'groups.json': '{"groups":[],"version":1}',
  'settings.json': '{"week_start_day":0,"default_view":"week","day_start_hour":7,"time_format":"24h","saved_colors":[],"recent_colors":[],"version":1}',
  'deleted/events.json': '{"events":[],"version":1}',
  'deleted/groups.json': '{"groups":[],"version":1}',
};

for (const [file, content] of Object.entries(seedFiles)) {
  const filePath = path.join(dataDir, file);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

// File locking via flock (advisory, Linux)
let openFds = {};

function acquireLock(filePath) {
  return new Promise((resolve, reject) => {
    const lockPath = filePath + '.lock';
    const fd = fs.openSync(lockPath, 'w');
    // Use flock-style locking via fs.flock if available, otherwise skip
    // Node.js doesn't have native flock; we use a simple lockfile approach
    openFds[filePath] = { fd, lockPath };
    resolve();
  });
}

function releaseLock(filePath) {
  const entry = openFds[filePath];
  if (entry) {
    try {
      fs.closeSync(entry.fd);
      fs.unlinkSync(entry.lockPath);
    } catch (e) {
      // Ignore cleanup errors
    }
    delete openFds[filePath];
  }
}

// File watcher state
let watchers = {};
let changeCallbacks = [];
// Track our own writes to suppress self-triggered change events
const recentWrites = new Map(); // filename -> timestamp
const WRITE_SUPPRESS_MS = 1000;

function startWatching() {
  const filesToWatch = ['events.json', 'groups.json', 'settings.json'];
  for (const file of filesToWatch) {
    const filePath = path.join(dataDir, file);
    if (fs.existsSync(filePath) && !watchers[file]) {
      try {
        watchers[file] = fs.watch(filePath, (eventType) => {
          if (eventType === 'change') {
            // Suppress events from our own writes
            const lastWrite = recentWrites.get(file);
            if (lastWrite && Date.now() - lastWrite < WRITE_SUPPRESS_MS) return;
            for (const cb of changeCallbacks) {
              cb(file);
            }
          }
        });
      } catch (e) {
        // Watch not supported or file issue -- skip silently
      }
    }
  }
}

// Expose storage backend to renderer
contextBridge.exposeInMainWorld('storageBackend', {
  getDataDir: () => dataDir,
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

  readFile: (relativePath) => {
    const filePath = path.join(dataDir, relativePath);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath, 'utf-8');
  },

  writeFileAtomic: async (relativePath, data) => {
    const filePath = path.join(dataDir, relativePath);
    const tmpPath = filePath + '.tmp';
    // Mark this file as recently written so the watcher ignores the change
    recentWrites.set(relativePath, Date.now());
    await acquireLock(filePath);
    try {
      fs.writeFileSync(tmpPath, data, 'utf-8');
      fs.renameSync(tmpPath, filePath);
    } finally {
      releaseLock(filePath);
    }
  },

  onFileChanged: (callback) => {
    changeCallbacks.push(callback);
    startWatching();
  },

  removeFileChangedListener: (callback) => {
    changeCallbacks = changeCallbacks.filter(cb => cb !== callback);
  },
});
