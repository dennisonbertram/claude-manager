## What we’re building

**TL;DR**: A desktop settings manager for Claude Code that discovers, visualizes, and safely edits all Claude-related configuration and assets across user, project, and enterprise scopes—covering settings, MCP servers, skills, subagents, hooks, and env vars—while respecting precedence and providing robust validation, backup, and file-watching.

### Problem
- Claude Code settings and related assets live across multiple locations and formats (JSON, Markdown with frontmatter).
- It’s hard to see which values are active, resolve conflicts, and make safe edits without breaking workflows.

### Solution
- A unified Electron-based UI that:
  - Discovers all relevant files across scopes (enterprise → project → user) and shows the active value with precedence reasoning.
  - Provides editors for settings, permissions, hooks, skills, subagents, MCP servers, and environment variables with schema validation.
  - Performs safe writes (backup → validate → write → verify) and supports dry-run previews.
  - Watches files for external changes and keeps the UI in sync.
  - Maintains a central MCP server registry view with sources and conflict resolution.

### Core scope (from current repo docs)
- **Discovery**: Walk directory trees to find `.claude/` and `.mcp.json`, read enterprise/user/project/local files, index skills/agents/commands.
- **Precedence resolution**: Present active values and all layers for each key.
- **Editors**:
  - Settings editor (including `permissions`, `hooks`, `sandbox`, `model`, `statusLine`, etc.).
  - MCP servers manager (add/remove/update across scopes; source-aware).
  - Skills and subagents manager (Markdown with YAML frontmatter).
  - Environment variables editor.
- **Safety & validation**: JSON schema validation, backups, rollback on failure, dry-run previews, and verification where possible.
- **File watchers & caching**: Watch relevant files, debounce updates, cache discoveries with invalidation.
- **Testing**: Coverage for discovery, precedence, MCP registry, editing safety, and validation.

### Not in initial MVP
- Cloud sync or remote collaboration.
- Telemetry beyond basic error handling.
- Plugin marketplace UX (beyond reading plugin manifests where present).

### Target architecture (high level)
- Electron UI (React) → State (Zustand/Redux) → IPC API → Node services (settings manager, MCP registry, watchers, validation, backups) → Filesystem sources.

### MVP checklist
- Discovery across enterprise/user/project/local scopes with precedence display.
- Settings editor with JSON validation and safe write flow.
- MCP registry view with per-scope add/remove/update and conflict handling.
- Skills and subagents listing with basic edit flows.
- File watchers that update state and UI.
- Tests for discovery, precedence, and edit safety.

### Dev quickstart
See root `README.md` for Bun-based bootstrap; Electron scaffolding will be added during implementation.


