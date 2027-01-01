// The commands of "branch.mjs" that replace "git commit", "gh" and "glab" in an autonomous run.
import assert from 'node:assert/strict';
import { chmodSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { Repository } from '../src/repository.mjs';
import { createProject, hashOf, runScript, tryScriptWithInput } from './support/repository.mjs';
import { createTempDir, git, readJson, tryNode, writeFiles } from './support/sandbox.mjs';

const SCRIPT = '.ai-factory/extensions/aif-workflow/scripts/branch.mjs';
const MESSAGE = 'feat: add a file\n\nThe reason.\n';

function stageFile(project) {
  writeFiles(project, { 'new.txt': 'one\n' });
  git(project, ['add', 'new.txt']);
}

test('"commit" accepts only a work branch and a correct message, and never skips a hook', { skip: process.platform === 'win32' }, t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });
  const commitFile = message => tryScriptWithInput(project, message, 'branch', 'commit');
  const assertNoCommit = (message, expected) => {
    const before = hashOf(project, 'HEAD');
    const { code, output } = commitFile(message);

    assert.equal(code, 1, output);
    assert.match(output, expected);
    assert.doesNotMatch(output, /\n\s+at /);
    assert.equal(hashOf(project, 'HEAD'), before);
  };

  stageFile(project);
  assertNoCommit(MESSAGE, /"main" is not a work branch/);
  git(project, ['stash', '--quiet']);
  runScript(project, 'branch', 'start', 'feature/a');
  assertNoCommit(MESSAGE, /"git commit" failed/);
  git(project, ['stash', 'pop', '--quiet', '--index']);
  assertNoCommit('Add a file', /The message is incorrect/);
  git(project, ['switch', '--quiet', '--detach']);
  assertNoCommit(MESSAGE, /No branch is selected/);
  git(project, ['switch', '--quiet', 'feature/a']);

  writeFiles(project, { '.git/own-hooks/pre-commit': '#!/bin/sh\necho "no commit today" >&2\nexit 1\n' });
  chmodSync(path.join(project, '.git/own-hooks/pre-commit'), 0o755);
  git(project, ['config', 'core.hooksPath', path.join(project, '.git/own-hooks')]);
  assertNoCommit(MESSAGE, /no commit today/);
  git(project, ['config', '--unset', 'core.hooksPath']);

  const { code, output } = commitFile(MESSAGE);

  assert.equal(code, 0, output);
  assert.match(output, /Made the commit \w{7} in "feature\/a"/);
  assert.equal(git(project, ['log', '-1', '--format=%B']).trim(), MESSAGE.trim());
});

test('"unstage" changes only the index', t => {
  const project = createProject(t, { flow: 'simple' });

  stageFile(project);
  git(project, ['add', '--all']);
  assert.match(runScript(project, 'branch', 'unstage', 'new.txt'), /does not contain "new\.txt"/);
  assert.equal(git(project, ['status', '--porcelain']), '?? new.txt\n');
  // A pattern or an option is only the name of a file.
  git(project, ['add', 'new.txt']);

  for (const name of ['*', '--worktree']) {
    assert.equal(tryScriptWithInput(project, '', 'branch', 'unstage', '--', name).code, 1);
  }

  assert.equal(git(project, ['status', '--porcelain']), 'A  new.txt\n');
});

for (const [host, program, expected] of [
  ['github', 'gh', url => ['pr', 'create', '--draft', `--repo=${url}`, '--head=feature/a', '--base=main', '--title=--repo other/project', '--body-file=-']],
  ['gitlab', 'glab', url => ['mr', 'create', '--draft', `--repo=${url}`, '--source-branch=feature/a', '--target-branch=main', '--title=--repo other/project', '--description-file=-', '--yes']],
]) {
  test(`${host}: "request" creates a draft only in the repository of the project`, { skip: process.platform === 'win32' }, t => {
    const project = createProject(t, { flow: 'simple', push: true, draft_request: true, host });
    const programs = createTempDir(t);
    const url = git(project, ['remote', 'get-url', 'origin']).trim();
    const request = (input, into = 'main', folder = programs) => tryNode(project, [SCRIPT, 'request', '--into', into], {
      input, variables: { PATH: `${folder}${path.delimiter}${process.env.PATH}` },
    });
    const listRemote = () => git(project, ['ls-remote', '--heads', 'origin']);

    writeFiles(programs, {
      [program]: `#!${process.execPath}\nconst fs = require('node:fs');\nfs.writeFileSync(__dirname + '/call.json', JSON.stringify({ args: process.argv.slice(2), input: fs.readFileSync(0, 'utf8') }));\nconsole.log('https://example.com/1');\n`,
      [`broken/${program}`]: '#!/bin/sh\necho "no access" >&2\nexit 1\n',
    });
    chmodSync(path.join(programs, program), 0o755);
    chmodSync(path.join(programs, `broken/${program}`), 0o755);
    const before = listRemote();

    assert.match(request('Title').output, /"main" is not a work branch/);
    runScript(project, 'branch', 'start', 'feature/a');
    assert.match(request(' \n').output, /standard input is empty/);
    assert.match(request('Title', 'feature/a').output, /is not a correct target/);
    assert.match(request('Title', 'no-branch').output, /is not a correct target/);
    assert.equal(listRemote(), before);
    assert.match(request('Title', 'main', path.join(programs, 'broken')).output, new RegExp(`"${program}" did not create the request\\.\\nno access`));

    const { code, output } = request('--repo other/project\n\nThe text.\nMore.\n');

    assert.equal(code, 0, output);
    assert.match(output, /https:\/\/example\.com\/1/);
    assert.match(listRemote(), /refs\/heads\/feature\/a$/m);
    assert.deepEqual(readJson(path.join(programs, 'call.json')), { args: expected(url), input: 'The text.\nMore.' });
  });
}

test('the address of "origin" contains no password', t => {
  const project = createProject(t, { flow: 'simple' });
  const readUrl = url => {
    git(project, ['remote', 'set-url', 'origin', url]);

    return new Repository(project).getOriginUrl();
  };

  assert.equal(readUrl('https://user:secret@example.com/group/project.git'), 'https://example.com/group/project.git');
  assert.equal(readUrl('https://se@cret@example.com/group/project.git'), 'https://example.com/group/project.git');
  assert.equal(readUrl('https://example.com/group/a@b.git'), 'https://example.com/group/a@b.git');
  assert.equal(readUrl('git@example.com:group/project.git'), 'git@example.com:group/project.git');
});

test('"request" needs a permission in flow.yaml', t => {
  const project = createProject(t, { flow: 'simple', push: true });

  runScript(project, 'branch', 'start', 'feature/a');
  const { code, output } = tryScriptWithInput(project, 'Title', 'branch', 'request', '--into', 'main');

  assert.equal(code, 1, output);
  assert.match(output, /do not permit a draft request/);
});
