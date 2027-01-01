// A small project with a local "origin", to run the scripts of the extension without ai-factory.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, renameSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { Document } from '../../third-party/yaml.mjs';
import { git, createTempDir, repoRoot, tryNode, writeFiles } from './sandbox.mjs';

const EXTENSION_FOLDER = '.ai-factory/extensions/aif-ext-flow';

export function createProject(t, settings = {}, { origin = true, ...groups } = {}) {
  const project = createTempDir(t);

  git(project, ['init', '--quiet', '--initial-branch', 'main']);
  writeFiles(project, {
    '.ai-factory/flow.yaml': String(new Document({ git: { tools: 'none', ...settings }, ...groups })),
    '.gitignore': '.ai-factory/extensions/\n.ai-factory/flow-state.json*\n.ai-factory/plans/\nnode_modules/\n',
    'file.txt': 'one\n',
  });
  // The Git hook starts the scripts from this place.
  mkdirSync(path.join(project, '.ai-factory/extensions'));
  symlinkSync(repoRoot, path.join(project, EXTENSION_FOLDER));
  commit(project, 'feat: start');

  if (settings.flow !== 'simple') {
    git(project, ['branch', 'integration']);
  }

  if (origin) {
    const remote = createTempDir(t);

    git(remote, ['init', '--quiet', '--bare', '--initial-branch', 'main']);
    // Git starts this work in the background after a push, and then a clone at the same time can fail.
    git(remote, ['config', 'receive.autogc', 'false']);
    git(remote, ['config', 'maintenance.auto', 'false']);
    git(project, ['remote', 'add', 'origin', remote]);
    git(project, ['push', '--quiet', '--all', 'origin']);
    git(project, ['fetch', '--quiet', 'origin']);
  }

  return project;
}

// Another developer, with a separate copy of the repository.
export function cloneProject(t, project) {
  const other = createTempDir(t);

  git(other, ['clone', '--quiet', git(project, ['remote', 'get-url', 'origin']).trim(), '.']);

  return other;
}

export function commit(project, message, files = {}) {
  writeFiles(project, files);
  git(project, ['add', '--all']);
  git(project, ['commit', '--quiet', '--allow-empty', '--message', message]);

  return git(project, ['rev-parse', 'HEAD']).trim();
}

// The same files as "ai-factory flow init" writes for "git.tools: packages".
export function addPackageFiles(project) {
  cpSync(path.join(repoRoot, 'templates/tools'), path.join(project, '.ai-factory/tools'), { recursive: true });
  renameSync(path.join(project, '.ai-factory/tools/gitignore'), path.join(project, '.ai-factory/tools/.gitignore'));
  const block = readFileSync(path.join(repoRoot, 'templates/lefthook-block.yml'), 'utf8');

  writeFiles(project, { 'lefthook.yml': `# aif-ext-flow:start\n${block}# aif-ext-flow:end\n` });
}

export const tryScript = (project, name, ...args) => tryScriptWithInput(project, '', name, ...args);

export const tryScriptWithInput = (project, input, name, ...args) => (
  tryNode(project, [path.join(EXTENSION_FOLDER, 'scripts', `${name}.mjs`), ...args], { input })
);

// Returns a promise of the exit code.
export const startScript = (project, name, ...args) => new Promise((resolve, reject) => {
  spawn(process.execPath, [path.join(EXTENSION_FOLDER, 'scripts', `${name}.mjs`), ...args], { cwd: project, stdio: 'ignore' })
    .on('error', reject).on('close', resolve);
});

export function runScript(project, name, ...args) {
  const { code, output } = tryScript(project, name, ...args);

  assert.equal(code, 0, output);

  return output;
}

export const currentBranch = project => git(project, ['branch', '--show-current']).trim();
export const hashOf = (project, name) => git(project, ['rev-parse', name]).trim();

// All branches with their commits, the current branch, and the files that are not in a commit.
export const readState = project => [
  git(project, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads']), currentBranch(project),
  git(project, ['status', '--porcelain']),
].join('\n');

// The script must fail with this message, and it must not change a branch or a file.
export function assertRefused(project, args, message) {
  const before = readState(project);
  const { code, output } = tryScript(project, 'branch', ...args);

  assert.equal(code, 1, output);
  assert.match(output, message);
  assert.doesNotMatch(output, /\n\s+at /);
  assert.equal(readState(project), before);
}
