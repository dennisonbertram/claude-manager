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

## Next steps (implementation-oriented, high-level)

- Scaffold Electron app with React UI and IPC layer.
- Implement discovery + precedence resolver + cache + watchers.
- Add settings editor with JSON schema validation and safe write flow.
- Add MCP registry view with per-scope ops and conflict UI.
- Basic skills/subagents listing and inline edits.


