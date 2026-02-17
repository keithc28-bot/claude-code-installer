const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('installer', {
  startInstall: () => ipcRenderer.invoke('start-install'),
  retryInstall: () => ipcRenderer.invoke('retry-install'),
  launchClaude: () => ipcRenderer.invoke('launch-claude'),
  copyError: (text) => ipcRenderer.invoke('copy-error', text),
  quit: () => ipcRenderer.invoke('quit'),
  onEvent: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('installer-event', handler);
    return () => ipcRenderer.removeListener('installer-event', handler);
  },
});
