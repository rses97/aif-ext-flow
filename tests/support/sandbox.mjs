import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
export const PROJECT_NAMES = ['typescript', 'python', 'empty', 'monorepo'];
export const AGENT_IDS = ['claude', 'opencode', 'codex', 'cursor'];

const cli = path.join(repoRoot, 'node_modules/ai-factory/bin/ai-factory.js');

// The Git settings of the user must not change a test result.
const env = {
  ...process.env,
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
};

export function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

function run(command, args, { cwd, input = '', variables = {} }) {
  const result = spawnSync(command, args, { cwd, input, env: { ...env, ...variables }, encoding: 'utf8', timeout: 120_000 });

  if (result.error) {
    throw result.error;
  }

  return { code: result.status, output: result.stdout + result.stderr };
}

function runOrFail(command, args, options) {
  const result = run(command, args, options);

  if (result.code !== 0) {
    throw new Error(`"${command} ${args.join(' ')}" failed with exit code ${result.code}.\n${result.output}`);
  }

  return result.output;
}

export function aiFactory(project, args, options = {}) {
  return runOrFail(process.execPath, [cli, ...args], { cwd: project, ...options });
}

export function tryAiFactory(project, args, options = {}) {
  return run(process.execPath, [cli, ...args], { cwd: project, ...options });
}

export function tryNode(cwd, args, options = {}) {
  return run(process.execPath, args, { cwd, ...options });
}

export function tryGit(project, args) {
  return run('git', args, { cwd: project });
}

export function git(project, args) {
  return runOrFail('git', args, { cwd: project });
}

export function createTempDir(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'aif-ext-flow-'));

  // Git can still write into the folder in the background, so a delete can fail the first time.
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));

  return dir;
}

// A copy of a test project in an empty repository, without ai-factory.
export function copyProject(t, name) {
  const project = createTempDir(t);

  cpSync(path.join(repoRoot, 'tests/projects', name), project, { recursive: true });
  runOrFail('git', ['init', '--quiet', '--initial-branch', 'main'], { cwd: project });

  return project;
}

export function initProject(t, name) {
  const project = copyProject(t, name);

  aiFactory(project, ['init', '--agents', AGENT_IDS.join(','), '--skills', 'aif-plan,aif-review', '--no-symlinks', '--config']);

  return project;
}

export function repositoryFiles() {
  const files = runOrFail('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: repoRoot });

  return files.split('\0').filter(file => file && existsSync(path.join(repoRoot, file)));
}

// Copies this repository, also the changes without a commit, and gives it an empty local remote.
// "publish" makes a commit and runs the real publish script. ai-factory then clones the remote,
// so the test gets the same files as a user.
export function createRepository(t) {
  const dir = createTempDir(t);
  const remote = createTempDir(t);

  for (const file of repositoryFiles()) {
    cpSync(path.join(repoRoot, file), path.join(dir, file));
  }

  runOrFail('git', ['init', '--quiet', '--bare'], { cwd: remote });
  runOrFail('git', ['init', '--quiet'], { cwd: dir });
  runOrFail('git', ['remote', 'add', 'origin', pathToFileURL(remote).href], { cwd: dir });

  return {
    dir,
    url: `git+${pathToFileURL(remote)}#dist`,
    publish() {
      runOrFail('git', ['add', '--all'], { cwd: dir });
      runOrFail('git', ['commit', '--quiet', '--allow-empty', '--message', 'test'], { cwd: dir });

      return runOrFail(process.execPath, ['build/publish.mjs'], { cwd: dir });
    },
    publishedFiles: () => runOrFail('git', ['ls-tree', '-r', '--name-only', 'dist'], { cwd: remote }).trim().split('\n'),
    publishedCommits: () => runOrFail('git', ['log', '--format=%s', 'dist'], { cwd: remote }).trim().split('\n'),
    destroy: () => rmSync(remote, { recursive: true }),
    status: () => runOrFail('git', ['status', '--porcelain'], { cwd: dir }),
  };
}

export function writeFiles(dir, files) {
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(dir, file);

    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
}

// Returns { path: hash } for each file, without the Git data.
export function snapshot(dir) {
  const files = {};

  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const file = path.relative(dir, path.join(entry.parentPath, entry.name));

    if (!entry.isFile() || file.split(path.sep)[0] === '.git') {
      continue;
    }

    files[file] = createHash('sha256').update(readFileSync(path.join(dir, file))).digest('hex');
  }

  return files;
}
