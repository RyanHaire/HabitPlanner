const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { openDatabase } = require('./database');

const page = path.join(__dirname, 'index.html');
const pageUrl = pathToFileURL(page).href;
let database;

ipcMain.on('habit-plan:storage', (event, operation, ...args) => {
  const frame = event.senderFrame;
  if (!frame || frame.parent || frame.url !== pageUrl ||
      !['needsImport', 'importLegacy', 'getItem', 'setItem'].includes(operation)) {
    event.returnValue = { ok: false };
    return;
  }

  try {
    database ??= openDatabase(path.join(app.getPath('userData'), 'habit-plan.sqlite'));
    event.returnValue = { ok: true, value: database[operation](...args) };
  } catch (error) {
    console.error('Habit Plan database operation failed:', error.message);
    event.returnValue = { ok: false };
  }
});

function openWindow() {
  const window = new BrowserWindow({
    width: 1080,
    height: 680,
    minWidth: 360,
    minHeight: 420,
    title: 'Habit Plan',
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.loadFile(page);
}

app.whenReady().then(() => {
  openWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('will-quit', () => database?.close());
