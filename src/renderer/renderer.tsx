import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
  Badge,
  Separator,
  ScrollArea
} from './components/ui';
import './index.css';
import { cn } from './lib/utils';

type ElectronAPI = {
  discoverSettings?: (startPath?: string) => Promise<any>;
  resolveSettingsHierarchy?: (discoveries: any) => Promise<any>;
  editSetting?: (operation: any) => Promise<any>;
  getSettingsPath?: (scope: string, projectPath?: string) => Promise<any>;
  validateOperation?: (operation: any) => Promise<any>;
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

type UserSection = 'general' | 'skills' | 'agents' | 'hooks' | 'instructions';
type MainSection = 'overview' | 'user' | 'projects' | 'hierarchy';

const App = () => {
  const [discoveries, setDiscoveries] = useState<any>(null);
  const [resolvedSettings, setResolvedSettings] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFileChange, setLastFileChange] = useState<any>(null);
  const [selectedUserSection, setSelectedUserSection] =
    useState<UserSection>('general');
  const [selectedSection, setSelectedSection] =
    useState<MainSection>('overview');

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onSettingsFileChanged) return;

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
    if (!api?.discoverSettings) {
      setError('Electron APIs are not available in the renderer process.');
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

  useEffect(() => {
    if (discoveries) {
      setSelectedUserSection('general');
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
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{title}</CardTitle>
          {scope && <Badge variant={getScopeBadgeVariant(scope)}>{scope}</Badge>}
        </div>
        {path && (
          <div className="text-sm text-muted-foreground font-mono">
            {path}
          </div>
        )}
      </CardHeader>
      <CardContent>
        {data ? (
          <div className="space-y-2">
            <div className="text-sm">
              <span className="font-medium">Size:</span> {formatFileSize(JSON.stringify(data, null, 2))}
            </div>
            <div className="text-sm">
              <span className="font-medium">Keys:</span> {Object.keys(data).length}
            </div>
            <ScrollArea className="h-32 w-full border rounded p-2">
              <pre className="text-xs text-muted-foreground">
                {JSON.stringify(data, null, 2)}
              </pre>
            </ScrollArea>
          </div>
        ) : (
          <div className="text-muted-foreground italic">No settings found</div>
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

  const ProjectCard = ({ project }: { project: any }) => (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg font-mono text-sm">{project.path}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <div className="font-medium mb-2">Settings Files</div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>settings.json:</span>
                <Badge variant={project.settings ? 'success' : 'secondary'} className="text-xs">
                  {project.settings ? 'Found' : 'Missing'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>settings.local.json:</span>
                <Badge variant={project.settingsLocal ? 'success' : 'secondary'} className="text-xs">
                  {project.settingsLocal ? 'Found' : 'Missing'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span>CLAUDE.md:</span>
                <Badge variant={project.memory ? 'success' : 'secondary'} className="text-xs">
                  {project.memory ? 'Found' : 'Missing'}
                </Badge>
              </div>
            </div>
          </div>
          <div>
            <div className="font-medium mb-2">Extensions</div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Skills:</span>
                <Badge variant="outline" className="text-xs">{project.skills.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span>Agents:</span>
                <Badge variant="outline" className="text-xs">{project.agents.length}</Badge>
              </div>
              <div className="flex justify-between">
                <span>Commands:</span>
                <Badge variant="outline" className="text-xs">{project.commands.length}</Badge>
              </div>
            </div>
          </div>
        </div>
        {project.parentProjects.length > 0 && (
          <>
            <Separator className="my-4" />
            <div className="text-sm">
              <span className="font-medium">Parent Projects:</span>
              <div className="mt-1 space-y-1">
                {project.parentProjects.map((parent: string, idx: number) => (
                  <div key={idx} className="font-mono text-xs text-muted-foreground">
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

  const renderUserSection = (section: UserSection) => {
    if (!discoveries) return null;

    const user = discoveries.user ?? {};
    const userSettings = user.settings ?? null;
    const userCommands: any[] = user.commands ?? [];
    const hooksConfig: Record<string, any[]> = (userSettings?.hooks ?? {}) as Record<
      string,
      any[]
    >;
    const hookEntries = Object.entries(hooksConfig);

    if (section === 'general') {
      const topLevelKeys = userSettings ? Object.keys(userSettings) : [];
      const skillsCount = user.skills?.length ?? 0;
      const agentsCount = user.agents?.length ?? 0;
      const hooksCount = hookEntries.length;
      const commandsCount = userCommands.length;
      const mcpCount = userSettings?.mcpServers
        ? Object.keys(userSettings.mcpServers).length
        : 0;

      return (
        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-semibold">User Settings Overview</h3>
            <p className="text-sm text-muted-foreground">
              Review the core configuration discovered in <code className="font-mono text-xs">~/.claude/</code>.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Configuration Summary</CardTitle>
                <CardDescription>High-level metrics for the user scope.</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Top-level keys</dt>
                    <dd className="font-medium">{topLevelKeys.length}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Skills</dt>
                    <dd className="font-medium">{skillsCount}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Agents</dt>
                    <dd className="font-medium">{agentsCount}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Hooks configured</dt>
                    <dd className="font-medium">{hooksCount}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Commands</dt>
                    <dd className="font-medium">{commandsCount}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">MCP servers</dt>
                    <dd className="font-medium">{mcpCount}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">File Locations</CardTitle>
                <CardDescription>Quick links to the underlying files.</CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="space-y-3 text-xs font-mono">
                  <div>
                    <dt className="text-muted-foreground uppercase tracking-wide">settings.json</dt>
                    <dd>{user.settingsPath ?? '~/.claude/settings.json'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground uppercase tracking-wide">CLAUDE.md</dt>
                    <dd>{user.memoryPath ?? '~/.claude/CLAUDE.md'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground uppercase tracking-wide">Skills</dt>
                    <dd>~/.claude/skills/</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground uppercase tracking-wide">Agents</dt>
                    <dd>~/.claude/agents/</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground uppercase tracking-wide">Commands</dt>
                    <dd>~/.claude/commands/</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          </div>

          <SettingsFileCard
            title="User settings.json"
            data={userSettings}
            path={user.settingsPath ?? '~/.claude/settings.json'}
            scope="user"
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Slash Commands</CardTitle>
              <CardDescription>Custom command definitions discovered in <code className="font-mono text-xs">~/.claude/commands/</code>.</CardDescription>
            </CardHeader>
            <CardContent>
              {commandsCount === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No custom commands were found in the user scope.
                </p>
              ) : (
                <ScrollArea className="max-h-60">
                  <div className="space-y-3 pr-2">
                    {userCommands.map((command: any, index: number) => (
                      <div key={command.path ?? index} className="rounded-md border p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-sm">{command.name ?? `Command ${index + 1}`}</span>
                          <Badge variant="outline">Command</Badge>
                        </div>
                        {command.path && (
                          <div className="mt-1 text-xs font-mono text-muted-foreground">
                            {command.path}
                          </div>
                        )}
                        {command.content && (
                          <p className="mt-2 text-xs text-muted-foreground">
                            {getMarkdownPreview(command.content)}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </div>
      );
    }

    if (section === 'skills') {
      const skills = user.skills ?? [];

      return (
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold">User Skills</h3>
            <p className="text-sm text-muted-foreground">
              These skills auto-activate across all projects when their descriptions match the task at hand.
            </p>
          </div>

          {skills.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <p className="text-sm text-muted-foreground text-center">
                  No user-level skills were discovered in <code className="font-mono text-xs">~/.claude/skills/</code>.
                </p>
              </CardContent>
            </Card>
          ) : (
            <ScrollArea className="h-[520px] pr-4">
              <div className="space-y-4">
                {skills.map((skill: any, index: number) => (
                  <Card key={skill.path ?? index}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base capitalize">{skill.name ?? `Skill ${index + 1}`}</CardTitle>
                        <Badge variant="outline">Skill</Badge>
                      </div>
                      {skill.path && (
                        <CardDescription className="text-xs font-mono truncate">
                          {skill.path}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        {getMarkdownPreview(skill.content)}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      );
    }

    if (section === 'agents') {
      const agents = user.agents ?? [];

      return (
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold">Subagents</h3>
            <p className="text-sm text-muted-foreground">
              Specialized assistants stored in <code className="font-mono text-xs">~/.claude/agents/</code>.
            </p>
          </div>

          {agents.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <p className="text-sm text-muted-foreground text-center">
                  No user-level agents were discovered.
                </p>
              </CardContent>
            </Card>
          ) : (
            <ScrollArea className="h-[520px] pr-4">
              <div className="space-y-4">
                {agents.map((agent: any, index: number) => (
                  <Card key={agent.path ?? index}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-base capitalize">{agent.name ?? `Agent ${index + 1}`}</CardTitle>
                        <Badge variant="outline">Agent</Badge>
                      </div>
                      {agent.path && (
                        <CardDescription className="text-xs font-mono truncate">
                          {agent.path}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        {getMarkdownPreview(agent.content)}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      );
    }

    if (section === 'hooks') {
      return (
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold">Hooks</h3>
            <p className="text-sm text-muted-foreground">
              Lifecycle automations defined under <code className="font-mono text-xs">hooks</code> in <code className="font-mono text-xs">settings.json</code>.
            </p>
          </div>

          {hookEntries.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <p className="text-sm text-muted-foreground text-center">
                  No hooks were configured in the user settings.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {hookEntries.map(([eventName, configs]: [string, any[]]) => (
                <Card key={eventName}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base">{eventName}</CardTitle>
                      <Badge variant="outline">{configs?.length ?? 0} rule(s)</Badge>
                    </div>
                    <CardDescription>
                      Triggered when the <span className="font-mono text-xs">{eventName}</span> event fires.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {(configs ?? []).map((config: any, idx: number) => (
                      <div key={idx} className="space-y-2 rounded-md border p-3">
                        {config.matcher && (
                          <div className="text-xs text-muted-foreground">
                            Matcher: <span className="font-mono">{config.matcher}</span>
                          </div>
                        )}
                        <div className="space-y-2">
                          {(config.hooks ?? []).map((hook: any, hookIdx: number) => (
                            <div key={hookIdx} className="rounded-md bg-muted/40 p-3 text-sm">
                              <div className="flex items-center justify-between">
                                <span className="font-medium">
                                  {hook.type ? hook.type.toUpperCase() : 'COMMAND'}
                                </span>
                                {hook.timeout && (
                                  <Badge variant="outline">{hook.timeout}s</Badge>
                                )}
                              </div>
                              {hook.command && (
                                <div className="mt-2 text-xs font-mono text-muted-foreground">
                                  {hook.command}
                                </div>
                              )}
                              {hook.prompt && (
                                <p className="mt-2 text-xs text-muted-foreground whitespace-pre-wrap">
                                  {hook.prompt}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (section === 'instructions') {
      const memory = user.memory ?? '';
      const lineCount = memory
        ? memory.split('\n').filter((line: string) => line.trim().length > 0).length
        : 0;

      return (
        <div className="space-y-4">
          <div>
            <h3 className="text-xl font-semibold">Global Instructions</h3>
            <p className="text-sm text-muted-foreground">
              These instructions load into every new Claude session as part of the system prompt.
            </p>
          </div>

          {memory ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">CLAUDE.md</CardTitle>
                  <Badge variant="outline">{lineCount} line(s)</Badge>
                </div>
                <CardDescription className="text-xs font-mono">
                  {user.memoryPath ?? '~/.claude/CLAUDE.md'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[440px] pr-4">
                  <pre className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {memory}
                  </pre>
                </ScrollArea>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-8">
                <p className="text-sm text-muted-foreground text-center">
                  No CLAUDE.md instructions were found for the user scope.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      );
    }

    return null;
  };

  const userSkillsCount = discoveries?.user?.skills?.length ?? 0;
  const userAgentsCount = discoveries?.user?.agents?.length ?? 0;
  const userHooksCount = discoveries?.user?.settings?.hooks
    ? Object.keys(discoveries.user.settings.hooks).length
    : 0;
  const instructionLineCount = discoveries?.user?.memory
    ? discoveries.user.memory.split('\n').filter((line: string) => line.trim().length > 0).length
    : 0;
  const generalKeyCount = discoveries?.user?.settings
    ? Object.keys(discoveries.user.settings).length
    : 0;

  const userNavigation: Array<{
    id: UserSection;
    label: string;
    description: string;
    badge?: string;
  }> = discoveries
    ? [
        {
          id: 'general',
          label: 'General',
          description: 'Configuration summary & file locations',
          badge: generalKeyCount ? String(generalKeyCount) : undefined
        },
        {
          id: 'skills',
          label: 'Skills',
          description: 'Auto-discovered user skills',
          badge: String(userSkillsCount)
        },
        {
          id: 'agents',
          label: 'Agents',
          description: 'Custom subagents available everywhere',
          badge: String(userAgentsCount)
        },
        {
          id: 'hooks',
          label: 'Hooks',
          description: 'Lifecycle automations & guardrails',
          badge: String(userHooksCount)
        },
        {
          id: 'instructions',
          label: 'Instructions',
          description: 'Global system prompt (CLAUDE.md)',
          badge: String(instructionLineCount)
        }
      ]
    : [];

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
          id: 'user',
          label: 'User Settings',
          description: 'Global configuration & assets',
          badge: String(
            generalKeyCount + userSkillsCount + userAgentsCount + userHooksCount
          )
        },
        {
          id: 'projects',
          label: 'Projects',
          description: 'Inherited project files',
          badge: String(discoveries.projects?.length ?? 0)
        },
        {
          id: 'hierarchy',
          label: 'Hierarchy',
          description: 'Precedence of active values',
          badge: resolvedSettings
            ? String(Object.keys(resolvedSettings).length)
            : undefined
        }
      ]
    : [];

  const renderOverviewSection = () => {
    if (!discoveries) return null;

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">User Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {discoveries.user.settings ? '✓' : '✗'}
              </div>
              <p className="text-xs text-muted-foreground">
                Main configuration at ~/.claude/settings.json
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Enterprise Policy</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {discoveries.enterprise.settings ? '✓' : '✗'}
              </div>
              <p className="text-xs text-muted-foreground">
                Managed organization overrides
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Projects</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{discoveries.projects.length}</div>
              <p className="text-xs text-muted-foreground">
                Directories containing project-level settings
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">User Extensions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {discoveries.user.skills.length +
                  discoveries.user.agents.length +
                  discoveries.user.commands.length}
              </div>
              <p className="text-xs text-muted-foreground">
                Skills, agents, commands available globally
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <SettingsFileCard
            title="Enterprise managed-settings.json"
            data={discoveries.enterprise.settings}
            path={
              discoveries.enterprise.settingsPath ??
              '/Library/Application Support/ClaudeCode/managed-settings.json'
            }
            scope="enterprise"
          />
        </div>
      </div>
    );
  };

  const renderProjectsSection = () => {
    if (!discoveries) return null;

    return (
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Project Discovery Summary</CardTitle>
            <CardDescription>
              Aggregated insight across all nested projects.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
              <div>
                <div className="font-medium text-lg">{discoveries.projects.length}</div>
                <div className="text-muted-foreground">Total Projects</div>
              </div>
              <div>
                <div className="font-medium text-lg">
                  {discoveries.projects.filter((p: any) => p.settings).length}
                </div>
                <div className="text-muted-foreground">With Settings</div>
              </div>
              <div>
                <div className="font-medium text-lg">
                  {discoveries.projects.filter((p: any) => p.settingsLocal).length}
                </div>
                <div className="text-muted-foreground">With Local Overrides</div>
              </div>
              <div>
                <div className="font-medium text-lg">
                  {discoveries.projects.reduce(
                    (acc: number, p: any) => acc + p.skills.length,
                    0
                  )}
                </div>
                <div className="text-muted-foreground">Total Project Skills</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4">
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
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Run discovery to resolve the active precedence chain.
          </CardContent>
        </Card>
      );
    }

    return (
      <Card>
        <CardHeader>
          <CardTitle>Settings Hierarchy Resolution</CardTitle>
          <CardDescription>
            Active values after merging enterprise, project, local, and user scopes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[520px] pr-4">
            <div className="space-y-1">
              {Object.entries(resolvedSettings).map(([key, info]: [string, any]) => (
                <div
                  key={key}
                  className="flex items-center justify-between rounded-md border px-3 py-2"
                >
                  <div className="font-medium font-mono text-sm">{key}</div>
                  <div className="flex items-center gap-2">
                    <Badge variant={getScopeBadgeVariant(info.source)}>{info.source}</Badge>
                    {info.allLayers.length > 1 && (
                      <span className="text-xs text-muted-foreground">
                        ({info.allLayers.length} sources)
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>
        </CardContent>
      </Card>
    );
  };

  const renderActiveSection = () => {
    switch (selectedSection) {
      case 'overview':
        return renderOverviewSection();
      case 'user':
        return renderUserSection(selectedUserSection);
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
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4">
          <h1 className="text-2xl font-semibold text-foreground">
            Claude Code Settings Manager
          </h1>
          <Button onClick={handleDiscoverSettings} disabled={loading} size="lg">
            {loading ? 'Discovering…' : 'Discover Settings'}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4">
        {error && (
          <Card className="mb-4 border-destructive bg-destructive/5">
            <CardContent className="pt-6">
              <div className="font-medium text-destructive">{error}</div>
            </CardContent>
          </Card>
        )}

        {lastFileChange && (
          <Card className="mb-4 border-yellow-500 bg-yellow-500/10">
            <CardContent className="pt-6">
              <div className="font-medium text-yellow-800">
                ⚡ File changed: <code className="font-mono">{lastFileChange.path}</code>
                <span className="ml-2 text-sm">({lastFileChange.eventType})</span>
              </div>
            </CardContent>
          </Card>
        )}

        {discoveries ? (
          <div className="grid gap-6 lg:grid-cols-[280px_1fr] xl:grid-cols-[320px_1fr]">
            <aside className="flex flex-col gap-2 rounded-lg border bg-card p-4">
              <h2 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Navigation
              </h2>
              {mainNavigation.map(section => (
                <button
                  key={section.id}
                  onClick={() => setSelectedSection(section.id)}
                  className={cn(
                    'flex flex-col rounded-md px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                    selectedSection === section.id &&
                      'bg-primary text-primary-foreground hover:bg-primary/90'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{section.label}</span>
                    {section.badge && (
                      <Badge
                        variant={
                          selectedSection === section.id ? 'secondary' : 'outline'
                        }
                        className="px-2"
                      >
                        {section.badge}
                      </Badge>
                    )}
                  </div>
                  <p
                    className={cn(
                      'mt-1 text-xs',
                      selectedSection === section.id
                        ? 'text-primary-foreground/80'
                        : 'text-muted-foreground'
                    )}
                  >
                    {section.description}
                  </p>
                </button>
              ))}

              {selectedSection === 'user' && userNavigation.length > 0 && (
                <>
                  <Separator className="my-3" />
                  <h3 className="px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    User scope
                  </h3>
                  {userNavigation.map(section => (
                    <button
                      key={section.id}
                      onClick={() => setSelectedUserSection(section.id)}
                      className={cn(
                        'flex flex-col rounded-md px-3 py-2 text-left text-xs transition-colors hover:bg-muted',
                        selectedUserSection === section.id &&
                          'bg-secondary text-secondary-foreground hover:bg-secondary/80'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium capitalize">{section.label}</span>
                        {section.badge && (
                          <Badge
                            variant={
                              selectedUserSection === section.id ? 'default' : 'outline'
                            }
                            className="px-2"
                          >
                            {section.badge}
                          </Badge>
                        )}
                      </div>
                      <p
                        className={cn(
                          'mt-1 text-[10px]',
                          selectedUserSection === section.id
                            ? 'text-secondary-foreground/80'
                            : 'text-muted-foreground'
                        )}
                      >
                        {section.description}
                      </p>
                    </button>
                  ))}
                </>
              )}
            </aside>

            <section className="space-y-6">
              {renderActiveSection()}
            </section>
          </div>
        ) : (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              Click “Discover Settings” to populate the dashboard.
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);


