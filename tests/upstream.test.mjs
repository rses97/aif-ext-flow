// These tests show that ai-factory has the functions that the design needs. They use a small
// extension of their own, so a failure after an upgrade points to ai-factory and not to this repository.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { aiFactory, initProject, createTempDir, readJson, writeFiles } from './support/sandbox.mjs';

const manifest = {
  name: 'probe',
  version: '1.0.0',
  commands: [{ name: 'probe', description: 'Asks one question', module: 'commands/probe.mjs' }],
  skills: ['skills/probe-skill'],
  injections: [{ target: 'aif-review', position: 'append', file: 'injections/review.md' }],
  mcpServers: [{ key: 'probe-server', template: { command: 'node', args: ['server-1.mjs'] } }],
};

const command = `
import { createInterface } from 'node:readline/promises';
export function register(program) {
  program.command('probe').action(async () => {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await terminal.question('Name? ');
    terminal.close();
    console.log('Answer: ' + answer);
  });
}
`;

function createProbe(t) {
  const dir = createTempDir(t);

  writeFiles(dir, {
    'extension.json': manifest,
    'commands/probe.mjs': command,
    'skills/probe-skill/SKILL.md': '---\nname: probe-skill\ndescription: Probe.\n---\n\nSkill text 1\n',
    'injections/review.md': 'Injected text 1\n',
    'old-file.txt': 'old',
  });

  return dir;
}

function readInstalled(project) {
  const read = file => readFileSync(path.join(project, file), 'utf8');

  return {
    skill: read('.claude/skills/probe-skill/SKILL.md'),
    review: read('.claude/skills/aif-review/SKILL.md'),
    server: readJson(path.join(project, '.mcp.json')).mcpServers['probe-server'],
  };
}

test('an extension installs a skill, an injection, an MCP server and a command', t => {
  const project = initProject(t, 'empty');

  aiFactory(project, ['extension', 'add', createProbe(t)]);

  const installed = readInstalled(project);

  assert.match(installed.skill, /Skill text 1/);
  assert.match(installed.review, /Injected text 1/);
  assert.deepEqual(installed.server.args, ['server-1.mjs']);
  assert.match(aiFactory(project, ['probe'], { input: 'Ada\n' }), /Answer: Ada/);
});

test('an update replaces each part of an extension', t => {
  const project = initProject(t, 'empty');
  const probe = createProbe(t);

  aiFactory(project, ['extension', 'add', probe]);

  writeFiles(probe, {
    'extension.json': {
      ...manifest,
      version: '1.1.0',
      mcpServers: [{ key: 'probe-server', template: { command: 'node', args: ['server-2.mjs'] } }],
    },
    'skills/probe-skill/SKILL.md': '---\nname: probe-skill\ndescription: Probe.\n---\n\nSkill text 2\n',
    'injections/review.md': 'Injected text 2\n',
  });
  aiFactory(project, ['extension', 'update', 'probe', '--force']);

  const installed = readInstalled(project);

  assert.match(installed.skill, /Skill text 2/);
  assert.match(installed.review, /Injected text 2/);
  assert.doesNotMatch(installed.review, /Injected text 1/);
  assert.deepEqual(installed.server.args, ['server-2.mjs']);
});

// This is a limit of ai-factory. "flow update" must delete these files. If this test fails,
// ai-factory deletes them itself, and "flow update" can become simpler.
test('an update keeps a file that the new version does not have', t => {
  const project = initProject(t, 'empty');
  const probe = createProbe(t);

  aiFactory(project, ['extension', 'add', probe]);
  rmSync(path.join(probe, 'old-file.txt'));
  aiFactory(project, ['extension', 'update', 'probe', '--force']);
  assert.equal(existsSync(path.join(project, '.ai-factory/extensions/probe/old-file.txt')), true);
});
