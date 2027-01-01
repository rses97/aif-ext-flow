import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { hasFile, readProject } from './support/flow.mjs';
import { findNames } from './support/neutral-names.mjs';
import { aiFactory, createRepository, createTempDir, git, initProject, readJson, repoRoot, tryNode, writeFiles } from './support/sandbox.mjs';

const EXTENSION = '.ai-factory/extensions/aif-ext-flow';
const { version } = readJson(path.join(repoRoot, 'extension.json'));

// The npm settings of the user and the real registry must not have an effect on a test.
async function startRegistry(t) {
  const folder = createTempDir(t);
  const registry = spawn(process.execPath, [path.join(repoRoot, 'tests/support/npm-registry.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });

  t.after(() => registry.kill());
  const [line] = await once(registry.stdout, 'data');
  const url = line.toString().trim();

  writeFiles(folder, { npmrc: `registry=${url}\n${url.replace('http:', '')}:_authToken=test\n` });

  return { npm_config_userconfig: path.join(folder, 'npmrc'), npm_config_registry: url, npm_config_cache: path.join(folder, 'cache'), npm_config_update_notifier: 'false' };
}

const readSource = project => readJson(path.join(project, '.ai-factory.json')).extensions.map(({ source }) => source);

async function stageVersion(t) {
  const variables = await startRegistry(t);
  const repository = createRepository(t);
  const stage = () => tryNode(repository.dir, ['build/npm.mjs', '--stage'], { variables });

  repository.publish();
  assert.match(stage().output, /does not have the tag/);

  git(repository.dir, ['push', '--quiet', 'origin', 'HEAD:refs/heads/main']);
  git(repository.dir, ['tag', `v${version}`]);
  const staged = stage();

  assert.equal(staged.code, 0, staged.output);
  assert.match(staged.output, new RegExp(`staged with id staged-${version.replaceAll('.', '\\.')}`));
  assert.match(staged.output, /^aif-ext-flow .* waits for approval on npm\./m);
  assert.equal((await fetch(new URL('aif-ext-flow', variables.npm_config_registry))).status, 404);
}

test('a package from npm installs, updates, and replaces an installation from the branch', async t => {
  const variables = await startRegistry(t);
  const repository = createRepository(t);

  repository.publish();
  const publish = () => tryNode(repository.dir, ['build/npm.mjs'], { variables });

  // Only a commit with the tag of its version goes to npm.
  const refused = publish();

  assert.equal(refused.code, 1);
  assert.match(refused.output, new RegExp(`does not have the tag v${version.replaceAll('.', '\\.')}\\.`));
  git(repository.dir, ['push', '--quiet', 'origin', 'HEAD:refs/heads/main']);
  git(repository.dir, ['commit', '--quiet', '--allow-empty', '--message', 'not merged']);
  git(repository.dir, ['tag', `v${version}`]);
  assert.match(publish().output, /is not in the branch "main" of "origin"/);

  git(repository.dir, ['push', '--quiet', 'origin', 'HEAD:refs/heads/main']);
  const published = publish();

  assert.equal(published.code, 0, published.output);
  assert.match(published.output, /^Published aif-ext-flow .* on npm\.$/m);
  assert.match(publish().output, /^npm already has aif-ext-flow /);

  const project = initProject(t, 'typescript');

  aiFactory(project, ['extension', 'add', repository.url]);
  aiFactory(project, ['extension', 'add', 'aif-ext-flow'], { variables });
  assert.deepEqual(readSource(project), ['aif-ext-flow']);
  aiFactory(project, ['flow', 'init', '--defaults']);
  assert.equal(readProject(project, '.ai-factory/tools/.gitignore'), 'node_modules/\n');
  assert.equal(hasFile(project, '.ai-factory/tools/gitignore'), false);

  // npm leaves out some files without a message, and the list of the branch shows each file that must be there.
  for (const file of readJson(path.join(project, EXTENSION, 'files.json'))) {
    assert.ok(hasFile(project, `${EXTENSION}/${file}`), file);
  }

  assert.match(aiFactory(project, ['flow', 'update', '--no-download', '--defaults']), /nothing to change/);

  const manifest = path.join(repository.dir, 'extension.json');

  writeFiles(repository.dir, { 'extension.json': { ...readJson(manifest), version: '99.0.0' }, 'templates/agents-block.md': 'New block.\n' });
  repository.publish();
  git(repository.dir, ['push', '--quiet', 'origin', 'HEAD:refs/heads/main']);
  git(repository.dir, ['tag', 'v99.0.0']);
  assert.match(publish().output, /^Published aif-ext-flow 99\.0\.0 on npm\.$/m);
  aiFactory(project, ['flow', 'update', '--defaults'], { variables });
  assert.match(readProject(project, 'AGENTS.md'), /New block\./);
  assert.match(aiFactory(project, ['flow']), /^aif-ext-flow 99\.0\.0$/m);
});

test('a version for approval is not public', t => {
  const [major, minor] = spawnSync('npm', ['--version'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout.split('.').map(Number);

  if (major < 11 || (major === 11 && minor < 15)) {
    t.skip('"npm stage" needs npm 11.15.0');

    return;
  }

  return stageVersion(t);
});

test('the package contains each licence, and its readme has no link to a file that it does not contain', () => {
  const read = file => readFileSync(path.join(repoRoot, file), 'utf8');
  const notices = read('THIRD-PARTY.md');
  const readme = read('build/package-readme.md');
  const { devDependencies } = readJson(path.join(repoRoot, 'package.json'));

  assert.match(read('LICENSE'), /^MIT License\n\nCopyright \(c\) 2026 /);

  for (const [folder, author] of [['skills/lplan', 'Lucas Meijer'], ['skills/grilling', 'Matt Pocock']]) {
    assert.match(read(`${folder}/LICENSE`), new RegExp(`^MIT License\\n\\nCopyright \\(c\\) 2026 ${author}\\n[\\s\\S]*Permission is hereby granted`));
    assert.ok(notices.includes(`\`${folder}/LICENSE\``) && notices.includes(author), folder);
  }

  // Each other skill is our own, or it needs a line in the list.
  const skills = readJson(path.join(repoRoot, 'extension.json')).skills.filter(skill => skill !== 'skills/aif-flow');

  assert.deepEqual(skills.toSorted(), ['skills/grilling', 'skills/lplan']);
  assert.ok(notices.includes(`[yaml](https://github.com/eemeli/yaml) ${devDependencies.yaml} |`));
  assert.ok(readme.includes(`ai-factory@${devDependencies['ai-factory']}\n`));
  assert.match(readme, /\]\(https:\/\/github\.com\/rses97\/aif-ext-flow\)/);
  assert.doesNotMatch(readme, /\]\(docs\//);
  assert.deepEqual(findNames(readme), []);
});
