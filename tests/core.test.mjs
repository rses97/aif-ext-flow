import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { isExtensionFile } from '../build/extension-files.mjs';
import { findNames } from './support/neutral-names.mjs';
import { readJson, repoRoot, repositoryFiles } from './support/sandbox.mjs';

test('the core contains no name of a framework, language, tracker or company', () => {
  // The included parser and the list of packages are not our text.
  const files = repositoryFiles().filter(file => isExtensionFile(file) && !file.startsWith('third-party/') && !file.endsWith('package-lock.json'));

  assert.ok(files.includes('extension.json') && files.includes('skills/aif-flow/SKILL.md'));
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
