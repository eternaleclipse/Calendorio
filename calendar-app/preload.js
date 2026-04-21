import { contextBridge } from 'electron';
import { fileURLToPath } from 'url';
import { initConfig, saveConfig, resolveDataDir, expandTilde } from './utils/config.js';
import { initializeDataDir } from './utils/initialize.js';
import { readFile, writeFileAtomic } from './utils/file-ops.js';
import { startWatching, onFileChanged, removeFileChangedListener } from './utils/watcher.js';
import { getExtensionUrls } from './utils/extensions-loader.js';
import { notify } from './utils/platform-notify.js';
import { initLog, appendLog } from './utils/log-ops.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// ── Startup ───────────────────────────────────────────────────────────────────

const config = initConfig();
const dataDir = resolveDataDir(config);
initializeDataDir(dataDir);
initLog(dataDir);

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
  getExtensionUrls: () => {
    // Read user_extensions_dir from settings (if it exists)
    let userExtDir = '';
    try {
      const raw = readFile(dataDir, 'settings.json');
      if (raw) userExtDir = expandTilde(JSON.parse(raw).user_extensions_dir || '');
    } catch { /* ignore */ }
    return getExtensionUrls(dataDir, __dirname, userExtDir);
  },

  // Notifications
  notify,

  // Logging
  appendLog,
});
