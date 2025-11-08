import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import ReactMarkdown from 'react-markdown';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
  Badge,
  Separator,
  ScrollArea,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from './components/ui';
import './index.css';
import { cn } from './lib/utils';

type ElectronAPI = {
  discoverSettings?: (startPath?: string) => Promise<any>;
  resolveSettingsHierarchy?: (discoveries: any) => Promise<any>;
  editSetting?: (operation: any) => Promise<any>;
  getSettingsPath?: (scope: string, projectPath?: string) => Promise<any>;
  validateOperation?: (operation: any) => Promise<any>;
  openFileInFinder?: (filePath: string) => Promise<any>;
  openFileInEditor?: (filePath: string, editorPath?: string) => Promise<any>;
  onSettingsFileChanged?: (
    callback: (event: any, data: any) => void
  ) => (() => void) | void;
  removeAllListeners?: (event: string) => void;
};

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

type MainSection = 'overview' | 'projects' | 'hierarchy' | 'skills' | 'agents' | 'hooks' | 'instructions' | 'mcp';

const App = () => {
  const [discoveries, setDiscoveries] = useState<any>(null);
  const [resolvedSettings, setResolvedSettings] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFileChange, setLastFileChange] = useState<any>(null);
  const [selectedSection, setSelectedSection] =
    useState<MainSection>('overview');

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onSettingsFileChanged) {
      // Only show error if we're actually in Electron but the API is missing
      const isElectron = typeof window !== 'undefined' && window.electronAPI;
      if (isElectron) {
        setError('Electron APIs are not properly initialized.');
      }
      return;
    }

    const unsubscribe =
      api.onSettingsFileChanged((_event: any, data: any) => {
        setLastFileChange(data);
      }) || (() => {});

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      } else {
        api.removeAllListeners?.('settings-file-changed');
      }
    };
  }, []);

  const handleDiscoverSettings = async () => {
    setLoading(true);
    setError(null);
    const api = window.electronAPI;

    // Check if we're running in Electron context
    const isElectron = typeof window !== 'undefined' && window.electronAPI;

    if (!isElectron || !api?.discoverSettings) {
      const context = isElectron ? 'Electron renderer process' : 'web browser';
      setError(`Electron APIs are not available in this ${context}. Please run the application using Electron.`);
      setLoading(false);
      return;
    }

    try {
      const result = await api.discoverSettings();
      if (result.success) {
        setDiscoveries(result.data);

        // Also resolve hierarchy
        if (api.resolveSettingsHierarchy) {
          const hierarchyResult = await api.resolveSettingsHierarchy(result.data);
          if (hierarchyResult.success) {
            setResolvedSettings(hierarchyResult.data);
          }
        }
      } else {
        setError(result.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  // Automatically discover settings on app load if we're in Electron context
  useEffect(() => {
    if (window.electronAPI && !discoveries && !loading) {
      handleDiscoverSettings();
    }
  }, []);

  useEffect(() => {
    if (discoveries) {
      setSelectedSection('overview');
    }
  }, [discoveries]);

  const formatFileSize = (content: string) => {
    if (!content) return '0 B';
    const bytes = new Blob([content]).size;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const getScopeBadgeVariant = (scope: string) => {
    switch (scope) {
      case 'enterprise': return 'destructive';
      case 'user': return 'default';
      case 'project': return 'secondary';
      case 'local': return 'warning';
      default: return 'outline';
    }
  };

  const SettingsFileCard = ({ title, data, path, scope }: { title: string; data: any; path?: string; scope?: string }) => (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>{title}</CardTitle>
          {scope && <Badge variant="outline">{scope}</Badge>}
        </div>
        {path && (
          <p className="text-sm text-muted-foreground font-mono">{path}</p>
        )}
      </CardHeader>
      <CardContent>
        {data ? (
          <div className="space-y-3">
            <div className="flex gap-4 text-sm">
              <div>Size: {formatFileSize(JSON.stringify(data, null, 2))}</div>
              <div>Keys: {Object.keys(data).length}</div>
            </div>
            <ScrollArea className="h-32 w-full border rounded p-2">
              <pre className="text-xs">
                {JSON.stringify(data, null, 2)}
              </pre>
            </ScrollArea>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No settings found</p>
        )}
      </CardContent>
    </Card>
  );

  const getMarkdownPreview = (content?: string | null) => {
    if (!content) return 'No additional context provided.';
    const lines = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('---'));
    if (lines.length === 0) return 'No additional context provided.';
    const preview = lines.slice(0, 3).join(' ');
    return preview.length > 180 ? `${preview.slice(0, 177)}...` : preview;
  };

  const getSkillLineCount = (content?: string | null) => {
    if (!content) return 0;
    // Remove frontmatter and count non-empty lines
    const lines = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('---'));
    return lines.length;
  };

  const detectEditors = async () => {
    const editors = [
      { name: 'Default Editor', path: 'default', icon: '📝' }
    ];

    // Common editor paths to check (macOS focused for now)
    const commonEditors = [
      { name: 'Visual Studio Code', path: '/Applications/Visual Studio Code.app', icon: '💙' },
      { name: 'Cursor', path: '/Applications/Cursor.app', icon: '🖱️' },
      { name: 'Sublime Text', path: '/Applications/Sublime Text.app', icon: '🔷' },
      { name: 'Atom', path: '/Applications/Atom.app', icon: '⚛️' },
      { name: 'TextMate', path: '/Applications/TextMate.app', icon: '📄' },
      { name: 'BBEdit', path: '/Applications/BBEdit.app', icon: '📝' },
      { name: 'CotEditor', path: '/Applications/CotEditor.app', icon: '📝' },
    ];

    // Check if editors exist
    for (const editor of commonEditors) {
      try {
        // In a real implementation, we'd check if the app exists
        // For now, we'll just include common ones
        editors.push(editor);
      } catch (error) {
        // Editor not found, skip it
      }
    }

    setAvailableEditors(editors);
  };

  useEffect(() => {
    detectEditors();
  }, []);

  const ProjectCard = ({ project }: { project: any }) => (
    <Card>
      <CardHeader>
        <CardTitle className="font-mono text-sm">{project.path}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <h4 className="font-medium mb-2">Settings Files</h4>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>settings.json:</span>
                <Badge variant={project.settings ? 'default' : 'secondary'}>
                  {project.settings ? 'Found' : 'Missing'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>settings.local.json:</span>
                <Badge variant={project.settingsLocal ? 'default' : 'secondary'}>
                  {project.settingsLocal ? 'Found' : 'Missing'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>CLAUDE.md:</span>
                <Badge variant={project.memory ? 'default' : 'secondary'}>
                  {project.memory ? 'Found' : 'Missing'}
                </Badge>
              </div>
            </div>
          </div>
          <div>
            <h4 className="font-medium mb-2">Extensions</h4>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Skills:</span>
                <Badge variant="outline">{project.skills.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span>Agents:</span>
                <Badge variant="outline">{project.agents.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span>Commands:</span>
                <Badge variant="outline">{project.commands.length}</Badge>
              </div>
            </div>
          </div>
        </div>
        {project.parentProjects.length > 0 && (
          <>
            <Separator className="my-4" />
            <div>
              <h4 className="font-medium mb-2">Parent Projects</h4>
              <div className="space-y-1">
                {project.parentProjects.map((parent: string, idx: number) => (
                  <div key={idx} className="font-mono text-sm text-muted-foreground">
                    {parent}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );


  const userSkillsCount = discoveries?.user?.skills?.length ?? 0;
  const userAgentsCount = discoveries?.user?.agents?.length ?? 0;
  const userHooksCount = discoveries?.user?.settings?.hooks
    ? Object.keys(discoveries.user.settings.hooks).length
    : 0;
  const instructionLineCount = discoveries?.user?.memory
    ? discoveries.user.memory.split('\n').filter((line: string) => line.trim().length > 0).length
    : 0;
  const mcpCount = discoveries?.user?.settings?.mcpServers
    ? Object.keys(discoveries.user.settings.mcpServers).length
    : 0;
  const generalKeyCount = discoveries?.user?.settings
    ? Object.keys(discoveries.user.settings).length
    : 0;


  const mainNavigation: Array<{
    id: MainSection;
    label: string;
    description: string;
    badge?: string;
  }> = discoveries
    ? [
        {
          id: 'overview',
          label: 'Overview',
          description: 'Snapshot of settings health'
        },
        {
          id: 'skills',
          label: 'Skills',
          description: 'User-defined skills',
          badge: String(userSkillsCount)
        },
        {
          id: 'agents',
          label: 'Agents',
          description: 'Subagents & assistants',
          badge: String(userAgentsCount)
        },
        {
          id: 'hooks',
          label: 'Hooks',
          description: 'Lifecycle automations',
          badge: String(userHooksCount)
        },
        {
          id: 'instructions',
          label: 'Instructions',
          description: 'Global system prompt',
          badge: String(instructionLineCount)
        },
        {
          id: 'mcp',
          label: 'MCP Servers',
          description: 'Model Context Protocol',
          badge: String(mcpCount)
        },
        {
          id: 'projects',
          label: 'Projects',
          description: 'Project-specific settings',
          badge: String(discoveries.projects?.length ?? 0)
        },
        {
          id: 'hierarchy',
          label: 'Hierarchy',
          description: 'Settings precedence',
          badge: resolvedSettings
            ? String(Object.keys(resolvedSettings).length)
            : undefined
        }
      ]
    : [];

  const [editingSkill, setEditingSkill] = useState<any>(null);
  const [skillEditorContent, setSkillEditorContent] = useState<string>('');
  const [editingFrontmatter, setEditingFrontmatter] = useState<boolean>(false);
  const [frontmatterData, setFrontmatterData] = useState<any>(null);
  const [availableEditors, setAvailableEditors] = useState<Array<{name: string, path: string, icon?: string}>>([]);
  const [selectedEditor, setSelectedEditor] = useState<string>('default');

  const parseFrontmatter = (content: string) => {
    const lines = content.split('\n');
    if (lines.length < 2 || !lines[0].trim().startsWith('---')) {
      return { frontmatter: {}, body: content };
    }

    let frontmatterEnd = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        frontmatterEnd = i;
        break;
      }
    }

    if (frontmatterEnd === -1) {
      return { frontmatter: {}, body: content };
    }

    const frontmatterLines = lines.slice(1, frontmatterEnd);
    const body = lines.slice(frontmatterEnd + 1).join('\n');

    // Simple YAML parsing
    const frontmatter: any = {};
    frontmatterLines.forEach(line => {
      const trimmed = line.trim();
      if (trimmed && trimmed.includes(':')) {
        const [key, ...valueParts] = trimmed.split(':');
        const value = valueParts.join(':').trim();

        // Handle arrays like [Read, Write, Bash]
        if (value.startsWith('[') && value.endsWith(']')) {
          try {
            frontmatter[key.trim()] = JSON.parse(value);
          } catch {
            frontmatter[key.trim()] = value;
          }
        } else if (value.startsWith('"') && value.endsWith('"')) {
          frontmatter[key.trim()] = value.slice(1, -1);
        } else if (value.startsWith("'") && value.endsWith("'")) {
          frontmatter[key.trim()] = value.slice(1, -1);
        } else {
          frontmatter[key.trim()] = value;
        }
      }
    });

    return { frontmatter, body };
  };

  const generateFrontmatter = (data: any) => {
    const lines = ['---'];

    Object.entries(data).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        lines.push(`${key}: ${JSON.stringify(value)}`);
      } else if (typeof value === 'string' && value.includes('\n')) {
        lines.push(`${key}: "${value.replace(/"/g, '\\"')}"`);
      } else if (typeof value === 'string') {
        lines.push(`${key}: "${value}"`);
      } else {
        lines.push(`${key}: ${value}`);
      }
    });

    lines.push('---');
    return lines.join('\n');
  };

  const handleSkillClick = (skill: any) => {
    console.log('Skill clicked:', skill);
    console.log('Skill fullContent:', skill.fullContent);
    console.log('Skill content:', skill.content);
    setEditingSkill(skill);

    const content = skill.fullContent || skill.content || '';
    console.log('Content to parse:', content);
    const { frontmatter, body } = parseFrontmatter(content);
    console.log('Parsed frontmatter:', frontmatter);
    console.log('Parsed body:', body);

    setFrontmatterData(frontmatter);
    setSkillEditorContent(body);
    setEditingFrontmatter(false);
  };

  const handleSkillSave = async () => {
    if (!editingSkill) return;

    // Combine frontmatter and content
    const newFrontmatter = generateFrontmatter(frontmatterData);
    const fullContent = `${newFrontmatter}\n\n${skillEditorContent}`;

    console.log('Saving skill:', editingSkill.name);
    console.log('Full content:', fullContent);

    // TODO: Implement actual file writing
    // For now, just close the editor
    setEditingSkill(null);
    setSkillEditorContent('');
    setFrontmatterData(null);
    setEditingFrontmatter(false);
  };

  const handleSkillCancel = () => {
    setEditingSkill(null);
    setSkillEditorContent('');
    setFrontmatterData(null);
    setEditingFrontmatter(false);
  };

  const renderSkillsSection = () => {
    if (!discoveries) return null;

    const skills = discoveries.user?.skills ?? [];

      return (
          <div>
        <h1 className="text-2xl font-bold mb-6">Skills</h1>
        <p className="text-muted-foreground mb-6">
          Skills that auto-activate across all projects.
        </p>

          {skills.length === 0 ? (
            <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No skills found in ~/.claude/skills/</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-right">Line Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {skills.map((skill: any, index: number) => (
                    <TableRow
                      key={skill.path ?? index}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleSkillClick(skill)}
                    >
                      <TableCell className="font-medium">
                        {skill.name ?? `Skill ${index + 1}`}
                      </TableCell>
                      <TableCell className="text-right">
                        {getSkillLineCount(skill.content)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </div>
      );
  };

  const renderAgentsSection = () => {
    if (!discoveries) return null;

    const agents = discoveries.user?.agents ?? [];

      return (
          <div>
        <h1 className="text-2xl font-bold mb-6">Agents</h1>
        <p className="text-muted-foreground mb-6">
          Specialized assistants available globally.
        </p>

          {agents.length === 0 ? (
            <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No agents found in ~/.claude/agents/</p>
              </CardContent>
            </Card>
          ) : (
              <div className="space-y-4">
                {agents.map((agent: any, index: number) => (
                  <Card key={agent.path ?? index}>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle className="capitalize">{agent.name ?? `Agent ${index + 1}`}</CardTitle>
                        <Badge variant="outline">Agent</Badge>
                      </div>
                      {agent.path && (
                    <p className="text-sm font-mono text-muted-foreground">{agent.path}</p>
                      )}
                    </CardHeader>
                    <CardContent>
                  <div className="space-y-3">
                      <p className="text-sm text-muted-foreground">
                        {getMarkdownPreview(agent.content)}
                      </p>
                    {agent.content && (
                      <ScrollArea className="h-32 border rounded p-3">
                        <pre className="text-xs whitespace-pre-wrap">{agent.content}</pre>
                      </ScrollArea>
                    )}
                  </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
          )}
        </div>
      );
  };

  const renderHooksSection = () => {
    if (!discoveries) return null;

    const userSettings = discoveries.user?.settings ?? {};
    const hooksConfig: Record<string, any[]> = (userSettings?.hooks ?? {}) as Record<string, any[]>;
    const hookEntries = Object.entries(hooksConfig);

      return (
          <div>
        <h1 className="text-2xl font-bold mb-6">Hooks</h1>
        <p className="text-muted-foreground mb-6">
          Lifecycle automations configured in settings.json.
        </p>

          {hookEntries.length === 0 ? (
            <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No hooks configured</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {hookEntries.map(([eventName, configs]: [string, any[]]) => (
                <Card key={eventName}>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle>{eventName}</CardTitle>
                    <Badge variant="outline">{configs?.length ?? 0} rules</Badge>
                    </div>
                  </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {(configs ?? []).map((config: any, idx: number) => (
                      <div key={idx} className="border rounded p-3">
                        {config.matcher && (
                          <div className="text-sm text-muted-foreground mb-2">
                            Matcher: <code className="text-xs">{config.matcher}</code>
                          </div>
                        )}
                        <div className="space-y-2">
                          {(config.hooks ?? []).map((hook: any, hookIdx: number) => (
                            <div key={hookIdx} className="bg-muted p-2 rounded text-sm">
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-medium">
                                  {hook.type ? hook.type.toUpperCase() : 'COMMAND'}
                                </span>
                                {hook.timeout && (
                                  <Badge variant="outline" className="text-xs">{hook.timeout}s</Badge>
                                )}
                              </div>
                              {hook.command && (
                                <code className="text-xs block">{hook.command}</code>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      );
  };

  const renderInstructionsSection = () => {
    if (!discoveries) return null;

    const memory = discoveries.user?.memory ?? '';
    const lineCount = memory ? memory.split('\n').filter((line: string) => line.trim().length > 0).length : 0;

      return (
          <div>
        <h1 className="text-2xl font-bold mb-6">Global Instructions</h1>
        <p className="text-muted-foreground mb-6">
          Instructions loaded into every Claude session.
        </p>

          {memory ? (
            <Card>
            <CardHeader>
              <div className="flex justify-between items-center">
                <CardTitle>CLAUDE.md</CardTitle>
                <Badge variant="outline">{lineCount} lines</Badge>
                </div>
              <p className="text-sm font-mono text-muted-foreground">
                {discoveries.user?.memoryPath ?? '~/.claude/CLAUDE.md'}
              </p>
              </CardHeader>
              <CardContent>
              <ScrollArea className="h-96">
                <pre className="text-sm whitespace-pre-wrap">{memory}</pre>
                </ScrollArea>
              </CardContent>
            </Card>
          ) : (
            <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No CLAUDE.md found</p>
              </CardContent>
            </Card>
          )}
        </div>
      );
  };

  const renderMCPSection = () => {
    if (!discoveries) return null;

    const userSettings = discoveries.user?.settings ?? {};
    const mcpServers = userSettings?.mcpServers ?? {};
    const serverCount = Object.keys(mcpServers).length;

    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">MCP Servers</h1>
        <p className="text-muted-foreground mb-6">
          Model Context Protocol servers configured for Claude.
        </p>

        <div className="mb-6">
          <Card>
            <CardHeader>
              <CardTitle>MCP Configuration</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="text-sm">
                  <span className="font-medium">Total servers:</span> {serverCount}
                </div>
                {serverCount > 0 && (
                  <ScrollArea className="h-64 border rounded p-3">
                    <pre className="text-xs">
                      {JSON.stringify(mcpServers, null, 2)}
                    </pre>
                  </ScrollArea>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {serverCount === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">No MCP servers configured</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {Object.entries(mcpServers).map(([serverName, serverConfig]: [string, any]) => (
              <Card key={serverName}>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle className="font-mono text-sm">{serverName}</CardTitle>
                    <Badge variant="outline">MCP Server</Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-32 border rounded p-3">
                    <pre className="text-xs">
                      {JSON.stringify(serverConfig, null, 2)}
                    </pre>
                  </ScrollArea>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderOverviewSection = () => {
    if (!discoveries) return null;

    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Overview</h1>

        <div className="grid grid-cols-2 gap-4 mb-8">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">User Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold mb-1">
                {discoveries.user.settings ? '✓' : '✗'}
              </div>
              <p className="text-sm text-muted-foreground">
                ~/.claude/settings.json
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Enterprise Policy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold mb-1">
                {discoveries.enterprise.settings ? '✓' : '—'}
              </div>
              <p className="text-sm text-muted-foreground">
                Organization overrides
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Projects</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold mb-1">
                {discoveries.projects.length}
              </div>
              <p className="text-sm text-muted-foreground">
                Project directories
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Extensions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold mb-1">
                {discoveries.user.skills.length + discoveries.user.agents.length + discoveries.user.commands.length}
              </div>
              <p className="text-sm text-muted-foreground">
                Skills, agents, commands
              </p>
            </CardContent>
          </Card>
        </div>

          <SettingsFileCard
            title="Enterprise managed-settings.json"
            data={discoveries.enterprise.settings}
          path={discoveries.enterprise.settingsPath ?? '/Library/Application Support/ClaudeCode/managed-settings.json'}
            scope="enterprise"
          />
      </div>
    );
  };

  const renderProjectsSection = () => {
    if (!discoveries) return null;

    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Projects</h1>

        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-2xl font-bold">{discoveries.projects.length}</div>
                <div className="text-muted-foreground">Total Projects</div>
              </div>
              <div>
                <div className="text-2xl font-bold">
                  {discoveries.projects.filter((p: any) => p.settings).length}
                </div>
                <div className="text-muted-foreground">With Settings</div>
              </div>
              <div>
                <div className="text-2xl font-bold">
                  {discoveries.projects.filter((p: any) => p.settingsLocal).length}
                </div>
                <div className="text-muted-foreground">With Local Overrides</div>
              </div>
              <div>
                <div className="text-2xl font-bold">
                  {discoveries.projects.reduce((acc: number, p: any) => acc + p.skills.length, 0)}
                </div>
                <div className="text-muted-foreground">Total Project Skills</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {discoveries.projects.map((project: any, index: number) => (
            <ProjectCard key={project.path ?? index} project={project} />
          ))}
        </div>
      </div>
    );
  };

  const renderHierarchySection = () => {
    if (!resolvedSettings) {
      return (
        <div>
          <h1 className="text-2xl font-bold mb-6">Settings Hierarchy</h1>
        <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">Run discovery to resolve the active precedence chain.</p>
          </CardContent>
        </Card>
        </div>
      );
    }

    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Settings Hierarchy</h1>
        <p className="text-muted-foreground mb-6">
          Active values after merging all scopes.
        </p>

      <Card>
        <CardHeader>
            <CardTitle>Resolved Settings</CardTitle>
        </CardHeader>
        <CardContent>
            <ScrollArea className="h-96">
              <div className="space-y-2">
              {Object.entries(resolvedSettings).map(([key, info]: [string, any]) => (
                  <div key={key} className="flex items-center justify-between p-3 border rounded">
                    <code className="text-sm font-mono">{key}</code>
                  <div className="flex items-center gap-2">
                    <Badge variant={getScopeBadgeVariant(info.source)}>{info.source}</Badge>
                    {info.allLayers.length > 1 && (
                      <span className="text-xs text-muted-foreground">
                          ({info.allLayers.length})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
      </div>
    );
  };

  const renderActiveSection = () => {
    switch (selectedSection) {
      case 'overview':
        return renderOverviewSection();
      case 'skills':
        return renderSkillsSection();
      case 'agents':
        return renderAgentsSection();
      case 'hooks':
        return renderHooksSection();
      case 'instructions':
        return renderInstructionsSection();
      case 'mcp':
        return renderMCPSection();
      case 'projects':
        return renderProjectsSection();
      case 'hierarchy':
        return renderHierarchySection();
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="flex h-16 items-center px-6">
          <div className="flex items-center space-x-4">
            <h1 className="text-lg font-semibold">Claude Settings</h1>
          </div>
          <div className="ml-auto">
            <Button
              onClick={handleDiscoverSettings}
              disabled={loading || !window.electronAPI}
              variant="outline"
              size="sm"
            >
              {loading ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        </div>
      </header>

      <main className="flex h-[calc(100vh-4rem)]">
        {/* Left Sidebar */}
        <div className="w-64 border-r bg-muted/50">
          <div className="p-4">
            <h2 className="text-sm font-medium mb-4">Settings</h2>
            <nav className="space-y-1">
              {mainNavigation.map(section => (
                <button
                  key={section.id}
                  onClick={() => setSelectedSection(section.id)}
                  className={cn(
                    'w-full text-left px-3 py-2 text-sm hover:bg-accent hover:text-accent-foreground',
                    selectedSection === section.id && 'bg-accent text-accent-foreground font-medium'
                  )}
                >
                  {section.label}
                    {section.badge && (
                    <span className="ml-2 text-xs text-muted-foreground">
                        {section.badge}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
        </div>

        {/* Right Content Area */}
        <div className="flex-1 overflow-auto">
          <div className="p-6">
            {error && (
              <div className="mb-4 p-4 border border-destructive bg-destructive/10">
                <p className="text-sm text-destructive">{error}</p>
                      </div>
            )}

            {lastFileChange && (
              <div className="mb-4 p-4 border bg-muted">
                <p className="text-sm">
                  File changed: <code className="bg-background px-1">{lastFileChange.path}</code>
                  <span className="ml-2 text-muted-foreground">({lastFileChange.eventType})</span>
                </p>
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <div className="mb-4">
                    <div className="w-16 h-16 mx-auto border-2 border-muted-foreground/20 border-t-foreground animate-spin rounded-none"></div>
                  </div>
                  <h2 className="text-xl font-semibold mb-2">Discovering Settings...</h2>
                  <p className="text-muted-foreground">Scanning your system for Claude configuration files.</p>
                </div>
              </div>
            ) : !window.electronAPI ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <h2 className="text-xl font-semibold mb-2">Electron Required</h2>
                  <p className="text-muted-foreground max-w-md">
                    This application requires Electron to run. Please use the Electron app instead of a web browser.
                  </p>
                </div>
          </div>
        ) : (
              <div className="space-y-6">
                {renderActiveSection()}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Skill Editor Modal */}
      {editingSkill && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg shadow-lg max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="p-6 border-b flex-shrink-0">
              <h2 className="text-xl font-semibold">
                {editingSkill.name}
              </h2>
              {editingSkill.description && (
                <p className="text-sm text-muted-foreground mt-1">
                  {editingSkill.description}
                </p>
              )}
              <div className="flex items-center gap-4 mt-3">
                {editingSkill.path && (
                  <button
                    className="text-xs text-blue-600 hover:text-blue-800 hover:underline font-mono cursor-pointer"
                    onClick={async () => {
                      console.log('File path button clicked for:', editingSkill.path);
                      // Open file in Finder/Explorer
                      if (window.electronAPI?.openFileInFinder) {
                        console.log('Calling openFileInFinder...');
                        try {
                          const result = await window.electronAPI.openFileInFinder(editingSkill.path);
                          console.log('Result:', result);
                        } catch (error) {
                          console.error('Error calling openFileInFinder:', error);
                        }
                      } else {
                        console.error('openFileInFinder not available');
                      }
                    }}
                  >
                    📁 Open in Finder
                  </button>
                )}

                {editingSkill.path && availableEditors.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Editor:</span>
                    <Select value={selectedEditor} onValueChange={setSelectedEditor}>
                      <SelectTrigger className="w-48 h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {availableEditors.map((editor) => (
                          <SelectItem key={editor.path} value={editor.path}>
                            <div className="flex items-center gap-2">
                              <span>{editor.icon}</span>
                              <span>{editor.name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={async () => {
                        console.log('Open in editor clicked for:', editingSkill.path, 'with editor:', selectedEditor);
                        if (window.electronAPI?.openFileInEditor) {
                          try {
                            const editorPath = selectedEditor === 'default' ? undefined : selectedEditor;
                            const result = await window.electronAPI.openFileInEditor(editingSkill.path, editorPath);
                            console.log('Result:', result);
                          } catch (error) {
                            console.error('Error opening file in editor:', error);
                          }
                        } else {
                          console.error('openFileInEditor not available');
                        }
                      }}
                    >
                      Open
                    </Button>
                  </div>
                )}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Frontmatter Display/Edit */}
              <div className="border rounded-lg p-4 bg-muted/20">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-medium">Skill Metadata</h3>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEditingFrontmatter(!editingFrontmatter)}
                  >
                    {editingFrontmatter ? 'Cancel' : 'Edit Metadata'}
                  </Button>
                </div>

                {editingFrontmatter ? (
                  <div className="space-y-3">
                    {console.log('Rendering edit mode, frontmatterData:', frontmatterData)}
                    {frontmatterData && Object.entries(frontmatterData).map(([key, value]) => {
                      console.log(`Rendering field ${key}:`, value, 'isArray:', Array.isArray(value));
                      return (
                      <div key={key} className="flex flex-col space-y-1">
                        <label className="text-xs font-medium text-muted-foreground capitalize">
                          {key.replace(/([A-Z])/g, ' $1').toLowerCase()}
                        </label>
                        {Array.isArray(value) ? (
                          <div className="space-y-2">
                            <div className="flex flex-wrap gap-1">
                              {value.map((item: string, index: number) => (
                                <Badge key={index} variant="secondary" className="text-xs px-2 py-1 cursor-pointer hover:bg-destructive hover:text-destructive-foreground"
                                       onClick={() => {
                                         const newData = { ...frontmatterData };
                                         newData[key] = value.filter((_, i) => i !== index);
                                         setFrontmatterData(newData);
                                       }}>
                                  {item} ×
                                </Badge>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder={`Add ${key.replace(/([A-Z])/g, ' $1').toLowerCase().replace(/s$/, '').trim()}...`}
                                className="px-2 py-1 text-sm border rounded flex-1"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                    const newData = { ...frontmatterData };
                                    newData[key] = [...value, e.currentTarget.value.trim()];
                                    setFrontmatterData(newData);
                                    e.currentTarget.value = '';
                                  }
                                }}
                              />
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={(e) => {
                                  const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                                  if (input && input.value.trim()) {
                                    const newData = { ...frontmatterData };
                                    newData[key] = [...value, input.value.trim()];
                                    setFrontmatterData(newData);
                                    input.value = '';
                                  }
                                }}
                              >
                                Add
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <input
                            type="text"
                            value={String(value)}
                            onChange={(e) => {
                              const newData = { ...frontmatterData };
                              newData[key] = e.target.value;
                              setFrontmatterData(newData);
                            }}
                            className="px-2 py-1 text-sm border rounded w-full"
                          />
                        )}
                      </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {console.log('Rendering read mode, frontmatterData:', frontmatterData)}
                    {frontmatterData && Object.entries(frontmatterData).map(([key, value]) => {
                      console.log(`Rendering read field ${key}:`, value, 'isArray:', Array.isArray(value));
                      return (
                      <div key={key} className="space-y-2">
                        <div className="text-xs font-medium text-muted-foreground capitalize">
                          {key.replace(/([A-Z])/g, ' $1').toLowerCase()}
                        </div>
                        {Array.isArray(value) ? (
                          <div className="flex flex-wrap gap-1">
                            {value.map((item: string, index: number) => (
                              <Badge key={index} variant="secondary" className="text-xs">
                                {item}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <div className="text-sm p-2 bg-background rounded border">
                            {String(value)}
                          </div>
                        )}
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Markdown Editor */}
              <div className="h-96 border rounded-md overflow-hidden">
                <MDEditor
                  value={skillEditorContent}
                  onChange={(value) => {
                    setSkillEditorContent(value || '');
                  }}
                  height={384}
                  preview="edit"
                  hideToolbar={false}
                  visibleDragBar={false}
                  textareaProps={{
                    placeholder: 'Enter skill content in markdown...'
                  }}
                />
              </div>
            </div>
            <div className="flex-shrink-0 p-6 border-t flex justify-end gap-3">
              <Button variant="outline" onClick={handleSkillCancel}>
                Cancel
              </Button>
              <Button onClick={handleSkillSave}>
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);


