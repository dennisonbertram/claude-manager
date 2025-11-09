import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';

type DiscoverPayload = {
  startPath?: string;
};

const electronAPI = {
  discoverSettings: (startPath?: string) =>
    ipcRenderer.invoke('settings:discover', { startPath } satisfies DiscoverPayload),

  resolveSettingsHierarchy: (discoveries: unknown) =>
    ipcRenderer.invoke('settings:resolve-hierarchy', discoveries),

  openFileInFinder: (filePath: string) => {
    console.log('Calling openFileInFinder with:', filePath);
    return ipcRenderer.invoke('file:open-in-finder', { filePath });
  },

  openFileInEditor: (filePath: string, editorPath?: string) => {
    console.log('Calling openFileInEditor with:', filePath, 'editor:', editorPath);
    return ipcRenderer.invoke('file:open-in-editor', { filePath, editorPath });
  },

  openExternal: (url: string) => {
    console.log('Calling openExternal with:', url);
    return ipcRenderer.invoke('shell:open-external', { url });
  },

  updateSetting: (payload: { key: string; value: unknown; filePath: string }) => {
    console.log('Calling updateSetting with:', payload);
    return ipcRenderer.invoke('settings:update-value', payload);
  },

  onSettingsFileChanged: (
    callback: (event: IpcRendererEvent, data: any) => void
  ) => {
    const listener = (event: IpcRendererEvent, data: any) => callback(event, data);
    ipcRenderer.on('settings:file-changed', listener);
    return () => {
      ipcRenderer.removeListener('settings:file-changed', listener);
    };
  },

  removeAllListeners: (channel: string) => ipcRenderer.removeAllListeners(channel)
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
