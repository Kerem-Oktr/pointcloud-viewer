const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  pickFile: () => ipcRenderer.invoke('pick-file'),
  readDropped: (filePath) => ipcRenderer.invoke('read-dropped', filePath),
  onOpenFile: (cb) => ipcRenderer.on('open-file', (_e, payload) => cb(payload)),
  onError: (cb) => ipcRenderer.on('error', (_e, msg) => cb(msg)),
});
