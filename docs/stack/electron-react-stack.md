## Recommended stack for Electron + React on macOS (no Vite)

### Summary
- **Runtime & package manager**: Node.js with pnpm or npm
- **Scaffolding & dev**: Electron Forge + Webpack (official, stable)
- **Packaging & updates**: electron-builder (codesign + notarization on macOS)
- **UI**: React + TypeScript
- **Styling/UI kit**: Tailwind CSS + shadcn/ui (React-first tooling)
- **State**: Zustand for local UI; TanStack Query for async/IPC state
- **IPC & security**: Preload + `contextIsolation: true`, typed IPC wrappers (e.g., zod)

### Why no Vite here
- shadcn/ui tooling and community recipes are stronger around React + Webpack/Next.js patterns.
- Electron Forge’s Webpack plugin provides a straightforward setup for main, preload, and renderer without Vite-specific plugins.

### Why Node.js over Bun
- Electron is tightly coupled to Node and V8; packaging, codesign, and notarization flows are Node-first.
- Bun can introduce compatibility gaps during packaging—prefer Node for predictable macOS distribution.

### TanStack Query usage
- Wrap IPC calls as queries/mutations in the renderer:
  - Queries: `['settings', scope]`, `['mcp-servers']` etc.
  - Mutations: call preload-bridged APIs; on success, invalidate relevant queries.
- Keep Zustand for UI-only state (selection, panes, dialogs), not for persisted “server” data.

### Tooling details
- Electron Forge + Webpack: HMR for renderer, simple main/preload build, official batteries-included dev workflow.
- electron-builder: macOS codesign, hardened runtime, notarization, dmg generation; good CI story.
- Testing: Vitest/Jest for renderer and preload; Node test runner or Vitest for main.

### macOS specifics
- Hardened runtime + entitlements for packaging.
- Codesign with Developer ID; notarize for distribution outside App Store.
- Prefer Apple Silicon builds; produce universal only if required.

### Reasonable alternatives
- Next.js in renderer (great shadcn support) via custom Electron + Next integration (adds complexity).
- Redux if middleware-heavy or multi-window shared state becomes complex.

### Actionable recommendation
- Standardize on Node + Electron Forge (Webpack) + electron-builder, React + TS, Tailwind + shadcn/ui, Zustand + TanStack Query.


