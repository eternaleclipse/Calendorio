import { contextBridge } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { saveConfig } from '../utils/config.js';
import { initRuntime } from '../utils/initialize.js';
import { readFileAtomic, writeFileAtomic } from '../utils/file-ops.js';
import { startWatching, onFileChanged, removeFileChangedListener } from '../utils/watcher.js';
import { getExtensionUrls } from '../utils/extensions-loader.js';
import { notify } from '../utils/platform-notify.js';
import { appendLog } from '../utils/log-ops.js';
import { debugMode } from '../utils/debug.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = path.dirname(__dirname);

// ── Startup ───────────────────────────────────────────────────────────────────

const { config, dataDir } = initRuntime();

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
  readFile: (relativePath) => readFileAtomic(dataDir, relativePath),
  writeFileAtomic: (relativePath, data) => writeFileAtomic(dataDir, relativePath, data),

  // File watching — started explicitly by the refresh_watcher extension
  startWatching: () => startWatching(dataDir),
  onFileChanged,
  removeFileChangedListener,

  // Extension loading
  getExtensionUrls: () => getExtensionUrls(dataDir, rootDir),

  // Notifications
  notify,

  // Logging
  appendLog,
  isDebugMode: () => debugMode,
});
