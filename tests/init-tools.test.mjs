import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toAnswers, hasFile, installExtension, readFlow, readProject } from './support/flow.mjs';
import { aiFactory, git, writeFiles } from './support/sandbox.mjs';

const toolFiles = ['package.json', 'package-lock.json', '.gitignore', 'lefthook.yml', 'commitlint.config.mjs'].map(file => `.ai-factory/tools/${file}`);
const block = '# aif-workflow:start\nextends:\n  - .ai-factory/tools/lefthook.yml\n# aif-workflow:end\n';
const line = '--file "$1"';

test('init writes the files of the packages, and deletes them after a different answer', t => {
  const { project } = installExtension(t, 'python');
  const output = aiFactory(project, ['flow', 'init', '--defaults']);

  for (const file of toolFiles) {
    assert.ok(hasFile(project, file), file);
  }

  assert.equal(readProject(project, 'lefthook.yml'), block);
  assert.match(output, /The exact version and the hash of each package\./);
  assert.doesNotMatch(output, /registry\.npmjs\.org/);
  assert.match(output, /The Git tools are not ready on this computer:\n- These packages are not installed/);
  assert.match(aiFactory(project, ['flow']), /These packages are not installed/);

  writeFiles(project, { 'lefthook.yml': `${block}pre-push:\n  commands: {}\n` });
  aiFactory(project, ['flow', 'init'], toAnswers('5', '2', '', 'y'));

  for (const file of toolFiles) {
    assert.equal(hasFile(project, file), false, file);
  }

  assert.equal(readProject(project, 'lefthook.yml'), 'pre-push:\n  commands: {}\n');
});

test('init keeps the hook manager of the project, and asks about it', t => {
  const { project } = installExtension(t, 'typescript');

  writeFiles(project, { '.husky/pre-commit': 'npm test\n' });
  const output = aiFactory(project, ['flow', 'init', '--defaults']);

  assert.equal(hasFile(project, 'lefthook.yml'), false);
  assert.ok(hasFile(project, '.ai-factory/tools/package.json'));
  assert.ok(output.includes('Add this command to its hook "commit-msg"') && output.includes(line));
  assert.equal(readFlow(project).git.hook_manager, 'auto');

  const kept = aiFactory(project, ['flow', 'init'], toAnswers('5', '2', 'y', '', 'y'));

  assert.match(kept, /The project keeps its hook manager: husky/);
  assert.match(kept, /The project already uses husky for Git hooks/);
  assert.equal(readFlow(project).git.hook_manager, 'project');
  aiFactory(project, ['flow', 'init'], toAnswers('5', '1', 'n', '', 'y'));
  assert.equal(readFlow(project).git.hook_manager, 'extension');
  assert.equal(readProject(project, 'lefthook.yml'), block);
});

test('init records a hook manager that is only on this computer', t => {
  const { project } = installExtension(t, 'empty');

  git(project, ['config', 'core.hooksPath', 'hooks']);
  aiFactory(project, ['flow', 'init', '--defaults']);
  assert.equal(readFlow(project).git.hook_manager, 'project');
  assert.equal(hasFile(project, 'lefthook.yml'), false);
});
