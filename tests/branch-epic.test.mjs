import assert from 'node:assert/strict';
import { chmodSync, existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { git, writeFiles } from './support/sandbox.mjs';
import { assertRefused, cloneProject, commit, currentBranch, hashOf, makeProject, runScript } from './support/repository.mjs';

const epic = 'epic/orders';

function makeEpic(t, settings = {}) {
  const project = makeProject(t, { flow: 'staged', tools: 'builtin', hook_manager: 'project', ...settings });

  runScript(project, 'branch', 'start', epic);

  return project;
}

// Accepted work of another person arrives in "origin/integration".
function addAcceptedWork(t, project, files) {
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'integration']);
  commit(other, 'feat: accepted work', files);
  git(other, ['push', '--quiet', 'origin', 'integration']);
}

const squash = (name, message = 'feat: add the list', into = epic) => ['squash', name, '--into', into, '--message', message];

test('a feature goes from the epic and back as one commit', t => {
  const project = makeEpic(t);
  const start = hashOf(project, epic);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', epic);
  commit(project, 'feat: one', { 'list.txt': '1\n' });
  commit(project, 'fix: two', { 'list.txt': '2\n' });
  assert.match(runScript(project, 'branch', ...squash('feature/list')), /as one commit/);
  assert.equal(currentBranch(project), epic);
  assert.equal(git(project, ['log', '--format=%s', `${start}..${epic}`]), 'feat: add the list\n');
  assert.equal(git(project, ['diff', epic, 'feature/list']), '');

  // The branch is used up, and the next feature starts from the epic with the first one.
  git(project, ['switch', '--quiet', 'feature/list']);
  commit(project, 'fix: late', { 'list.txt': '3\n' });
  assertRefused(project, squash('feature/list', 'fix: late'), /start a new branch for a correction/);
  assertRefused(project, ['start', 'feature/list', '--epic', epic], /already exists/);
  runScript(project, 'branch', 'start', 'feature/filter', '--epic', epic);
  assert.equal(hashOf(project, 'HEAD'), hashOf(project, epic));
});

test('a feature does not start from an old epic, and refresh corrects this', t => {
  const project = makeEpic(t);

  addAcceptedWork(t, project, { 'other.txt': 'x\n' });
  const args = ['start', 'feature/list', '--epic', epic];

  assertRefused(project, args, /The epic "epic\/orders" is old/);

  git(project, ['switch', '--quiet', 'main']);
  assert.match(runScript(project, 'branch', 'refresh', epic), /Merged origin\/integration/);
  assert.equal(currentBranch(project), 'main');
  assert.match(runScript(project, 'branch', 'refresh', epic), /already contains the newest "integration"/);
  runScript(project, 'branch', ...args);
  assert.ok(existsSync(path.join(project, 'other.txt')));
  assert.match(runScript(project, 'commits', '--from', 'main'), /The messages are correct/);
});

test('refresh stops at a conflict and changes nothing', t => {
  const project = makeEpic(t);

  commit(project, 'feat: epic text', { 'file.txt': 'epic\n' });
  addAcceptedWork(t, project, { 'file.txt': 'accepted\n' });
  git(project, ['switch', '--quiet', 'main']);
  assertRefused(project, ['refresh', epic], /change the same lines[\s\S]*file\.txt/);
  writeFiles(project, { 'new.txt': 'x' });
  assertRefused(project, ['refresh', epic], /not clean/);
});

test('the epic can be newer in "origin" or on this computer, but not both', t => {
  const project = makeEpic(t);

  git(project, ['push', '--quiet', 'origin', epic]);
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', epic]);
  const newest = commit(other, 'feat: from another person', { 'a.txt': 'x\n' });

  git(other, ['push', '--quiet', 'origin', epic]);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', epic);
  assert.equal(hashOf(project, 'HEAD'), newest);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  // The local epic is old here, and the squash moves it forward first.
  runScript(project, 'branch', ...squash('feature/list'));
  assert.equal(hashOf(project, `${epic}~1`), newest);
  runScript(project, 'branch', 'start', 'feature/filter', '--epic', epic);

  commit(other, 'feat: one more');
  git(other, ['push', '--quiet', 'origin', epic]);
  assertRefused(project, ['start', 'feature/more', '--epic', epic], /have different commits/);
});

test('squash refuses each incorrect state', t => {
  const project = makeEpic(t);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', epic);
  assertRefused(project, squash('feature/list'), /has no changes/);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  assertRefused(project, squash('feature/list', 'the list'), /The message is incorrect:\n- The first line must have the form/);
  assertRefused(project, squash('feature/none'), /"feature\/none" does not exist/);
  assertRefused(project, squash('feature/list', 'feat: x', 'integration'), /is not the name of an epic branch/);
  assertRefused(project, squash('feature/list', 'feat: x', 'epic/none'), /"epic\/none" does not exist/);
  assertRefused(project, squash(epic), /is not the branch of a feature/);
  writeFiles(project, { 'new.txt': 'x' });
  assertRefused(project, squash('feature/list'), /not clean/);
  git(project, ['clean', '--quiet', '--force']);

  git(project, ['push', '--quiet', 'origin', 'feature/list']);
  git(project, ['reset', '--quiet', '--hard', 'HEAD~1']);
  assertRefused(project, squash('feature/list'), /on this computer is not the newest one/);
});

test('a hook that stops the squash leaves the branches as they were', t => {
  const project = makeEpic(t);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', epic);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  writeFiles(project, { '.git/hooks/pre-commit': '#!/bin/sh\necho "No commit today"\nexit 1\n' });
  chmodSync(path.join(project, '.git/hooks/pre-commit'), 0o755);
  assertRefused(project, squash('feature/list'), /No commit today/);
});

test('an epic is not possible in the other flows', t => {
  const simple = makeProject(t, { flow: 'simple' });

  assertRefused(simple, ['start', epic], /an epic is only a plan/);
  assertRefused(simple, ['start', 'feature/a', '--epic', epic], /an epic is only a plan/);
  assertRefused(simple, ['refresh', epic], /an epic is only a plan/);
  assertRefused(simple, squash('feature/a'), /an epic is only a plan/);
  const own = makeProject(t, { flow: 'own', rules: 'file.txt' });

  assertRefused(own, ['refresh', epic], /work only in the flow "staged"/);
});
