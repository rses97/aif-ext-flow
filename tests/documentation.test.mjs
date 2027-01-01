import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { parseConfig } from '../src/config.mjs';
import { SCHEMA } from '../src/schema.mjs';
import { parseDocument } from '../third-party/yaml.mjs';
import { WIZARD_ITEMS } from '../src/wizard.mjs';
import { repoRoot } from './support/sandbox.mjs';

const read = file => readFileSync(path.join(repoRoot, file), 'utf8');
const configuration = read('docs/configuration.md');

function listKeys(rule, name = '') {
  if (rule.type === 'group') {
    return Object.entries(rule.keys).flatMap(([key, child]) => {
      const full = name ? `${name}.${key}` : key;

      return [full, ...listKeys(child, full)];
    });
  }

  if (rule.type === 'list') {
    return listKeys(rule.of, `${name}[]`);
  }

  return rule.type === 'map' ? listKeys(rule.of, `${name}.<name>`) : [];
}

test('docs/configuration.md describes each key, and no other key', () => {
  const described = [...configuration.matchAll(/^\| `([^`]+)` \|/gm)].map(match => match[1]);
  // "checks" has the same keys in an area, so the page describes them one time.
  const keys = listKeys(SCHEMA).filter(key => !key.startsWith('areas.<name>.checks[]'));

  assert.deepEqual(described.toSorted(), keys.toSorted());
});

test('docs/configuration.md contains the correct values and default values', () => {
  for (const [key, rule] of Object.entries(SCHEMA.keys.git.keys)) {
    const row = configuration.split('\n').find(line => line.startsWith(`| \`git.${key}\` |`));

    for (const value of rule.values ?? []) {
      assert.ok(row.includes(`\`${value}\``), `git.${key}: ${value}`);
    }

    if (rule.fallback !== undefined) {
      assert.ok(row.includes(`| \`${rule.fallback}\` |`), `git.${key}: default value`);
    }
  }
});

test('each YAML example is correct', () => {
  const examples = [...configuration.matchAll(/```yaml\n([\s\S]*?)```/g)];

  assert.ok(examples.length > 0);

  for (const [, text] of examples) {
    parseConfig(text);
  }
});

test('the CI examples are correct YAML, and start scripts that exist', () => {
  const examples = [...read('docs/git-flow.md').matchAll(/```yaml\n([\s\S]*?)```/g)].map(match => parseDocument(match[1]));

  for (const example of examples) {
    assert.deepEqual(example.errors, []);
  }

  const [github, gitlab] = examples.map(example => example.toJS());
  const commands = github.jobs.commits.steps.map(step => step.run).filter(Boolean);
  const scripts = [...commands, ...gitlab.commits.script].flatMap(command => /\$SCRIPTS\/([\w.]+)/.exec(command)?.[1] ?? []);

  assert.deepEqual(scripts, ['commits.mjs', 'commits.mjs', 'branch.mjs', 'commits.mjs', 'commits.mjs', 'branch.mjs']);

  for (const script of scripts) {
    assert.ok(existsSync(path.join(repoRoot, 'scripts', script)));
  }

  // The text of another person must not become a part of a command.
  for (const command of commands) {
    assert.doesNotMatch(command, /\$\{\{/);
  }
});

test('docs/getting-started.md describes each question, and has the correct install command', () => {
  const page = read('docs/getting-started.md');

  for (const { title } of WIZARD_ITEMS) {
    assert.ok(page.includes(`| ${title} |`), title);
  }

  for (const file of ['docs/getting-started.md', 'README.md']) {
    // Without "--skills", ai-factory installs all skills.
    assert.match(read(file), /^ai-factory init --agents claude --config$/m, file);
  }
});

test('each link to a file in the documentation works', () => {
  const pages = ['README.md', ...readdirSync(path.join(repoRoot, 'docs')).map(file => `docs/${file}`)];

  for (const page of pages) {
    for (const [, target] of read(page).matchAll(/\]\((?!https?:|#)([^)#]+)/g)) {
      assert.ok(existsSync(path.join(repoRoot, path.dirname(page), target)), `${page}: ${target}`);
    }
  }
});
