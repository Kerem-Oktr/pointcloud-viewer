const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const MAX_PCD_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB hard cap

let mainWindow = null;
let pendingFile = null;

function readPcdSafely(inputPath, { allowSymlink = false } = {}) {
  if (typeof inputPath !== 'string' || !inputPath) {
    throw new Error('Invalid path');
  }
  if (!/\.pcd$/i.test(inputPath)) {
    throw new Error('Only .pcd files are allowed');
  }
  if (!allowSymlink) {
    const lst = fs.lstatSync(inputPath);
    if (lst.isSymbolicLink()) throw new Error('Symlinks are not allowed');
  }
  const st = fs.statSync(inputPath);
  if (!st.isFile()) throw new Error('Not a regular file');
  if (st.size > MAX_PCD_BYTES) {
    throw new Error(`File too large (${st.size} bytes, max ${MAX_PCD_BYTES})`);
  }
  const buf = fs.readFileSync(inputPath);
  return {
    name: path.basename(inputPath),
    path: inputPath,
    buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  };
}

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
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const target = new URL(url);
    const here = new URL(mainWindow.webContents.getURL());
    if (target.origin !== here.origin || target.pathname !== here.pathname) {
      event.preventDefault();
    }
  });
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));

  mainWindow.webContents.on('did-finish-load', () => {
    const f = pendingFile || getFileFromArgv(process.argv);
    if (f) {
      try {
        const payload = readPcdSafely(f, { allowSymlink: true });
        mainWindow.webContents.send('open-file', payload);
      } catch (e) {
        mainWindow.webContents.send('error', String(e.message || e));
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
        const payload = readPcdSafely(f, { allowSymlink: true });
        mainWindow.webContents.send('open-file', payload);
      } catch (e) {
        mainWindow.webContents.send('error', String(e.message || e));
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
        const payload = readPcdSafely(filePath, { allowSymlink: true });
        mainWindow.webContents.send('open-file', payload);
      } catch (e) {
        mainWindow.webContents.send('error', String(e.message || e));
      }
    }
  });

  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });

  app.whenReady().then(createWindow);

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}

ipcMain.handle('pick-file', async (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return null;
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Open .pcd file',
    properties: ['openFile'],
    filters: [{ name: 'Point Cloud (.pcd)', extensions: ['pcd'] }],
  });
  if (res.canceled || !res.filePaths.length) return null;
  return readPcdSafely(res.filePaths[0], { allowSymlink: true });
});

ipcMain.handle('read-dropped', async (event, filePath) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) {
    throw new Error('Unauthorized sender');
  }
  return readPcdSafely(filePath, { allowSymlink: false });
});
