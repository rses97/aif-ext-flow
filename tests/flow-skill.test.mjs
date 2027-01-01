// The guides of "aif-flow" use some functions of the upstream skills that only their text describes. An upgrade of
// ai-factory can change them. Then a test fails here, and a person must correct the guides.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { readEpicPlan } from '../src/epic-plan.mjs';
import { UPSTREAM_SKILLS } from './support/flow.mjs';
import { createTempDir, repoRoot, writeFiles } from './support/sandbox.mjs';

const EXTENSION_FOLDER = '.ai-factory/extensions/aif-ext-flow/';
const read = file => readFileSync(path.join(repoRoot, file), 'utf8');
const readUpstream = file => read(`node_modules/ai-factory/skills/${file}`).replace(/\s+/g, ' ');
const guides = readdirSync(path.join(repoRoot, 'guides/flow')).map(file => `guides/flow/${file}`);
const pages = ['skills/aif-flow/SKILL.md', ...guides];

test('the upstream skills have the functions that the guides use', () => {
  const plan = readUpstream('aif-plan/SKILL.md');

  assert.ok(plan.includes('**If `HANDOFF_BRANCH_PREPARED = 1` (Handoff owns the branch):** - Skip this entire step.'));
  assert.ok(plan.includes('`plan_file_stem = HANDOFF_BRANCH_NAME` with every `/` replaced by `-`'));
  assert.ok(plan.includes('`HANDOFF_BRANCH_PREPARED`: explicit prompt value if present'));
  assert.ok(readUpstream('aif-implement/SKILL.md').includes('@<path> → explicit plan file'));
  assert.ok(readUpstream('aif-fix/SKILL.md').includes('`--fix-now` selects `now`'));
  assert.ok(readUpstream('aif-review/SKILL.md').includes('git log --oneline --reverse <ref>..HEAD'));
  assert.ok(readUpstream('aif-review/SKILL.md').includes('"id": "review-validation-failed"'));
});

test('each added text belongs to one upstream skill, and names only files and skills that exist', () => {
  const { injections } = JSON.parse(read('extension.json'));

  assert.deepEqual(injections.map(({ file }) => file).toSorted(), readdirSync(path.join(repoRoot, 'injections')).map(file => `injections/${file}`).toSorted());

  for (const { target, position, file } of injections) {
    const text = read(file);

    assert.ok(UPSTREAM_SKILLS.includes(target), target);
    assert.equal(position, 'prepend', file);
    // An agent pays for this text with each start of the skill.
    assert.ok(text.length <= 3500, `${file}: ${text.length}`);

    if (target !== 'aif-review') {
      assert.ok(text.startsWith('## Rules of the aif-ext-flow extension for this skill\n'), file);
      assert.ok(text.includes(`.ai-factory/skill-context/${target}/SKILL.md`), file);
    }

    for (const [, name] of text.matchAll(/\.ai-factory\/extensions\/aif-ext-flow\/([\w./-]+\.(?:mjs|md))/g)) {
      assert.ok(existsSync(path.join(repoRoot, name)), `${file}: ${name}`);
    }

    for (const [, skill] of text.matchAll(/`(aif-[a-z-]+)`/g)) {
      assert.ok(['aif-flow', 'aif-ext-flow', ...UPSTREAM_SKILLS].includes(skill), `${file}: ${skill}`);
    }
  }
});

test('the upstream skills have the parts that the added texts use', () => {
  const architecture = readUpstream('aif-architecture/SKILL.md');
  const archive = readUpstream('aif-archive/SKILL.md');

  assert.ok(architecture.includes('## Folder Structure') && architecture.includes('## Code Examples'));
  assert.ok(readUpstream('aif-plan/references/ULTRA-FORMAT.md').includes('## Research Context (optional) Source:'));
  assert.ok(archive.includes('paths.archive') && archive.includes('paths.plans'));
  assert.ok(readUpstream('aif-evolve/SKILL.md').includes('patch-cursor.json'));
  assert.ok(readUpstream('aif/references/SETUP-AGENTS.md').includes('Project Structure]'));
});

test('the added text of "aif-explore" names parts and skills that exist', () => {
  const added = read('injections/explore.md');
  const explore = read('node_modules/ai-factory/skills/aif-explore/SKILL.md');
  const { skills } = JSON.parse(read('extension.json'));

  assert.ok(existsSync(path.join(repoRoot, 'node_modules/ai-factory/skills/aif-explore/references/ULTRA-RESEARCH-FORMAT.md')));

  for (const part of ['references/ULTRA-RESEARCH-FORMAT.md', 'paths.research', 'Success signals:', 'Decisions:', 'Active Summary']) {
    assert.ok(added.includes(part) && explore.includes(part), part);
  }

  for (const [, skill] of added.matchAll(/the skill `([a-z-]+)`/g)) {
    assert.ok(skills.includes(`skills/${skill}`), skill);
  }
});

test('the gate contract has the version that the script reads', () => {
  const contract = read('node_modules/ai-factory/skills/aif-verify/references/GATE-RESULT-CONTRACT.md');

  assert.match(contract, /^"schema_version": 1$/m);
  assert.match(contract, /^"status": "pass\|warn\|fail"$/m);
  assert.match(contract, /Orchestrators must parse the last `aif-gate-result` fenced block/);
});

test('the guides name only files and skills that exist', () => {
  for (const page of pages) {
    const text = read(page);

    for (const [, file] of text.matchAll(new RegExp(`${EXTENSION_FOLDER.replaceAll('.', '\\.')}([\\w./-]+\\.(?:mjs|md))`, 'g'))) {
      assert.ok(existsSync(path.join(repoRoot, file)), `${page}: ${file}`);
    }

    for (const [, skill] of text.matchAll(/skills? [`"](aif-[a-z-]+)[`"]/g)) {
      assert.ok(skill === 'aif-flow' || UPSTREAM_SKILLS.includes(skill), `${page}: ${skill}`);
    }
  }
});

test('the main file of the skill is short', () => {
  for (const page of pages) {
    assert.ok(read(page).split('\n').length <= 100, page);
  }
});

test('the script accepts the form of an epic plan that the guide shows', t => {
  const [, form] = /```markdown\n([\s\S]*?)```/.exec(read('guides/flow/epic-plan.md'));
  const project = createTempDir(t);
  // The second feature is not complete in the guide.
  const text = form.replace('`feature/<text>`', '`feature/one`').replaceAll('<text>', 'two').replace('...\n', '- Result: a\n- Check: b\n');

  writeFiles(project, { 'epic.md': text });
  const { branch, features } = readEpicPlan(project, 'epic.md', { flow: 'staged', branch_names: 'conventional', ticket_case: 'lower' });

  assert.equal(branch, 'epic/two');
  assert.deepEqual(features.map(({ dependsOn }) => dependsOn), [[], [1]]);
});
