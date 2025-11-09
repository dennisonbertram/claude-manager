import { app, BrowserWindow, ipcMain, shell } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import {
  discoverSettings,
  resolveSettingsHierarchy
} from './main/services/settings-discovery';
import type { SettingsDiscoveryResult } from './main/services/settings-discovery';

console.log('Main process starting...');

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
    console.log('Sending skill data:', discoveries.user.skills[0]); // Debug first skill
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

console.log('Registering file:open-in-finder handler');
ipcMain.handle('file:open-in-finder', async (_event, payload: { filePath: string }) => {
  console.log('Handling file:open-in-finder with payload:', payload);
  try {
    const { filePath } = payload;
    const fullPath = path.resolve(filePath);
    console.log('Resolved path:', fullPath);

    // Show the file in Finder/Explorer
    await shell.showItemInFolder(fullPath);
    console.log('Successfully opened file in Finder');
    return { success: true };
  } catch (error: any) {
    console.error('Error opening file in Finder:', error);
    return {
      success: false,
      error: error?.message ?? String(error)
    };
  }
});

ipcMain.handle('file:open-in-editor', async (_event, payload: { filePath: string, editorPath?: string }) => {
  console.log('Handling file:open-in-editor with payload:', payload);
  try {
    const { filePath, editorPath } = payload;
    const fullPath = path.resolve(filePath);
    console.log('Resolved path:', fullPath, 'editor:', editorPath);

    if (editorPath && editorPath !== 'default') {
      // Try to open with specific editor
      const { exec } = require('child_process');
      const { promisify } = require('util');
      const execAsync = promisify(exec);

      try {
        // For macOS, use open -a "App Name" file
        // Extract app name from path
        const appName = editorPath.split('/').pop()?.replace('.app', '');
        if (appName) {
          await execAsync(`open -a "${appName}" "${fullPath}"`);
          console.log(`Successfully opened file in ${appName}`);
          return { success: true };
        }
      } catch (specificError) {
        console.log('Failed to open with specific editor, falling back to default');
      }
    }

    // Fallback: Open the file in the default application
    await shell.openPath(fullPath);
    console.log('Successfully opened file in default editor');
    return { success: true };
  } catch (error: any) {
    console.error('Error opening file in editor:', error);
    return {
      success: false,
      error: error?.message ?? String(error)
    };
  }
});

ipcMain.handle('shell:open-external', async (_event, payload: { url: string }) => {
  console.log('Handling shell:open-external with payload:', payload);
  try {
    const { url } = payload;
    await shell.openExternal(url);
    console.log('Successfully opened external url');
    return { success: true };
  } catch (error: any) {
    console.error('Error opening external url:', error);
    return {
      success: false,
      error: error?.message ?? String(error)
    };
  }
});

ipcMain.handle(
  'settings:update-value',
  async (_event, payload: { key: string; value: unknown; filePath: string }) => {
    console.log('Handling settings:update-value with payload:', payload);
    try {
      const { key, value, filePath } = payload;
      const resolvedPath = path.resolve(filePath);
      const fileContents = await fs.readFile(resolvedPath, 'utf-8');
      const json = JSON.parse(fileContents);
      json[key] = value;
      await fs.writeFile(resolvedPath, JSON.stringify(json, null, 2), 'utf-8');
      console.log('Successfully updated setting value');
      return { success: true, data: { key, value, filePath: resolvedPath } };
    } catch (error: any) {
      console.error('Error updating setting value:', error);
      return {
        success: false,
        error: error?.message ?? String(error)
      };
    }
  }
);


