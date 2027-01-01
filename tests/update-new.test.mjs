import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answer, contextFile, hasFile, installOldVersion, publishNextVersion, readProject } from './support/flow.mjs';
import { aiFactory, projectNames, snapshot, writeFiles } from './support/sandbox.mjs';

const extension = '.ai-factory/extensions/aif-workflow';

for (const name of projectNames) {
  test(`${name}: an update replaces the parts of the extension and no file of the project`, t => {
    const { repository, project } = installOldVersion(t, name);
    const own = { 'AGENTS.md': `Above.\n\n${readProject(project, 'AGENTS.md')}\nBelow.\n` };

    writeFiles(project, {
      ...own,
      '.ai-factory/rules/base.md': 'A rule.\n',
      '.ai-factory/areas/web/rules/a.md': 'An area rule.\n',
      '.ai-factory/skill-context/aif-plan/SKILL.md': 'A skill rule.\n',
    });
    const before = snapshot(project);

    publishNextVersion(repository);
    const output = aiFactory(project, ['flow', 'update'], answer('y'));

    assert.equal(readProject(project, 'AGENTS.md'), 'Above.\n\n<!-- aif-workflow:start -->\nNew block.\n<!-- aif-workflow:end -->\n\nBelow.\n');
    assert.equal(readProject(project, contextFile), 'New global rules.\n');
    assert.equal(readProject(project, '.ai-factory/skill-context/new.md'), 'New file.\n');
    assert.match(readProject(project, '.claude/skills/aif-flow/SKILL.md'), /Next skill/);

    for (const file of ['.ai-factory/old-rules.md', `${extension}/old/file.md`]) {
      assert.equal(hasFile(project, file), false, file);
      assert.ok(output.includes(`Delete ${file}\n`), file);
    }

    const after = snapshot(project);
    const changedByUpdate = file => file.startsWith(extension) || file.includes('/skills/aif-flow/')
      || ['.ai-factory.json', 'AGENTS.md', contextFile, '.ai-factory/old-rules.md', '.ai-factory/flow-files.json'].includes(file);

    for (const file of Object.keys(before)) {
      if (!changedByUpdate(file)) {
        assert.equal(after[file], before[file], `${file} changed`);
      }
    }

    assert.match(aiFactory(project, ['flow', 'update', '--no-download', '--defaults']), /nothing to change/);
  });
}
