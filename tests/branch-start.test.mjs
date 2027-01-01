import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findNameProblem } from '../src/branch-names.mjs';
import { git, tryNode, writeFiles, repoRoot } from './support/sandbox.mjs';
import {
  assertRefused, cloneProject, commit, currentBranch, hashOf, createProject, runScript, tryScript, tryScriptWithInput,
} from './support/repository.mjs';

const conventional = { branch_names: 'conventional', ticket_case: 'lower' };

test('the name rules agree with Conventional Branch 1.1.0', () => {
  const correct = [
    'feature/export-orders', 'feat/x', 'bugfix/header-bug', 'fix/issue-123-new-login', 'chore/upgrade-node-v20.11', 'release/v1.2.0',
    'hotfix/security-patch', 'claude/x', 'epic/orders', 'rc/v1.2.0',
  ];
  const incorrect = [
    'Feature/add-login', 'feature/new--login', 'feature/-new-login', 'feature/new-login-', 'release/v1.-2.0', 'release/v1.2.0.',
    'fix/header bug', 'fix/header_bug', 'unknown/some-task', 'feature', 'feature/', 'feature/a/b', 'feature/ABC-12-x', 'main',
  ];

  for (const name of correct) {
    assert.equal(findNameProblem(name, conventional), null, name);
  }

  for (const name of incorrect) {
    assert.equal(typeof findNameProblem(name, conventional), 'string', name);
  }

  const keep = { ...conventional, ticket_case: 'keep' };

  assert.equal(findNameProblem('feature/ABC-12-export', keep), null);
  assert.equal(typeof findNameProblem('feature/ABC-12-Export', keep), 'string');
});

for (const [flow, base] of [['staged', 'integration'], ['simple', 'main']]) {
  test(`${flow}: start creates the branch from the newest base`, t => {
    const project = createProject(t, { flow });
    const other = cloneProject(t, project);

    git(other, ['switch', '--quiet', base]);
    const newest = commit(other, 'feat: work of another person', { 'other.txt': 'x\n' });

    git(other, ['push', '--quiet', 'origin', base]);

    assert.match(runScript(project, 'branch', 'start', 'feature/ABC-12-export'), new RegExp(`Created the branch "feature/abc-12-export" from origin/${base}`));
    assert.equal(currentBranch(project), 'feature/abc-12-export');
    assert.equal(hashOf(project, 'HEAD'), newest);
    // A push without a name must not go to the base.
    assert.equal(git(project, ['for-each-ref', '--format=%(upstream)', 'refs/heads/feature/abc-12-export']).trim(), '');
  });

  test(`${flow}: start refuses each incorrect state`, t => {
    const project = createProject(t, { flow });
    const refuse = (name, message) => assertRefused(project, ['start', name], message);

    refuse('feature/New_Page', /must contain only lowercase letters/);
    refuse('new-page', /must start with a type/);
    refuse('hotfix/crash', /A person starts a release or a hotfix/);

    writeFiles(project, { 'new.txt': 'x\n' });
    refuse('feature/a', /working tree is not clean[\s\S]*\?\? new\.txt/);
    git(project, ['add', 'new.txt']);
    refuse('feature/a', /working tree is not clean[\s\S]*A {2}new\.txt/);
    git(project, ['rm', '--quiet', '--force', 'new.txt']);

    git(project, ['branch', 'feature/here']);
    refuse('feature/here', /"feature\/here" already exists on this computer/);
    git(project, ['push', '--quiet', 'origin', `${base}:refs/heads/feature/there`]);
    git(project, ['update-ref', '-d', 'refs/remotes/origin/feature/there']);
    refuse('feature/there', /"feature\/there" already exists in "origin"/);

    const start = hashOf(project, base);

    git(project, ['switch', '--quiet', base]);
    commit(project, 'feat: a mistake');
    refuse('feature/a', new RegExp(`The local branch "${base}" has 1 commit that "origin" does not have`));
    git(project, ['push', '--quiet', 'origin', base]);
    git(project, ['reset', '--quiet', '--hard', start]);
    commit(project, 'feat: a different commit');
    refuse('feature/a', /have different commits/);
  });

  test(`${flow}: start refuses a base that is possibly old`, t => {
    const project = createProject(t, { flow });

    git(project, ['remote', 'set-url', 'origin', '/does/not/exist']);
    assertRefused(project, ['start', 'feature/a'], /Git cannot read "origin", so the base is possibly old/);
    assert.match(runScript(project, 'branch', 'start', 'feature/a', '--offline'), /Created the branch/);
  });

  test(`${flow}: start works without a remote, and needs the base`, t => {
    const project = createProject(t, { flow }, { origin: false });

    runScript(project, 'branch', 'start', 'chore/a');
    git(project, ['branch', '--quiet', '-D', base]);
    assertRefused(project, ['start', 'chore/b'], new RegExp(`The branch "${base}" does not exist`));
  });
}

test('own: start uses the base and the pattern of the project', t => {
  const project = createProject(t, { flow: 'own', rules: 'file.txt', branch_names: '^task/[A-Z]+-\\d+$' });

  assertRefused(project, ['start', 'task/ABC-1'], /give the base with "--base <branch>"/);
  assertRefused(project, ['start', 'feature/a', '--base', 'main'], /does not match "git\.branch_names"/);
  assertRefused(project, ['start', 'task/ABC-1', '--base', 'missing'], /"missing" does not exist/);
  runScript(project, 'branch', 'start', 'task/ABC-1', '--base', 'main');
  assert.equal(currentBranch(project), 'task/ABC-1');
});

test('check examines the current branch or a given name', t => {
  const project = createProject(t, { flow: 'staged' });

  assert.match(runScript(project, 'branch', 'check'), /"main" is a shared branch/);
  assert.match(runScript(project, 'branch', 'check', 'staging'), /shared branch/);
  assertRefused(project, ['check', 'my-work'], /must start with a type/);
  git(project, ['switch', '--quiet', '--create', 'fix/Big']);
  assertRefused(project, ['check'], /"fix\/Big" must contain only/);
  git(project, ['switch', '--quiet', '--detach']);
  assertRefused(project, ['check'], /No branch is selected/);
});

test('the script refuses arguments that it does not know', t => {
  const project = createProject(t, { flow: 'staged' });
  const incorrect = [
    [], ['begin'], ['constructor'], ['start'], ['start', 'feature/a', 'b'], ['start', 'feature/a', '--into', 'epic/x'],
    ['start', 'feature/a', '--force'], ['squash', 'feature/a', '--into', 'epic/a'],
  ];

  for (const args of incorrect) {
    assertRefused(project, args, /Usage: node branch\.mjs/);
  }

  assert.match(runScript(project, 'branch', '--help'), /Usage:/);
  assert.equal(tryScript(project, 'branch', 'start', 'feature/a', '--base', 'main').code, 1);
  assert.match(tryNode('/', [`${repoRoot}scripts/branch.mjs`, 'check']).output, /flow\.yaml does not exist in this folder or above it/);
});

test('a push accepts only the selected work branch, and only with a permission', t => {
  const closed = createProject(t, { flow: 'simple' });

  runScript(closed, 'branch', 'start', 'feature/a');
  assertRefused(closed, ['push'], /does not permit a push/);
  const project = createProject(t, { flow: 'simple', push: true });
  const listRemote = () => git(project, ['ls-remote', '--heads', 'origin']);
  const before = listRemote();

  // A tag with the same name must not hide the shared branch.
  git(project, ['tag', 'main']);
  assertRefused(project, ['push'], /"main" is not a work branch/);
  git(project, ['tag', '--delete', 'main']);
  assertRefused(project, ['push', 'main'], /arguments are incorrect/);
  git(project, ['switch', '--quiet', '--create', 'hotfix/a']);
  assertRefused(project, ['push'], /"hotfix\/a" is not a work branch/);
  assert.equal(listRemote(), before);
  git(project, ['switch', '--quiet', 'main']);
  runScript(project, 'branch', 'start', 'feature/a');
  assert.match(runScript(project, 'branch', 'push'), /Pushed the branch "feature\/a"/);
  assert.match(listRemote(), /refs\/heads\/feature\/a$/m);
});

test('"select" accepts only a work branch on this computer', t => {
  const project = createProject(t, { flow: 'simple' });

  runScript(project, 'branch', 'start', 'feature/a');
  runScript(project, 'branch', 'start', 'feature/b');
  assertRefused(project, ['select', 'main'], /"main" is not a work branch/);
  assertRefused(project, ['select', 'Main'], /"Main" is not a work branch/);
  assertRefused(project, ['select', 'hotfix/a'], /"hotfix\/a" is not a work branch/);
  assertRefused(project, ['select', 'feature/c'], /does not exist/);
  assertRefused(project, ['select', '--', '--detach'], /must be a correct Git branch name/);
  writeFiles(project, { 'file.txt': 'two\n' });
  assertRefused(project, ['select', 'feature/a'], /not clean/);
  git(project, ['restore', 'file.txt']);
  assert.match(runScript(project, 'branch', 'select', 'feature/a'), /Selected the branch "feature\/a"/);
});

test('a new branch takes the research that is not in a commit, and no other file', t => {
  const project = createProject(t, { flow: 'simple' });

  writeFiles(project, { '.ai-factory/research/export/RESEARCH.md': 'Topic: export\n', '.ai-factory/notes.md': 'x\n' });
  const refused = tryScript(project, 'branch', 'start', 'feature/export');

  assert.equal(refused.code, 1);
  assert.match(refused.output, /notes\.md/);
  assert.doesNotMatch(refused.output, /research/);

  git(project, ['clean', '--quiet', '--force', '.ai-factory/notes.md']);
  runScript(project, 'branch', 'start', 'feature/export');
  assert.equal(currentBranch(project), 'feature/export');
  assert.match(git(project, ['status', '--porcelain', '--untracked-files=all']), /^\?\? \.ai-factory\/research\/export\/RESEARCH\.md$/m);

  // The record of the work starts in the same state, and the step "plan" makes the commit.
  assert.match(tryScriptWithInput(project, 'Export.', 'flow', 'start').output, /Next step: plan/);

  // The user can move the folder.
  writeFiles(project, { '.ai-factory/config.yaml': 'paths:\n  research: docs/RESEARCH.md\n' });
  git(project, ['add', '--all']);
  git(project, ['commit', '--quiet', '--no-verify', '--message', 'docs: save the research']);
  writeFiles(project, { 'docs/research/import/RESEARCH.md': 'Topic: import\n' });
  runScript(project, 'branch', 'start', 'feature/import');
  assert.equal(currentBranch(project), 'feature/import');
});
