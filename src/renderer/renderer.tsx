import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { X } from 'lucide-react';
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
  SelectValue,
  Checkbox
} from './components/ui';
import MarkdownViewer from './components/MarkdownViewer';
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
  openExternal?: (url: string) => Promise<any>;
  updateSetting?: (payload: { key: string; value: unknown; filePath: string }) => Promise<any>;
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

  const getMarkdownLineCount = (content?: string | null) => {
    if (!content) return 0;
    // Remove frontmatter and count non-empty lines
    const lines = content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('---'));
    return lines.length;
  };

  const getHookCount = (configs: any[]) => {
    return (configs ?? []).reduce((total, config) => {
      const hooks = Array.isArray(config?.hooks) ? config.hooks.length : 0;
      return total + hooks;
    }, 0);
  };

  const handleBooleanToggle = async (key: string, info: any, nextValue: boolean) => {
    if (info?.value === nextValue) return;
    const writableLayer = info?.allLayers?.find((layer: any) => layer?.path);
    if (!writableLayer?.path) {
      console.warn('No writable path found for setting:', key);
      return;
    }

    if (!window.electronAPI?.updateSetting) {
      console.error('updateSetting API unavailable');
      return;
    }

    setUpdatingSettings(prev => ({ ...prev, [key]: true }));
    try {
      const result = await window.electronAPI.updateSetting({
        key,
        value: nextValue,
        filePath: writableLayer.path
      });
      if (!result?.success) {
        throw new Error(result?.error ?? 'Failed to update setting');
      }
      await handleDiscoverSettings();
    } catch (error: any) {
      console.error('Error toggling setting:', error);
      setError(error?.message ?? 'Failed to update setting');
    } finally {
      setUpdatingSettings(prev => {
        const updated = { ...prev };
        delete updated[key];
        return updated;
      });
    }
  };

  const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value);

  const renderStructuredValue = (value: unknown): React.ReactNode => {
    if (typeof value === 'boolean') {
      return (
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide',
            value ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300' : 'bg-muted text-muted-foreground'
          )}
        >
          {value ? 'true' : 'false'}
        </span>
      );
    }

    if (typeof value === 'number') {
      return (
        <span className="inline-flex items-center rounded-md bg-muted px-3 py-1 text-sm font-medium text-foreground">
          {value}
        </span>
      );
    }

    if (typeof value === 'string') {
      if (value.length === 0) {
        return <span className="text-sm italic text-muted-foreground">empty string</span>;
      }
      return (
        <div className="rounded-md border border-muted bg-background px-3 py-2 text-sm text-foreground break-words">
          {value}
        </div>
      );
    }

    if (Array.isArray(value)) {
      if (value.length === 0) {
        return <span className="text-sm italic text-muted-foreground">[] empty array</span>;
      }

      const isPrimitiveArray = value.every(
        item => !Array.isArray(item) && !isPlainObject(item)
      );

      if (isPrimitiveArray) {
        return (
          <div className="flex flex-wrap gap-2">
            {value.map((item, idx) => (
              <span
                key={idx}
                className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground"
              >
                {String(item)}
              </span>
            ))}
          </div>
        );
      }

      return (
        <div className="space-y-2">
          {value.map((item, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-border bg-muted/40 px-3 py-2"
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                Item {idx + 1}
              </div>
              {renderStructuredValue(item)}
            </div>
          ))}
        </div>
      );
    }

    if (isPlainObject(value)) {
      const entries = Object.entries(value);
      if (entries.length === 0) {
        return <span className="text-sm italic text-muted-foreground">{'{ } empty object'}</span>;
      }

      return (
        <div className="space-y-2">
          {entries.map(([childKey, childValue]) => (
            <div
              key={childKey}
              className="rounded-lg border border-border bg-muted/40 px-3 py-2"
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1">
                {childKey}
              </div>
              {renderStructuredValue(childValue)}
            </div>
          ))}
        </div>
      );
    }

    if (value === null || value === undefined) {
      return <span className="text-sm italic text-muted-foreground">null</span>;
    }

    return (
      <div className="rounded-md border border-muted bg-background px-3 py-2 text-sm text-foreground">
        {String(value)}
      </div>
    );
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
  const [skillContent, setSkillContent] = useState<string>('');
  const [availableEditors, setAvailableEditors] = useState<Array<{name: string, path: string, icon?: string}>>([]);
  const [selectedEditor, setSelectedEditor] = useState<string>('default');
  const [editingAgent, setEditingAgent] = useState<any>(null);
  const [agentContent, setAgentContent] = useState<string>('');
  const [editingHook, setEditingHook] = useState<{ eventName: string; configs: any[] } | null>(null);
  const [hookContent, setHookContent] = useState<string>('');
  const [updatingSettings, setUpdatingSettings] = useState<Record<string, boolean>>({});

  const renderFileActions = (filePath?: string | null) => {
    if (!filePath) return null;
    return (
      <div className="flex items-center gap-4 mt-3">
        <button
          className="text-xs text-blue-600 hover:text-blue-800 hover:underline font-mono cursor-pointer"
          onClick={async () => {
            if (window.electronAPI?.openFileInFinder) {
              try {
                await window.electronAPI.openFileInFinder(filePath);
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

        {availableEditors.length > 0 && (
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
                if (window.electronAPI?.openFileInEditor) {
                  try {
                    const editorPath = selectedEditor === 'default' ? undefined : selectedEditor;
                    await window.electronAPI.openFileInEditor(filePath, editorPath);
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
    );
  };

  const parseFrontmatter = (content: string) => {
    const lines = content.split('\n');
    if (lines.length < 2 || !lines[0].trim().startsWith('---')) {
      return { body: content };
    }

    let frontmatterEnd = -1;
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].trim() === '---') {
        frontmatterEnd = i;
        break;
      }
    }

    if (frontmatterEnd === -1) {
      return { body: content };
    }

    const body = lines.slice(frontmatterEnd + 1).join('\n');
    return { body };
  };

  const handleSkillClick = (skill: any) => {
    setEditingSkill(skill);

    const content = skill.fullContent || skill.content || '';
    const { body } = parseFrontmatter(content);

    const normalizedBody = body.replace(/^\s*(?:\r?\n)+/, '');
    setSkillContent(normalizedBody);
  };

  const handleSkillCancel = () => {
    setEditingSkill(null);
    setSkillContent('');
  };

  const handleAgentClick = (agent: any) => {
    setEditingAgent(agent);

    const content = agent.fullContent || agent.content || '';
    const { body } = parseFrontmatter(content);
    const normalizedBody = body.replace(/^\s*(?:\r?\n)+/, '');
    setAgentContent(normalizedBody);
  };

  const handleAgentCancel = () => {
    setEditingAgent(null);
    setAgentContent('');
  };

  const generateHookMarkdown = (eventName: string, configs: any[]) => {
    const lines: string[] = [
      `# ${eventName} Hooks`,
      '',
      `Total configurations: ${configs?.length ?? 0}`,
      ''
    ];

    (configs ?? []).forEach((config, index) => {
      lines.push(`## Configuration ${index + 1}`);
      if (config?.matcher) {
        lines.push(`- **Matcher:** \`${config.matcher}\``);
      }
      if (config?.description) {
        lines.push(`- **Description:** ${config.description}`);
      }
      const hooks = Array.isArray(config?.hooks) ? config.hooks : [];
      if (hooks.length > 0) {
        lines.push('');
        lines.push('| Type | Command | Timeout | Notes |');
        lines.push('| --- | --- | --- | --- |');
        hooks.forEach((hook: any) => {
          const type = hook?.type ? `\`${hook.type}\`` : '_command_';
          const command = hook?.command ? `\`${hook.command}\`` : '_N/A_';
          const timeout = hook?.timeout !== undefined ? `${hook.timeout}s` : '_default_';
          const notes = hook?.notes ?? (hook?.description ?? '');
          lines.push(`| ${type} | ${command} | ${timeout} | ${notes || '_'} |`);
        });
      } else {
        lines.push('');
        lines.push('_No hooks defined in this configuration._');
      }
      lines.push('');
    });

    return lines.join('\n').trim();
  };

  const handleHookClick = (eventName: string, configs: any[]) => {
    setEditingHook({ eventName, configs });
    const markdown = generateHookMarkdown(eventName, configs);
    setHookContent(markdown);
  };

  const handleHookCancel = () => {
    setEditingHook(null);
    setHookContent('');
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
                        {getMarkdownLineCount(skill.content)}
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
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="text-right">Line Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((agent: any, index: number) => (
                    <TableRow
                      key={agent.path ?? index}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleAgentClick(agent)}
                    >
                      <TableCell className="font-medium capitalize">
                        {agent.name ?? `Agent ${index + 1}`}
                      </TableCell>
                      <TableCell className="text-right">
                        {getMarkdownLineCount(agent.content)}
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
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead className="text-right">Hook Count</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hookEntries.map(([eventName, configs]: [string, any[]]) => (
                    <TableRow
                      key={eventName}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => handleHookClick(eventName, configs)}
                    >
                      <TableCell className="font-medium">{eventName}</TableCell>
                      <TableCell className="text-right">
                        {getHookCount(configs)}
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

    const entries = Object.entries(resolvedSettings);

    return (
      <div>
        <h1 className="text-2xl font-bold mb-6">Settings Hierarchy</h1>
        <p className="text-muted-foreground mb-6">
          Active values after merging all scopes.
        </p>

      <div className="border rounded-xl bg-background shadow-sm p-4">
        <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Resolved Settings
              </h2>
              <p className="text-xs text-muted-foreground/80">
                Toggle booleans directly; other values render as formatted chips.
              </p>
            </div>
        </div>
            <ScrollArea className="h-96 pr-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-1/3">Key</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead className="w-32 text-right">Source</TableHead>
                  <TableHead className="w-20 text-right">Layers</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {entries.map(([key, info]: [string, any]) => {
                  const isBoolean = typeof info?.value === 'boolean';
                  const writableLayer = info?.allLayers?.find((layer: any) => layer?.path);
                  const isUpdating = Boolean(updatingSettings[key]);
                  return (
                    <TableRow key={key}>
                      <TableCell>
                        <code className="text-sm font-mono break-all">{key}</code>
                      </TableCell>
                      <TableCell>
                        {isBoolean ? (
                          <div className="flex items-center gap-3">
                            <Checkbox
                              checked={info?.value === true}
                              disabled={!writableLayer?.path || isUpdating || loading}
                              onCheckedChange={(checked) =>
                                handleBooleanToggle(key, info, checked === true)
                              }
                            />
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <span>{info?.value ? 'true' : 'false'}</span>
                              {!writableLayer?.path && (
                                <span className="text-xs text-muted-foreground/80">
                                  (read-only)
                                </span>
                              )}
                              {isUpdating && (
                                <span className="text-xs text-blue-500">
                                  updating…
                                </span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="text-sm leading-relaxed text-foreground">
                            {renderStructuredValue(info?.value)}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Badge variant={getScopeBadgeVariant(info.source)}>{info.source}</Badge>
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {info.allLayers?.length ?? 0}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            </ScrollArea>
      </div>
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

      {/* Agent Modal */}
      {editingAgent && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg shadow-lg max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="p-6 border-b flex-shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold capitalize">
                    {editingAgent.name ?? 'Agent'}
                  </h2>
                  {renderFileActions(editingAgent.path)}
                </div>
                <button
                  type="button"
                  onClick={handleAgentCancel}
                  className="rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-8">
              <MarkdownViewer content={agentContent} />
            </div>
          </div>
        </div>
      )}

      {/* Hook Modal */}
      {editingHook && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-background rounded-lg shadow-lg max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="p-6 border-b flex-shrink-0">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold">
                    {editingHook.eventName}
                  </h2>
                  <p className="text-sm text-muted-foreground mt-1">
                    {getHookCount(editingHook.configs)} hooks configured
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleHookCancel}
                  className="rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-8">
              <MarkdownViewer content={hookContent} />
            </div>
          </div>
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
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold">
                    {editingSkill.name}
                  </h2>
                  {editingSkill.description && (
                    <p className="text-sm text-muted-foreground mt-1">
                      {editingSkill.description}
                    </p>
                  )}
                  {renderFileActions(editingSkill.path)}
                </div>
                <button
                  type="button"
                  onClick={handleSkillCancel}
                  className="rounded-md p-2 text-muted-foreground hover:text-foreground hover:bg-muted transition"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-10 py-8">
              <MarkdownViewer content={skillContent} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);


