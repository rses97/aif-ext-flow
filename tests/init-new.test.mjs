import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { hasFile, installExtension, readFlow, readProject, UPSTREAM_SKILLS } from './support/flow.mjs';
import { aiFactory, PROJECT_NAMES, readJson, repoRoot, snapshot, tryNode } from './support/sandbox.mjs';

const expectedChecks = {
  typescript: ['test', 'typecheck', 'build'],
  python: ['test'],
  empty: [],
  monorepo: ['test'],
};

for (const name of PROJECT_NAMES) {
  test(`${name}: init in a new project, and a second run changes nothing`, t => {
    const { project } = installExtension(t, name);
    const before = snapshot(project);

    assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /DESCRIPTION\.md and \.ai-factory\/ARCHITECTURE\.md do not exist\. Start the skill "aif"/);

    const config = readFlow(project);

    assert.deepEqual(config.checks.map(check => check.name), expectedChecks[name]);
    assert.equal(readProject(project, 'CLAUDE.md'), '@AGENTS.md\n');
    assert.match(readProject(project, 'AGENTS.md'), /aif-workflow:start[\s\S]*flow\.yaml[\s\S]*aif-workflow:end/);
    assert.match(readProject(project, '.gitignore'), /^\/\.ai-factory\/plans\/$/m);
    assert.match(readProject(project, '.gitignore'), /^\/\.ai-factory\/notes\/$/m);

    for (const agent of readJson(path.join(project, '.ai-factory.json')).agents) {
      assert.deepEqual(agent.installedSkills.toSorted(), UPSTREAM_SKILLS.toSorted(), agent.id);

      // ai-factory does not record the skills of an extension.
      for (const skill of [...UPSTREAM_SKILLS, 'aif-flow', 'lplan', 'grilling']) {
        assert.ok(hasFile(project, path.join(agent.skillsDir, skill, 'SKILL.md')));
      }

      // "aif-review" does not read the build layer itself.
      const review = readProject(project, path.join(agent.skillsDir, 'aif-review/SKILL.md'));

      assert.equal(review.split('skill-context/build-skill-context.md').length, 2, agent.id);

      for (const { target } of readJson(path.join(repoRoot, 'extension.json')).injections.filter(injection => injection.target !== 'aif-review')) {
        const text = readProject(project, path.join(agent.skillsDir, target, 'SKILL.md'));

        assert.equal(text.split('## Rules of the aif-workflow extension for this skill').length, 2, `${agent.id}: ${target}`);
      }
    }

    const after = snapshot(project);

    for (const file of Object.keys(before)) {
      if (file !== '.ai-factory.json') {
        assert.equal(after[file], before[file], `${file} changed`);
      }
    }

    assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /nothing to change/);
    assert.deepEqual(snapshot(project), after);
    assert.match(aiFactory(project, ['flow']), /flow\.yaml is correct/);
    assert.ok(hasFile(project, '.ai-factory/skill-context/build-skill-context.md'));

    // The texts for the agents name files of the installed extension.
    const texts = ['AGENTS.md', '.ai-factory/skill-context/global-skill-context.md', '.claude/skills/aif-review/SKILL.md', '.claude/skills/aif-flow/SKILL.md']
      .map(file => readProject(project, file)).join('\n');
    const named = new Set(texts.match(/\.ai-factory\/extensions\/aif-workflow\/[\w./-]+\w/g));

    assert.deepEqual([...named].map(file => path.basename(file)).toSorted(), ['branch.mjs', 'flow.mjs', 'lesson-to-rule.md', 'rules.mjs', 'size-limits.md']);

    for (const file of named) {
      assert.ok(hasFile(project, file), file);
    }

    assert.ok(hasFile(project, '.ai-factory/extensions/aif-workflow/guides/flow/plan.md'));

    const { code, output } = tryNode(project, ['.ai-factory/extensions/aif-workflow/scripts/rules.mjs']);

    assert.equal(code, 0, output);
    assert.match(output, /^Checks/m);
  });
}
