// Safe bridge: the page can only call these functions, nothing else from Node.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('vault', {
  load: () => ipcRenderer.invoke('db:load'),
  save: (data) => ipcRenderer.invoke('db:save', data),
  dataPath: () => ipcRenderer.invoke('app:dataPath'),
  pickExe: (multi) => ipcRenderer.invoke('dialog:exe', !!multi),
  pickImage: () => ipcRenderer.invoke('dialog:image'),
  pickMedia: (kind, multi) => ipcRenderer.invoke('dialog:media', kind, !!multi),
  launch: (exe, minimize) => ipcRenderer.invoke('game:launch', exe, !!minimize),
  reveal: (exe) => ipcRenderer.invoke('game:reveal', exe)
});
