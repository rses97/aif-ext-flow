import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { bundleYaml } from '../build/third-party.mjs';
import { changeConfigText, createConfigText, createDefaultConfig, parseConfig } from '../src/config.mjs';
import { repoRoot } from './support/sandbox.mjs';

const errorOf = text => {
  try {
    parseConfig(text);
  } catch (error) {
    return error.message;
  }

  return assert.fail('The configuration has no error.');
};

test('an empty file and an empty key give the default values', () => {
  const config = createDefaultConfig();

  assert.equal(config.git.flow, 'staged');
  assert.deepEqual(config.git.branches, { production: 'main', integration: 'integration', qa: 'staging' });
  assert.deepEqual(config.auto, { fix_rounds: 3, budget: null });
  assert.deepEqual([config.checks, config.areas, config.finish, config.git.push], [[], {}, [], false]);

  for (const text of ['# only a comment\n', 'git:\nchecks:\nauto:\n', 'git:\n  branches:\n']) {
    assert.deepEqual(parseConfig(text).config, config, text);
  }
});

test('the reader accepts each documented form', () => {
  const { config } = parseConfig(`
git: { flow: simple, branches: { production: trunk, qa: null }, push: true, draft_request: true }
checks:
  - &unit { name: test, run: 'make test', proves: behaviour }
areas:
  api: { paths: ['apps/api/**'], checks: [*unit] }
finish: [{ run: make docs }, { instruction: Update the notes. }]
auto: off
`);

  assert.equal(config.git.branches.production, 'trunk');
  assert.equal(config.git.branches.qa, null);
  assert.deepEqual(config.areas.api, { paths: ['apps/api/**'], skills: [], checks: config.checks });
  assert.deepEqual(config.finish[0], { run: 'make docs', instruction: null });
  assert.equal(config.auto, 'off');
});

const incorrect = [
  ['git:\n  flw: staged', 2, '"git.flw" is not a known key. The known keys here are: flow, branches'],
  ['other: 1', 1, '"other" is not a known key'],
  ['git:\n  flow: big', 2, '"git.flow" must be one of these values: staged, simple, own'],
  ['git:\n  push: yes', 2, '"git.push" must be "true" or "false"'],
  ['git:\n  branches:\n    production: "a b"', 3, '"git.branches.production" must be a correct Git branch name'],
  ['git:\n  branches:\n    qa: main', 2, '"git.branches" must contain a different name for each role'],
  ['git:\n  branch_names: "("', 2, '"git.branch_names" must be "conventional" or a correct regular expression'],
  ['git:\n  flow: own', 1, '"git.rules" is necessary when "git.flow" is "own"'],
  ['git:\n  draft_request: true', 2, '"git.draft_request" needs "git.push: true"'],
  ['checks: test', 1, '"checks" must be a list'],
  ['checks:\n  - name: test\n    proves: behaviour', 2, '"checks[1].run" is necessary'],
  ['checks:\n  - { name: a, run: a, proves: style }\n  - { name: a, run: b, proves: style }', 3, '"checks[2].name" repeats the name "a"'],
  ['areas:\n  web: {}', 2, '"areas.web.paths" is necessary'],
  ['areas:\n  web: { paths: [] }', 2, '"areas.web.paths" must have one item or more'],
  ['areas:\n  web:\n    paths: ["../web/**"]', 3, '"areas.web.paths[1]" must be a path inside the project'],
  ['areas:\n  a/b: { paths: [a] }', 2, '"areas.a/b" must be a name without "/"'],
  ['areas:\n  web: { paths: ["!a"] }', 2, '"areas.web.paths[1]" must not start with "!"'],
  ['rules:\n  max_lines: 1.5', 2, '"rules.max_lines" must be a whole number that is more than 0'],
  ['mcp:\n  sets: [tracker]', 2, '"mcp.sets[1]" must be one of these values: docs, browser, browser-diagnostics'],
  ['mcp:\n  servers:\n    a b: { command: a }', 3, '"mcp.servers.a b" must start with a letter'],
  ['mcp:\n  servers:\n    servers: { command: a }', 3, '"mcp.servers.servers" has a different meaning in opencode'],
  ['mcp:\n  servers:\n    a: { command: a, url: "https://a.example" }', 3, '"mcp.servers.a" must contain "command" or "url", but not both'],
  ['mcp:\n  servers:\n    a: { url: "https://a.example", env: [A] }', 3, '"mcp.servers.a" can contain "args" and "env" only with "command"'],
  ['mcp:\n  servers:\n    a: { command: a, token: A }', 3, '"mcp.servers.a" can contain "token" only with "url"'],
  ['mcp:\n  servers:\n    a: { url: "https://me:x@a.example" }', 3, '"mcp.servers.a.url" must not contain a password'],
  ['mcp:\n  servers:\n    a: { url: a.example }', 3, '"mcp.servers.a.url" must be an address'],
  ['mcp:\n  servers:\n    a: { command: a, env: [A=secret-1] }', 3, '"mcp.servers.a.env[1]" must be the name of an environment variable'],
  ['finish:\n  - { run: a, instruction: b }', 2, '"finish[1]" must contain "run" or "instruction", but not both'],
  ['auto: 5', 1, '"auto" must be a group of keys or "off"'],
  ['auto:\n  fix_rounds: 0', 2, '"auto.fix_rounds" must be a whole number that is more than 0'],
  ['- a', 1, 'The file must be a group of keys'],
  ['git: {', 1, 'The YAML text is incorrect'],
  ['git:\n  flow: simple\n  flow: staged', 3, 'The YAML text is incorrect'],
];

for (const [text, line, message] of incorrect) {
  test(`an error names the key and the line: ${message}`, () => {
    const found = errorOf(text);

    assert.ok(found.includes(`.ai-factory/flow.yaml:${line}: ${message}`), found);
  });
}

test('one error lists all problems in the order of the lines', () => {
  const lines = errorOf('auto: 5\ngit:\n  flw: 1\n  push: 2').split('\n');

  assert.deepEqual(lines.map(line => line.split(':')[1]), ['1', '3', '4']);
});

test('a new file contains the same configuration', () => {
  const config = createDefaultConfig();

  config.checks = [{ name: 'test', run: 'make "test" # all', proves: 'behaviour' }];
  assert.deepEqual(parseConfig(createConfigText(config)).config, config);
  const simple = structuredClone(config);

  simple.git.flow = 'simple';
  assert.doesNotMatch(createConfigText(simple), /integration|staging/);
});

test('a change keeps the comments and the other lines of the user', () => {
  const text = `# Our settings
git:
  flow: staged # We release each month.
  # The server is old.
  host: gitlab

checks:
  # Slow, but necessary.
  - { name: test, run: 'make test', proves: behaviour }
`;
  const existing = parseConfig(text);

  assert.equal(changeConfigText(existing, structuredClone(existing.config)), text);

  const next = structuredClone(existing.config);

  next.git.flow = 'simple';
  next.git.branches.production = 'trunk';
  next.auto = 'off';
  const changed = changeConfigText(existing, next);

  assert.deepEqual(parseConfig(changed).config, next);

  for (const line of ['# Our settings', 'flow: simple # We release each month.', '# The server is old.', '# Slow, but necessary.', "run: 'make test'"]) {
    assert.ok(changed.includes(line), `${line}\n---\n${changed}`);
  }
});

test('a change works in a file with empty keys', () => {
  for (const text of ['', '# note\n', 'git:\n', 'auto: off\n']) {
    const existing = parseConfig(text);
    const next = structuredClone(existing.config);

    next.git.branches.production = 'trunk';
    next.auto = { fix_rounds: 5, budget: 2.5 };
    assert.deepEqual(parseConfig(changeConfigText(existing, next)).config, next, text);
  }
});

test('the included parser is the version in package.json, with its licence', async () => {
  const file = readFileSync(path.join(repoRoot, 'third-party/yaml.mjs'), 'utf8');

  assert.equal(file, await bundleYaml(), 'Run "npm run third-party".');
  assert.match(file, /Permission to use, copy, modify, and\/or distribute this software/);
});
