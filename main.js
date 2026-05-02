const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let pendingFile = null;

function getFileFromArgv(argv) {
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('-')) continue;
    if (a.toLowerCase().endsWith('.pcd') && fs.existsSync(a)) {
      return path.resolve(a);
    }
  }
  return null;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0b0d10',
    title: 'PointCloud Viewer',
    icon: path.join(__dirname, 'icon.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.webContents.on('did-finish-load', () => {
    const f = pendingFile || getFileFromArgv(process.argv);
    if (f) {
      try {
        const buf = fs.readFileSync(f);
        mainWindow.webContents.send('open-file', {
          name: path.basename(f),
          path: f,
          buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        });
      } catch (e) {
        mainWindow.webContents.send('error', String(e));
      }
      pendingFile = null;
    }
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    const f = getFileFromArgv(argv);
    if (f && mainWindow) {
      try {
        const buf = fs.readFileSync(f);
        mainWindow.webContents.send('open-file', {
          name: path.basename(f),
          path: f,
          buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        });
      } catch (e) {
        mainWindow.webContents.send('error', String(e));
      }
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    pendingFile = filePath;
    if (mainWindow) {
      try {
        const buf = fs.readFileSync(filePath);
        mainWindow.webContents.send('open-file', {
          name: path.basename(filePath),
          path: filePath,
          buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        });
      } catch (e) {
        mainWindow.webContents.send('error', String(e));
      }
    }
  });

  app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

ipcMain.handle('pick-file', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Open .pcd file',
    properties: ['openFile'],
    filters: [{ name: 'Point Cloud (.pcd)', extensions: ['pcd'] }],
  });
  if (res.canceled || !res.filePaths.length) return null;
  const f = res.filePaths[0];
  const buf = fs.readFileSync(f);
  return {
    name: path.basename(f),
    path: f,
    buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
});

ipcMain.handle('read-dropped', async (_e, filePath) => {
  const buf = fs.readFileSync(filePath);
  return {
    name: path.basename(filePath),
    path: filePath,
    buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
});
