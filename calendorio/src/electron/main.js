import { app, BrowserWindow, Menu } from 'electron';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleCli } from './cli-handler.js';
import { initConfig, resolveDataDir } from '../utils/config.js';
import { resolveLogFilePath } from '../utils/log-ops.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

handleCli();

function createWindow() {
  const config = initConfig();

  console.log(`Logging to ${resolveLogFilePath(resolveDataDir(config))}`);

  const win = new BrowserWindow({
    title: 'Calendorio',
    width: config.window_width || 1200,
    height: config.window_height || 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false, // preload.js needs Node.js fs access
    },
  });

  win.loadFile(path.join(__dirname, '..', 'frontend', 'index.html'));

  // Remove default "Edit > Select All" and other unwanted menu items
  Menu.setApplicationMenu(null);

  // Dev-only live reload — enable with `CALENDORIO_DEV=1 npm start`.
  // No effect on the shipped app.
  if (process.env.CALENDORIO_DEV === '1') enableDevReload(win);
}

// Reloads the renderer when frontend sources (or preload.js, which re-runs on
// each page load) change. main.js changes still need a full restart — they run
// in this process, not the renderer. Debounced because editors fire several
// fs events per save.
function enableDevReload(win) {
  const targets = [
    path.join(__dirname, '..', 'frontend'),
    path.join(__dirname, 'preload.js'),
  ];
  let timer = null;
  const scheduleReload = (filename) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (win.isDestroyed()) return;
      console.log(`[dev] change in ${filename} — reloading UI`);
      win.webContents.reloadIgnoringCache();
    }, 100);
  };
  for (const target of targets) {
    try {
      fs.watch(target, { recursive: true }, (_event, filename) =>
        scheduleReload(filename || target));
    } catch (err) {
      console.warn(`[dev] could not watch ${target}: ${err.message}`);
    }
  }
  console.log('[dev] live-reload enabled — saving frontend/preload reloads the UI');
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
