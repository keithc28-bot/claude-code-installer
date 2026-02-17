const { app, BrowserWindow, ipcMain, clipboard } = require('electron');
const path = require('path');
const { Installer, launchClaude } = require('./installer');

let mainWindow;
let installer;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 520,
    height: 580,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    title: 'Claude Code Installer',
    backgroundColor: '#1a1a2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

// IPC Handlers
ipcMain.handle('start-install', async () => {
  installer = new Installer((event) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('installer-event', event);
    }
  });

  try {
    await installer.run();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('retry-install', async () => {
  if (!installer) return { success: false, error: 'No installation in progress' };

  try {
    await installer.retry();
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('launch-claude', () => {
  launchClaude();
  // Give a moment for the terminal to open, then quit
  setTimeout(() => app.quit(), 1000);
});

ipcMain.handle('copy-error', (_event, text) => {
  clipboard.writeText(text);
});

ipcMain.handle('quit', () => {
  app.quit();
});
