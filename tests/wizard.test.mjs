import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { toAnswers, CONTEXT_FILE, hasFile, installExtension, readFlow, readProject } from './support/flow.mjs';
import { aiFactory, readJson, snapshot, tryAiFactory, writeFiles } from './support/sandbox.mjs';

test('the wizard shows all changes, and writes nothing without an agreement', t => {
  const { project } = installExtension(t, 'python');
  const before = snapshot(project);
  const refused = aiFactory(project, ['flow', 'init'], toAnswers('', 'n'));

  for (const file of ['.ai-factory/flow.yaml', 'AGENTS.md', 'CLAUDE.md', '.gitignore', CONTEXT_FILE, '.ai-factory/flow-files.json']) {
    assert.ok(refused.includes(`Create ${file}\n`), file);
  }

  assert.match(refused, /Run "ai-factory init --agents .* --skills aif-plan,/);
  assert.match(refused, /No file was changed/);
  assert.match(aiFactory(project, ['flow', 'init'], toAnswers('q')), /No file was changed/);
  const stopped = tryAiFactory(project, ['flow', 'init'], toAnswers('7'));

  assert.equal(stopped.code, 1);
  assert.match(stopped.output, /The input ended before all questions had an answer\. No file was changed\./);
  assert.deepEqual(snapshot(project), before);
});

test('the wizard asks each item, and repeats a question after an incorrect answer', t => {
  const { project } = installExtension(t, 'monorepo');

  writeFiles(project, { 'docs/branches.md': 'Our rules.\n' });
  aiFactory(project, ['flow', 'init'], toAnswers(
    'x', 'd',
    '9', '1,2',
    '3', 'aif-unknown', 'aif-docs, aif-improve',
    '3', 'a b', 'release-line', 'release-line', 'work', '-', 'missing.md', 'docs/branches.md',
    '2', '(', '^task/\\d+$',
    '2',
    '1',
    '1', 'make test', 'test', '', 'make lint', 'test', 'lint', 'n', '',
    '2', 'apps/none', '.', 'apps/web, ./apps/api/', '1', '1', 'python -m unittest', 'test', 'y', '',
    '4', '1,3',
    'y',
    'y', '0', '5', '-1', '2.5',
    'y', 'y',
    '', 'y',
  ));
  const config = readFlow(project);

  assert.deepEqual(config.git, {
    flow: 'own', branches: { production: 'release-line', integration: 'work', qa: null }, rules: 'docs/branches.md',
    branch_names: '^task/\\d+$', ticket_case: 'lower', tools: 'builtin', hook_manager: 'auto', host: 'github', push: true, draft_request: true,
  });
  assert.deepEqual(config.checks, [
    { name: 'test', run: 'make test', proves: 'behaviour' }, { name: 'lint', run: 'make lint', proves: 'style' },
  ]);
  assert.deepEqual(config.areas, {
    web: { paths: ['apps/web/**'], skills: [], checks: [{ name: 'test', run: 'cd apps/web && npm run test', proves: 'behaviour' }] },
    api: { paths: ['apps/api/**'], skills: [], checks: [{ name: 'test', run: 'cd apps/api && python -m unittest', proves: 'behaviour' }] },
  });
  assert.deepEqual(config.auto, { fix_rounds: 5, budget: 2.5 });
  assert.deepEqual(config.mcp, { sets: ['docs', 'browser-diagnostics'], servers: {} });
  assert.deepEqual(Object.keys(readJson(path.join(project, '.mcp.json')).mcpServers), ['context7', 'chrome-devtools']);
  assert.deepEqual(Object.keys(readJson(path.join(project, 'opencode.json')).mcp), ['context7', 'chrome-devtools']);
  assert.equal(config.plans.tracked, true);
  assert.doesNotMatch(readProject(project, '.gitignore'), /plans/);

  const { agents } = readJson(path.join(project, '.ai-factory.json'));

  assert.deepEqual(agents.map(agent => agent.id).toSorted(), ['claude', 'opencode']);
  assert.ok(agents.every(agent => agent.installedSkills.includes('aif-docs') && agent.installedSkills.includes('aif-improve')));
  assert.equal(hasFile(project, '.cursor/skills/aif-plan'), false);
});

test('a second run changes one item, and keeps the comments and the other parts', t => {
  const { project } = installExtension(t, 'typescript');

  aiFactory(project, ['flow', 'init', '--defaults']);
  const own = readProject(project, '.ai-factory/flow.yaml').replace('checks:', '# Our checks\nchecks:');

  writeFiles(project, { '.ai-factory/flow.yaml': own, '.gitignore': `own/\n\n${readProject(project, '.gitignore')}` });
  const output = aiFactory(project, ['flow', 'init'], toAnswers('10', 'y', '', 'y'));

  assert.doesNotMatch(output, /Run "ai-factory init/);
  assert.equal(readProject(project, '.ai-factory/flow.yaml'), own.replace('tracked: false', 'tracked: true'));
  assert.match(readProject(project, '.gitignore'), /^own\/\n/);
  assert.match(readProject(project, '.gitignore'), /flow-state\.json/);
  assert.doesNotMatch(readProject(project, '.gitignore'), /plans/);
});
