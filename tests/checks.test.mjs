// The commands of task files. "init-*.test.mjs" test the commands of package managers.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findTaskChecks } from '../src/checks.mjs';
import { createTempDir, writeFiles } from './support/sandbox.mjs';

const makefile = `
VERSION := 1
build::=no
test = a variable
.PHONY: test lint
typecheck lint: sources
	tool lint: all
test:: sources
	tool test
test-web:
	tool web
`;

const justfile = `
build := "no"
@test:
    tool test
lint path:
    tool lint {{path}}
typecheck: test
    tool types
`;

const taskfile = `
version: '3'
tasks:
  test: { cmds: [tool test] }
  'format:check': tool format
  build: { internal: true, cmds: [tool build] }
  deploy: tool deploy
`;

test('the task files give the commands with the usual names', t => {
  const cases = [
    [{ Makefile: makefile }, ['make typecheck', 'make lint', 'make test']],
    [{ justfile }, ['just test', 'just typecheck']],
    [{ 'Taskfile.yml': taskfile }, ['task test', 'task format:check']],
    [{ 'Taskfile.yml': 'tasks: [' }, []],
    [{ 'Taskfile.yml': 'version: 3\n' }, []],
    [{}, []],
  ];

  for (const [files, expected] of cases) {
    const project = createTempDir(t);

    writeFiles(project, files);
    assert.deepEqual(findTaskChecks(project, '.').map(check => check.run), expected);
  }
});

test('a command of a subfolder runs from the root folder', t => {
  const project = createTempDir(t);

  writeFiles(project, { 'apps/api/Makefile': 'lint:\n\ttool\n' });
  assert.deepEqual(findTaskChecks(project, 'apps/api'), [{ name: 'lint', run: 'cd apps/api && make lint', proves: 'style' }]);
});
