// The same tests for release-it and for the code of the extension. Each one has its own test file.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { addPackageFiles, cloneProject, commit, createProject, currentBranch, hashOf, readState, runScript, tryScript } from './repository.mjs';
import { createTempDir, git, readJson, tryNode, writeFiles } from './sandbox.mjs';

const SCRIPT = '.ai-factory/extensions/aif-workflow/scripts/release.mjs';
const PACKAGE = { name: 'shop', version: '1.0.0', dependencies: { other: '1.0.0' } };
const LOCK = { name: 'shop', version: '1.0.0', packages: { '': { name: 'shop', version: '1.0.0' }, 'node_modules/other': { version: '1.0.0' } } };

const read = (project, file) => readFileSync(path.join(project, file), 'utf8');
const release = (project, ...args) => runScript(project, 'release', ...args);
const remoteState = project => git(project, ['ls-remote', 'origin']);

function assertRefused(project, args, message) {
  const before = [readState(project), remoteState(project)];
  const { code, output } = tryScript(project, 'release', ...args);

  assert.equal(code, 1, output);
  assert.match(output, message);
  assert.doesNotMatch(output, /\n\s+at /);
  assert.deepEqual([readState(project), remoteState(project)], before);
}

const push = (project, ...branches) => git(project, ['push', '--quiet', '--force', 'origin', ...branches]);

// A project with the release 1.0.0.
function createReleased(t, tools, settings = {}) {
  const project = createProject(t, { tools, hook_manager: 'project', ...settings }, { release: { version_files: ['package.json', 'package-lock.json', 'app/version.txt'] } });

  if (tools === 'packages') {
    addPackageFiles(project);
  }

  writeFiles(project, {
    'package.json': `${JSON.stringify(PACKAGE, null, 4)}\n`, 'package-lock.json': `${JSON.stringify(LOCK, null, 2)}\n`, 'app/version.txt': '1.0.0\n',
  });
  commit(project, 'feat: first version');
  git(project, ['tag', '--annotate', 'v1.0.0', '--message', 'v1.0.0']);
  push(project, 'main', 'v1.0.0');

  if (settings.flow !== 'simple') {
    git(project, ['branch', '--force', 'integration', 'main']);
    git(project, ['branch', 'staging', 'main']);
    push(project, 'integration', 'staging');
  }

  if (tools === 'packages') {
    // The exit code is 1, because the project has no Git hook for the messages.
    assert.match(tryScript(project, 'tools', 'install').output, /Installed the packages/);
  }

  return project;
}

function addAccepted(project, branch, messages) {
  git(project, ['switch', '--quiet', branch]);

  for (const [index, message] of messages.entries()) {
    commit(project, message, { [`${branch}-${index}-${message.length}.txt`]: `${message}\n` });
  }

  push(project, branch);
}

// Three ways of a host to accept a merge request.
const MERGES = {
  merge: (other, ref) => git(other, ['merge', '--quiet', '--no-ff', '--message', 'Merge pull request #1 from a/b', ref]),
  squash: (other, ref) => {
    git(other, ['merge', '--quiet', '--squash', ref]);
    git(other, ['commit', '--quiet', '--message', 'Release (#1)']);
  },
  rebase: (other, ref) => git(other, ['cherry-pick', `HEAD..${ref}`]),
};

function acceptRequest(t, project, type) {
  const branch = currentBranch(project);

  push(project, branch);
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'main']);
  MERGES[type](other, `origin/${branch}`);
  git(other, ['push', '--quiet', 'origin', 'main']);
}

const MESSAGES = [
  'feat(export): add the export', 'fix: keep the order\n\nLong text.', 'fix: correct new work\n\nChangelog: skip', 'docs: add a page',
  'perf: read one time', 'change something',
];

function testRelease(t, tools, type) {
  const project = createReleased(t, tools);

  addAccepted(project, 'integration', MESSAGES);
  addAccepted(project, 'staging', ['feat: only a test']);
  const started = release(project, 'start');

  assert.equal(currentBranch(project), 'rc/v1.1.0');
  assert.match(started, /last release is v1\.0\.0/);
  assert.match(started, /does not contain these commits[^\n]*\n- \w{7} change something\n/);
  assertRefused(project, ['start'], /"rc\/v1\.1\.0" is already open/);
  assertRefused(project, ['finish', '--yes'], /contains no release/);
  commit(project, 'fix: correct the candidate', { 'candidate.txt': 'x\n' });
  assert.match(release(project, 'cut'), /Created the release commit of v1\.1\.0/);

  const changelog = read(project, 'CHANGELOG.md');
  const order = [/^# Changelog\n\n## \[?1\.1\.0\b.*\d{4}-\d\d-\d\d/, /### Features\n\n\* \*\*export:\*\* add the export/, /### Bug Fixes\n\n/, /### Performance Improvements\n\n\* read one time/];

  order.reduce((start, pattern) => {
    const index = changelog.slice(start).search(pattern);

    assert.notEqual(index, -1, `${pattern}\n${changelog}`);

    return start + index;
  }, 0);
  assert.match(changelog, /\* keep the order/);
  assert.match(changelog, /\* correct the candidate/);
  assert.doesNotMatch(changelog, /correct new work|add a page|change something|compare\//);
  assert.equal(read(project, 'package.json'), `${JSON.stringify({ ...PACKAGE, version: '1.1.0' }, null, 4)}\n`);
  assert.deepEqual(readJson(path.join(project, 'package-lock.json')).packages, { '': { name: 'shop', version: '1.1.0' }, 'node_modules/other': { version: '1.0.0' } });
  assert.equal(read(project, 'app/version.txt'), '1.1.0\n');
  assert.equal(git(project, ['log', '-1', '--format=%s']), 'chore: release v1.1.0\n');
  assert.equal(git(project, ['tag', '--list', 'v1.1.0']), '');
  assert.match(release(project, 'cut'), /already the newest commit/);

  // A late correction needs a second release commit, and the changelog has one section.
  commit(project, 'fix: late correction', { 'candidate.txt': 'y\n' });
  release(project, 'cut');
  assert.equal(read(project, 'CHANGELOG.md').match(/^## /gm).length, 1);
  assert.match(read(project, 'CHANGELOG.md'), /\* late correction/);

  acceptRequest(t, project, type);
  const before = [readState(project), remoteState(project)];
  const shown = release(project, 'finish');

  assert.match(shown, /- create the tag v1\.1\.0 and push it\n- create "integration" again[\s\S]*- create "staging" again[\s\S]*Nothing changed/);
  assert.deepEqual([readState(project), remoteState(project)], before);
  release(project, 'finish', '--yes');

  const main = hashOf(project, 'origin/main');

  assert.equal(hashOf(project, 'v1.1.0^{commit}'), main);
  assert.equal(currentBranch(project), 'main');

  for (const branch of ['integration', 'staging']) {
    assert.match(remoteState(project), new RegExp(`${main}\\trefs/heads/${branch}\\n`));
    assert.equal(hashOf(project, branch), main);
  }

  assert.doesNotMatch(remoteState(project), /refs\/heads\/rc\//);
  assert.match(release(project, 'finish', '--yes'), /nothing to do/);
  assert.match(release(project, 'status'), /Last release: v1\.1\.0\nNo release is open/);

  return project;
}

function testHotfix(t, tools) {
  const project = createReleased(t, tools);

  addAccepted(project, 'integration', ['feat: new work']);
  addAccepted(project, 'staging', ['feat: only a test']);
  release(project, 'start');
  push(project, 'rc/v1.1.0');
  assert.match(release(project, 'hotfix', 'login'), /Created the branch "hotfix\/login" from main[\s\S]*Warning: the release branch "rc\/v1\.1\.0" is open/);
  commit(project, 'fix: correct the login', { 'login.txt': 'x\n' });
  release(project, 'cut');
  assert.match(read(project, 'CHANGELOG.md'), /## \[?1\.0\.1\b[\s\S]*\* correct the login/);
  assert.doesNotMatch(read(project, 'CHANGELOG.md'), /new work/);
  acceptRequest(t, project, 'squash');
  assert.match(release(project, 'status'), /v1\.0\.1 is merged, but it has no tag/);
  assertRefused(project, ['start'], /"rc\/v1\.1\.0" is already open/);
  assertRefused(project, ['finish', '--yes'], /"integration" has work that is not in the release v1\.0\.1/);
  release(project, 'finish', '--hotfix', '--yes');
  assert.equal(hashOf(project, 'v1.0.1^{commit}'), hashOf(project, 'origin/main'));

  for (const branch of ['integration', 'staging']) {
    git(project, ['merge-base', '--is-ancestor', 'origin/main', `origin/${branch}`]);
  }

  assert.match(git(project, ['log', '--format=%s', 'origin/integration']), /feat: new work/);

  // The open release gets the hotfix, and its changelog then has only its own changes.
  git(project, ['switch', '--quiet', 'rc/v1.1.0']);
  assertRefused(project, ['cut'], /does not contain the newest "main"/);
  git(project, ['merge', '--quiet', '--no-edit', 'origin/main']);
  release(project, 'cut');
  assert.match(read(project, 'CHANGELOG.md'), /## \[?1\.1\.0\b[\s\S]*\* new work[\s\S]*## \[?1\.0\.1\b[\s\S]*\* correct the login/);
}

function testSimple(t, tools) {
  const project = createReleased(t, tools, { flow: 'simple' });

  addAccepted(project, 'main', ['feat!: remove the old list\n\nBREAKING CHANGE: the old list\ndoes not exist.\n\nRefs: 12']);
  release(project, 'start');
  assert.equal(currentBranch(project), 'chore/release-v2.0.0');
  release(project, 'cut');
  assert.match(read(project, 'CHANGELOG.md'), /BREAKING CHANGES\n\n\* the old list\s+does not exist\.\n\n### Features\n\n\* remove the old list/);
  acceptRequest(t, project, 'squash');
  assert.match(release(project, 'finish', '--yes'), /The release v2\.0\.0 is complete/);
  assert.doesNotMatch(remoteState(project), /chore\/release/);
}

/**
 * @param {"packages" | "builtin"} tools - The value of "git.tools".
 */
export function testReleases(tools) {
  for (const type of Object.keys(MERGES)) {
    test(`${tools}: a release with "${type}"`, t => {
      testRelease(t, tools, type);
    });
  }

  test(`${tools}: a hotfix during an open release`, t => testHotfix(t, tools));
  test(`${tools}: a breaking release in the flow "simple"`, t => testSimple(t, tools));
}

/**
 * Programs "gh" and "glab" that write each release page to a folder.
 * @returns {{ run: Function, pages: string }} "run" starts the release script with these programs.
 */
export function createHost(t, project) {
  const folder = createTempDir(t);
  const pages = path.join(folder, 'pages');
  const text = `#!/bin/sh
mkdir -p "${pages}"
[ "$2" = view ] && { [ -f "${pages}/$3" ]; exit; }
[ -f "${folder}/broken" ] && { echo "no access" >&2; exit 1; }
cat > "${pages}/$3"
`;

  for (const program of ['gh', 'glab']) {
    writeFiles(folder, { [program]: text });
    chmodSync(path.join(folder, program), 0o755);
  }

  const programs = `${folder}${path.delimiter}${process.env.PATH}`;

  return {
    pages,
    programs,
    breakHost: () => writeFiles(folder, { broken: '' }),
    repairHost: () => rmSync(path.join(folder, 'broken')),
    run: (...args) => tryNode(project, [SCRIPT, ...args], { variables: { PATH: programs } }),
    hasPage: tag => existsSync(path.join(pages, tag)),
  };
}

export { acceptRequest, addAccepted, assertRefused, createReleased, push, read, release, remoteState };
