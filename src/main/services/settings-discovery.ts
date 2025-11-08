import { promises as fs, Dirent } from 'fs';
import path from 'path';
import os from 'os';

type JsonRecord = Record<string, any>;

export interface ContentEntry {
  name: string;
  path: string;
  content: string | null;
  fullContent: string | null;
  description?: string;
}

export interface ProjectDiscovery {
  path: string;
  settings: JsonRecord | null;
  settingsPath: string | null;
  settingsLocal: JsonRecord | null;
  settingsLocalPath: string | null;
  memory: string | null;
  memoryPath: string | null;
  skills: ContentEntry[];
  agents: ContentEntry[];
  commands: ContentEntry[];
  mcp: JsonRecord | null;
  mcpPath: string | null;
  parentProjects: string[];
}

export interface SettingsDiscoveryResult {
  scannedAt: string;
  user: {
    settings: JsonRecord | null;
    settingsPath: string | null;
    memory: string | null;
    memoryPath: string | null;
    skills: ContentEntry[];
    agents: ContentEntry[];
    commands: ContentEntry[];
  };
  enterprise: {
    settings: JsonRecord | null;
    settingsPath: string | null;
  };
  projects: ProjectDiscovery[];
  errors: string[];
}

export interface ResolvedSettingsEntry {
  source: 'enterprise' | 'local' | 'project' | 'user' | 'inherited';
  value: any;
  allLayers: Array<{
    source: 'enterprise' | 'local' | 'project' | 'user';
    value: any;
    path?: string | null;
    projectPath?: string;
  }>;
}

export type ResolvedSettingsMap = Record<string, ResolvedSettingsEntry>;

const CLAUDE_DIR_NAME = '.claude';

const expandHome = (inputPath: string): string => {
  if (inputPath.startsWith('~')) {
    return path.join(os.homedir(), inputPath.slice(1));
  }
  return inputPath;
};

const pathExists = async (target: string): Promise<boolean> => {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
};

const readTextFile = async (
  filePath: string,
  errors: string[],
  label: string
): Promise<string | null> => {
  try {
    const content = await fs.readFile(filePath, 'utf-8');
    return content;
  } catch (error: any) {
    if (error?.code === 'ENOENT') {
      return null;
    }
    errors.push(`Failed to read ${label} at ${filePath}: ${error?.message ?? error}`);
    return null;
  }
};

const readJsonFile = async (
  filePath: string,
  errors: string[],
  label: string
): Promise<JsonRecord | null> => {
  const content = await readTextFile(filePath, errors, label);
  if (content === null) {
    return null;
  }
  try {
    return JSON.parse(content) as JsonRecord;
  } catch (error: any) {
    errors.push(`Failed to parse ${label} at ${filePath}: ${error?.message ?? error}`);
    return null;
  }
};

const readDirectoryEntries = async (
  dirPath: string
): Promise<Dirent[]> => {
  try {
    return await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
};

const parseSkillFrontmatter = (content: string): { description?: string; body: string } => {
  const lines = content.split('\n');
  if (lines.length < 2 || !lines[0].trim().startsWith('---')) {
    return { body: content };
  }

  // Find the end of frontmatter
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

  // Parse frontmatter
  const frontmatterLines = lines.slice(1, frontmatterEnd);
  const frontmatterText = frontmatterLines.join('\n');

  let description: string | undefined;
  try {
    // Simple YAML parsing for description field
    const descriptionMatch = frontmatterText.match(/^description:\s*(.+)$/m);
    if (descriptionMatch) {
      description = descriptionMatch[1].trim();
      // Remove quotes if present
      if ((description.startsWith('"') && description.endsWith('"')) ||
          (description.startsWith("'") && description.endsWith("'"))) {
        description = description.slice(1, -1);
      }
    }
  } catch (error) {
    // Ignore parsing errors
  }

  // Extract body (everything after frontmatter)
  const body = lines.slice(frontmatterEnd + 1).join('\n').trim();

  return { description, body };
};

const collectSkillEntries = async (
  baseDir: string,
  errors: string[]
): Promise<ContentEntry[]> => {
  const entries = await readDirectoryEntries(baseDir);
  const skills: ContentEntry[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillPath = path.join(baseDir, entry.name, 'SKILL.md');
    const content = await readTextFile(skillPath, errors, `skill ${entry.name}`);
    if (content !== null) {
      const { description, body } = parseSkillFrontmatter(content);
      skills.push({
        name: entry.name,
        path: skillPath,
        content: body,
        fullContent: content,
        description
      });
    }
  }
  return skills;
};

const collectMarkdownFiles = async (
  dirPath: string,
  errors: string[]
): Promise<ContentEntry[]> => {
  const entries = await readDirectoryEntries(dirPath);
  const files: ContentEntry[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    const content = await readTextFile(fullPath, errors, `markdown file ${entry.name}`);
    if (content !== null) {
      files.push({
        name: entry.name.replace(/\.md$/i, ''),
        path: fullPath,
        content,
        fullContent: content
      });
    }
  }
  return files;
};

const discoverUserScope = async (errors: string[]) => {
  const claudeDir = expandHome('~/.claude');
  const settingsPath = path.join(claudeDir, 'settings.json');
  const memoryPath = path.join(claudeDir, 'CLAUDE.md');

  const [settings, memory, skills, agents, commands] = await Promise.all([
    readJsonFile(settingsPath, errors, 'user settings.json'),
    readTextFile(memoryPath, errors, 'user CLAUDE.md'),
    collectSkillEntries(path.join(claudeDir, 'skills'), errors),
    collectMarkdownFiles(path.join(claudeDir, 'agents'), errors),
    collectMarkdownFiles(path.join(claudeDir, 'commands'), errors)
  ]);

  return {
    settings,
    settingsPath: (await pathExists(settingsPath)) ? settingsPath : null,
    memory,
    memoryPath: (await pathExists(memoryPath)) ? memoryPath : null,
    skills,
    agents,
    commands
  };
};

const getEnterpriseSettingsPath = (): string | null => {
  switch (process.platform) {
    case 'darwin':
      return '/Library/Application Support/ClaudeCode/managed-settings.json';
    case 'linux':
      return '/etc/claude-code/managed-settings.json';
    case 'win32':
      return 'C:\\ProgramData\\ClaudeCode\\managed-settings.json';
    default:
      return null;
  }
};

const discoverEnterpriseScope = async (errors: string[]) => {
  const settingsPath = getEnterpriseSettingsPath();
  if (!settingsPath) {
    return {
      settings: null,
      settingsPath: null
    };
  }

  const settings = await readJsonFile(settingsPath, errors, 'enterprise managed-settings.json');
  return {
    settings,
    settingsPath: (await pathExists(settingsPath)) ? settingsPath : null
  };
};

const discoverProjectAtPath = async (
  projectPath: string,
  errors: string[]
): Promise<ProjectDiscovery | null> => {
  const claudeDir = path.join(projectPath, CLAUDE_DIR_NAME);
  if (!(await pathExists(claudeDir))) {
    return null;
  }

  const settingsPath = path.join(claudeDir, 'settings.json');
  const settingsLocalPath = path.join(claudeDir, 'settings.local.json');
  const memoryPath = path.join(claudeDir, 'CLAUDE.md');
  const mcpPath = path.join(projectPath, '.mcp.json');

  const [settings, settingsLocal, memory, skills, agents, commands, mcp] =
    await Promise.all([
      readJsonFile(settingsPath, errors, `project settings.json at ${projectPath}`),
      readJsonFile(settingsLocalPath, errors, `project settings.local.json at ${projectPath}`),
      readTextFile(memoryPath, errors, `project CLAUDE.md at ${projectPath}`),
      collectSkillEntries(path.join(claudeDir, 'skills'), errors),
      collectMarkdownFiles(path.join(claudeDir, 'agents'), errors),
      collectMarkdownFiles(path.join(claudeDir, 'commands'), errors),
      readJsonFile(mcpPath, errors, `project .mcp.json at ${projectPath}`)
    ]);

  return {
    path: projectPath,
    settings,
    settingsPath: (await pathExists(settingsPath)) ? settingsPath : null,
    settingsLocal,
    settingsLocalPath: (await pathExists(settingsLocalPath)) ? settingsLocalPath : null,
    memory,
    memoryPath: (await pathExists(memoryPath)) ? memoryPath : null,
    skills,
    agents,
    commands,
    mcp,
    mcpPath: (await pathExists(mcpPath)) ? mcpPath : null,
    parentProjects: []
  };
};

const discoverProjects = async (
  startPath: string,
  errors: string[]
): Promise<ProjectDiscovery[]> => {
  const projects: ProjectDiscovery[] = [];
  let currentPath = path.resolve(startPath);

  const visited = new Set<string>();

  while (!visited.has(currentPath)) {
    visited.add(currentPath);
    const project = await discoverProjectAtPath(currentPath, errors);
    if (project) {
      projects.push(project);
    }
    const parentPath = path.dirname(currentPath);
    if (parentPath === currentPath) {
      break;
    }
    currentPath = parentPath;
  }

  const sortedAsc = [...projects].sort(
    (a, b) => a.path.length - b.path.length
  );

  for (const project of projects) {
    project.parentProjects = sortedAsc
      .filter(
        ancestor =>
          ancestor.path !== project.path &&
          project.path.startsWith(ancestor.path + path.sep)
      )
      .map(ancestor => ancestor.path);
  }

  return projects.sort((a, b) => b.path.length - a.path.length);
};

export const discoverSettings = async (
  startPath: string
): Promise<SettingsDiscoveryResult> => {
  const errors: string[] = [];
  const [user, enterprise, projects] = await Promise.all([
    discoverUserScope(errors),
    discoverEnterpriseScope(errors),
    discoverProjects(startPath, errors)
  ]);

  return {
    scannedAt: new Date().toISOString(),
    user,
    enterprise,
    projects,
    errors
  };
};

export const resolveSettingsHierarchy = (
  discoveries: SettingsDiscoveryResult
): ResolvedSettingsMap => {
  const resolved: ResolvedSettingsMap = {};
  const allKeys = new Set<string>();

  const addKeysFrom = (source: JsonRecord | null) => {
    if (!source) return;
    Object.keys(source).forEach(key => allKeys.add(key));
  };

  addKeysFrom(discoveries.enterprise.settings);
  addKeysFrom(discoveries.user.settings);
  discoveries.projects.forEach(project => {
    addKeysFrom(project.settings);
    addKeysFrom(project.settingsLocal);
  });

  const projectsBySpecificity = [...discoveries.projects].sort(
    (a, b) => b.path.length - a.path.length
  );

  allKeys.forEach(key => {
    const layers: ResolvedSettingsEntry['allLayers'] = [];

    const enterpriseValue = discoveries.enterprise.settings?.[key];
    if (enterpriseValue !== undefined) {
      layers.push({
        source: 'enterprise',
        value: enterpriseValue,
        path: discoveries.enterprise.settingsPath
      });
    }

    projectsBySpecificity.forEach(project => {
      const localValue = project.settingsLocal?.[key];
      if (localValue !== undefined) {
        layers.push({
          source: 'local',
          value: localValue,
          path: project.settingsLocalPath,
          projectPath: project.path
        });
      }
    });

    projectsBySpecificity.forEach(project => {
      const projectValue = project.settings?.[key];
      if (projectValue !== undefined) {
        layers.push({
          source: 'project',
          value: projectValue,
          path: project.settingsPath,
          projectPath: project.path
        });
      }
    });

    const userValue = discoveries.user.settings?.[key];
    if (userValue !== undefined) {
      layers.push({
        source: 'user',
        value: userValue,
        path: discoveries.user.settingsPath
      });
    }

    resolved[key] = {
      source: layers[0]?.source ?? 'inherited',
      value: layers[0]?.value ?? null,
      allLayers: layers
    };
  });

  return resolved;
};

