# Electron API Availability Issue

## Problem
When running the Claude Code Settings Manager, you may encounter the error:

```
Electron APIs are not available in the renderer process.
```

## Root Cause
This error occurs when the application is accessed through a regular web browser instead of running as an Electron application. The Electron APIs (like file system access, IPC communication, etc.) are only available in the Electron runtime context.

## When This Happens
1. **Opening the dev server URL directly in a browser**: `http://localhost:49251/main_window`
2. **Using browser automation tools like Playwright** to access the Electron app
3. **Any scenario where the code runs in a regular browser context instead of Electron**

## How to Fix It

### Correct Way to Run the Application
Always use the Electron start command:

```bash
npm start
# or
npm run dev
```

This will:
1. Start the Electron application
2. Load the preload script that exposes the `electronAPI` on the window object
3. Make all Electron APIs available to the renderer process

### What Happens Behind the Scenes

1. **Main Process** (`src/main.ts`):
   - Creates a `BrowserWindow` with `webPreferences.preload` set to the preload script
   - Registers IPC handlers for `settings:discover`, `settings:resolve-hierarchy`, etc.

2. **Preload Script** (`src/preload.ts`):
   - Uses `contextBridge.exposeInMainWorld('electronAPI', electronAPI)` to safely expose APIs
   - Creates a bridge between the isolated renderer process and main process

3. **Renderer Process** (`src/renderer/renderer.tsx`):
   - Accesses `window.electronAPI.discoverSettings()` etc.
   - Only works when running in Electron context

### Browser vs Electron Context

| Context | `window.electronAPI` | Functionality |
|---------|---------------------|---------------|
| Electron App | ✅ Available | Full functionality |
| Web Browser | ❌ Undefined | Limited to web APIs only |

### Development Notes

- The preload script uses `contextBridge` for security (prevents direct Node.js access in renderer)
- IPC communication is asynchronous and uses promises
- File system operations are handled in the main process for security

### Testing Electron-Specific Features

When testing with tools like Playwright, remember that the Electron APIs won't be available. For UI testing, focus on the visual design and layout, but for functional testing of settings discovery, you'll need to run the actual Electron application.

### Error Prevention

The application now includes graceful error handling for this scenario:
- Detects when running in browser vs Electron context
- Shows appropriate error messages
- Disables functionality that requires Electron APIs
