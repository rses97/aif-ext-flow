// The same tests for both values of "git.tools". Each value has its own test file, so they run at the same time.
import assert from 'node:assert/strict';
import { cpSync, rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { git, createTempDir, tryGit, writeFiles } from './sandbox.mjs';
import { addPackageFiles, commit, hashOf, createProject, runScript, startScript, tryScript } from './repository.mjs';

const CORRECT_MESSAGES = [
  'feat: add a list', 'feat(ui): API Export', 'feat!: drop the old format', 'fix(a/b)!: x', 'chore: x...', 'feat: x!',
  `feat: x\n\nA body with a long address https://example.com/${'a'.repeat(120)}`, 'feat: x\n\nBREAKING CHANGE: y',
  "Merge branch 'integration' into epic/orders", "Merge remote-tracking branch 'origin/main'", 'Merge pull request #1 from a/b',
  'Revert "feat: x"', 'revert: feat: x', 'fixup! feat: x', 'squash! feat: x', '1.2.0', 'v1.2.0', `feat: ${'a'.repeat(94)}`,
];
const INCORRECT_MESSAGES = [
  'add a list', 'Feat: x', 'feature: x', 'feat:x', 'feat : x', 'feat: ', 'feat: x.', ' feat: x', 'feat(a)b: x', 'feat-x: a', 'WIP',
  'Merge the lists', 'feat: x\nbody', `feat: ${'a'.repeat(95)}`, '',
];

function installTools(t, tools) {
  const project = createProject(t, { flow: 'simple', tools }, { origin: false });

  if (tools === 'packages') {
    addPackageFiles(project);
  }

  commit(project, 'build: add the tools');
  const early = tryScript(project, 'tools', 'status');

  assert.equal(early.code, 1);
  assert.match(early.output, /No Git hook examines the commit messages on this computer/);

  if (tools === 'packages') {
    assert.match(early.output, /These packages are not installed: @commitlint\/cli \d/);
    assert.match(runScript(project, 'branch', 'start', 'feature/early'), /Tell the user: These packages are not installed/);
    assert.match(tryScript(project, 'commits', '--message', 'feat: x').output, /nothing examined the message/);
    git(project, ['switch', '--quiet', 'main']);
  }

  assert.match(runScript(project, 'tools', 'install'), /Installed the Git hook "commit-msg"[\s\S]*The Git tools are ready/);
  assert.match(runScript(project, 'tools', 'status'), /The Git tools are ready/);
  assert.equal(git(project, ['status', '--porcelain']), '');

  return project;
}

async function testScript(project) {
  const open = [...CORRECT_MESSAGES.map(message => [message, 0]), ...INCORRECT_MESSAGES.map(message => [message, 1])];

  // commitlint starts slowly, so four messages go at the same time.
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (open.length > 0) {
      const [message, code] = open.shift();

      assert.equal(await startScript(project, 'commits', '--message', message), code, message);
    }
  }));
}

function testHook(project) {
  const before = hashOf(project, 'HEAD');
  const refused = tryGit(project, ['commit', '--allow-empty', '--message', 'add a list']);

  assert.equal(refused.code, 1, refused.output);
  assert.equal(hashOf(project, 'HEAD'), before);
  git(project, ['commit', '--allow-empty', '--message', 'feat: add a list']);

  // An editor file has comments, and the difference below a cut line.
  const line = `# ${'-'.repeat(24)} >8 ${'-'.repeat(24)}`;

  writeFiles(project, { '.git/message': `feat: x\n# A comment\n\nBody\n${line}\n# Do not change the line above.\ndiff --git a b\n` });
  runScript(project, 'commits', '--file', '.git/message');
}

function testSecondTree(t, project, tools) {
  const folder = path.join(createTempDir(t), 'work tree');

  git(project, ['worktree', 'add', '--quiet', folder, '-b', 'fix/second']);
  // In a real project, Git contains the extension.
  cpSync(path.join(project, '.ai-factory/extensions'), path.join(folder, '.ai-factory/extensions'), { recursive: true });

  if (tools === 'packages') {
    // Each working tree needs its own packages.
    const early = tryGit(folder, ['commit', '--allow-empty', '--message', 'feat: x']);

    assert.equal(early.code, 1);
    assert.match(early.output, /The Git tools are not installed/);
    runScript(folder, 'tools', 'install');
  }

  assert.equal(tryGit(folder, ['commit', '--allow-empty', '--message', 'bad']).code, 1);
  git(folder, ['commit', '--allow-empty', '--message', 'feat: x']);
}

function testRange(project) {
  const start = hashOf(project, 'HEAD');

  assert.match(runScript(project, 'commits', '--from', start), /Number of commits: 0/);
  git(project, ['commit', '--allow-empty', '--message', 'fix: good']);
  git(project, ['commit', '--allow-empty', '--no-verify', '--message', 'Something bad']);
  git(project, ['commit', '--allow-empty', '--message', 'fix: last']);
  const result = tryScript(project, 'commits', '--from', start);

  assert.equal(result.code, 1);
  assert.match(result.output, /Something bad/);
  assert.doesNotMatch(result.output, /fix: last/);
  assert.match(runScript(project, 'commits', '--from', 'HEAD~1'), /Number of commits: 1/);
  assert.match(tryScript(project, 'commits', '--from', 'missing').output, /"missing" does not exist. In CI, get the full history/);
}

function testOldCommit(project, tools) {
  rmSync(path.join(project, '.ai-factory/extensions'), { recursive: true });

  if (tools === 'packages') {
    rmSync(path.join(project, 'lefthook.yml'));
  }

  git(project, ['commit', '--allow-empty', '--message', 'old message']);
}

/** Adds the tests for one value of "git.tools". */
export function testTools(tools) {
  test(`${tools}: the script, the hook and a range accept and refuse the same messages`, async t => {
    const project = installTools(t, tools);

    await t.test('the script', () => testScript(project));
    await t.test('the hook', () => testHook(project));
    await t.test('the hook in a second working tree, with a space in its path', () => testSecondTree(t, project, tools));
    await t.test('a range', () => testRange(project));
    await t.test('an old commit without the extension', () => testOldCommit(project, tools));
  });
}
