import { contextBridge } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { initConfig, saveConfig, resolveDataDir } from '../utils/config.js';
import { initializeDataDir } from '../utils/initialize.js';
import { readFile, writeFileAtomic } from '../utils/file-ops.js';
import { startWatching, onFileChanged, removeFileChangedListener } from '../utils/watcher.js';
import { getExtensionUrls } from '../utils/extensions-loader.js';
import { notify } from '../utils/platform-notify.js';
import { initLog, appendLog } from '../utils/log-ops.js';
import { debugMode } from '../utils/debug.js';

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
  // File I/O
  readFile: (relativePath) => readFile(dataDir, relativePath),
  writeFileAtomic: (relativePath, data) => writeFileAtomic(dataDir, relativePath, data),

  // File watching — started explicitly by the refresh_watcher extension
  startWatching: () => startWatching(dataDir),
  onFileChanged,
  removeFileChangedListener,

  // Extension loading
  getExtensionUrls: () => getExtensionUrls(dataDir, path.dirname(__dirname)),

  // Notifications
  notify,

  // Logging
  appendLog,
  isDebugMode: () => debugMode,
});
