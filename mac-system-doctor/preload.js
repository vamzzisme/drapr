
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    invoke: (url, options) => ipcRenderer.invoke('api-call', { url, ...options }),
    onProgress: (callback) => ipcRenderer.on('scan-progress', (_event, value) => callback(value)),
    getAppVersion: () => ipcRenderer.invoke('get-version'),
    trashItem: (filePath) => ipcRenderer.invoke('trash-item', filePath)
});
