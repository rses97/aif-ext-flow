import assert from 'node:assert/strict';
import { chmodSync, existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { git, writeFiles } from './support/sandbox.mjs';
import { assertRefused, cloneProject, commit, currentBranch, hashOf, createProject, runScript } from './support/repository.mjs';

const EPIC = 'epic/orders';

function createEpic(t, settings = {}) {
  const project = createProject(t, { flow: 'staged', tools: 'builtin', hook_manager: 'project', ...settings });

  runScript(project, 'branch', 'start', EPIC);

  return project;
}

// Accepted work of another person arrives in "origin/integration".
function addAcceptedWork(t, project, files) {
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'integration']);
  commit(other, 'feat: accepted work', files);
  git(other, ['push', '--quiet', 'origin', 'integration']);
}

const squash = (name, message = 'feat: add the list', into = EPIC) => ['squash', name, '--into', into, '--message', message];

test('a feature goes from the epic and back as one commit', t => {
  const project = createEpic(t);
  const start = hashOf(project, EPIC);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', EPIC);
  commit(project, 'feat: one', { 'list.txt': '1\n' });
  commit(project, 'fix: two', { 'list.txt': '2\n' });
  assert.match(runScript(project, 'branch', ...squash('feature/list')), /as one commit/);
  assert.equal(currentBranch(project), EPIC);
  assert.equal(git(project, ['log', '--format=%s', `${start}..${EPIC}`]), 'feat: add the list\n');
  assert.equal(git(project, ['diff', EPIC, 'feature/list']), '');

  // The branch is used up, and the next feature starts from the epic with the first one.
  git(project, ['switch', '--quiet', 'feature/list']);
  commit(project, 'fix: late', { 'list.txt': '3\n' });
  assertRefused(project, squash('feature/list', 'fix: late'), /start a new branch for a correction/);
  assertRefused(project, ['start', 'feature/list', '--epic', EPIC], /already exists/);
  runScript(project, 'branch', 'start', 'feature/filter', '--epic', EPIC);
  assert.equal(hashOf(project, 'HEAD'), hashOf(project, EPIC));
});

test('a feature does not start from an old epic, and refresh corrects this', t => {
  const project = createEpic(t);

  addAcceptedWork(t, project, { 'other.txt': 'x\n' });
  const args = ['start', 'feature/list', '--epic', EPIC];

  assertRefused(project, args, /The epic "epic\/orders" is old/);

  git(project, ['switch', '--quiet', 'main']);
  assert.match(runScript(project, 'branch', 'refresh', EPIC), /Merged origin\/integration/);
  assert.equal(currentBranch(project), 'main');
  assert.match(runScript(project, 'branch', 'refresh', EPIC), /already contains the newest "integration"/);
  runScript(project, 'branch', ...args);
  assert.ok(existsSync(path.join(project, 'other.txt')));
  assert.match(runScript(project, 'commits', '--from', 'main'), /The messages are correct/);
});

test('refresh stops at a conflict and changes nothing', t => {
  const project = createEpic(t);

  commit(project, 'feat: epic text', { 'file.txt': 'epic\n' });
  addAcceptedWork(t, project, { 'file.txt': 'accepted\n' });
  git(project, ['switch', '--quiet', 'main']);
  assertRefused(project, ['refresh', EPIC], /change the same lines[\s\S]*file\.txt/);
  writeFiles(project, { 'new.txt': 'x' });
  assertRefused(project, ['refresh', EPIC], /not clean/);
});

test('the epic can be newer in "origin" or on this computer, but not both', t => {
  const project = createEpic(t);

  git(project, ['push', '--quiet', 'origin', EPIC]);
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', EPIC]);
  const newest = commit(other, 'feat: from another person', { 'a.txt': 'x\n' });

  git(other, ['push', '--quiet', 'origin', EPIC]);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', EPIC);
  assert.equal(hashOf(project, 'HEAD'), newest);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  // The local epic is old here, and the squash moves it forward first.
  runScript(project, 'branch', ...squash('feature/list'));
  assert.equal(hashOf(project, `${EPIC}~1`), newest);
  runScript(project, 'branch', 'start', 'feature/filter', '--epic', EPIC);

  commit(other, 'feat: one more');
  git(other, ['push', '--quiet', 'origin', EPIC]);
  assertRefused(project, ['start', 'feature/more', '--epic', EPIC], /have different commits/);
});

test('squash refuses each incorrect state', t => {
  const project = createEpic(t);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', EPIC);
  assertRefused(project, squash('feature/list'), /has no changes/);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  assertRefused(project, squash('feature/list', 'the list'), /The message is incorrect:\n- The first line must have the form/);
  assertRefused(project, squash('feature/none'), /"feature\/none" does not exist/);
  assertRefused(project, squash('feature/list', 'feat: x', 'integration'), /is not the name of an epic branch/);
  assertRefused(project, squash('feature/list', 'feat: x', 'epic/none'), /"epic\/none" does not exist/);
  assertRefused(project, squash(EPIC), /is not the branch of a feature/);
  writeFiles(project, { 'new.txt': 'x' });
  assertRefused(project, squash('feature/list'), /not clean/);
  git(project, ['clean', '--quiet', '--force']);

  git(project, ['push', '--quiet', 'origin', 'feature/list']);
  git(project, ['reset', '--quiet', '--hard', 'HEAD~1']);
  assertRefused(project, squash('feature/list'), /on this computer is not the newest one/);
});

test('a hook that stops the squash leaves the branches as they were', t => {
  const project = createEpic(t);

  runScript(project, 'branch', 'start', 'feature/list', '--epic', EPIC);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  writeFiles(project, { '.git/hooks/pre-commit': '#!/bin/sh\necho "No commit today"\nexit 1\n' });
  chmodSync(path.join(project, '.git/hooks/pre-commit'), 0o755);
  assertRefused(project, squash('feature/list'), /No commit today/);
});

test('simple: an epic branch starts from the main branch, and an autonomous run uses it', t => {
  const project = createProject(t, { flow: 'simple' });

  assert.match(runScript(project, 'branch', 'start', EPIC), /from main/);
  runScript(project, 'branch', 'start', 'feature/list', '--epic', EPIC);
  commit(project, 'feat: list', { 'list.txt': '1\n' });
  runScript(project, 'branch', ...squash('feature/list'));
  assert.equal(currentBranch(project), EPIC);
  assert.match(runScript(project, 'branch', 'refresh', EPIC), /already contains the newest "main"/);
});

test('own: the epic commands do not work', t => {
  const project = createProject(t, { flow: 'own', rules: 'file.txt' });

  assertRefused(project, ['refresh', EPIC], /do not work in the flow "own"/);
});
