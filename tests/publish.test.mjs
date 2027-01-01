import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createRepository, writeFiles } from './support/sandbox.mjs';

test('publish writes only the extension files, and only when they change', t => {
  const repository = createRepository(t);

  assert.match(repository.publish(), /^Published /);
  const files = repository.publishedFiles();

  for (const name of ['extension.json', 'files.json', 'LICENSE', 'THIRD-PARTY.md', 'README.md', 'package.json']) {
    assert.ok(files.includes(name), name);
  }

  const folders = new Set(files.map(file => file.split('/')[0]));

  for (const name of ['tests', 'docs', 'build', '.claude', '.github', 'package-lock.json', 'CLAUDE.md', 'CHANGELOG.md']) {
    assert.equal(folders.has(name), false, `${name} is published`);
  }

  writeFiles(repository.dir, { 'docs/new-page.md': 'text' });
  assert.match(repository.publish(), /already has these files/);
  assert.equal(repository.publishedCommits().length, 1);

  // A new folder is published, and a deleted file goes away.
  writeFiles(repository.dir, { 'new-folder/file.md': 'text' });
  rmSync(path.join(repository.dir, 'commands/flow.mjs'));
  repository.publish();
  assert.equal(repository.publishedCommits().length, 2);
  assert.ok(repository.publishedFiles().includes('new-folder/file.md'));
  assert.equal(repository.publishedFiles().includes('commands/flow.mjs'), false);
  assert.equal(repository.status(), '');
});
