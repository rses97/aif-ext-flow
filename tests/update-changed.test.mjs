import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { hashText } from '../src/changes.mjs';
import { toAnswers, CONTEXT_FILE, hasFile, installExtension, installOldVersion, publishNextVersion, readParts, readProject, UPSTREAM_SKILLS } from './support/flow.mjs';
import { aiFactory, readJson, tryAiFactory, writeFiles } from './support/sandbox.mjs';

test('an update shows the difference of a changed file, and asks', t => {
  const { repository, project } = installOldVersion(t, 'empty');

  writeFiles(project, { [CONTEXT_FILE]: 'My line.\n', '.ai-factory/old-rules.md': 'My old rules.\n' });
  publishNextVersion(repository);

  const refused = aiFactory(project, ['flow', 'update'], toAnswers('n', 'n', 'y'));

  assert.match(refused, /-My line\.\n\s+\+New global rules\./);
  assert.match(refused, /Replace it\?/);
  assert.match(refused, /Delete it\?/);
  assert.equal(readProject(project, CONTEXT_FILE), 'My line.\n');
  assert.equal(readProject(project, '.ai-factory/old-rules.md'), 'My old rules.\n');
  assert.equal(readParts(project)[CONTEXT_FILE], null);
  assert.match(readProject(project, 'AGENTS.md'), /New block/);

  // The file belongs to the project now, so an update does not ask again. "flow init" asks.
  assert.doesNotMatch(aiFactory(project, ['flow', 'update', '--no-download'], toAnswers()), /Replace it\?/);
  aiFactory(project, ['flow', 'init'], toAnswers('', 'y', 'y'));
  assert.equal(readProject(project, CONTEXT_FILE), 'New global rules.\n');
  assert.equal(typeof readParts(project)[CONTEXT_FILE], 'string');
});

test('an update without questions keeps a changed file and a deleted file', t => {
  const { repository, project } = installOldVersion(t, 'empty');

  writeFiles(project, { [CONTEXT_FILE]: 'My line.\n' });
  rmSync(path.join(project, 'AGENTS.md'));
  publishNextVersion(repository);
  const output = aiFactory(project, ['flow', 'update', '--defaults']);

  assert.ok(output.includes(`Not changed, because it contains your changes: ${CONTEXT_FILE}`));
  assert.ok(output.includes('Not changed, because it contains your changes: the aif-ext-flow block in AGENTS.md'));
  assert.equal(readProject(project, CONTEXT_FILE), 'My line.\n');
  assert.equal(hasFile(project, 'AGENTS.md'), false);
});

test('different line ends are not a change of the user', t => {
  const { repository, project } = installOldVersion(t, 'empty');

  for (const file of ['AGENTS.md', CONTEXT_FILE]) {
    writeFiles(project, { [file]: readProject(project, file).replaceAll('\n', '\r\n') });
  }

  publishNextVersion(repository);
  aiFactory(project, ['flow', 'update', '--defaults']);
  assert.equal(readProject(project, CONTEXT_FILE), 'New global rules.\r\n');
  assert.equal(readProject(project, 'AGENTS.md'), '<!-- aif-ext-flow:start -->\r\nNew block.\r\n<!-- aif-ext-flow:end -->\r\n');
});

test('an update needs a configuration and a source', t => {
  const { repository, project } = installExtension(t, 'empty');
  const early = tryAiFactory(project, ['flow', 'update']);

  assert.equal(early.code, 1);
  assert.match(early.output, /Run "ai-factory flow init" first/);

  aiFactory(project, ['flow', 'init', '--defaults']);
  const before = readProject(project, '.ai-factory/flow-files.json');

  repository.destroy();
  assert.equal(tryAiFactory(project, ['flow', 'update', '--defaults']).code, 1);
  assert.equal(readProject(project, '.ai-factory/flow-files.json'), before);
});

test('an update refuses a record with a path that the extension cannot own', t => {
  const { project } = installOldVersion(t, 'empty');
  const text = 'A file of the user.\n';

  writeFiles(project, { 'notes.md': text });

  for (const id of ['notes.md', '../notes.md', '.ai-factory/../notes.md', '/notes.md', 'notes.md#block']) {
    writeFiles(project, { '.ai-factory/flow-files.json': { version: '0.1.0', parts: { [id]: hashText(text) } } });
    const result = tryAiFactory(project, ['flow', 'update', '--no-download', '--defaults']);

    assert.equal(result.code, 1, id);
    assert.match(result.output, /flow-files\.json is incorrect/);
    assert.equal(readProject(project, 'notes.md'), text);
  }
});

test('an update adds the upstream skills that the project does not have', t => {
  const { project } = installExtension(t, 'empty');

  aiFactory(project, ['flow', 'init', '--defaults']);
  aiFactory(project, ['init', '--agents', 'claude', '--skills', 'aif-plan']);
  assert.equal(hasFile(project, '.claude/skills/aif-explore'), false);
  assert.match(aiFactory(project, ['flow', 'update', '--no-download'], toAnswers('y')), /Run "ai-factory init --agents claude"\n/);

  const { agents: [{ installedSkills }] } = readJson(path.join(project, '.ai-factory.json'));

  assert.deepEqual(installedSkills.toSorted(), UPSTREAM_SKILLS.toSorted());
  assert.ok(hasFile(project, '.claude/skills/aif-flow/SKILL.md'));
  assert.match(readProject(project, '.claude/skills/aif-review/SKILL.md'), /aif-ext:aif-ext-flow/);
  assert.match(aiFactory(project, ['flow', 'update', '--no-download', '--defaults']), /nothing to change/);
});
