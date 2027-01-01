import assert from 'node:assert/strict';
import { lstatSync, readlinkSync, renameSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { formatChange, writeChanges } from '../src/changes.mjs';
import { planSkillLinks } from '../src/shared-skills.mjs';
import { hasFile, installExtension, readProject } from './support/flow.mjs';
import { aiFactory, createTempDir, writeFiles } from './support/sandbox.mjs';

const skill = name => `---\nname: ${name}\ndescription: Text.\n---\n\n# ${name}\n`;
const isLink = (project, file) => lstatSync(path.join(project, file), { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

test('only the agents that do not read the shared folder get a link', t => {
  const project = createTempDir(t);

  writeFiles(project, {
    '.agents/skills/forms/SKILL.md': skill('forms'),
    '.agents/skills/tables/SKILL.md': skill('tables'),
    '.agents/skills/notes.md': 'No skill.\n',
    '.agents/skills/empty/README.md': 'No skill.\n',
    '.claude/skills/tables/SKILL.md': skill('own tables'),
  });
  const changes = planSkillLinks(project, ['claude', 'opencode', 'codex', 'cursor']);

  assert.deepEqual(changes.map(({ file }) => file), ['.claude/skills/forms', '.cursor/skills/forms', '.cursor/skills/tables']);
  assert.equal(formatChange(changes[0]), 'Create .claude/skills/forms\n  A link to ../../.agents/skills/forms\n');
  assert.deepEqual(planSkillLinks(project, ['opencode', 'codex']), []);

  writeChanges(project, changes);
  assert.equal(readlinkSync(path.join(project, '.claude/skills/forms')), '../../.agents/skills/forms');
  assert.equal(readProject(project, '.cursor/skills/tables/SKILL.md'), skill('tables'));
  assert.equal(readProject(project, '.claude/skills/tables/SKILL.md'), skill('own tables'));
  assert.deepEqual(planSkillLinks(project, ['claude', 'cursor']), []);

  // A new name of the skill replaces the link.
  renameSync(path.join(project, '.agents/skills/forms'), path.join(project, '.agents/skills/inputs'));
  const renamed = planSkillLinks(project, ['claude']);

  assert.deepEqual(renamed.map(formatChange), ['Create .claude/skills/inputs\n  A link to ../../.agents/skills/inputs\n', 'Delete .claude/skills/forms\n']);
  writeChanges(project, renamed);
  assert.equal(isLink(project, '.claude/skills/forms'), false);
  assert.ok(hasFile(project, '.claude/skills/inputs/SKILL.md'));
});

test('init and update add the links, and ai-factory does not change them', t => {
  const { project } = installExtension(t, 'empty');

  writeFiles(project, { '.agents/skills/forms/SKILL.md': skill('forms') });
  assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /Create \.claude\/skills\/forms\n  A link to/);

  writeFiles(project, { '.agents/skills/tables/SKILL.md': skill('tables') });
  aiFactory(project, ['flow', 'update', '--no-download', '--defaults']);
  aiFactory(project, ['update']);

  for (const name of ['forms', 'tables']) {
    assert.ok(isLink(project, `.claude/skills/${name}`), name);
    assert.equal(readProject(project, `.agents/skills/${name}/SKILL.md`), skill(name));
  }

  assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /nothing to change/);
});
