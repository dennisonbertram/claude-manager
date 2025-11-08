# Claude Code Settings Discovery & Management Strategy

A comprehensive plan for discovering, indexing, and managing Claude Code settings across a machine.

---

## Part 1: Complete File Discovery Strategy

### 1.1 Settings Files Locations Map

```
User Level (Global):
  ~/.claude/settings.json                    # Main user settings
  ~/.claude/settings.local.json              # (rare, but possible)
  ~/.claude/CLAUDE.md                        # User memory/instructions

Project Level:
  {project-root}/.claude/settings.json       # Team-shared settings
  {project-root}/.claude/settings.local.json # Personal project overrides
  {project-root}/.claude/CLAUDE.md           # Project memory/instructions
  {project-root}/.mcp.json                   # Project MCP server config (newer)
  {project-root}/.claude/mcp.json            # Legacy MCP config (in .claude folder)

Extensions & Components:
  ~/.claude/skills/*/SKILL.md                # User-level skills
  {project}/.claude/skills/*/SKILL.md        # Project skills

  ~/.claude/agents/*/agent.md                # User-level subagents
  {project}/.claude/agents/*/agent.md        # Project subagents

  ~/.claude/commands/*/command.md            # User-level slash commands
  {project}/.claude/commands/*/command.md    # Project commands

Enterprise Level (Admin-managed):
  macOS:   /Library/Application Support/ClaudeCode/managed-settings.json
  macOS:   /Library/Application Support/ClaudeCode/managed-mcp.json
  Linux:   /etc/claude-code/managed-settings.json
  Linux:   /etc/claude-code/managed-mcp.json
  Windows: C:\ProgramData\ClaudeCode\managed-settings.json
  Windows: C:\ProgramData\ClaudeCode\managed-mcp.json
```

### 1.2 Discovery Algorithm (Hierarchical)

```typescript
// Pseudocode for discovering all settings

function discoverAllSettings(startPath: string) {
  const findings = {
    user: {
      settings: null,
      memory: null,
      skills: [],
      agents: [],
      commands: [],
      mcpServers: []
    },
    enterprise: {
      settings: null,
      mcpServers: null
    },
    projects: [
      {
        path: string,
        settings: null,
        settingsLocal: null,
        memory: null,
        skills: [],
        agents: [],
        commands: [],
        mcpServers: null,
        parentProjects: [] // Walk up to find if nested
      }
    ]
  };

  // 1. Discover User-level settings
  findings.user.settings = readIfExists("~/.claude/settings.json");
  findings.user.memory = readIfExists("~/.claude/CLAUDE.md");
  findings.user.skills = scanDirectory("~/.claude/skills/*/SKILL.md");
  findings.user.agents = scanDirectory("~/.claude/agents/*.md");
  findings.user.commands = scanDirectory("~/.claude/commands/*.md");
  findings.user.mcpServers = parseJsonKey(findings.user.settings, "mcpServers");

  // 2. Discover Enterprise-level settings (platform-specific)
  findings.enterprise.settings = readEnterpriseSettings();
  findings.enterprise.mcpServers = readEnterpriseMcpServers();

  // 3. Discover Project-level settings (walk up directory tree)
  let currentPath = startPath;
  while (currentPath !== "/" && currentPath !== rootDrive()) {
    const claudeDir = path.join(currentPath, ".claude");
    if (fs.existsSync(claudeDir)) {
      const project = {
        path: currentPath,
        settings: readIfExists(path.join(claudeDir, "settings.json")),
        settingsLocal: readIfExists(path.join(claudeDir, "settings.local.json")),
        memory: readIfExists(path.join(claudeDir, "CLAUDE.md")),
        skills: scanDirectory(path.join(claudeDir, "skills/*/SKILL.md")),
        agents: scanDirectory(path.join(claudeDir, "agents/*.md")),
        commands: scanDirectory(path.join(claudeDir, "commands/*.md")),
        mcpServers: readIfExists(path.join(claudeDir, "mcp.json")),
        parentProjects: [] // Will fill after loop
      };
      findings.projects.push(project);
    }

    // Also check for .mcp.json at project root (newer location)
    const mcpJsonPath = path.join(currentPath, ".mcp.json");
    if (fs.existsSync(mcpJsonPath)) {
      const lastProject = findings.projects[findings.projects.length - 1];
      if (lastProject && lastProject.path === currentPath) {
        lastProject.mcpServers = readJson(mcpJsonPath);
      }
    }

    currentPath = path.dirname(currentPath);
  }

  // 4. Identify nested projects and hierarchy
  findings.projects = identifyProjectHierarchy(findings.projects);

  return findings;
}

function identifyProjectHierarchy(projects) {
  // Sort by path depth (deepest first)
  projects.sort((a, b) => b.path.split(path.sep).length - a.path.split(path.sep).length);

  projects.forEach((project, i) => {
    for (let j = i + 1; j < projects.length; j++) {
      if (projects[j].path.startsWith(project.path + path.sep)) {
        project.parentProjects.push(projects[j]);
      }
    }
  });

  return projects;
}
```

### 1.3 Settings Precedence Resolution

```typescript
interface ResolvedSettings {
  source: "enterprise" | "local" | "project" | "user" | "inherited";
  value: any;
  allLayers: { source: string; value: any }[]; // For UI to show all options
}

function resolveSettingsHierarchy(discoveries) {
  const resolved = {};

  // Define all possible top-level keys
  const allKeys = new Set();

  // Collect all keys from all settings files
  [
    discoveries.enterprise.settings,
    discoveries.user.settings,
    ...discoveries.projects.map(p => p.settings),
    ...discoveries.projects.map(p => p.settingsLocal)
  ].forEach(settings => {
    if (settings) Object.keys(settings).forEach(k => allKeys.add(k));
  });

  // For each key, determine active value following precedence
  allKeys.forEach(key => {
    const layers = [];

    // Check each level in reverse precedence order
    if (discoveries.enterprise.settings?.[key] !== undefined) {
      layers.push({ source: "enterprise", value: discoveries.enterprise.settings[key] });
    }

    // Find most specific project (deepest)
    let localValue = null;
    let projectValue = null;
    discoveries.projects.forEach(p => {
      if (p.settingsLocal?.[key] !== undefined) localValue = p.settingsLocal[key];
      if (p.settings?.[key] !== undefined) projectValue = p.settings[key];
    });

    if (localValue !== null) layers.push({ source: "local", value: localValue });
    if (projectValue !== null) layers.push({ source: "project", value: projectValue });
    if (discoveries.user.settings?.[key] !== undefined) {
      layers.push({ source: "user", value: discoveries.user.settings[key] });
    }

    resolved[key] = {
      source: layers[0]?.source || "inherited",
      value: layers[0]?.value || null,
      allLayers: layers
    };
  });

  return resolved;
}
```

---

## Part 2: MCP Server Discovery & Central Registry

### 2.1 MCP Server Sources

```typescript
interface MCPServerRegistry {
  servers: Map<string, MCPServerEntry>;
  sources: MCPServerSource[];
  lastUpdated: Date;
}

interface MCPServerEntry {
  name: string;
  type: "http" | "sse" | "stdio";
  configuration: any;
  scopes: {
    user?: boolean;      // In ~/.claude/settings.json
    project?: boolean;   // In .mcp.json
    local?: boolean;     // In .claude/settings.local.json
    enterprise?: boolean; // In managed-mcp.json
    plugin?: string[];   // Plugin names providing this server
  };
  sources: MCPServerSource[];
  merged: boolean; // If same server in multiple scopes
}

interface MCPServerSource {
  scope: "user" | "project" | "local" | "enterprise" | "plugin";
  location: string; // File path
  configuration: any;
  priority: number; // For conflict resolution
}
```

### 2.2 MCP Discovery Strategy

```typescript
function discoverMCPServers(discoveries) {
  const registry = new Map<string, MCPServerEntry>();

  // 1. Enterprise MCP servers (highest priority)
  const enterpriseMcp = discoveries.enterprise.mcpServers;
  if (enterpriseMcp?.mcpServers) {
    Object.entries(enterpriseMcp.mcpServers).forEach(([name, config]) => {
      registry.set(name, {
        name,
        type: config.type || (config.url ? "http" : config.command ? "stdio" : "sse"),
        configuration: config,
        scopes: { enterprise: true },
        sources: [{
          scope: "enterprise",
          location: getEnterpriseMcpPath(),
          configuration: config,
          priority: 100
        }],
        merged: false
      });
    });
  }

  // 2. User-level MCP servers
  const userSettings = discoveries.user.settings;
  if (userSettings?.mcpServers) {
    Object.entries(userSettings.mcpServers).forEach(([name, config]) => {
      if (registry.has(name)) {
        // Merge with existing
        const entry = registry.get(name)!;
        entry.scopes.user = true;
        entry.merged = true;
        entry.sources.push({
          scope: "user",
          location: "~/.claude/settings.json",
          configuration: config,
          priority: 40
        });
      } else {
        registry.set(name, {
          name,
          type: config.type || (config.url ? "http" : config.command ? "stdio" : "sse"),
          configuration: config,
          scopes: { user: true },
          sources: [{
            scope: "user",
            location: "~/.claude/settings.json",
            configuration: config,
            priority: 40
          }],
          merged: false
        });
      }
    });
  }

  // 3. Project-level MCP servers (.mcp.json)
  discoveries.projects.forEach(project => {
    if (project.mcpServers?.mcpServers) {
      Object.entries(project.mcpServers.mcpServers).forEach(([name, config]) => {
        if (registry.has(name)) {
          const entry = registry.get(name)!;
          entry.scopes.project = true;
          entry.merged = true;
          entry.sources.push({
            scope: "project",
            location: path.join(project.path, ".mcp.json"),
            configuration: config,
            priority: 30
          });
        } else {
          registry.set(name, {
            name,
            type: config.type || (config.url ? "http" : config.command ? "stdio" : "sse"),
            configuration: config,
            scopes: { project: true },
            sources: [{
              scope: "project",
              location: path.join(project.path, ".mcp.json"),
              configuration: config,
              priority: 30
            }],
            merged: false
          });
        }
      });
    }

    // Also check .claude/mcp.json (legacy)
    if (project.mcpServers?.mcpServers) {
      // Same logic as above but mark as local if in .claude/mcp.json
    }
  });

  // 4. Plugin-provided MCP servers (from plugin.json or .mcp.json)
  // This requires parsing plugin manifests
  const plugins = discoverPlugins();
  plugins.forEach(plugin => {
    if (plugin.mcpServers) {
      Object.entries(plugin.mcpServers).forEach(([name, config]) => {
        if (registry.has(name)) {
          const entry = registry.get(name)!;
          if (!entry.scopes.plugin) entry.scopes.plugin = [];
          entry.scopes.plugin.push(plugin.name);
          entry.sources.push({
            scope: "plugin",
            location: plugin.manifestPath,
            configuration: config,
            priority: 60
          });
        } else {
          registry.set(name, {
            name,
            type: config.type || (config.url ? "http" : config.command ? "stdio" : "sse"),
            configuration: config,
            scopes: { plugin: [plugin.name] },
            sources: [{
              scope: "plugin",
              location: plugin.manifestPath,
              configuration: config,
              priority: 60
            }],
            merged: false
          });
        }
      });
    }
  });

  // 5. CLI-registered servers (from ~/.clauderc or internal database)
  const cliServers = readCliRegisteredServers(); // Via `claude mcp list`
  cliServers.forEach(server => {
    if (!registry.has(server.name)) {
      registry.set(server.name, {
        name: server.name,
        type: server.type,
        configuration: server.configuration,
        scopes: { [server.scope]: true },
        sources: [{
          scope: server.scope as any,
          location: "CLI Registry", // Internal to Claude Code
          configuration: server.configuration,
          priority: 20
        }],
        merged: false
      });
    }
  });

  return {
    servers: registry,
    lastUpdated: new Date(),
    totalCount: registry.size,
    byScope: {
      enterprise: Array.from(registry.values()).filter(s => s.scopes.enterprise).length,
      user: Array.from(registry.values()).filter(s => s.scopes.user).length,
      project: Array.from(registry.values()).filter(s => s.scopes.project).length,
      plugin: Array.from(registry.values()).filter(s => s.scopes.plugin).length
    }
  };
}
```

### 2.3 Central MCP Registry Cache

```typescript
// Instead of discovering every time, maintain an index

class MCPServerRegistry {
  private cache: MCPServerEntry[] = [];
  private cacheFile = "~/.claude/mcp-registry.json"; // Electron app cache
  private fileWatchers = new Map<string, FSWatcher>();

  async initialize(discoveries) {
    this.cache = discoverMCPServers(discoveries);
    await this.saveCacheToFile();
    this.setupFileWatchers(discoveries);
  }

  private setupFileWatchers(discoveries) {
    // Watch all files that can change MCP configuration
    const watchPaths = [
      "~/.claude/settings.json",
      ...discoveries.projects.map(p => path.join(p.path, ".mcp.json")),
      ...discoveries.projects.map(p => path.join(p.path, ".claude/mcp.json")),
      getEnterpriseMcpPath()
    ];

    watchPaths.forEach(filePath => {
      if (fs.existsSync(filePath)) {
        this.fileWatchers.set(filePath, fs.watch(filePath, () => {
          // Invalidate cache and rediscover
          this.invalidateCache();
          this.emitEvent("mcp-servers-changed");
        }));
      }
    });
  }

  private invalidateCache() {
    this.cache = [];
  }

  async getServers() {
    if (this.cache.length === 0) {
      this.cache = await this.loadCacheOrDiscover();
    }
    return this.cache;
  }

  async addServer(name: string, config: any, scope: "user" | "project" | "local") {
    // Add server to appropriate settings file
    // Update cache
    // Trigger file watchers if needed
  }

  async removeServer(name: string, scope?: string) {
    // Remove from all or specific scope
    // Update cache
  }

  async updateServer(name: string, config: any, scope: string) {
    // Update configuration
    // Update cache
  }
}
```

---

## Part 3: Properly Editing Settings (Add/Remove Features)

### 3.1 Safe Editing Strategy

```typescript
interface EditOperation {
  scope: "user" | "project" | "local" | "enterprise";
  path: string;
  action: "create" | "update" | "delete" | "merge";
  key: string;
  value: any;

  // For safety
  backup: string;
  validation: ValidationResult;
  dryRun: boolean;
}

class SettingsManager {
  // Before any edit:
  // 1. Validate the operation
  // 2. Create backup
  // 3. Dry run (if enabled)
  // 4. Execute
  // 5. Verify with CLI if possible

  async editSetting(operation: EditOperation) {
    // Step 1: Validate
    const validation = this.validateOperation(operation);
    if (!validation.valid) {
      throw new Error(`Validation failed: ${validation.errors.join(", ")}`);
    }

    // Step 2: Backup original file
    const backupPath = await this.createBackup(operation.path);

    try {
      // Step 3: Dry run (parse and validate without writing)
      if (operation.dryRun) {
        const proposed = this.applyOperationToFile(operation.path, operation, true);
        return { success: true, preview: proposed, backupPath };
      }

      // Step 4: Apply changes
      const result = this.applyOperationToFile(operation.path, operation, false);

      // Step 5: Verify (if possible)
      if (operation.scope === "user" || operation.scope === "project") {
        const verified = await this.verifyWithClaude(operation);
        if (!verified) {
          throw new Error("Verification failed");
        }
      }

      return { success: true, backupPath };
    } catch (error) {
      // Rollback on failure
      await this.restoreBackup(backupPath, operation.path);
      throw error;
    }
  }

  private applyOperationToFile(filePath: string, operation: EditOperation, dryRun: boolean) {
    const content = fs.readFileSync(filePath, "utf-8");
    let data = JSON.parse(content);

    switch (operation.action) {
      case "create":
        if (!data[operation.key]) {
          data[operation.key] = operation.value;
        } else {
          throw new Error(`Key ${operation.key} already exists`);
        }
        break;

      case "update":
        if (data[operation.key] === undefined) {
          throw new Error(`Key ${operation.key} does not exist`);
        }
        data[operation.key] = this.deepMerge(data[operation.key], operation.value);
        break;

      case "delete":
        delete data[operation.key];
        break;

      case "merge":
        data = this.deepMerge(data, operation.value);
        break;
    }

    if (!dryRun) {
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    }

    return data;
  }

  private validateOperation(operation: EditOperation) {
    const errors = [];

    // Check if file exists
    if (!fs.existsSync(operation.path) && operation.action !== "create") {
      if (operation.action !== "create") {
        errors.push(`File not found: ${operation.path}`);
      }
    }

    // Validate JSON
    try {
      const content = fs.readFileSync(operation.path, "utf-8");
      JSON.parse(content);
    } catch (e) {
      errors.push(`Invalid JSON in ${operation.path}`);
    }

    // Validate key names (for top-level keys)
    const validTopLevelKeys = [
      "permissions", "env", "hooks", "sandbox", "model", "statusLine",
      "outputStyle", "forceLoginMethod", "forceLoginOrgUUID",
      "enableAllProjectMcpServers", "enabledMcpjsonServers",
      "disabledMcpjsonServers", "allowedMcpServers", "deniedMcpServers",
      "companyAnnouncements", "cleanupPeriodDays", "includeCoAuthoredBy",
      "disableAllHooks", "apiKeyHelper", "mcpServers"
    ];

    if (operation.action === "create" && !validTopLevelKeys.includes(operation.key)) {
      errors.push(`Unknown setting key: ${operation.key}`);
    }

    // Validate tool names in permissions
    if (operation.key === "permissions") {
      const validTools = [
        "Read", "Write", "Edit", "Glob", "Grep", "Bash",
        "WebFetch", "WebSearch", "SlashCommand", "Task", "TodoWrite",
        "NotebookEdit", "NotebookRead"
      ];
      // Add MCP tool validation
    }

    // Validate hook events
    if (operation.key === "hooks") {
      const validEvents = [
        "PreToolUse", "PostToolUse", "UserPromptSubmit", "Notification",
        "Stop", "SubagentStop", "PreCompact", "SessionStart", "SessionEnd"
      ];
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  private async createBackup(filePath: string): Promise<string> {
    const backupDir = path.join(path.dirname(filePath), ".backups");
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const backupPath = path.join(backupDir, `${path.basename(filePath)}.${timestamp}.bak`);
    fs.copyFileSync(filePath, backupPath);
    return backupPath;
  }

  private async restoreBackup(backupPath: string, originalPath: string) {
    fs.copyFileSync(backupPath, originalPath);
  }
}
```

### 3.2 Adding Features to Existing Settings

```typescript
// Example: Add a new permission rule

async function addPermissionRule(
  rule: string,
  type: "allow" | "ask" | "deny",
  scope: "user" | "project" | "local"
) {
  const settingsPath = getSettingsPath(scope);

  const operation: EditOperation = {
    scope,
    path: settingsPath,
    action: "update",
    key: "permissions",
    value: {
      [type]: [rule] // Will be deep merged with existing
    },
    backup: "",
    validation: {},
    dryRun: false
  };

  await settingsManager.editSetting(operation);
}

// Example: Remove a hook

async function removeHook(
  eventName: string,
  hookIndex: number,
  scope: "user" | "project"
) {
  const settingsPath = getSettingsPath(scope);
  const content = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));

  if (content.hooks?.[eventName]?.[hookIndex]) {
    content.hooks[eventName].splice(hookIndex, 1);

    const operation: EditOperation = {
      scope,
      path: settingsPath,
      action: "update",
      key: "hooks",
      value: content.hooks,
      backup: "",
      validation: {},
      dryRun: false
    };

    await settingsManager.editSetting(operation);
  }
}

// Example: Add MCP server to specific scope

async function addMCPServer(
  name: string,
  config: MCPServerConfig,
  scope: "user" | "project" | "local"
) {
  // For user scope: add to ~/.claude/settings.json
  // For project scope: add to .mcp.json (or create if missing)
  // For local scope: add to .claude/settings.local.json

  const settingsPath = scope === "project"
    ? path.join(process.cwd(), ".mcp.json")
    : getSettingsPath(scope);

  // Ensure parent directory exists
  const dir = path.dirname(settingsPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  // Read or create settings
  let data = {};
  if (fs.existsSync(settingsPath)) {
    data = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  }

  // Add server
  if (!data.mcpServers) data.mcpServers = {};
  data.mcpServers[name] = config;

  // Write back
  fs.writeFileSync(settingsPath, JSON.stringify(data, null, 2));

  // Update registry
  await mcpRegistry.refresh();
}
```

---

## Part 4: Challenges & Solutions

### 4.1 Multi-Scope Conflicts

**Challenge**: Same setting defined in multiple scopes with different values

**Solution**:
```typescript
interface ConflictResolution {
  setting: string;
  conflicts: Array<{
    scope: string;
    path: string;
    value: any;
  }>;
  active: {
    scope: string;
    reason: string;
  };
  suggestions: Array<{
    action: "accept" | "override" | "merge";
    description: string;
  }>;
}

// UI should:
// 1. Show all versions of a conflicting setting
// 2. Show which one is active and why
// 3. Let user choose which to keep or merge
// 4. Warn about consequences
```

### 4.2 Merging vs Replacing Settings Objects

**Challenge**: When editing nested objects (permissions, hooks), should we merge or replace?

**Solution**:
```typescript
// Use deep merge for most operations
function deepMerge(target, source) {
  const result = { ...target };

  for (const key in source) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(result[key] || {}, source[key]);
    } else if (Array.isArray(source[key])) {
      // For arrays, typically append or replace based on context
      result[key] = source[key]; // Replace for now, can be smarter
    } else {
      result[key] = source[key];
    }
  }

  return result;
}

// But provide UI option to:
// - Merge settings objects
// - Replace entire key
// - Append to arrays (for rules, hooks)
// - Remove specific items from arrays
```

### 4.3 Environment Variable Expansion

**Challenge**: MCP configs use `${VAR}` syntax for environment variables

**Solution**:
```typescript
function expandEnvironmentVariables(value: any): any {
  if (typeof value === 'string') {
    return value.replace(/\$\{([^}:]+)(:-[^}]*)?\}/g, (match, varName, defaultPart) => {
      const defaultValue = defaultPart?.substring(2); // Remove ":-"
      return process.env[varName] || defaultValue || match;
    });
  }

  if (typeof value === 'object' && value !== null) {
    const result = Array.isArray(value) ? [] : {};
    for (const key in value) {
      result[key] = expandEnvironmentVariables(value[key]);
    }
    return result;
  }

  return value;
}
```

### 4.4 Plugin Discovery

**Challenge**: Plugins can provide settings, MCP servers, skills, agents

**Solution**:
```typescript
function discoverPlugins() {
  const pluginPaths = [
    "~/.claude/plugins",           // User-level plugins
    "./.claude/plugins",            // Project-level plugins
    "/Library/...ClaudeCode/plugins" // System plugins
  ];

  const plugins = [];

  pluginPaths.forEach(pluginDir => {
    if (!fs.existsSync(pluginDir)) return;

    fs.readdirSync(pluginDir).forEach(pluginName => {
      const pluginPath = path.join(pluginDir, pluginName);
      const manifestPath = path.join(pluginPath, "plugin.json");

      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

        plugins.push({
          name: pluginName,
          manifestPath,
          path: pluginPath,
          mcpServers: manifest.mcpServers,
          skills: fs.readdirSync(path.join(pluginPath, "skills")).map(s =>
            path.join(pluginPath, "skills", s, "SKILL.md")
          ),
          agents: fs.readdirSync(path.join(pluginPath, "agents")).map(a =>
            path.join(pluginPath, "agents", a)
          ),
          hooks: manifest.hooks,
          enabled: isPluginEnabled(pluginName)
        });
      }
    });
  });

  return plugins;
}
```

---

## Part 5: Implementation Architecture for Electron App

### 5.1 Multi-Layer Architecture

```
┌─────────────────────────────────────┐
│     Electron UI (React)             │
│  Settings Editor / MCP Manager      │
└────────────┬────────────────────────┘
             │
┌────────────▼────────────────────────┐
│   State Management (Redux/Zustand)  │
│  - Current settings                 │
│  - Discovered configurations        │
│  - MCP registry                     │
│  - File watchers state              │
└────────────┬────────────────────────┘
             │
┌────────────▼────────────────────────┐
│  API Layer (IPC to Main Process)    │
│  - discoverAllSettings()            │
│  - readSettings()                   │
│  - editSetting()                    │
│  - getMCPServers()                  │
│  - addMCPServer()                   │
│  - validateConfiguration()          │
└────────────┬────────────────────────┘
             │
┌────────────▼────────────────────────┐
│   Core Services (Node.js)           │
│  - Settings Manager                 │
│  - MCP Registry                     │
│  - File System Operations           │
│  - File Watchers                    │
│  - Validation Engine                │
│  - Backup Management                │
└────────────┬────────────────────────┘
             │
┌────────────▼────────────────────────┐
│   File System & External            │
│  - ~/.claude/                       │
│  - Project .claude/                 │
│  - Enterprise paths                 │
│  - .mcp.json files                  │
└─────────────────────────────────────┘
```

### 5.2 File Watching Strategy

```typescript
class FileSystemWatcher {
  private watchers = new Map<string, FSWatcher>();
  private debounceTimers = new Map<string, NodeJS.Timeout>();

  watchSettingsFiles(discoveries) {
    const filesToWatch = [
      // User level
      "~/.claude/settings.json",
      "~/.claude/settings.local.json",
      "~/.claude/CLAUDE.md",

      // Enterprise
      this.getEnterprisePath(),

      // Project level (for each discovered project)
      ...discoveries.projects.flatMap(p => [
        path.join(p.path, ".claude/settings.json"),
        path.join(p.path, ".claude/settings.local.json"),
        path.join(p.path, ".claude/CLAUDE.md"),
        path.join(p.path, ".mcp.json"),
        path.join(p.path, ".claude/mcp.json")
      ])
    ];

    filesToWatch.forEach(filePath => {
      if (fs.existsSync(filePath)) {
        this.watchers.set(filePath, fs.watch(filePath, (eventType, filename) => {
          // Debounce multiple rapid changes
          if (this.debounceTimers.has(filePath)) {
            clearTimeout(this.debounceTimers.get(filePath)!);
          }

          this.debounceTimers.set(filePath, setTimeout(() => {
            this.handleFileChange(filePath, eventType);
          }, 500));
        }));
      }
    });
  }

  private handleFileChange(filePath: string, eventType: string) {
    // Notify UI of change
    // Trigger rediscovery if needed
    // Update cache
    mainWindow.webContents.send("settings-file-changed", {
      path: filePath,
      eventType,
      timestamp: new Date()
    });
  }

  watchDirectory(dirPath: string) {
    // Watch entire directory tree for skills, agents, etc.
    // Use chokidar for better cross-platform support
  }
}
```

### 5.3 Caching & Invalidation

```typescript
class SettingsCache {
  private cache = {
    discoveries: null as Discoveries | null,
    resolvedSettings: null as any,
    mcpServers: null as MCPServerRegistry | null,
    skills: [] as SkillInfo[],
    agents: [] as AgentInfo[],
    commands: [] as CommandInfo[],

    // Timestamps for cache validation
    discoveredAt: 0,
    mcpCacheExpiry: 0,
    skillsCacheExpiry: 0
  };

  private cacheExpiry = 5 * 60 * 1000; // 5 minutes

  async getDiscoveries(): Promise<Discoveries> {
    if (this.cache.discoveries && Date.now() - this.cache.discoveredAt < this.cacheExpiry) {
      return this.cache.discoveries;
    }

    this.cache.discoveries = await discoverAllSettings();
    this.cache.discoveredAt = Date.now();
    return this.cache.discoveries;
  }

  async getMCPServers(): Promise<MCPServerRegistry> {
    if (this.cache.mcpServers && Date.now() - this.cache.mcpCacheExpiry < this.cacheExpiry) {
      return this.cache.mcpServers;
    }

    const discoveries = await this.getDiscoveries();
    this.cache.mcpServers = discoverMCPServers(discoveries);
    this.cache.mcpCacheExpiry = Date.now();
    return this.cache.mcpServers;
  }

  invalidate(type: "all" | "discoveries" | "mcp" | "skills" | "agents") {
    if (type === "all" || type === "discoveries") {
      this.cache.discoveries = null;
      this.cache.discoveredAt = 0;
    }

    if (type === "all" || type === "mcp") {
      this.cache.mcpServers = null;
      this.cache.mcpCacheExpiry = 0;
    }

    if (type === "all" || type === "skills") {
      this.cache.skills = [];
      this.cache.skillsCacheExpiry = 0;
    }

    if (type === "all" || type === "agents") {
      // Similar...
    }
  }
}
```

---

## Part 6: Testing Strategy

### 6.1 Test Cases for Discovery

```typescript
describe("Settings Discovery", () => {
  it("should find user-level settings", () => {});
  it("should find project-level settings", () => {});
  it("should walk up directory tree to find nested projects", () => {});
  it("should handle missing .claude directories", () => {});
  it("should read enterprise-managed settings", () => {});
  it("should properly merge settings from multiple levels", () => {});
  it("should respect precedence hierarchy", () => {});
  it("should discover skills in all locations", () => {});
  it("should discover agents in all locations", () => {});
  it("should handle symlinks and relative paths", () => {});
});

describe("MCP Server Discovery", () => {
  it("should find MCP servers in user settings", () => {});
  it("should find MCP servers in .mcp.json", () => {});
  it("should find MCP servers in enterprise config", () => {});
  it("should find plugin-provided MCP servers", () => {});
  it("should detect server name conflicts", () => {});
  it("should merge servers from multiple sources", () => {});
  it("should expand environment variables in configs", () => {});
  it("should validate server configurations", () => {});
});

describe("Settings Editing", () => {
  it("should create backup before editing", () => {});
  it("should validate settings before writing", () => {});
  it("should rollback on validation failure", () => {});
  it("should merge nested settings correctly", () => {});
  it("should handle adding to arrays", () => {});
  it("should handle removing from arrays", () => {});
  it("should notify UI of changes", () => {});
  it("should handle concurrent edits safely", () => {});
});
```

---

## Summary & Key Takeaways

### For Finding All Settings:
1. **Scan multiple locations** in order: enterprise → project → user
2. **Walk directory tree** upward to find nested projects
3. **Index all extensions**: skills, agents, commands, hooks
4. **Cache aggressively** with file watchers to invalidate
5. **Handle precedence** by resolving settings layer by layer

### For Editing Settings:
1. **Always backup** before writing
2. **Validate completely** before applying changes
3. **Use dry-run mode** to preview changes
4. **Deep merge** nested objects carefully
5. **Restore on failure** automatically
6. **Notify watchers** to keep cache fresh

### For MCP Server Management:
1. **Track multiple sources**: user, project, enterprise, plugins, CLI
2. **Maintain central registry** with source tracking
3. **Handle conflicts** by showing all versions to user
4. **Validate on add/edit**: type, configuration, environment vars
5. **Watch for changes** to keep registry in sync
6. **Support scoped operations**: can add/remove per scope

### For Electron App:
1. **Multi-layer IPC** between UI and main process
2. **Event-driven updates** when external changes detected
3. **Caching layer** for performance
4. **File watcher integration** for real-time sync
5. **Comprehensive validation** before any write
6. **Graceful error handling** with rollback capabilities


