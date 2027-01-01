// The minimum skills must work without the other upstream skills. An upgrade of ai-factory can add a new
// dependency. Then this test fails, and a person must decide if the minimum set needs one more skill.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { MINIMUM_SKILLS } from './support/flow.mjs';
import { repoRoot } from './support/sandbox.mjs';

const folder = path.join(repoRoot, 'node_modules/ai-factory/skills');
const optional = new Set(readdirSync(folder).filter(name => !MINIMUM_SKILLS.includes(name)));

// Each of these is advice to the user, the name of the owner of a file, or a step that a setting starts.
// "aif-docs" is such a step: "aif-implement" calls it only when the plan contains "Docs: yes".
const knownMentions = {
  'aif-plan': [
    'aif-archive', 'aif-docs', 'aif-evolve', 'aif-explore', 'aif-improve', 'aif-roadmap', 'aif-roadmap-next',
    'aif-rules', 'aif-rules-check',
  ],
  'aif-implement': ['aif-best-practices', 'aif-docs', 'aif-evolve', 'aif-roadmap', 'aif-rules'],
  'aif-verify': [
    'aif', 'aif-architecture', 'aif-archive', 'aif-evolve', 'aif-roadmap', 'aif-rules', 'aif-rules-check',
    'aif-security-checklist',
  ],
  'aif-review': ['aif-architecture', 'aif-evolve', 'aif-roadmap', 'aif-rules', 'aif-rules-check'],
  'aif-commit': ['aif-evolve', 'aif-quality-setup', 'aif-rules-check'],
  'aif-fix': [],
};

function readSkill(skill) {
  return readdirSync(path.join(folder, skill), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => readFileSync(path.join(entry.parentPath, entry.name), 'utf8'))
    .join('\n');
}

const find = (text, pattern) => [...new Set([...text.matchAll(pattern)].map(match => match[1]))].filter(name => optional.has(name)).toSorted();

for (const skill of MINIMUM_SKILLS) {
  test(`${skill} works without the optional skills`, () => {
    const text = readSkill(skill);

    assert.deepEqual(find(text, /(?:skills|\.\.)\/(aif(?:-[a-z]+)*)\//g), [], 'The skill reads a file of an optional skill.');
    assert.deepEqual(find(text, /(?<![\w.-])\/(aif(?:-[a-z]+)*)(?![\w/-])/g), knownMentions[skill]);
  });
}
