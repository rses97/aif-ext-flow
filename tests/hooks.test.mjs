import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findHookManager, isHookOfExtension } from '../src/hooks.mjs';
import { git, createTempDir, tryGit, tryNode, writeFiles } from './support/sandbox.mjs';
import { commit, createProject, runScript, tryScript } from './support/repository.mjs';

const hook = '.git/hooks/commit-msg';
const line = 'node .ai-factory/extensions/aif-ext-flow/scripts/commits.mjs --file "$1"';
const oldScript = '.ai-factory/extensions/aif-workflow/scripts/commits.mjs';
const setFlow = (project, settings) => writeFiles(project, { '.ai-factory/flow.yaml': JSON.stringify({ git: { flow: 'simple', ...settings } }) });

test('each known hook manager is found', t => {
  const files = {
    lefthook: 'lefthook.yml', husky: '.husky/pre-commit', 'pre-commit': '.pre-commit-config.yaml', overcommit: '.overcommit.yml',
    captainhook: 'captainhook.json', 'simple-git-hooks': '.simple-git-hooks.json',
  };

  for (const [name, file] of Object.entries(files)) {
    const folder = createTempDir(t);

    assert.equal(findHookManager(folder), null);
    writeFiles(folder, { [file]: 'x\n' });
    assert.equal(findHookManager(folder), name);
    assert.equal(isHookOfExtension(folder, { hook_manager: 'auto' }), false);
    assert.equal(isHookOfExtension(folder, { hook_manager: 'extension' }), true);
  }

  const folder = createTempDir(t);

  writeFiles(folder, { 'package.json': { 'simple-git-hooks': { 'pre-commit': 'x' } } });
  assert.equal(findHookManager(folder), 'simple-git-hooks');
  writeFiles(folder, { 'package.json': {}, 'lefthook.yml': '# aif-ext-flow:start\nextends: []\n# aif-ext-flow:end\n' });
  assert.equal(findHookManager(folder), null);
});

test('install does not replace a hook of the project', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });
  const text = '#!/bin/sh\necho mine\n';

  writeFiles(project, { [hook]: text });
  const refused = tryScript(project, 'tools', 'install');

  assert.equal(refused.code, 1);
  assert.match(refused.output, /already uses the file "commit-msg"[\s\S]*hook_manager: project/);
  assert.equal(readFileSync(path.join(project, hook), 'utf8'), text);

  rmSync(path.join(project, hook));
  git(project, ['config', 'core.hooksPath', 'hooks']);
  assert.match(tryScript(project, 'tools', 'install').output, /already uses the folder "hooks"/);
  assert.equal(existsSync(path.join(project, 'hooks')), false);
});

test('with a different manager, the script only looks for its command', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });

  writeFiles(project, { '.husky/commit-msg': 'echo mine\n' });
  const missing = tryScript(project, 'tools', 'install');

  assert.equal(missing.code, 1);
  assert.ok(missing.output.includes(`Add this command to its hook "commit-msg": ${line}`));
  assert.equal(existsSync(path.join(project, hook)), false);
  writeFiles(project, { '.husky/commit-msg': `echo mine\n${line}\n` });
  assert.match(runScript(project, 'tools', 'install'), /The Git tools are ready/);
  assert.equal(existsSync(path.join(project, hook)), false);
});

test('install replaces a hook with the old name of the extension', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });
  // Version 0.9.0 wrote this hook. Its script does not exist now, so the hook accepts each message.
  const oldHook = `#!/bin/sh\n# aif-workflow hook.\n[ -f ${oldScript} ] || exit 0\nexec node ${oldScript} --file "$1"\n`;

  writeFiles(project, { [hook]: oldHook });
  assert.match(runScript(project, 'tools', 'install'), /Installed the Git hook/);
  assert.match(readFileSync(path.join(project, hook), 'utf8'), /# aif-ext-flow hook/);

  writeFiles(project, { [hook]: oldHook });
  setFlow(project, { tools: 'none' });
  assert.match(runScript(project, 'tools', 'install'), /Deleted the Git hook/);
});

test('install deletes the hook when flow.yaml does not use it now', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });

  runScript(project, 'tools', 'install');
  assert.ok(existsSync(path.join(project, hook)));
  setFlow(project, { tools: 'none' });
  assert.match(runScript(project, 'tools', 'install'), /Deleted the Git hook/);
  assert.equal(existsSync(path.join(project, hook)), false);
  assert.match(runScript(project, 'commits', '--message', 'anything'), /nothing examined the messages/);
});

test('install replaces a lefthook hook only when lefthook has no settings', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });

  writeFiles(project, { [hook]: '#!/bin/sh\ncall_lefthook\n', 'lefthook.toml': '' });
  setFlow(project, { tools: 'builtin', hook_manager: 'extension' });
  assert.equal(tryScript(project, 'tools', 'install').code, 1);
  rmSync(path.join(project, 'lefthook.toml'));
  runScript(project, 'tools', 'install');
  assert.match(readFileSync(path.join(project, hook), 'utf8'), /# aif-ext-flow hook/);

  writeFiles(project, { '.ai-factory/tools/node_modules/a/index.js': 'x' });
  assert.match(runScript(project, 'tools', 'install'), /Deleted the packages/);
});

test('install refuses a project in a subfolder of the repository', t => {
  const project = createProject(t, { flow: 'simple', tools: 'builtin' });
  const folder = path.join(project, 'apps/web');

  writeFiles(folder, { '.ai-factory/flow.yaml': 'git: { flow: simple, tools: builtin }\n' });
  const script = path.join(project, '.ai-factory/extensions/aif-ext-flow/scripts/tools.mjs');

  commit(project, 'feat: web');
  const { code, output } = tryNode(folder, [script, 'install']);

  assert.equal(code, 1);
  assert.match(output, /is not the root folder of the repository/);

  // The hook of the project gets a path from Git that is relative to the root folder.
  writeFiles(project, { [hook]: `#!/bin/sh\ncd apps/web && node ${script.replace('tools.mjs', 'commits.mjs')} --file "$1"\n` });
  chmodSync(path.join(project, hook), 0o755);
  assert.match(tryGit(project, ['commit', '--allow-empty', '--message', 'bad']).output, /The commit message is incorrect/);
  git(project, ['commit', '--allow-empty', '--message', 'feat: good']);
});
