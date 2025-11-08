import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import {
  discoverSettings,
  resolveSettingsHierarchy
} from './main/services/settings-discovery';
import type { SettingsDiscoveryResult } from './main/services/settings-discovery';

declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      contextIsolation: true,
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      nodeIntegration: false
    }
  });

  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('settings:discover', async (_event, payload: { startPath?: string } = {}) => {
  const startPath = payload?.startPath
    ? path.resolve(payload.startPath)
    : process.cwd();

  try {
    const discoveries = await discoverSettings(startPath);
    return { success: true, data: discoveries };
  } catch (error: any) {
    return {
      success: false,
      error: error?.message ?? String(error)
    };
  }
});

ipcMain.handle(
  'settings:resolve-hierarchy',
  async (_event, discoveries: SettingsDiscoveryResult) => {
    try {
      const resolved = resolveSettingsHierarchy(discoveries);
      return { success: true, data: resolved };
    } catch (error: any) {
      return {
        success: false,
        error: error?.message ?? String(error)
      };
    }
  }
);


