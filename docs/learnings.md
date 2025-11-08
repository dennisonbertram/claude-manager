## Global learnings

- **Precedence is central**: Enterprise → CLI args → local project → project → user. The UI must always show active values with “why” and expose all layers.
- **Mixed formats**: JSON settings and Markdown (with YAML frontmatter) for skills/subagents/commands require dual parsing and validation paths.
- **Safe edit pipeline matters**: Validate → backup → (optional) dry-run → write → verify → notify; edits should be source-aware (scope + path).
- **MCP requires source tracking**: A central registry should aggregate from enterprise, user, project, plugins, and CLI-registered servers with conflict handling.
- **Real-time sync**: File watchers with debouncing are needed to keep the cache and UI consistent when external edits occur.
- **Testing surfaces hidden edge cases**: Discovery across nested projects, symlinks, and missing directories; precedence correctness; merge vs replace behaviors.

## Assumptions to confirm

- We will ship a desktop Electron app for the primary UX; current codebase includes a Bun bootstrap only and no Electron scaffolding yet.
- MVP prioritizes settings, MCP, and discovery/precedence ahead of advanced plugin management.
- Enterprise paths and macOS/Linux/Windows variants will be supported; we’ll validate at runtime and degrade gracefully.

### UI Foundation Setup (2025-11-08)
- **Tailwind in Electron**: Need to configure content paths for renderer directory specifically
- **shadcn/ui compatibility**: Works well with Electron + React + TypeScript
- **CSS variables**: Essential for theming support (light/dark modes)
- **Component organization**: `components/ui/` pattern scales well for shadcn/ui
- **Radix UI dependencies**: Required for complex components like Tabs and ScrollArea
- **Badge variants**: Color coding works well for scope identification (enterprise=red, user=blue, etc.)
- **Responsive design**: Grid layouts adapt well to different screen sizes
- **Scrollable content**: Essential for long lists of settings and extensions
- **Visual hierarchy**: Clear separation between different types of information

### Interface Design Patterns (2025-11-08)
- **4-tab layout**: Overview (dashboard), Settings Files (detailed), Projects (list), Hierarchy (resolution)
- **Status indicators**: Checkmarks/X marks for presence, badges for counts, color coding for scopes
- **Information density**: Balance between summary cards and detailed expandable content
- **Real-time feedback**: File change notifications provide immediate user feedback
- **Progressive disclosure**: Show summary first, allow drilling down into details
- **Context preservation**: Show file paths and relationships to help users understand context

### Individual Settings Pages Restructure (2025-11-08)
- **Dedicated pages improve focus**: Each user setting type gets its own full-page view
- **Visual JSON display enhances clarity**: Formatted, scrollable JSON content for all configurations
- **Focused content organization**: Skills, agents, hooks, instructions, and MCP servers each have dedicated space
- **Better information density**: Full content display without navigation nesting
- **Improved user experience**: Clear separation of concerns with dedicated interfaces
- **Enhanced discoverability**: Each setting type is equally visible in main navigation
- **Auto-discovery on load**: Application automatically scans for settings when opened, eliminating manual discovery step

### Electron API Context Awareness (2025-11-08)
- **Browser vs Electron context matters**: `window.electronAPI` only exists in Electron renderer process, not in regular browsers
- **Graceful degradation**: Detect context and show appropriate messages when APIs are unavailable
- **Preload script isolation**: `contextBridge.exposeInMainWorld` safely exposes APIs without direct Node.js access
- **IPC communication is asynchronous**: All Electron API calls return promises and need proper error handling
- **Development vs testing**: Playwright can test UI but not Electron-specific functionality

## Next steps (implementation-oriented, high-level)

- ✅ Scaffold Electron app with React UI and IPC layer.
- ✅ Implement discovery + precedence resolver + cache + watchers.
- Add settings editor with JSON schema validation and safe write flow.
- Add MCP registry view with per-scope ops and conflict UI.
- Basic skills/subagents listing and inline edits.


