import { app, BrowserWindow, Menu } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleCli, debugMode } from './cli-handler.js';
import { initConfig, resolveDataDir } from '../utils/config.js';
import { resolveLogFilePath } from '../utils/log-ops.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

handleCli();
if (debugMode) {
  console.log('Debug mode enabled — log level set to debug');
  process.env.CALENDORIO_DEBUG = '1';
}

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
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
