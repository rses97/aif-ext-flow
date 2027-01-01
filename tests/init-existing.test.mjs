import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CONTEXT_FILE, installExtension, readFlow, readParts, readProject, UPSTREAM_SKILLS } from './support/flow.mjs';
import { aiFactory, git, createTempDir, readJson, snapshot, tryAiFactory, writeFiles } from './support/sandbox.mjs';

test('init keeps all text of an existing project', t => {
  const { project } = installExtension(t, 'typescript');

  writeFiles(project, {
    'AGENTS.md': '# Our map\n\nText of the project.',
    'CLAUDE.md': '# Claude\r\n\r\nUse short names.\r\n',
    '.gitignore': 'node_modules/\n',
    [CONTEXT_FILE]: 'Our own global rules.\n',
    '.ai-factory/rules/base.md': 'A rule.\n',
  });
  const output = aiFactory(project, ['flow', 'init', '--defaults']);

  assert.ok(readProject(project, 'AGENTS.md').startsWith('# Our map\n\nText of the project.\n\n<!-- aif-ext-flow:start -->\n'));
  assert.equal(readProject(project, 'CLAUDE.md'), '@AGENTS.md\r\n\r\n# Claude\r\n\r\nUse short names.\r\n');
  assert.ok(readProject(project, '.gitignore').startsWith('node_modules/\n\n# aif-ext-flow:start\n'));
  assert.equal(readProject(project, CONTEXT_FILE), 'Our own global rules.\n');
  assert.ok(output.includes(`Not changed, because it contains your changes: ${CONTEXT_FILE}`));
  assert.equal(readParts(project)[CONTEXT_FILE], null);
  assert.equal(readProject(project, '.ai-factory/rules/base.md'), 'A rule.\n');
});

test('init does not add a second import of AGENTS.md', t => {
  const { project } = installExtension(t, 'empty');

  writeFiles(project, { 'AGENTS.md': 'Map.\n', 'CLAUDE.md': 'See @AGENTS.md for the map.\n' });
  aiFactory(project, ['flow', 'init', '--defaults']);
  assert.equal(readProject(project, 'CLAUDE.md'), 'See @AGENTS.md for the map.\n');

  // One file with two names must not import itself.
  rmSync(path.join(project, 'CLAUDE.md'));
  symlinkSync('AGENTS.md', path.join(project, 'CLAUDE.md'));
  aiFactory(project, ['flow', 'init', '--defaults']);
  assert.doesNotMatch(readProject(project, 'AGENTS.md'), /@AGENTS\.md/);
});

test('init reads the host, the main branch and the package manager from the project', t => {
  const { project } = installExtension(t, 'typescript');

  git(project, ['remote', 'add', 'origin', 'git@gitlab.example.com:team/github-tools.git']);
  git(project, ['switch', '--quiet', '--create', 'trunk']);
  const manifest = readJson(path.join(project, 'package.json'));

  writeFiles(project, {
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    'package.json': { ...manifest, scripts: { lint: 'x', test: 'echo "Error: no test specified" && exit 1', 'test:watch': 'x' } },
  });
  aiFactory(project, ['flow', 'init', '--defaults']);
  const { git: settings, checks } = readFlow(project);

  assert.equal(settings.host, 'gitlab');
  assert.equal(settings.branches.production, 'trunk');
  assert.deepEqual(checks, [{ name: 'lint', run: 'pnpm run lint', proves: 'style' }]);
});

test('init adds the missing upstream skills, and keeps the MCP servers of the project', t => {
  const { project } = installExtension(t, 'empty');

  aiFactory(project, ['init', '--agents', 'claude,cursor', '--skills', 'aif-plan,aif-docs', '--mcp', 'playwright,chrome-devtools']);
  aiFactory(project, ['flow', 'init', '--defaults']);

  for (const { id, installedSkills, mcp } of readJson(path.join(project, '.ai-factory.json')).agents) {
    assert.deepEqual(installedSkills.toSorted(), UPSTREAM_SKILLS.toSorted(), id);
    assert.deepEqual([mcp.playwright, mcp.chromeDevtools, mcp.github], [true, true, false], id);
  }
});

test('init stops at an incorrect file and changes nothing', t => {
  const { project } = installExtension(t, 'empty');
  const cases = [
    ['.ai-factory/flow.yaml', 'git:\n  flw: staged\n', /flow\.yaml:2: "git\.flw" is not a known key/],
    ['AGENTS.md', '<!-- aif-ext-flow:start -->\nText\n', /AGENTS\.md must contain/],
    ['.ai-factory/flow-files.json', '{', /flow-files\.json is incorrect/],
  ];

  for (const [file, text, message] of cases) {
    writeFiles(project, { [file]: text });
    const before = snapshot(project);
    const result = tryAiFactory(project, ['flow', 'init', '--defaults']);

    assert.equal(result.code, 1);
    assert.match(result.output, message);
    assert.doesNotMatch(result.output, /\n\s+at /);
    assert.deepEqual(snapshot(project), before);
    rmSync(path.join(project, file));
  }
});

test('init refuses a link that leads outside the project', t => {
  const { project } = installExtension(t, 'empty');
  const outside = createTempDir(t);

  writeFiles(outside, { 'file.md': 'Outside.\n' });
  mkdirSync(path.join(outside, 'folder'));
  const links = [
    ['AGENTS.md', 'file.md'],
    ['CLAUDE.md', 'missing.md'],
    ['.ai-factory/skill-context', 'folder'],
  ];
  const before = snapshot(outside);

  for (const [file, target] of links) {
    symlinkSync(path.join(outside, target), path.join(project, file));
    const result = tryAiFactory(project, ['flow', 'init', '--defaults']);

    assert.equal(result.code, 1, file);
    assert.match(result.output, /is a link to a place outside the project, or a broken link/);
    assert.deepEqual(snapshot(outside), before);
    assert.deepEqual(readdirSync(outside).toSorted(), ['file.md', 'folder']);
    rmSync(path.join(project, file));
  }
});
