import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatHook, HOOKS_FILE, readAgentHook, replaceAgentHook } from '../src/agent-hooks.mjs';
import { hasFile, installExtension, readParts, readProject, toAnswers } from './support/flow.mjs';
import { aiFactory, tryAiFactory, writeFiles } from './support/sandbox.mjs';

const own = { matcher: 'startup', hooks: [{ type: 'command', command: 'own' }] };

test('the hook is one item in the list, and the other hooks stay', () => {
  const before = `${JSON.stringify({ permissions: { allow: ['a'] }, hooks: { SessionStart: [own], Stop: [own] } }, null, 4)}\n`;
  const added = replaceAgentHook(before, formatHook());

  assert.equal(readAgentHook(before), null);
  assert.equal(readAgentHook(added), formatHook());
  assert.deepEqual(JSON.parse(added).hooks.SessionStart, [own, JSON.parse(formatHook())]);
  assert.match(added, /^ {4}"permissions"/m);
  assert.equal(replaceAgentHook(added, null), before);
  assert.equal(replaceAgentHook(replaceAgentHook(null, formatHook()), null), null);
});

test('init adds the hook for Claude Code, and respects a user who deletes it', t => {
  const { project } = installExtension(t, 'empty');

  assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /Create \.claude\/settings\.json\n/);
  assert.equal(readAgentHook(readProject(project, HOOKS_FILE)), formatHook());

  writeFiles(project, { [HOOKS_FILE]: '{}\n' });
  const output = aiFactory(project, ['flow', 'update', '--no-download', '--defaults']);

  assert.ok(output.includes(`Not changed, because it contains your changes: the hook for open work in ${HOOKS_FILE}`));
  assert.equal(readProject(project, HOOKS_FILE), '{}\n');
  assert.equal(readParts(project)[`${HOOKS_FILE}#hook:open-work`], null);
});

test('a project without Claude Code gets no hook', t => {
  const { project } = installExtension(t, 'empty');

  aiFactory(project, ['flow', 'init', '--defaults']);
  // Item 1 selects only opencode.
  aiFactory(project, ['flow', 'init'], toAnswers('1', '2', '', 'y'));
  assert.equal(hasFile(project, HOOKS_FILE), false);
});

test('init refuses a settings file that it cannot read', t => {
  const { project } = installExtension(t, 'empty');

  for (const [text, message] of [['{ // x\n}', /not correct JSON/], ['{ "hooks": { "SessionStart": {} } }', /must contain a list in "hooks\.SessionStart"/]]) {
    writeFiles(project, { [HOOKS_FILE]: text });
    const { code, output } = tryAiFactory(project, ['flow', 'init', '--defaults']);

    assert.equal(code, 1, output);
    assert.match(output, message);
    assert.equal(readProject(project, HOOKS_FILE), text);
  }
});
