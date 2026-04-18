const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const { handleCli } = require('./utils/cli');
const { initConfig } = require('./utils/config');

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
