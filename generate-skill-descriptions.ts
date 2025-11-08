import { groq } from '@ai-sdk/groq';
import { generateText } from 'ai';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import ora from 'ora';

// Use Groq's OSS OpenAI 20B model
// Make sure to set GROQ_API_KEY environment variable
const model = groq('openai/gpt-oss-20b');

interface ContentEntry {
  name: string;
  path: string;
  content: string;
  description?: string;
}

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

const collectSkillEntries = async (baseDir: string): Promise<ContentEntry[]> => {
  try {
    const entries = await fs.readdir(baseDir, { withFileTypes: true });
    const skills: ContentEntry[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const skillPath = path.join(baseDir, entry.name, 'SKILL.md');

      try {
        const content = await fs.readFile(skillPath, 'utf-8');
        const { description, body } = parseSkillFrontmatter(content);
        skills.push({
          name: entry.name,
          path: skillPath,
          content: body,
          description
        });
      } catch (error) {
        console.warn(`Skipping skill ${entry.name}: ${error}`);
      }
    }

    return skills;
  } catch (error) {
    console.warn(`Error reading skills directory: ${error}`);
    return [];
  }
};

const generateSkillDescription = async (skillName: string, content: string): Promise<string> => {
  const prompt = `Given this skill content, create a single short sentence description (under 15 words) that explains what this skill does and when to use it:

Skill Name: ${skillName}

Content:
${content}

Description:`;

  // Start spinner
  const spinner = ora(`Generating description for ${skillName}...`).start();

  try {
    const result = await generateText({
      model,
      prompt,
      maxToolRoundtrips: 0,
    });

    // Stop spinner with success
    spinner.succeed(`Generated description for ${skillName}`);

    // Clean up the response - remove quotes and extra whitespace
    let description = result.text.trim();

    // Remove surrounding quotes if present
    if ((description.startsWith('"') && description.endsWith('"')) ||
        (description.startsWith("'") && description.endsWith("'"))) {
      description = description.slice(1, -1);
    }

    // Ensure it's a single sentence and under 15 words
    description = description.split('.')[0] + '.';
    const words = description.split(' ').filter(w => w.length > 0);
    if (words.length > 15) {
      description = words.slice(0, 15).join(' ') + '.';
    }

    return description;
  } catch (error) {
    // Stop spinner with error
    spinner.fail(`Failed to generate description for ${skillName}`);
    console.error(`Error details:`, error);
    return `A skill for ${skillName}.`;
  }
};

const updateSkillDescription = async (skillPath: string, newDescription: string): Promise<void> => {
  try {
    const content = await fs.readFile(skillPath, 'utf-8');
    const lines = content.split('\n');

    if (lines.length >= 2 && lines[0].trim().startsWith('---')) {
      // Find the end of frontmatter
      let frontmatterEnd = -1;
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === '---') {
          frontmatterEnd = i;
          break;
        }
      }

      if (frontmatterEnd !== -1) {
        // Check if description already exists
        let descriptionFound = false;
        for (let i = 1; i < frontmatterEnd; i++) {
          if (lines[i].trim().startsWith('description:')) {
            // Update existing description
            lines[i] = `description: "${newDescription}"`;
            descriptionFound = true;
            break;
          }
        }

        if (!descriptionFound) {
          // Add description before the closing ---
          lines.splice(frontmatterEnd, 0, `description: "${newDescription}"`);
        }

        await fs.writeFile(skillPath, lines.join('\n'), 'utf-8');
        console.log(`✅ Updated ${skillPath}`);
      }
    } else {
      // No frontmatter, create it
      const newContent = `---
name: ${path.basename(path.dirname(skillPath))}
description: "${newDescription}"
---

${content}`;
      await fs.writeFile(skillPath, newContent, 'utf-8');
      console.log(`✅ Created frontmatter and updated ${skillPath}`);
    }
  } catch (error) {
    console.error(`Error updating ${skillPath}:`, error);
  }
};

const main = async () => {
  const claudeDir = path.join(os.homedir(), '.claude');
  const skillsDir = path.join(claudeDir, 'skills');

  // Spinner for discovering skills
  const discoverSpinner = ora('🔍 Discovering skills...').start();
  const skills = await collectSkillEntries(skillsDir);

  // Ensure spinner shows for at least 500ms for better UX
  await new Promise(resolve => setTimeout(resolve, 500));
  discoverSpinner.succeed(`Found ${skills.length} skills`);

  if (skills.length === 0) {
    console.log('❌ No skills found in ~/.claude/skills/');
    return;
  }

  console.log('🚀 Processing descriptions...');

  let skipped = 0;
  let generated = 0;

  for (const skill of skills) {
    console.log(`\n🎯 Processing: ${skill.name}`);

    if (skill.description) {
      console.log(`   ✅ Already has description: "${skill.description}"`);
      skipped++;
      continue;
    }

    generated++;
    const newDescription = await generateSkillDescription(skill.name, skill.content);
    console.log(`   📝 New description: "${newDescription}"`);

    await updateSkillDescription(skill.path, newDescription);

    // Small delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log('\n🎉 Processing complete!');
  console.log(`   📊 Summary: ${generated} generated, ${skipped} skipped`);
};

main().catch(console.error);
