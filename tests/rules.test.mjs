import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createMatcher } from '../src/patterns.mjs';
import { copyProject, git, repoRoot, tryNode, writeFiles } from './support/sandbox.mjs';

const script = path.join(repoRoot, 'scripts/rules.mjs');

const settings = `
git: { flow: simple }
checks:
  - { name: test, run: make test, proves: behaviour }
areas:
  web:
    paths: ['apps/web/**']
    skills: [web-forms]
    checks: [{ name: test, run: make test-web, proves: behaviour }]
  api:
    paths: ['apps/api/**']
    checks: [{ name: test, run: make test-api, proves: behaviour }]
`;

const rule = (title, header = '') => `${header && `---\n${header}\n---\n\n`}# ${title}\n\n- Do it.\n`;

function commitAll(project) {
  git(project, ['add', '--all']);
  git(project, ['commit', '--quiet', '--message', 'test']);
}

function createProject(t) {
  const project = copyProject(t, 'monorepo');

  writeFiles(project, {
    '.ai-factory/flow.yaml': settings,
    '.ai-factory/RULES.md': rule('Main'),
    '.ai-factory/rules/errors.md': rule('Errors', 'when: you add an error message'),
    '.ai-factory/rules/make.md': rule('Make', 'paths: [Makefile]'),
    '.ai-factory/areas/web/rules/rows.md': rule('Rows', "when: you change a row\npaths: ['**/*-row.js']"),
    '.ai-factory/areas/web/rules/style.md': rule('Style'),
    '.ai-factory/areas/api/rules/orders.md': rule('Orders'),
    '.claude/skills/web-forms/SKILL.md': 'Skill.\n',
    '.ai-factory.json': { agents: [{ id: 'claude', skillsDir: '.claude/skills' }] },
  });
  commitAll(project);

  return project;
}

function show(project, args = [], folder = '.') {
  const { code, output } = tryNode(path.join(project, folder), [script, ...args]);

  assert.equal(code, 0, output);

  return output;
}

const listed = output => [...output.matchAll(/^- (\S+\.md)(?!:)/gm)].map(match => match[1].replace('.ai-factory/', ''));

const shared = ['RULES.md', 'rules/errors.md'];
const web = [...shared, 'areas/web/rules/rows.md', 'areas/web/rules/style.md'];
const api = [...shared, 'areas/api/rules/orders.md'];

test('a change in one area lists the shared rules and the rules of this area', t => {
  const project = createProject(t);

  writeFiles(project, { 'apps/web/src/order-row.js': 'export {};\n' });
  const output = show(project);

  assert.deepEqual(listed(output), web);
  assert.match(output, /^Changed files after main: 1$/m);
  assert.match(output, /^Areas: web$/m);
  assert.match(output, /rows\.md - you change a row$/m);
  assert.match(output, /^- web-forms$/m);
  assert.match(output, /^- test \(behaviour\): make test\n- web, test \(behaviour\): make test-web$/m);
  assert.doesNotMatch(output, /api/);
});

test('the shared skills have a condition and paths, and an area replaces the condition', t => {
  const project = createProject(t);
  const skills = `skills:
  - { name: diagrams, when: a page needs a picture, paths: ['**/*.md'] }
  - { name: review-style, when: you examine a change }
  - { name: web-forms, when: you change a form }
`;

  writeFiles(project, { '.ai-factory/flow.yaml': settings + skills });
  const listSkills = args => /^Skills\..*:\n((?:- .*\n)+)/m.exec(show(project, args))[1].trim().split('\n');

  assert.deepEqual(listSkills(['README.md']), [
    '- diagrams - a page needs a picture', '- review-style - you examine a change', '- web-forms - you change a form',
  ]);
  assert.deepEqual(listSkills(['apps/web/src/new.js']), ['- review-style - you examine a change', '- web-forms']);
  assert.match(show(project, ['--map']), /\nShared skills:\n- diagrams - a page needs a picture \(\*\*\/\*\.md\)\n[\s\S]*Area web .*\n[\s\S]*Skills: web-forms\n/);

  writeFiles(project, { '.ai-factory/flow.yaml': `${settings}${skills}  - { name: web-forms, paths: [none] }\n` });
  assert.match(tryNode(project, [script]).output, /repeats the name "web-forms"/);

  writeFiles(project, { '.ai-factory/flow.yaml': `${settings}skills: [{ name: web-forms, paths: [none] }, { name: missing }]\n` });
  assert.deepEqual(tryNode(project, [script, '--check']).output.trim().split('\n'), [
    'The list "skills": The pattern "none" selects no file.', 'The list "skills": The skill "missing" is not installed.',
  ]);
});

test('the paths select the rules before a change', t => {
  const project = createProject(t);
  const cases = [
    [[], shared],
    [['README.md'], shared],
    [['Makefile'], [...shared, 'rules/make.md']],
    [['apps/web/src/new-file.js'], [...shared, 'areas/web/rules/style.md']],
    [['apps/web/src/order-row.js', 'README.md'], web],
    [['apps/web'], web],
    [['apps/api/'], api],
    [['apps'], [...web, 'areas/api/rules/orders.md']],
  ];

  for (const [args, expected] of cases) {
    assert.deepEqual(listed(show(project, args)), expected, args.join(' '));
  }

  assert.match(show(project), /Give the paths that you will change/);
  // The script can start in a folder of the project.
  assert.deepEqual(listed(show(project, ['orders/new.py'], 'apps/api')), api);
});

test('the script finds commits, staged files, new files, deleted files and moved files', t => {
  const project = createProject(t);
  const changes = {
    commit() {
      writeFiles(project, { 'apps/api/orders/ü b.py': '\n' }); commitAll(project);
    },
    staged() {
      writeFiles(project, { 'apps/api/pyproject.toml': '\n' }); git(project, ['add', '--all']);
    },
    untracked() {
      writeFiles(project, { 'apps/api/new.py': '\n' });
    },
    deleted() {
      rmSync(path.join(project, 'apps/api/pyproject.toml'));
    },
    moved() {
      git(project, ['mv', 'apps/api/pyproject.toml', 'moved.toml']);
    },
  };

  for (const [name, change] of Object.entries(changes)) {
    git(project, ['switch', '--quiet', '--create', name, 'main']);
    change();
    assert.deepEqual(listed(show(project)), api, name);
    git(project, ['reset', '--quiet', '--hard']);
    git(project, ['clean', '--quiet', '-d', '--force']);
  }
});

test('the base branch comes from the configuration', t => {
  const project = createProject(t);

  git(project, ['switch', '--quiet', '--create', 'integration']);
  writeFiles(project, { 'apps/api/new.py': '\n' });
  commitAll(project);
  git(project, ['switch', '--quiet', '--create', 'feature/row']);
  writeFiles(project, { 'apps/web/src/order-row.js': '\n' });
  commitAll(project);

  assert.deepEqual(listed(show(project)), [...web, 'areas/api/rules/orders.md']);
  assert.deepEqual(listed(show(project, ['--base', 'integration'])), web);
  writeFiles(project, { '.ai-factory/flow.yaml': settings.replace('flow: simple', 'flow: staged') });
  assert.match(show(project), /^Changed files after integration: 2$/m);
  // A project can use "staged" before the integration branch exists.
  git(project, ['branch', '--quiet', '-D', 'integration']);
  assert.match(show(project), /^Changed files after main: 3$/m);
  git(project, ['branch', '--quiet', '-D', 'main']);
  assert.match(show(project), /^Changed files without a commit: 1\. No base branch exists\.$/m);
});

test('the copy of the remote branch is more important than the local branch', t => {
  const project = createProject(t);

  git(project, ['update-ref', 'refs/remotes/origin/main', 'main']);
  writeFiles(project, { 'apps/api/new.py': '\n' });
  commitAll(project);
  assert.match(show(project), /^Changed files after origin\/main: 1$/m);
});

test('a rule with an incorrect header stays visible', t => {
  const project = createProject(t);

  writeFiles(project, { '.ai-factory/areas/web/rules/rows.md': rule('Rows', 'when: rows\npath: [a]') });
  const output = show(project, ['apps/web/src/other.js']);

  assert.deepEqual(listed(output), web);
  assert.match(output, /Tell the user about these problems:\n- \.ai-factory\/areas\/web\/rules\/rows\.md:3: "path" is not a known key/);
  assert.deepEqual(listed(show(project, ['apps/api/new.py'])), api);
});

test('--check finds each problem', t => {
  const project = createProject(t);

  assert.match(show(project, ['--check']), /The rules are correct\. Number of files: 6\./);
  writeFiles(project, {
    '.ai-factory/flow.yaml': `${settings.replace('[web-forms]', '[web-forms, missing]').replace("'apps/api/**'", "'apps/api/**', 'apps/none/**'")}rules: { max_lines: 9 }\n`,
    '.ai-factory/rules/errors.md': `# Errors\n${'\n- Line.'.repeat(9)}\n`,
    '.ai-factory/rules/empty.md': '\n',
    '.ai-factory/rules/header.md': rule('Header', 'paths: text'),
    '.ai-factory/rules/links.md': [
      '[a](missing.md) [b](errors.md#x) [c](https://example.com/x) [d](#here) [e](/Makefile "Title") `[f](code.md)`',
      '[g](<../with space.md>) [h](/missing)', '```', '[i](block.md)', '```', '',
    ].join('\n'),
    '.ai-factory/areas/web/rules/rows.md': rule('Rows', "paths: ['apps/api/**']"),
    '.ai-factory/areas/old/rules/a.md': rule('Old'),
    '.ai-factory/patches/2026-01-01-10.00.md': '# Lesson\n\n**Rule:** .ai-factory/rules/gone.md\n',
  });
  const { code, output } = tryNode(project, [script, '--check']);

  assert.equal(code, 1);
  assert.deepEqual(output.trim().replaceAll('.ai-factory/', '').split('\n'), [
    'rules/empty.md: The file is empty.',
    'rules/errors.md: The file has 11 lines, and the maximum is 9. Follow extensions/aif-workflow/guides/size-limits.md.',
    'rules/header.md:2: "paths" must be a list.',
    'rules/links.md: The link "missing.md" leads to no file.',
    'rules/links.md: The link "../with space.md" leads to no file.',
    'rules/links.md: The link "/missing" leads to no file.',
    'areas/web/rules/rows.md: The pattern "apps/api/**" selects no file of the area "web".',
    'Area "web": The skill "missing" is not installed.',
    'Area "api": The pattern "apps/none/**" selects no file.',
    'areas/old: The area "old" is not in flow.yaml, so no agent reads its rules.',
    'patches/2026-01-01-10.00.md: The rule "rules/gone.md" does not exist.',
  ]);
});

test('the topics of the architecture are in the list before the rules', t => {
  const project = createProject(t);

  writeFiles(project, {
    '.ai-factory/ARCHITECTURE.md': rule('Architecture'),
    '.ai-factory/architecture/data.md': rule('Data', "when: you change a table\npaths: ['apps/api/**']"),
    '.ai-factory/architecture/start.md': rule('Start', 'when: you change the start of the program'),
  });
  const own = ['ARCHITECTURE.md', 'architecture/data.md', 'architecture/start.md'];

  assert.deepEqual(listed(show(project, ['apps/api/new.py'])), [...own, ...api]);
  assert.deepEqual(listed(show(project, ['README.md'])), ['ARCHITECTURE.md', 'architecture/start.md', ...shared]);
  assert.match(show(project, ['--check']), /Number of files: 9\./);

  writeFiles(project, {
    '.ai-factory/architecture/start.md': rule('Start'),
    // A tree of folders has many short lines.
    '.ai-factory/architecture/data.md': `${rule('Data', 'when: you change a table')}${'- a\n'.repeat(300)}`,
  });
  assert.equal(tryNode(project, [script, '--check']).output.trim(), '.ai-factory/architecture/start.md: The header has no "when", so each change must read the file.');

  // The user can move the file, and the folder of the topics is always next to it.
  writeFiles(project, { '.ai-factory/config.yaml': 'paths: { architecture: docs/structure.md }\n', 'docs/structure.md': '# S\n', 'docs/architecture/a.md': '# A\n' });
  assert.deepEqual(listed(show(project, ['README.md'])), ['docs/structure.md', 'docs/architecture/a.md', ...shared]);
});

test('--check finds each file for agents that is too large, and each one that no agent finds', t => {
  const project = createProject(t);
  const limits = 'rules: { max_characters: 100, max_agents_file_characters: 50 }\n';
  const text = size => `${'a'.repeat(size - 1)}\n`;

  writeFiles(project, {
    '.ai-factory/flow.yaml': settings + limits,
    'AGENTS.md': text(50),
    '.ai-factory/DESCRIPTION.md': text(100),
    '.ai-factory/rules/errors.md': `| a |${' '.repeat(200)}|\n| ${'-'.repeat(200)} |\n`,
    '.ai-factory/skill-context/aif-fix/SKILL.md': 'Read references/known.md.\n',
    '.ai-factory/skill-context/aif-fix/references/known.md': text(100),
  });
  assert.match(show(project, ['--check']), /The rules are correct/);

  writeFiles(project, {
    'AGENTS.md': text(51),
    '.ai-factory/DESCRIPTION.md': text(101),
    '.ai-factory/ARCHITECTURE.md': text(101),
    '.ai-factory/skill-context/global-skill-context.md': text(101),
    '.ai-factory/skill-context/aif-fix/references/lost.md': 'Text.\n',
  });
  const { code, output } = tryNode(project, [script, '--check']);
  const advice = 'Follow .ai-factory/extensions/aif-workflow/guides/size-limits.md.';

  assert.equal(code, 1);
  assert.deepEqual(output.trim().split('\n'), [
    `.ai-factory/ARCHITECTURE.md: The file has 101 characters, and the maximum is 100. ${advice}`,
    `AGENTS.md: The file has 51 characters, and the maximum is 50. ${advice}`,
    `.ai-factory/DESCRIPTION.md: The file has 101 characters, and the maximum is 100. ${advice}`,
    `.ai-factory/skill-context/global-skill-context.md: The file has 101 characters, and the maximum is 100. ${advice}`,
    '.ai-factory/skill-context/aif-fix/references/lost.md: .ai-factory/skill-context/aif-fix/SKILL.md does not name "references/lost.md", so no agent reads the file.',
  ]);
});

test('--map shows all rules, and --lessons shows the open and the general lessons', t => {
  const project = createProject(t);

  assert.match(show(project, ['--map']), /Shared rules:\n- .*RULES\.md\n[\s\S]*make\.md \(Makefile\)\n\nArea web \(apps\/web\/\*\*\):\n[\s\S]*Area api/);
  writeFiles(project, {
    '.ai-factory/patches/2026-01-01-10.00.md': '# Open\n\n## Problem\n',
    '.ai-factory/patches/2026-01-02-10.00.md': '# General\n\n**Rule:** `.ai-factory/rules/errors.md`\n**General:** yes\n',
    '.ai-factory/patches/2026-01-03-10.00.md': '# Closed\n\n**Rule:** none, single case\n',
  });
  const output = show(project, ['--lessons']);

  assert.equal(output, [
    'Lessons without a decision:', '- .ai-factory/patches/2026-01-01-10.00.md - Open', '',
    'General lessons:', '- .ai-factory/patches/2026-01-02-10.00.md - General', '',
  ].join('\n'));
  show(project, ['--check']);
});

test('incorrect calls give an error without a stack trace', t => {
  const project = createProject(t);
  const empty = copyProject(t, 'empty');
  const cases = [
    [project, ['--unknown'], /Unknown option/],
    [project, ['--map', '--check'], /do not work together/],
    [project, ['--base', 'main', 'Makefile'], /do not work together/],
    [project, ['--base', 'none'], /The base "none" does not exist/],
    [project, ['../other'], /is outside the project/],
    [empty, [], /flow\.yaml does not exist in this folder or above it/],
  ];

  for (const [folder, args, message] of cases) {
    const { code, output } = tryNode(folder, [script, ...args]);

    assert.equal(code, 1, args.join(' '));
    assert.match(output, message);
    assert.doesNotMatch(output, /\n\s+at /);
  }

  assert.match(show(project, ['--help']), /^Usage:/);
});

test('a project without a commit or without a repository works', t => {
  const project = copyProject(t, 'monorepo');

  writeFiles(project, { '.ai-factory/flow.yaml': settings });
  assert.match(show(project), /^Areas: web, api$/m);
  rmSync(path.join(project, '.git'), { recursive: true });
  assert.match(show(project, ['apps/web/a.js']), /^Areas: web$/m);
  assert.match(tryNode(project, [script]).output, /is not a Git repository/);
});

test('the patterns select files', () => {
  const cases = [
    ['apps/web/**', ['apps/web/a', 'apps/web/a/b', 'apps/web', 'apps/web/.env'], ['apps/web2/a', 'x/apps/web/a']],
    ['apps/web', ['apps/web/a/b'], ['apps/web2']],
    ['./apps/web/', ['apps/web/a'], ['apps/webs']],
    ['src/*', ['src/a'], ['src/a/b', 'src']],
    ['**/*.md', ['a.md', 'a/b.md'], ['a.mdx', 'amd']],
    ['a/**/b', ['a/b', 'a/x/y/b'], ['ab', 'a/xb']],
    ['a.{js,ts}', ['a.js', 'a.ts'], ['a.', 'abjs']],
    ['{a,b/{c,d}}/x', ['a/x', 'b/c/x', 'b/d/x'], ['b/x']],
    ['pages/[id]/(x)+.js', ['pages/[id]/(x)+.js'], ['pages/i/x.js']],
    ['file?.txt', ['file1.txt'], ['file.txt', 'file/.txt']],
  ];

  for (const [pattern, yes, no] of cases) {
    const matches = createMatcher([pattern]);

    for (const file of yes) {
      assert.equal(matches(file), true, `${pattern}: ${file}`);
    }

    for (const file of no) {
      assert.equal(matches(file), false, `${pattern}: ${file}`);
    }
  }
});
