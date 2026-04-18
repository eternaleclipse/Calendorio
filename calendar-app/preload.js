const { contextBridge } = require('electron');
const { initConfig, saveConfig, resolveDataDir } = require('./utils/config');
const { initializeDataDir } = require('./utils/initialize');
const { readFile, writeFileAtomic } = require('./utils/file-ops');
const { startWatching, onFileChanged, removeFileChangedListener } = require('./utils/watcher');
const { getExtensionUrls } = require('./utils/extensions-loader');
const { notify } = require('./utils/platform-notify');

// ── Startup ───────────────────────────────────────────────────────────────────

const config = initConfig();

const dataDir = resolveDataDir(config);

initializeDataDir(dataDir);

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
  readFile: (relativePath) => readFile(dataDir, relativePath),
  writeFileAtomic: (relativePath, data) => writeFileAtomic(dataDir, relativePath, data),

  // File watching — started explicitly by the refresh_watcher extension
  startWatching: () => startWatching(dataDir),
  onFileChanged,
  removeFileChangedListener,

  // Extension loading
  getExtensionUrls: () => getExtensionUrls(dataDir, __dirname),

  // Notifications
  notify,
});
