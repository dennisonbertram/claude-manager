# Claude Code Settings Management Reference

This document provides a complete reference for all Claude Code settings, configuration options, and extensibility mechanisms needed to build an Electron UI for managing Claude Code settings.

---

## 1. Settings Files & Hierarchy

### File Locations
- **User Settings**: `~/.claude/settings.json` - Applied globally to all projects
- **Project Settings**: `.claude/settings.json` - Team-shared, checked into version control
- **Local Project Settings**: `.claude/settings.local.json` - Personal preferences, not committed
- **Enterprise Managed Settings**:
  - macOS: `/Library/Application Support/ClaudeCode/managed-settings.json`
  - Linux/WSL: `/etc/claude-code/managed-settings.json`
  - Windows: `C:\ProgramData\ClaudeCode\managed-settings.json`

### Precedence (Highest to Lowest)
1. Enterprise managed policies
2. Command line arguments
3. Local project settings (`.claude/settings.local.json`)
4. Shared project settings (`.claude/settings.json`)
5. User settings (`~/.claude/settings.json`)

---

## 2. Core Settings Configuration

### Available Settings Keys

| Key | Type | Description | Example |
|-----|------|-------------|---------|
| `apiKeyHelper` | string | Shell script path to generate auth credentials | `/bin/generate_temp_api_key.sh` |
| `cleanupPeriodDays` | number | Days to retain chat transcripts (default: 30) | `20` |
| `companyAnnouncements` | string[] | Announcements to display at startup | `["Welcome to Acme Corp!"]` |
| `env` | object | Environment variables for all sessions | `{"FOO": "bar"}` |
| `includeCoAuthoredBy` | boolean | Include "co-authored-by Claude" in git commits (default: true) | `false` |
| `permissions` | object | Permission rules for tools | See Permission Settings section |
| `hooks` | object | Event-based hooks | See Hooks section |
| `disableAllHooks` | boolean | Disable all hooks globally | `true` |
| `model` | string | Override default model | `"claude-sonnet-4-5-20250929"` |
| `statusLine` | object | Custom status line configuration | See StatusLine section |
| `outputStyle` | string | Output style adjustment | `"Explanatory"` |
| `forceLoginMethod` | string | Restrict login to specific method | `"claudeai"` or `"console"` |
| `forceLoginOrgUUID` | string | Auto-select organization UUID | `"xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"` |
| `enableAllProjectMcpServers` | boolean | Auto-approve all project MCP servers | `true` |
| `enabledMcpjsonServers` | string[] | List of approved MCP servers from .mcp.json | `["memory", "github"]` |
| `disabledMcpjsonServers` | string[] | List of rejected MCP servers | `["filesystem"]` |
| `allowedMcpServers` | object[] | Enterprise allowlist of MCP servers | See MCP section |
| `deniedMcpServers` | object[] | Enterprise denylist of MCP servers | See MCP section |
| `awsAuthRefresh` | string | AWS credential refresh script | `"aws sso login --profile myprofile"` |
| `awsCredentialExport` | string | Script to output AWS credentials JSON | `/bin/generate_aws_grant.sh` |

### Permission Settings

```json
{
  "permissions": {
    "allow": [
      "Bash(npm run lint)",
      "Bash(npm run test:*)",
      "Read(~/.zshrc)"
    ],
    "ask": [
      "Bash(git push:*)"
    ],
    "deny": [
      "Bash(curl:*)",
      "Read(./.env)",
      "Read(./.env.*)",
      "Read(./secrets/**)"
    ],
    "additionalDirectories": [
      "../docs/"
    ],
    "defaultMode": "acceptEdits",
    "disableBypassPermissionsMode": "disable"
  }
}
```

**Permission Levels:**
- `allow`: Auto-approve tool use
- `ask`: Prompt user for confirmation
- `deny`: Block tool use entirely
- `additionalDirectories`: Grant access to directories outside project
- `defaultMode`: Default permission mode (`acceptEdits`, `bypassPermissions`, `plan`, or `default`)
- `disableBypassPermissionsMode`: Disable `--dangerously-skip-permissions` flag

### Sandbox Settings

```json
{
  "sandbox": {
    "enabled": true,
    "autoAllowBashIfSandboxed": true,
    "excludedCommands": ["docker", "git"],
    "allowUnsandboxedCommands": true,
    "network": {
      "allowUnixSockets": ["~/.ssh/agent-socket"],
      "allowLocalBinding": true,
      "httpProxyPort": 8080,
      "socksProxyPort": 8081
    },
    "enableWeakerNestedSandbox": false
  }
}
```

---

## 3. Skills

### Overview
Skills are modular capabilities that extend Claude's functionality. They auto-activate when relevant based on their description.

### File Structure
```
~/.claude/skills/my-skill-name/
├── SKILL.md (required)
├── reference.md (optional)
├── examples.md (optional)
├── scripts/
│   └── helper.py
└── templates/
    └── template.txt
```

### SKILL.md Format
```yaml
---
name: skill-name
description: When and what this skill does. Include usage triggers.
allowed-tools: Read, Grep, Glob  # Optional - limit tool access
---

# Skill Title

## Instructions
Step-by-step guidance for Claude.

## Examples
Concrete usage examples.
```

### Field Requirements
- `name`: Lowercase letters, numbers, hyphens only (max 64 chars)
- `description`: Include both what it does and when to use it (max 1024 chars)
- `allowed-tools`: Optional comma-separated tool names to restrict access

### Skill Locations
- **User Skills**: `~/.claude/skills/` - Available across all projects
- **Project Skills**: `.claude/skills/` - Shared with team, committed to git
- **Plugin Skills**: Bundled with installed plugins

### Discovery & Management
- Skills auto-activate based on description matching user request
- View available skills: Ask Claude "What skills are available?"
- Create via UI: `/agents` command (for custom agents which are similar)
- Organize by topic: Use clear, specific descriptions for discovery

---

## 4. Hooks

### Overview
Hooks execute custom commands before/after tool use or at lifecycle events. They provide automation and validation.

### Configuration Structure
```json
{
  "hooks": {
    "EventName": [
      {
        "matcher": "ToolPattern",
        "hooks": [
          {
            "type": "command|prompt",
            "command": "bash-command-here",
            "prompt": "LLM evaluation prompt",
            "timeout": 60
          }
        ]
      }
    ]
  }
}
```

### Hook Events

| Event | Purpose | Supports Matcher | Typical Use |
|-------|---------|------------------|------------|
| `PreToolUse` | Before tool execution | Yes | Validation, permission bypass |
| `PostToolUse` | After tool execution | Yes | Formatting, verification |
| `UserPromptSubmit` | When user submits prompt | No | Context injection, validation |
| `Notification` | When Claude sends notification | No | Custom notifications |
| `Stop` | When Claude finishes | No | Intelligent continuation |
| `SubagentStop` | When subagent finishes | No | Subagent validation |
| `PreCompact` | Before context compacting | No | Pre-compact actions |
| `SessionStart` | Session initialization | No | Setup, env variables |
| `SessionEnd` | Session termination | No | Cleanup, logging |

### Hook Input (JSON via stdin)
```json
{
  "session_id": "abc123",
  "transcript_path": "/path/to/transcript.jsonl",
  "cwd": "/working/directory",
  "permission_mode": "default",
  "hook_event_name": "PreToolUse",
  "tool_name": "Write",
  "tool_input": {
    "file_path": "/path/to/file.txt",
    "content": "file content"
  }
}
```

### Hook Output

**Exit Codes:**
- `0`: Success (stdout shown in transcript, except UserPromptSubmit)
- `2`: Blocking error (stderr fed to Claude)
- `Other`: Non-blocking error (stderr shown to user)

**JSON Output (optional):**
```json
{
  "decision": "approve|block|allow|deny|ask",
  "reason": "Explanation for decision",
  "continue": true,
  "stopReason": "Message when continue=false",
  "systemMessage": "Warning message to user",
  "suppressOutput": false,
  "updatedInput": { "field": "new_value" },
  "hookSpecificOutput": {
    "hookEventName": "PreToolUse",
    "permissionDecision": "allow",
    "permissionDecisionReason": "Auto-approved",
    "additionalContext": "Context to add"
  }
}
```

### Environment Variables in Hooks
- `$CLAUDE_PROJECT_DIR`: Project root directory
- `$CLAUDE_ENV_FILE`: File path to persist environment variables (SessionStart only)
- `${CLAUDE_PLUGIN_ROOT}`: Plugin directory (for plugin hooks)

### Hook Execution Details
- **Timeout**: 60 seconds default (configurable per command)
- **Parallelization**: All matching hooks run in parallel
- **Deduplication**: Identical commands deduplicated automatically
- **Pattern Matching**: Supports regex matchers (case-sensitive)

### Prompt-Based Hooks
For `Stop` and `SubagentStop` events, use LLM-based evaluation:
```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "prompt",
            "prompt": "Evaluate if Claude should stop. Input: $ARGUMENTS. Respond with JSON: {\"decision\": \"approve\"|\"block\", \"reason\": \"...\"}"
          }
        ]
      }
    ]
  }
}
```

---

## 5. Subagents (Specialized AI Assistants)

### Overview
Subagents are specialized AI assistants with separate context windows, custom system prompts, and configurable tool access.

### File Structure
```
~/.claude/agents/subagent-name.md       # User-level
.claude/agents/subagent-name.md         # Project-level
```

### Subagent Format
```markdown
---
name: subagent-name
description: Purpose and when to use this subagent
tools: tool1, tool2, tool3
model: sonnet|opus|haiku|inherit
---

System prompt for the subagent.
Provide detailed instructions and guidelines.
Include examples and constraints.
```

### Configuration Fields
| Field | Required | Type | Description |
|-------|----------|------|-------------|
| `name` | Yes | string | Unique identifier (lowercase, hyphens) |
| `description` | Yes | string | When and why to use this subagent |
| `tools` | No | string | Comma-separated tool names (inherit all if omitted) |
| `model` | No | string | `sonnet`, `opus`, `haiku`, or `inherit` |

### Available Tools for Subagents
- Read, Write, Edit, Glob, Grep
- Bash, WebFetch, WebSearch, SlashCommand
- Task, TodoWrite, NotebookEdit, NotebookRead
- MCP tools (inherited from main conversation)

### Built-in Subagents
- **Plan Subagent**: Research subagent for plan mode (automatic)

### Subagent Locations & Priority
1. Project-level (`.claude/agents/`) - Highest priority
2. User-level (`~/.claude/agents/`) - Lower priority
3. Plugin agents - Provided by installed plugins

### Using Subagents
- **Automatic**: Claude delegates when task matches description
- **Explicit**: "Use the code-reviewer subagent to..."
- **Resumable**: Continue previous subagent work with agent ID

### Resumable Subagents
```bash
# Resume a subagent with ID
> Resume agent abc123 and continue analysis
```

---

## 6. Model Context Protocol (MCP) Servers

### Overview
MCP servers provide Claude Code access to external tools, databases, and APIs through the Model Context Protocol standard.

### Configuration Scopes

| Scope | Location | Visibility | Use Case |
|-------|----------|-----------|----------|
| **Local** | `.claude/settings.local.json` | Current project only | Personal servers, sensitive credentials |
| **Project** | `.mcp.json` (root) | Team/all developers | Shared tools, checked into git |
| **User** | `~/.claude/settings.json` | All projects | Personal utilities, cross-project tools |
| **Enterprise** | `/Library/Application Support/ClaudeCode/managed-mcp.json` | Organization-wide | IT managed, highest priority |

### MCP Server Configuration

```json
{
  "mcpServers": {
    "server-name": {
      "type": "stdio|http|sse",
      "command": "/path/to/server",
      "args": ["--arg1", "value1"],
      "url": "https://api.example.com/mcp",
      "headers": {
        "Authorization": "Bearer ${API_KEY}"
      },
      "env": {
        "API_KEY": "value"
      }
    }
  }
}
```

### Installation Methods

**HTTP (Remote):**
```bash
claude mcp add --transport http server-name https://api.example.com/mcp
```

**SSE (Remote - Deprecated):**
```bash
claude mcp add --transport sse server-name https://api.example.com/sse
```

**Stdio (Local):**
```bash
claude mcp add --transport stdio server-name --env API_KEY=value -- npx package-name
```

### Management Commands
```bash
claude mcp list                  # List all servers
claude mcp get server-name       # Get details for one server
claude mcp remove server-name    # Remove a server
claude mcp add-json name '{...}' # Add from JSON
```

### Enterprise MCP Configuration

**Allowlist (managed-settings.json):**
```json
{
  "allowedMcpServers": [
    { "serverName": "github" },
    { "serverName": "sentry" }
  ]
}
```

**Denylist (managed-settings.json):**
```json
{
  "deniedMcpServers": [
    { "serverName": "filesystem" }
  ]
}
```

### MCP Resources & Prompts
- **Resources**: Reference external data with `@server:protocol://path`
- **Prompts**: Run MCP prompts as slash commands: `/mcp__server__prompt`
- **Output Limits**: Max 25,000 tokens (configurable via `MAX_MCP_OUTPUT_TOKENS`)

### Popular MCP Servers
- **GitHub**: Code management and PR operations
- **Stripe**: Payment processing
- **Notion**: Documentation and task management
- **Linear**: Issue tracking
-, **Jira/Confluence**: Project management (via Atlassian)
- **Sentry**: Error monitoring
- **Custom**: Build your own with MCP SDK

---

## 7. Environment Variables

### Key Environment Variables

| Variable | Purpose |
|----------|---------|
| `ANTHROPIC_API_KEY` | API authentication |
| `ANTHROPIC_AUTH_TOKEN` | Custom auth header |
| `ANTHROPIC_MODEL` | Override default model |
| `ANTHROPIC_CUSTOM_HEADERS` | Custom HTTP headers |
| `CLAUDE_CODE_USE_BEDROCK` | Use AWS Bedrock |
| `CLAUDE_CODE_USE_VERTEX` | Use Google Vertex AI |
| `CLAUDE_CODE_MAX_OUTPUT_TOKENS` | Max output tokens |
| `MAX_THINKING_TOKENS` | Enable extended thinking |
| `BASH_DEFAULT_TIMEOUT_MS` | Bash timeout |
| `MAX_MCP_OUTPUT_TOKENS` | MCP output limit (default: 25000) |
| `MCP_TIMEOUT` | MCP server startup timeout |
| `MCP_TOOL_TIMEOUT` | MCP tool execution timeout |
| `DISABLE_TELEMETRY` | Opt out of telemetry |
| `DISABLE_ERROR_REPORTING` | Disable Sentry reporting |
| `HTTP_PROXY` / `HTTPS_PROXY` | Network proxy |
| `NO_PROXY` | Bypass proxy for domains |

---

## 8. Tools Available to Claude

### Core Tools (No Permission Required)
- **Glob**: File pattern matching
- **Grep**: Content search
- **Read**: File reading
- **NotebookRead**: Jupyter notebook reading

### Tools Requiring Permission
- **Write**: Create/overwrite files
- **Edit**: Targeted file editing
- **Bash**: Execute shell commands
- **WebFetch**: Fetch content from URLs
- **WebSearch**: Web search operations
- **SlashCommand**: Execute custom slash commands
- **NotebookEdit**: Jupyter notebook editing
- **Task**: Spawn subagents
- **TodoWrite**: Create/manage task lists

### Tool-Specific Permissions

**Bash:**
- Pattern matching (prefix match, not regex): `Bash(npm:*)`
- Timeout: `BASH_DEFAULT_TIMEOUT_MS` environment variable

**Read/Edit:**
- File patterns: `Read(./.env)`, `Read(./secrets/**)`
- Permission inheritance: `allow`, `ask`, `deny`

**WebFetch/WebSearch:**
- Domain filtering: `allowed_domains`, `blocked_domains`
- Headers configuration for HTTP authentication

---

## 9. Slash Commands

### Custom Slash Commands
Create custom commands in `.claude/commands/` (project) or `~/.claude/commands/` (user):

```bash
# Create a custom command
mkdir -p ~/.claude/commands
echo "Print today's date" > ~/.claude/commands/date.md
```

### Built-in Commands
- `/config`: Open settings interface
- `/agents`: Manage subagents
- `/mcp`: Manage MCP servers
- `/hooks`: View/manage hooks
- `/plugin`: Manage plugins
- `/bug`: Report a bug
- `/help`: Get help
- `/clear`: Clear session
- `/resume`: Resume previous session
- `/compact`: Compact conversation

---

## 10. Plugins

### Plugin Configuration

```json
{
  "enabledPlugins": {
    "formatter@company-tools": true,
    "deployer@company-tools": false
  },
  "extraKnownMarketplaces": {
    "company-tools": {
      "source": "github",
      "repo": "company/claude-plugins"
    }
  }
}
```

### Plugin Components
- **Skills**: Bundled `.claude/skills/` directory
- **Agents**: Custom subagents in `.claude/agents/`
- **MCP Servers**: `.mcp.json` or `plugin.json` MCPServers
- **Hooks**: `hooks/hooks.json` with custom automation
- **Commands**: Custom slash commands

---

## 11. StatusLine Configuration

### Custom Status Line
```json
{
  "statusLine": {
    "type": "command|text|context",
    "command": "~/.claude/statusline.sh",
    "text": "Static text"
  }
}
```

---

## 12. Memory Files (CLAUDE.md)

### Structure
```yaml
---
name: Instructions for Claude
---

Custom instructions and context that Claude loads at startup.
Used for project-specific guidelines and preferences.
```

### Locations
- Global: `~/.claude/CLAUDE.md`
- Project: `.claude/CLAUDE.md`

---

## Complete Settings Example

```json
{
  "permissions": {
    "allow": [
      "Bash(npm:*)",
      "Bash(git:*)",
      "Read(*.md)",
      "Read(src/**)"
    ],
    "ask": [
      "Bash(git push:*)"
    ],
    "deny": [
      "Read(.env)",
      "Read(secrets/**)",
      "WebFetch"
    ],
    "additionalDirectories": ["../docs/"],
    "defaultMode": "acceptEdits"
  },
  "env": {
    "NODE_ENV": "development",
    "API_TIMEOUT": "30000"
  },
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          {
            "type": "command",
            "command": "npm run lint"
          }
        ]
      }
    ]
  },
  "model": "claude-sonnet-4-5-20250929",
  "includeCoAuthoredBy": false,
  "enableAllProjectMcpServers": true,
  "disableAllHooks": false,
  "cleanupPeriodDays": 60
}
```

---

## Data Structure for Electron App

### Settings Schema
```typescript
interface ClaudeSettings {
  permissions?: PermissionsConfig;
  env?: Record<string, string>;
  hooks?: HooksConfig;
  sandbox?: SandboxConfig;
  model?: string;
  statusLine?: StatusLineConfig;
  outputStyle?: string;
  forceLoginMethod?: string;
  forceLoginOrgUUID?: string;
  enableAllProjectMcpServers?: boolean;
  enabledMcpjsonServers?: string[];
  disabledMcpjsonServers?: string[];
  allowedMcpServers?: MCPServerRule[];
  deniedMcpServers?: MCPServerRule[];
  companyAnnouncements?: string[];
  cleanupPeriodDays?: number;
  includeCoAuthoredBy?: boolean;
  disableAllHooks?: boolean;
}

interface PermissionsConfig {
  allow?: string[];
  ask?: string[];
  deny?: string[];
  additionalDirectories?: string[];
  defaultMode?: "acceptEdits" | "bypassPermissions" | "plan" | "default";
  disableBypassPermissionsMode?: "disable";
}

interface HooksConfig {
  [eventName: string]: HookEventConfig[];
}

interface HookEventConfig {
  matcher?: string;
  hooks: HookCommand[];
}

interface HookCommand {
  type: "command" | "prompt";
  command?: string;
  prompt?: string;
  timeout?: number;
}

interface MCPServerConfig {
  type: "http" | "sse" | "stdio";
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

interface SkillConfig {
  name: string;
  description: string;
  allowedTools?: string[];
  content: string; // Markdown content
}

interface SubagentConfig {
  name: string;
  description: string;
  tools?: string[];
  model?: "sonnet" | "opus" | "haiku" | "inherit";
  prompt: string;
}
```

---

## File Management Best Practices

### Settings File Locations for Electron App
1. Detect current working directory
2. Check hierarchy: `.claude/settings.local.json` → `.claude/settings.json` → `~/.claude/settings.json`
3. Merge configurations respecting precedence
4. Display active settings in UI

### Reading Configuration
- Parse JSON with validation
- Handle missing files gracefully
- Show merge conflicts if multiple levels defined

### Writing Configuration
- Prompt user for scope (user, project, local)
- Create directory structure if needed
- Backup existing files before writing
- Validate JSON before saving

---

## Summary for UI Implementation

### Core Features to Build
1. **Settings Editor**: Multi-tab interface for settings.json
2. **Permissions Manager**: Visual permission rules (allow/ask/deny)
3. **Hooks Manager**: Create/edit/delete hook configurations
4. **Skills Browser**: List and manage available skills
5. **Subagents Manager**: Create/edit/delete custom agents
6. **MCP Servers Manager**: Add/remove/configure MCP servers
7. **Environment Variables**: Set env variables
8. **Settings Hierarchy**: Show which settings are active, allow override
9. **File Manager**: Direct file editing for advanced users

### File Format Support
- JSON parsing and validation
- Markdown with YAML frontmatter (skills, subagents)
- Directory structure navigation
- Git integration for project settings

### Required Validations
- JSON schema validation
- Tool name validation
- Hook event names validation
- MCP server type validation
- Environment variable naming

---

## Links to Official Documentation
- Settings: https://docs.anthropic.com/en/docs/claude-code/settings
- Skills: https://docs.anthropic.com/en/docs/claude-code/skills
- Hooks: https://docs.anthropic.com/en/docs/claude-code/hooks
- Subagents: https://docs.anthropic.com/en/docs/claude-code/sub-agents
- MCP: https://docs.anthropic.com/en/docs/claude-code/mcp
- CLI Reference: https://docs.anthropic.com/en/docs/claude-code/cli-reference


