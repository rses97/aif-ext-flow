import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findNames } from './support/neutral-names.mjs';
import { readJson, repoRoot } from './support/sandbox.mjs';

// All other content of the repository is the core. Thus a new folder is examined automatically.
const notCore = new Set([
  '.git', '.github', '.gitignore', 'README.md', 'docs', 'node_modules', 'package-lock.json', 'package.json', 'tests',
]);

function coreFiles() {
  return readdirSync(repoRoot, { withFileTypes: true })
    .filter(entry => !notCore.has(entry.name))
    .flatMap(entry => entry.isDirectory()
      ? readdirSync(path.join(repoRoot, entry.name), { recursive: true, withFileTypes: true })
        .filter(child => child.isFile())
        .map(child => path.relative(repoRoot, path.join(child.parentPath, child.name)))
      : [entry.name]);
}

test('the core contains no name of a framework, language, tracker or company', () => {
  const files = coreFiles();
  assert.ok(files.includes('extension.json') && files.includes(path.join('skills', 'aif-flow', 'SKILL.md')));
  const found = files.flatMap(file => {
    const text = `${file}\n${readFileSync(path.join(repoRoot, file), 'utf8')}`;
    return findNames(text).map(name => `${file}: ${name}`);
  });
  assert.deepEqual(found, []);
});

test('the name search finds names and ignores common words', () => {
  assert.deepEqual(findNames('Run the django checks.'), ['framework "Django"']);
  assert.deepEqual(findNames('Use C++, or open a JIRA ticket.'), ['language "C++"', 'tracker "Jira"']);
  assert.deepEqual(findNames('skills/vue-forms/SKILL.md'), ['framework "Vue"']);
  assert.deepEqual(findNames('React to a linear history in a swift and trusted way.'), ['framework "React"']);
  assert.deepEqual(findNames('Agents react to a linear history. GitHub, Codex and Node are permitted.'), []);
});

test('the version numbers agree', () => {
  const { version } = readJson(path.join(repoRoot, 'extension.json'));
  const tools = readJson(path.join(repoRoot, 'package.json'));
  assert.equal(tools.version, version);

  const upstream = tools.devDependencies['ai-factory'];
  assert.match(upstream, /^\d+\.\d+\.\d+$/, 'package.json must contain one exact ai-factory version');
  const readme = readFileSync(path.join(repoRoot, 'README.md'), 'utf8');
  assert.deepEqual([...new Set(readme.match(/ai-factory@[\w.^~-]+/g))], [`ai-factory@${upstream}`]);
});
