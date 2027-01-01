import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { findSettingsFile } from '../src/mcp.mjs';
import { toAnswers, hasFile, installExtension, readFlow, readParts, readProject } from './support/flow.mjs';
import { aiFactory, readJson, tryAiFactory, writeFiles } from './support/sandbox.mjs';

const flowFile = '.ai-factory/flow.yaml';
const files = ['.mcp.json', 'opencode.json', '.codex/config.toml', '.cursor/mcp.json'];

const withServers = `mcp:
  sets: [docs, browser]
  servers:
    tracker: { url: 'https://mcp.example.com/mcp', token: TRACKER_TOKEN }
    database: { command: run-database, args: [--read-only], env: [DATABASE_URL] }
`;

const setUp = (project, text) => {
  writeFiles(project, { [flowFile]: text });

  return aiFactory(project, ['flow', 'init', '--defaults']);
};

test('init writes the servers in the format of each agent, and deletes them again', t => {
  const { project } = installExtension(t, 'empty');
  const toml = 'model = "own"\n\n[mcp_servers.own]\ncommand = "own"\n\n# Features\n[features]\nx = true\n';

  writeFiles(project, {
    '.mcp.json': '{\n    "mcpServers": {\n        "own": {\n            "command": "own"\n        }\n    }\n}\n',
    'opencode.json': { theme: 'own' },
    '.codex/config.toml': toml,
  });
  const before = files.slice(0, 3).map(file => readProject(project, file));
  const output = setUp(project, withServers);

  for (const file of files) {
    assert.match(output, new RegExp(`(Change|Create) ${file.replaceAll('.', '\\.')}\n`));
  }

  assert.match(readProject(project, '.mcp.json'), /^ {4}"mcpServers"/m);
  const claude = readJson(path.join(project, '.mcp.json')).mcpServers;

  assert.deepEqual(Object.keys(claude), ['own', 'context7', 'playwright', 'tracker', 'database']);
  assert.deepEqual(claude.context7, { type: 'http', url: 'https://mcp.context7.com/mcp' });
  assert.deepEqual(claude.playwright.args[0], '-y');
  assert.match(claude.playwright.args[1], /@\d+\.\d+\.\d+$/);
  assert.deepEqual(claude.tracker, { type: 'http', url: 'https://mcp.example.com/mcp', headers: { Authorization: 'Bearer ${TRACKER_TOKEN}' } });
  assert.deepEqual(claude.database, { command: 'run-database', args: ['--read-only'], env: { DATABASE_URL: '${DATABASE_URL}' } });

  const cursor = readJson(path.join(project, '.cursor/mcp.json')).mcpServers;

  assert.deepEqual(cursor.tracker, { url: 'https://mcp.example.com/mcp', headers: { Authorization: 'Bearer ${env:TRACKER_TOKEN}' } });
  assert.deepEqual(cursor.database.env, { DATABASE_URL: '${env:DATABASE_URL}' });

  const opencode = readJson(path.join(project, 'opencode.json'));

  assert.equal(opencode.theme, 'own');
  assert.deepEqual(opencode.mcp.tracker, { type: 'remote', url: 'https://mcp.example.com/mcp', headers: { Authorization: 'Bearer {env:TRACKER_TOKEN}' } });
  assert.deepEqual(opencode.mcp.database, { type: 'local', command: ['run-database', '--read-only'], environment: { DATABASE_URL: '{env:DATABASE_URL}' } });

  const codex = readProject(project, '.codex/config.toml');

  assert.ok(codex.startsWith(toml));
  assert.ok(codex.includes('\n[mcp_servers.tracker]\nurl = "https://mcp.example.com/mcp"\nbearer_token_env_var = "TRACKER_TOKEN"\n'));
  assert.ok(codex.includes('\n[mcp_servers.database]\ncommand = "run-database"\nargs = ["--read-only"]\nenv_vars = ["DATABASE_URL"]\n'));

  assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /nothing to change/);
  setUp(project, 'mcp: { sets: [] }\n');
  assert.deepEqual(files.slice(0, 3).map(file => readProject(project, file)), [before[0], `${before[1]}\n`, before[2]]);
  assert.equal(hasFile(project, '.cursor/mcp.json'), false);
  assert.ok(Object.keys(readParts(project)).every(id => !id.includes('#server:')));
});

test('a server that the project already has stays, unless the user agrees', t => {
  const { project } = installExtension(t, 'empty');
  const own = { mcpServers: { context7: { command: 'own' } } };

  writeFiles(project, { '.mcp.json': own, '.codex/config.toml': '[mcp_servers."context7"]\ncommand = "own"\n' });
  const output = setUp(project, 'mcp: { sets: [docs] }\n');

  assert.ok(output.includes('Not changed, because it contains your changes: the MCP server "context7" in .mcp.json'));
  assert.ok(output.includes('Not changed, because it contains your changes: the MCP server "context7" in .codex/config.toml'));
  assert.deepEqual(readJson(path.join(project, '.mcp.json')), own);
  assert.equal(readJson(path.join(project, 'opencode.json')).mcp.context7.type, 'remote');

  aiFactory(project, ['flow', 'init'], toAnswers('', 'y', 'n', 'y'));
  assert.equal(readJson(path.join(project, '.mcp.json')).mcpServers.context7.type, 'http');
  assert.equal(readProject(project, '.codex/config.toml'), '[mcp_servers."context7"]\ncommand = "own"\n');
});

test('an update changes the servers after a change of flow.yaml', t => {
  const { project } = installExtension(t, 'empty');

  setUp(project, 'mcp: { sets: [docs] }\n');
  writeFiles(project, { [flowFile]: 'mcp: { sets: [browser] }\n' });
  aiFactory(project, ['flow', 'update', '--no-download', '--defaults']);

  for (const file of files) {
    assert.match(readProject(project, file), /playwright/, file);
    assert.doesNotMatch(readProject(project, file), /context7/, file);
  }
});

test('the agents get a rule for the two browser servers only when the project has both', t => {
  const { project } = installExtension(t, 'empty');
  const rule = /Use `chrome-devtools` only for/;

  setUp(project, 'mcp: { sets: [browser, browser-diagnostics] }\n');
  assert.match(readProject(project, 'AGENTS.md'), rule);
  assert.match(aiFactory(project, ['flow', 'init', '--defaults']), /nothing to change/);

  for (const sets of ['browser', 'browser-diagnostics', '']) {
    setUp(project, `mcp: { sets: [${sets}] }\n`);
    assert.doesNotMatch(readProject(project, 'AGENTS.md'), rule, sets);
  }
});

test('a new settings file of opencode has the key that opencode adds itself', t => {
  const { project } = installExtension(t, 'empty');

  setUp(project, 'mcp: { sets: [docs] }\n');
  assert.deepEqual(Object.keys(readJson(path.join(project, 'opencode.json'))), ['$schema', 'mcp']);
  setUp(project, 'mcp: { sets: [] }\n');
  assert.equal(hasFile(project, 'opencode.json'), false);
});

test('a new agent keeps the servers that ai-factory writes in the same run', t => {
  const { project } = installExtension(t, 'empty');

  aiFactory(project, ['init', '--agents', 'claude', '--skills', 'aif-plan', '--mcp', 'filesystem']);
  // Item 1 selects Claude Code and Cursor. ai-factory then writes its own server for Cursor.
  aiFactory(project, ['flow', 'init'], toAnswers('1', '1,4', '8', '1', '', 'y'));
  assert.deepEqual(readFlow(project).mcp.sets, ['docs']);

  for (const file of ['.mcp.json', '.cursor/mcp.json']) {
    assert.deepEqual(Object.keys(readJson(path.join(project, file)).mcpServers).toSorted(), ['context7', 'filesystem'], file);
  }
});

test('init refuses a settings file that it cannot read', t => {
  const { project } = installExtension(t, 'empty');
  const cases = [
    ['opencode.json', '{\n  // Comment\n}\n', /opencode\.json is not correct JSON, or it contains comments/],
    ['.mcp.json', '{ "mcpServers": [] }', /must contain a group of names in "mcpServers"/],
    ['.codex/config.toml', 'mcp_servers.a.command = "a"\n', /without a table/],
  ];

  for (const [file, text, message] of cases) {
    writeFiles(project, { [flowFile]: 'mcp: { sets: [docs] }\n', [file]: text });
    const result = tryAiFactory(project, ['flow', 'init', '--defaults']);

    assert.equal(result.code, 1, file);
    assert.match(result.output, message);
    assert.equal(readProject(project, file), text);
    writeFiles(project, { [file]: file.endsWith('.json') ? '{}' : '' });
  }
});

test('a change in the TOML file keeps the other tables and comments', () => {
  const { read, replace } = findSettingsFile('.codex/config.toml');
  const text = [
    'model = "a"', '', '[mcp_servers.docs]', 'command = "x"', '', '[mcp_servers.docs.env]', 'A = "1"', '',
    '# Other', '[mcp_servers.docs-2]', 'command = "y"', '', '[[list]]', 'z = 1', '',
  ].join('\n');

  assert.equal(read(text, 'docs'), '[mcp_servers.docs]\ncommand = "x"\n\n[mcp_servers.docs.env]\nA = "1"\n');
  assert.equal(read(text, 'other'), null);
  const rest = '# Other\n[mcp_servers.docs-2]\ncommand = "y"\n\n[[list]]\nz = 1\n';

  assert.equal(replace(text, 'docs', '[mcp_servers.docs]\nurl = "u"\n'), `model = "a"\n\n[mcp_servers.docs]\nurl = "u"\n\n${rest}`);
  assert.equal(replace(text, 'docs', null), `model = "a"\n\n${rest}`);
  assert.equal(replace('[mcp_servers.docs]\nurl = "u"\n', 'docs', null), null);
});
