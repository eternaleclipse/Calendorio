const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { getConfigCandidates } = require('./utils/consts');

/**
 * Read the app config by trying candidates in order (nano-style):
 *   1. ~/.calendorio.config.json
 *   2. $XDG_CONFIG_HOME/calendorio/config.json  (if set)
 *   3. ~/.config/calendorio/config.json
 */
function readConfig() {
  for (const candidate of getConfigCandidates()) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, 'utf-8'));
      }
    } catch (e) { /* skip malformed candidates */ }
  }
  return {};
}

function createWindow() {
  const config = readConfig();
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
