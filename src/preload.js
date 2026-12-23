const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('margaret', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  getState: () => ipcRenderer.invoke('get-state'),
  setState: (patch) => ipcRenderer.send('set-state', patch),
  setIgnore: (ignore) => ipcRenderer.send('set-ignore', ignore),
  getCursor: () => ipcRenderer.invoke('get-cursor'),
  warpCursor: (x, y) => ipcRenderer.send('warp-cursor', { x, y }),
  showMenu: () => ipcRenderer.send('show-menu'),
  log: (msg) => ipcRenderer.send('log', String(msg)),
  on: (channel, fn) => {
    if (['replay', 'skip', 'skip-story', 'antic', 'bounds'].includes(channel)) ipcRenderer.on(channel, (_e, data) => fn(data));
  },
});
