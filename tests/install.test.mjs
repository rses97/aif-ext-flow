import assert from 'node:assert/strict';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  AGENT_IDS, aiFactory, initProject, createRepository, PROJECT_NAMES, readJson, repoRoot, snapshot, tryAiFactory,
} from './support/sandbox.mjs';

const { version } = readJson(path.join(repoRoot, 'extension.json'));

function installedSkills(project) {
  const { agents } = readJson(path.join(project, '.ai-factory.json'));

  assert.deepEqual(agents.map(agent => agent.id), AGENT_IDS);

  return agents.map(agent => path.join(project, agent.skillsDir, 'aif-flow/SKILL.md'));
}

function assertInstalled(project, repository, expectedVersion) {
  const { extensions } = readJson(path.join(project, '.ai-factory.json'));

  assert.deepEqual(extensions.map(({ name, version }) => ({ name, version })), [
    { name: 'aif-workflow', version: expectedVersion },
  ]);
  const skill = readFileSync(path.join(repository.dir, 'skills/aif-flow/SKILL.md'), 'utf8');

  for (const file of installedSkills(project)) {
    // ai-factory writes "$aif-flow" for Codex, because Codex starts a skill with "$".
    assert.equal(readFileSync(file, 'utf8').replaceAll('$aif-', '/aif-'), skill, file);
  }

  const output = aiFactory(project, ['flow']);

  assert.match(output, new RegExp(`^aif-workflow ${expectedVersion.replaceAll('.', '\\.')}$`, 'm'));
  assert.doesNotMatch(output, /warning/i);
}

// The extension adds a block to some upstream skills, and no other file changes.
function assertKept(before, after) {
  for (const [file, hash] of Object.entries(before)) {
    if (/\/aif-(plan|review)\/SKILL\.md$/.test(file)) {
      assert.notEqual(after[file], hash, `${file} did not change`);
    } else {
      assert.equal(after[file], hash, `${file} changed`);
    }
  }
}

// ai-factory writes its state file again with a different key order, so a hash cannot compare it.
function projectFiles(project) {
  const { '.ai-factory.json': _state, ...files } = snapshot(project);

  return files;
}

function readState(project) {
  const { agents, extensions = [] } = readJson(path.join(project, '.ai-factory.json'));

  return { extensions, skills: agents.map(({ id, installedSkills }) => ({ id, installedSkills })) };
}

for (const name of PROJECT_NAMES) {
  test(`${name}: init, add, update and remove`, t => {
    const repository = createRepository(t);

    repository.publish();
    const project = initProject(t, name);
    const beforeAdd = projectFiles(project);
    const stateBeforeAdd = readState(project);

    aiFactory(project, ['extension', 'add', repository.url]);
    assertInstalled(project, repository, version);
    assertKept(beforeAdd, projectFiles(project));

    const nextVersion = '99.0.0';
    const manifestFile = path.join(repository.dir, 'extension.json');

    writeFileSync(manifestFile, JSON.stringify({ ...readJson(manifestFile), version: nextVersion }));
    appendFileSync(path.join(repository.dir, 'skills/aif-flow/SKILL.md'), '\nA line from the next version.\n');
    repository.publish();
    // ai-factory reads the version of a remote repository only on github.com. Other sources need --force.
    aiFactory(project, ['extension', 'update', 'aif-workflow', '--force']);
    assertInstalled(project, repository, nextVersion);
    assertKept(beforeAdd, projectFiles(project));

    const skills = installedSkills(project);

    aiFactory(project, ['extension', 'remove', 'aif-workflow']);

    for (const file of skills) {
      assert.equal(existsSync(path.dirname(file)), false, `${file} still exists`);
    }

    assert.deepEqual(projectFiles(project), beforeAdd);
    assert.deepEqual(readState(project), stateBeforeAdd);
    assert.notEqual(tryAiFactory(project, ['flow']).code, 0);
  });
}

test('flow refuses an unknown subcommand', t => {
  const repository = createRepository(t);

  repository.publish();
  const project = initProject(t, 'empty');

  aiFactory(project, ['extension', 'add', repository.url]);
  assert.notEqual(tryAiFactory(project, ['flow', 'unknown']).code, 0);
});
