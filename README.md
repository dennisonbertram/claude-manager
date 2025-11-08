# agents-md-manager

To install dependencies:

```bash
npm install
```

To run:

```bash
npm start
```

### Important: Electron Application

This is an **Electron application** that requires specific APIs to function properly. Make sure to run it using Electron:

```bash
npm start  # This runs the Electron app with all required APIs
```

**⚠️ Do not open the application directly in a web browser**, as the Electron APIs will not be available. The app requires the Electron runtime to access file system operations and other system-level features.

If you see "Electron APIs are not available in the renderer process" error, it means you're trying to access the app through a regular web browser instead of the Electron application.

This project runs on **Node.js** with TypeScript (via `tsx`) and **Electron** for the desktop application.

## Documentation

- Overview: docs/overview/what-we-are-building.md
- Stack (Electron + React on macOS): docs/stack/electron-react-stack.md
- Reference: docs/reference/claude-code-settings-management-reference.md
- Strategy: docs/strategy/settings-discovery-strategy.md
- Learnings: docs/learnings.md
- Dev log: docs/logs/devlog.md
- Troubleshooting: docs/troubleshooting/electron-api-availability.md
