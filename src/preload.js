const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('margaret', {
  getConfig: () => ipcRenderer.sendSync('get-config'),
  getState: () => ipcRenderer.sendSync('get-state'),
  setState: (patch) => ipcRenderer.send('set-state', patch),
  setIgnore: (ignore) => ipcRenderer.send('set-ignore', ignore),
  getCursor: () => ipcRenderer.invoke('get-cursor'),
  warpCursor: (x, y) => ipcRenderer.send('warp-cursor', { x, y }),
  showMenu: () => ipcRenderer.send('show-menu'),
  log: (msg) => ipcRenderer.send('log', String(msg)),
  on: (channel, fn) => {
    if (!['replay', 'skip', 'skip-story', 'antic'].includes(channel)) return;
    ipcRenderer.on(channel, (_e, data) => fn(data));
  },
});
