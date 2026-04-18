import { app, BrowserWindow, Menu } from 'electron';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleCli } from './utils/cli.js';
import { initConfig } from './utils/config.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

handleCli();

function createWindow() {
  const config = initConfig();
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

  win.loadFile(path.join(__dirname, 'frontend', 'index.html'));

  // Remove default "Edit > Select All" and other unwanted menu items
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});
