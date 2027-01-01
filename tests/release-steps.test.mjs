// The parts of a release that are the same for both tools: refusals, recovery after a stop, and the release page.
import assert from 'node:assert/strict';
import { chmodSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findVersionPart, readLog } from '../src/commit-log.mjs';
import { writeVersion } from '../src/version-files.mjs';
import { compareVersions, incrementVersion } from '../src/versions.mjs';
import { commit, createProject, currentBranch, hashOf, tryScript } from './support/repository.mjs';
import { acceptRequest, addAccepted, assertRefused, createHost, createReleased, push, read, release, remoteState } from './support/release.mjs';
import { createTempDir, git, tryNode, writeFiles } from './support/sandbox.mjs';

// A release that a person merged, and "finish" did not run.
function createMerged(t, settings) {
  const project = createReleased(t, 'builtin', settings);

  addAccepted(project, settings?.flow === 'simple' ? 'main' : 'integration', ['feat: new work']);
  release(project, 'start');
  release(project, 'cut');
  acceptRequest(t, project, 'squash');

  return project;
}

test('finish does not delete work that is not released', t => {
  const project = createMerged(t);

  addAccepted(project, 'integration', ['feat: late work']);
  const late = hashOf(project, 'integration');

  assertRefused(project, ['finish'], /"integration" has work that is not in the release v1\.1\.0/);
  assertRefused(project, ['finish', '--yes'], /run the command with "--keep"/);
  release(project, 'finish', '--keep', '--yes');
  git(project, ['merge-base', '--is-ancestor', late, 'origin/integration']);
  git(project, ['merge-base', '--is-ancestor', 'v1.1.0', 'origin/integration']);

  // The late work is the next release.
  assert.match(release(project, 'start'), /rc\/v1\.2\.0[\s\S]*- feat: late work/);
});

test('finish stops when "integration" changes after the plan, and the branch keeps its commit', t => {
  const project = createMerged(t);
  const remote = git(project, ['remote', 'get-url', 'origin']).trim();

  // The hook adds a commit to "integration" at the time of the first push.
  writeFiles(remote, { 'hooks/post-update': `#!/bin/sh\n[ "$1" = refs/tags/v1.1.0 ] && git update-ref refs/heads/integration "$(git commit-tree -p integration -m late integration^{tree})"\nexit 0\n` });
  chmodSync(path.join(remote, 'hooks/post-update'), 0o755);
  const { code, output } = tryScript(project, 'release', 'finish', '--yes');

  assert.equal(code, 1, output);
  assert.match(output, /stale info|rejected/);
  assert.equal(git(remote, ['log', '-1', '--format=%s', 'integration']), 'late\n');
});

test('a second run completes a release after a stop at each step', t => {
  const project = createMerged(t);

  // Each stop leaves a different part of the work.
  git(project, ['fetch', '--quiet', 'origin']);
  git(project, ['tag', '--annotate', 'v1.1.0', 'origin/main', '--message', 'v1.1.0']);
  assert.match(release(project, 'finish'), /- create the tag v1\.1\.0 and push it/);
  git(project, ['push', '--quiet', 'origin', 'v1.1.0']);
  const second = release(project, 'finish');

  assert.doesNotMatch(second, /create the tag/);
  assert.match(second, /create "integration" again[\s\S]*create "staging" again[\s\S]*delete the merged branch/);
  git(project, ['push', '--quiet', '--force', 'origin', 'origin/main:refs/heads/integration']);
  git(project, ['fetch', '--quiet', 'origin']);
  git(project, ['branch', '--quiet', '--force', 'integration', 'origin/main']);
  const third = release(project, 'finish');

  assert.doesNotMatch(third, /"integration" again/);
  git(project, ['push', '--quiet', 'origin', ':rc/v1.1.0']);
  assert.match(release(project, 'finish', '--yes'), /The release v1\.1\.0 is complete/);
  assert.match(remoteState(project), new RegExp(`${hashOf(project, 'origin/main')}\\trefs/heads/staging`));
  assert.equal(git(project, ['branch', '--list', 'rc/*']), '');
  assert.match(release(project, 'finish', '--yes'), /nothing to do/);
});

test('a tag with the name of the release on a different commit is refused', t => {
  const project = createMerged(t);

  for (const commitName of ['v1.0.0', 'integration']) {
    git(project, ['tag', '--force', '--annotate', 'v1.1.0', `${commitName}^{commit}`, '--message', 'v1.1.0']);
    assertRefused(project, ['finish', '--yes'], /The tag v1\.1\.0 exists, but its commit \w{7} is not the release 1\.1\.0/);
  }

  git(project, ['tag', '--delete', 'v1.1.0']);
  assert.match(release(project, 'finish', '--yes'), /The release v1\.1\.0 is complete/);
});

test('a failure in "cut" leaves the branch as it was', t => {
  const project = createReleased(t, 'builtin');

  addAccepted(project, 'integration', ['feat: new work']);
  release(project, 'start');
  commit(project, 'build: remove the version', { 'app/version.txt': 'none\n' });
  assertRefused(project, ['cut'], /"app\/version\.txt" from "release\.version_files" has no line with a version/);
  commit(project, 'build: restore the version', { 'app/version.txt': '1.0.0\n' });
  writeFiles(project, { '.git/hooks/pre-commit': '#!/bin/sh\nexit 1\n' });
  git(project, ['config', 'core.hooksPath', path.join(project, '.git/hooks')]);
  chmodSync(path.join(project, '.git/hooks/pre-commit'), 0o755);
  assertRefused(project, ['cut'], /"git commit" failed/);
});

test('the release page gets the notes, and a second run creates only a missing page', t => {
  for (const host of ['github', 'gitlab']) {
    const project = createMerged(t, { flow: 'simple', host });
    const { run, hasPage, pages, breakHost, repairHost } = createHost(t, project);

    breakHost();
    const failed = run('finish', '--yes');

    assert.equal(failed.code, 1, failed.output);
    assert.match(failed.output, /release create" failed\. Correct the problem, and run the command again\. All other steps are complete\.\nno access/);
    assert.match(remoteState(project), /refs\/tags\/v1\.1\.0/);
    repairHost();
    assert.match(run('finish').output, /v1\.1\.0, commit \w{7} of "main":\n- create the release page of v1\.1\.0 on \w+\n/);
    assert.equal(run('finish', '--yes').code, 0);
    assert.ok(hasPage('v1.1.0'));
    assert.match(readFileSync(path.join(pages, 'v1.1.0'), 'utf8'), /^### Features\n\n\* new work \(\w{7}\)\s*$/);
    assert.match(run('finish', '--yes').output, /nothing to do/);
  }
});

test('a program that ends before it reads its input gives its own error', { skip: process.platform === 'win32' }, t => {
  const project = createMerged(t, { flow: 'simple', host: 'github' });
  const { breakHost, programs } = createHost(t, project);

  breakHost();
  const script = `
    const { createPage } = await import(${JSON.stringify(new URL('../src/release-page.mjs', import.meta.url).href)});
    const { callGit } = await import(${JSON.stringify(new URL('../src/git.mjs', import.meta.url).href)});
    const input = 'x'.repeat(1024 * 1024);
    for (const run of [() => createPage(process.cwd(), 'github', { tag: 'v1.1.0', notes: input }), () => callGit(process.cwd(), ['no-command'], { input })]) {
      try { run(); } catch (error) { console.log(error.message); }
    }`;
  const { output } = tryNode(project, ['--input-type=module', '--eval', script], { variables: { PATH: programs } });

  assert.match(output, /release create" failed.*\nno access\n"git no-command" failed with exit code 1/);
});

test('the tag is on the merge of the release, also when "main" has newer work', t => {
  const project = createMerged(t, { flow: 'simple' });

  git(project, ['fetch', '--quiet', 'origin']);
  const merge = hashOf(project, 'origin/main');

  git(project, ['switch', '--quiet', 'main']);
  git(project, ['merge', '--quiet', '--ff-only', 'origin/main']);
  commit(project, 'feat: newer work', { 'newer.txt': 'x\n' });
  push(project, 'main');
  release(project, 'finish', '--yes');
  assert.equal(hashOf(project, 'v1.1.0^{commit}'), merge);
  assert.match(release(project, 'start'), /v1\.2\.0[\s\S]*newer work/);
});

test('finish names work that came between the changelog and the merge', t => {
  const project = createReleased(t, 'builtin', { flow: 'simple' });

  addAccepted(project, 'main', ['feat: new work']);
  release(project, 'start');
  release(project, 'cut');
  git(project, ['switch', '--quiet', 'main']);
  commit(project, 'feat: between', { 'between.txt': 'x\n' });
  push(project, 'main');
  git(project, ['switch', '--quiet', 'chore/release-v1.1.0']);
  acceptRequest(t, project, 'merge');
  assert.match(release(project, 'finish'), /the changelog does not contain them:\n {2}\w{7} feat: between\n/);
});

test('an unclear version or state is refused', t => {
  const project = createProject(t, { flow: 'simple' });

  assertRefused(project, ['start'], /give the first version/);
  assertRefused(project, ['start', '--version', '1.0'], /not a correct version/);
  assertRefused(project, ['cut'], /Select a release branch or a hotfix branch/);
  assertRefused(project, ['hotfix', 'Bad name'], /Bad name/);
  assertRefused(project, ['finish'], /contains no release/);
  assertRefused(project, ['start', '--yes'], /arguments are incorrect/);
  release(project, 'start', '--version', '1.0.0');
  release(project, 'cut');
  assertRefused(project, ['cut', '--version', '2.0.0'], /version of this branch is 1\.0\.0/);
  assert.match(read(project, 'CHANGELOG.md'), /^# Changelog\n\n## 1\.0\.0 \(.*\)\n\n### Features\n\n\* start /);
  acceptRequest(t, project, 'merge');
  release(project, 'finish', '--yes');
  assert.equal(currentBranch(project), 'main');
  commit(project, 'docs: a page', { 'page.md': 'x\n' });
  push(project, 'main');
  assertRefused(project, ['start'], /No commit after v1\.0\.0 changes something for users/);
  assertRefused(project, ['start', '--version', '1.0.0'], /must be newer/);

  const own = createProject(t, { flow: 'own', rules: 'rules.md' });

  assertRefused(own, ['status'], /do not work in the flow "own"/);
  assert.match(tryScript(createProject(t, { flow: 'simple' }, { origin: false }), 'release', 'status').output, /has no "origin"/);
});

test('the version goes into each form of a version file', t => {
  const project = createTempDir(t);
  const files = {
    'a.json': ['{\n  "name": "a",\n  "version": "1.0.0",\n  "needs": { "version": "1.0.0" }\n}\n', '"version": "2.1.0",\n  "needs": { "version": "1.0.0" }'],
    'b.toml': ['[project]\nminimum-version = "1.0.0"\nversion = "1.0.0"\n', 'minimum-version = "1.0.0"\nversion = "2.1.0"'],
    'c.yaml': ['name: c\nversion: 1.0.0-rc.1\n', 'version: 2.1.0\n'],
    'd.txt': ['v1.0.0\n', 'v2.1.0\n'],
    'e.code': ['"""Text about version 1.0.0."""\n__version__ = \'1.0.0\'\n', "version 1.0.0.\"\"\"\n__version__ = '2.1.0'"],
    'f.gradle': ['  versionCode 7\n  versionName "1.0.0"\n', 'versionCode 7\n  versionName "2.1.0"'],
    'g.xml': ['<project>\n  <version>1.0.0</version>\n', '<version>2.1.0</version>'],
  };

  writeFiles(project, Object.fromEntries(Object.entries(files).map(([name, [text]]) => [name, text])));
  writeVersion(project, Object.keys(files), '2.1.0');

  for (const [name, [, expected]] of Object.entries(files)) {
    assert.ok(read(project, name).includes(expected), `${name}: ${read(project, name)}`);
  }

  writeFiles(project, { 'h.txt': 'nothing' });
  assert.throws(() => writeVersion(project, ['d.txt', 'h.txt'], '3.0.0'), /h\.txt/);
  assert.equal(read(project, 'd.txt'), 'v2.1.0\n');
});

test('the history gives the version', t => {
  const project = createProject(t, {}, { origin: false });
  const start = hashOf(project, 'HEAD');
  const findPart = () => findVersionPart(readLog(project, start, 'HEAD').entries);

  commit(project, 'docs: a');
  assert.equal(findPart(), null);
  commit(project, 'fix: b');
  assert.equal(findPart(), 'patch');
  const feature = commit(project, 'feat: c');

  assert.equal(findPart(), 'minor');
  commit(project, `Revert "feat: c"\n\nThis reverts commit ${feature}.`);
  assert.equal(findPart(), 'patch');
  commit(project, 'chore!: d');
  assert.equal(findPart(), 'major');
  assert.deepEqual(['1.2.3', '0.9.9'].map(version => incrementVersion(version, 'minor')), ['1.3.0', '0.10.0']);
  assert.equal(incrementVersion('1.2.3', 'major'), '2.0.0');
  assert.deepEqual(['1.10.0', '1.9.0', '1.9.10'].toSorted(compareVersions), ['1.9.0', '1.9.10', '1.10.0']);
});
