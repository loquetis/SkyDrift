import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("skydrift", {
  isElectron: true,
  toggleFullscreen: (): Promise<boolean> => ipcRenderer.invoke("skydrift:toggle-fullscreen"),
  setFullscreen: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke("skydrift:set-fullscreen", enabled),
  isFullscreen: (): Promise<boolean> => ipcRenderer.invoke("skydrift:is-fullscreen"),
  quit: (): Promise<void> => ipcRenderer.invoke("skydrift:quit"),
});
