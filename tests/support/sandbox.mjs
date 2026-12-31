import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
export const projectNames = ['typescript', 'python', 'empty', 'monorepo'];
export const agentIds = ['claude', 'opencode', 'codex', 'cursor'];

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

function run(command, args, { cwd, input = '' }) {
  const result = spawnSync(command, args, { cwd, input, env, encoding: 'utf8', timeout: 120_000 });
  if (result.error) throw result.error;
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

export function tryAiFactory(project, args) {
  return run(process.execPath, [cli, ...args], { cwd: project });
}

export function makeTempDir(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'aif-workflow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export function initProject(t, name) {
  const project = makeTempDir(t);
  cpSync(path.join(repoRoot, 'tests/projects', name), project, { recursive: true });
  runOrFail('git', ['init', '--quiet'], { cwd: project });
  aiFactory(project, ['init', '--agents', agentIds.join(','), '--skills', 'aif-plan,aif-review', '--no-symlinks', '--config']);
  return project;
}

function commitAll(dir) {
  runOrFail('git', ['add', '--all'], { cwd: dir });
  runOrFail('git', ['commit', '--quiet', '--message', 'test'], { cwd: dir });
}

// Makes a Git repository from the files that Git does not ignore. ai-factory clones it,
// so the test gets the same files as a user who installs from the remote repository.
export function publishRepository(t) {
  const dir = makeTempDir(t);
  const files = runOrFail('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: repoRoot });
  for (const file of files.split('\0').filter(Boolean)) {
    const source = path.join(repoRoot, file);
    if (existsSync(source)) cpSync(source, path.join(dir, file));
  }
  runOrFail('git', ['init', '--quiet'], { cwd: dir });
  commitAll(dir);
  return { dir, url: `git+${pathToFileURL(dir)}`, commitAll: () => commitAll(dir) };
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
    if (!entry.isFile() || file.split(path.sep)[0] === '.git') continue;
    files[file] = createHash('sha256').update(readFileSync(path.join(dir, file))).digest('hex');
  }
  return files;
}
