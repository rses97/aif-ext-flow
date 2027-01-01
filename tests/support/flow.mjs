import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { parseConfig } from '../../src/config.mjs';
import { aiFactory, initProject, createRepository, readJson, repoRoot, writeFiles } from './sandbox.mjs';

export const UPSTREAM_SKILLS = readdirSync(path.join(repoRoot, 'node_modules/ai-factory/skills'));

export const CONTEXT_FILE = '.ai-factory/skill-context/global-skill-context.md';

export function installExtension(t, name) {
  const repository = createRepository(t);

  repository.publish();
  const project = initProject(t, name);

  aiFactory(project, ['extension', 'add', repository.url]);

  return { repository, project };
}

export const readProject = (project, file) => readFileSync(path.join(project, file), 'utf8');
export const hasFile = (project, file) => existsSync(path.join(project, file));
export const readFlow = project => parseConfig(readProject(project, '.ai-factory/flow.yaml')).config;
export const readParts = project => readJson(path.join(project, '.ai-factory/flow-files.json')).parts;

// Each answer is one line.
export const toAnswers = (...answers) => ({ input: `${answers.join('\n')}\n` });

// The next version changes each kind of part, adds one file, and drops another one.
export function publishNextVersion({ dir, publish }) {
  const manifest = readJson(path.join(dir, 'extension.json'));

  writeFiles(dir, {
    'extension.json': { ...manifest, version: '99.0.0' },
    'templates/agents-block.md': 'New block.\n',
    'templates/ai-factory/skill-context/global-skill-context.md': 'New global rules.\n',
    'templates/ai-factory/skill-context/new.md': 'New file.\n',
    'skills/aif-flow/SKILL.md': '---\nname: aif-flow\ndescription: Next.\n---\n\nNext skill.\n',
  });
  rmSync(path.join(dir, 'old'), { recursive: true });
  publish();
}

export function installOldVersion(t, name) {
  const setup = installExtension(t, name);
  const { repository, project } = setup;

  writeFiles(repository.dir, { 'old/file.md': 'Old.\n', 'templates/ai-factory/old-rules.md': 'Old rules.\n' });
  repository.publish();
  aiFactory(project, ['extension', 'update', 'aif-workflow', '--force']);
  aiFactory(project, ['flow', 'init', '--defaults']);
  rmSync(path.join(repository.dir, 'templates/ai-factory/old-rules.md'));

  return setup;
}
