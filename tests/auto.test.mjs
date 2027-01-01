import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { createPermissions } from '../src/auto-permissions.mjs';
import { parseConfig } from '../src/config.mjs';
import { formatGateBlock } from './support/gate-block.mjs';
import { commit, createProject, currentBranch, hashOf, runScript, tryScript, tryScriptWithInput } from './support/repository.mjs';
import { createTempDir, git, readJson, tryNode, writeFiles } from './support/sandbox.mjs';

const STATE_FILE = '.ai-factory/flow-state.json';
const PLAN_FILE = '.ai-factory/plans/work.md';
const EPIC_FILE = '.ai-factory/plans/epic-orders.md';
const EPIC_BRANCH = 'epic/orders';
const TEST_CHECK = { name: 'test', run: 'make test', proves: 'behaviour' };
const DECISION = 'Decision: a new column,\n  and not a new table\nReason: the code has one table\nIf incorrect: change one file\n';

const formatPlan = (...marks) => `# Plan\n\n${marks.map((mark, index) => `- [${mark}] Task ${index + 1}: Part ${index + 1}`).join('\n')}\n`;
const formatFeature = (number, after = 'none') => `### Feature ${number}: Part ${number}\n\n- Branch: feature/part-${number}\n- Depends on: ${after}\n- Result: a\n- Check: b\n`;

function flow(project, args, input = '') {
  const { code, output } = tryScriptWithInput(project, input, 'flow', ...args);

  assert.equal(code, 0, output);

  return output;
}

function assertRefused(project, args, message, input = '') {
  const readState = () => (existsSync(path.join(project, STATE_FILE)) ? readFileSync(path.join(project, STATE_FILE), 'utf8') : null);
  const before = readState();
  const { code, output } = tryScriptWithInput(project, input, 'flow', ...args);

  assert.equal(code, 1, output);
  assert.match(output, message);
  assert.doesNotMatch(output, /\n\s+at /);
  assert.equal(readState(), before);
}

const assertStep = (output, step) => assert.ok(output.includes(`\nNext step: ${step}. Read `), output);
const setPlan = (project, ...marks) => writeFiles(project, { [PLAN_FILE]: formatPlan(...marks) });

function startAuto(t, { settings = { flow: 'simple' }, ...groups } = {}) {
  const project = createProject(t, settings, { checks: [TEST_CHECK], ...groups });

  assert.match(flow(project, ['auto', 'start'], 'Add an export.\n'), /part 2 of the skill/);

  return project;
}

function startWork(t, groups, ...marks) {
  const project = startAuto(t, groups);

  runScript(project, 'branch', 'start', 'feature/export');
  assert.match(flow(project, ['start'], 'Add an export.\n'), /^Mode: auto\. The user cannot answer\./);
  setPlan(project, ...marks);
  flow(project, ['plan', PLAN_FILE]);

  return project;
}

function passGates(project) {
  for (const gate of ['verify', 'review']) {
    flow(project, ['gate', gate], formatGateBlock(gate, 'pass'));
  }
}

const failGate = (project, summary) => flow(project, ['gate', 'verify'], formatGateBlock('verify', 'fail').replace('A value is missing.', summary));

test('the run does not start without its conditions', t => {
  const start = (settings, groups, message, prepare = () => {}) => {
    const project = createProject(t, { flow: 'simple', ...settings }, { origin: false, ...groups });

    prepare(project);
    assertRefused(project, ['auto', 'start'], message, 'Add an export.\n');
  };

  start({}, {}, /no check that proves the behaviour/);
  start({}, { checks: [{ name: 'lint', run: 'make lint', proves: 'style' }] }, /no check that proves the behaviour/);
  start({}, { checks: [TEST_CHECK], auto: 'off' }, /"auto: off"/);
  start({}, { checks: [TEST_CHECK] }, /not clean/, project => writeFiles(project, { 'new.txt': 'x\n' }));

  const project = createProject(t, { flow: 'simple' }, { origin: false, areas: { web: { paths: ['web/**'], checks: [TEST_CHECK] } } });

  assertRefused(project, ['auto', 'start'], /request is empty/);
  assertRefused(project, ['report'], /no autonomous run/);
  assertRefused(project, ['decision'], /No autonomous run is open/, DECISION);
  flow(project, ['auto', 'start'], 'Add an export.\n');
  assertRefused(project, ['auto', 'start'], /already open/, 'Add an export.\n');
  assertRefused(project, ['auto', 'end'], /not complete/);
});

test('a small task ends with a report that starts with the decisions', t => {
  const project = startWork(t, {}, 'x');
  const start = hashOf(project, 'HEAD');

  assertRefused(project, ['decision'], /must have three parts/, 'Decision: a\nReason: b\n');
  flow(project, ['decision'], DECISION);
  const last = commit(project, 'feat: add the export', { 'file.txt': 'two\n' });

  passGates(project);
  assertRefused(project, ['auto', 'end'], /not complete/);
  assert.match(flow(project, ['close']), /Next step: run "flow\.mjs auto end"/);
  const report = flow(project, ['auto', 'end']);

  assert.match(report, /^Autonomous run: complete\nRequest:\nAdd an export\.\n\nDecisions/);
  assert.match(report, /1\. a new column, and not a new table\n {3}Reason: the code has one table\n {3}If it is incorrect: change one file\n {3}Branch: feature\/export/);
  assert.match(report, /Blocked:\nnone/);
  assert.ok(report.includes(`- feature/export: commits ${start.slice(0, 7)}..${last.slice(0, 7)}. Gates: verify pass, review pass`), report);
  assert.doesNotMatch(report, /Warning/);
  // The output can get lost, so the report stays.
  assert.equal(flow(project, ['report']), report);
  assert.match(flow(project, ['next']), /no open work/);
});

test('a blocked task does not stop the other tasks', t => {
  const project = startWork(t, {}, ' ', ' ');

  assertRefused(project, ['block', '3'], /no open task 3/, 'A key is missing.\n');
  assertRefused(project, ['block', '1'], /reason is empty/);
  writeFiles(project, { 'file.txt': 'half\n' });
  assertRefused(project, ['block', '1'], /not in a commit/, 'A key is missing.\n');
  commit(project, 'chore: save the incomplete work');

  const next = flow(project, ['block', '1'], 'The access key\nis missing.\n');

  assertStep(next, 'implement');
  assert.match(next, /Next task: Task 2: Part 2\nBlocked in an autonomous run:\n- Task 1: The access key is missing\.\n/);
  setPlan(project, ' ', 'x');
  const blocked = flow(project, ['next']);

  assertStep(blocked, 'blocked');
  assert.match(flow(project, ['auto', 'end']), /^Autonomous run: not complete\n[\s\S]*Blocked:\n- feature\/export: commits \w{7}\.\.\w{7}\. Nobody examined .*\n {2}- Task 1: The access key is missing\.\nTo continue, .*unblock/);

  // The user continues the work with questions.
  const continued = flow(project, ['next']);

  assertStep(continued, 'implement');
  assert.doesNotMatch(continued, /Mode: auto/);
  assert.match(continued, /Next task: Task 1[\s\S]*run "flow\.mjs unblock"/);
  assertRefused(project, ['block', '1'], /ask the user/, 'Again.\n');
  assert.doesNotMatch(flow(project, ['unblock']), /Blocked/);
  assertRefused(project, ['unblock'], /Nothing on this branch is blocked/);
});

test('the limits of the corrections block the work', t => {
  const project = startWork(t, { auto: { fix_rounds: 2 } }, 'x');
  const correct = number => commit(project, 'fix: correct it', { 'file.txt': `${number}\n` });

  correct(0);
  const first = failGate(project, 'Error 1.');

  assertStep(first, 'fix (verify)');
  failGate(project, 'Error 1.');
  correct(1);
  assertStep(failGate(project, 'Error 2.'), 'fix (verify)');
  correct(2);
  const last = failGate(project, 'Error 3.');

  assertStep(last, 'blocked');
  assert.match(last, /still blocked after 2 corrections/);

  flow(project, ['unblock']);
  correct(3);
  const repeated = failGate(project, 'Error 3.');

  assertStep(repeated, 'blocked');
  assert.match(repeated, /same error again after a correction: Error 3\./);
});

test('a problem before the first branch ends the run', t => {
  const project = startAuto(t);

  assert.match(flow(project, ['block'], 'The two sources contradict each other.\n'), /auto end/);
  const report = flow(project, ['auto', 'end']);

  assert.match(report, /^Autonomous run: not complete/);
  assert.match(report, /- Before the first branch: The two sources contradict each other\./);
});

function startEpic(t, settings, features) {
  const project = startAuto(t, { settings });

  runScript(project, 'branch', 'start', EPIC_BRANCH);
  writeFiles(project, { [EPIC_FILE]: `# Epic: Orders\n\n- Branch: ${EPIC_BRANCH}\n\n## Features\n\n${features.join('\n')}` });
  assertStep(flow(project, ['epic', EPIC_FILE]), 'epic, start feature 1');

  return project;
}

function completeFeature(project, number) {
  flow(project, ['feature']);
  assert.equal(currentBranch(project), `feature/part-${number}`);
  setPlan(project, 'x');
  flow(project, ['plan', PLAN_FILE]);
  commit(project, 'feat: add a part', { [`part-${number}.txt`]: 'x\n' });
  passGates(project);
  assertStep(flow(project, ['close']), `epic, merge feature ${number}`);
  runScript(project, 'branch', 'squash', `feature/part-${number}`, '--into', EPIC_BRANCH, '--message', 'feat: add a part');

  return flow(project, ['next']);
}

function blockFeature(project) {
  flow(project, ['feature']);

  return flow(project, ['block'], 'The access key is missing.\n');
}

for (const settings of [{ flow: 'staged' }, { flow: 'simple' }]) {
  test(`${settings.flow}: a blocked feature stays in its branch, and independent features continue`, t => {
    const project = startEpic(t, settings, [formatFeature(1), formatFeature(2, '1'), formatFeature(3)]);
    const shared = hashOf(project, 'main');

    const blocked = blockFeature(project);

    // The second feature needs the blocked one.
    assertStep(blocked, 'epic, start feature 3');
    assert.match(blocked, /^Mode: auto[\s\S]*- Feature 1: .*: blocked\n/);
    assertRefused(project, ['feature', '1'], /is blocked/);
    assertRefused(project, ['feature', '2'], /depends on work that is not merged/);
    assertRefused(project, ['auto', 'end'], /not complete/);
    const stopped = completeFeature(project, 3);

    assertStep(stopped, 'epic, stop feature 1');
    assert.match(stopped, /guides\/flow\/auto\.md and follow it\.$/m);
    const report = flow(project, ['auto', 'end']);

    assert.match(report, /^Autonomous run: not complete/);
    assert.match(report, /Epic: .*, in the branch epic\/orders\n- Feature 1: Part 1: blocked\n- Feature 2: Part 2: not started/);
    assert.equal(hashOf(project, 'main'), shared);
    assert.equal(git(project, ['ls-remote', '--heads', 'origin', 'epic/*', 'feature/*']), '');

    // With the user, the blocked feature is usual open work.
    assertStep(flow(project, ['next', '--epic', EPIC_FILE]), 'epic, continue feature 1');
  });
}

test('two blocked features in sequence stop the run', t => {
  const project = startEpic(t, { flow: 'staged' }, [formatFeature(1), formatFeature(2), formatFeature(3)]);

  assertStep(blockFeature(project), 'epic, start feature 2');
  assertStep(blockFeature(project), 'epic, stop feature 1, 2');
  assertRefused(project, ['feature', '3'], /the run must stop/);
  flow(project, ['auto', 'end']);
});

test('a run does not continue a different epic of the user', t => {
  const project = createProject(t, { flow: 'simple' }, { checks: [TEST_CHECK] });

  writeFiles(project, { [EPIC_FILE]: `# Epic: Orders\n\n- Branch: none\n\n## Features\n\n${[formatFeature(1), formatFeature(2)].join('\n')}` });
  flow(project, ['epic', EPIC_FILE]);
  flow(project, ['auto', 'start'], 'Add an export.\n');
  assert.match(flow(project, ['next']), /The run has no branch/);
  assertRefused(project, ['feature'], /the autonomous run does not include it/);
  runScript(project, 'branch', 'start', 'feature/export');
  flow(project, ['start'], 'Add an export.\n');
  setPlan(project, 'x');
  flow(project, ['plan', PLAN_FILE]);
  commit(project, 'feat: add the export', { 'file.txt': 'two\n' });
  passGates(project);
  assert.match(flow(project, ['close']), /run "flow\.mjs auto end"/);
  assert.match(flow(project, ['auto', 'end']), /^Autonomous run: complete/);
  assertStep(flow(project, ['next']), 'epic, start feature 1');
});

test('a complete epic ends the run, also after a stop between two steps', t => {
  const project = startEpic(t, { flow: 'simple' }, [formatFeature(1), formatFeature(2, '1')]);

  completeFeature(project, 1);
  // A stop during a feature: the next run is a new process with no memory.
  flow(project, ['feature']);
  setPlan(project, ' ', ' ');
  flow(project, ['plan', PLAN_FILE]);
  setPlan(project, 'x', ' ');
  writeFiles(project, { 'part-2.txt': 'half\n' });
  const resumed = flow(project, ['next']);

  assert.match(resumed, /^Mode: auto[\s\S]*1 of 2 tasks are complete\nNext task: Task 2[\s\S]*not in a commit: 1/);
  assertStep(resumed, 'implement');
  git(project, ['switch', '--quiet', EPIC_BRANCH]);
  assertStep(flow(project, ['next']), 'epic, continue feature 2');
  git(project, ['switch', '--quiet', 'feature/part-2']);
  setPlan(project, 'x', 'x');
  commit(project, 'feat: add a part');
  passGates(project);
  flow(project, ['close']);
  runScript(project, 'branch', 'squash', 'feature/part-2', '--into', EPIC_BRANCH, '--message', 'feat: add a part');
  assertStep(flow(project, ['next']), 'epic, close');
  assert.match(flow(project, ['close', '--epic', EPIC_FILE]), /auto end/);
  assert.match(flow(project, ['auto', 'end']), /^Autonomous run: complete/);
});

test('the report shows a change of a shared branch', t => {
  const project = startAuto(t);

  commit(project, 'feat: a mistake');
  assert.match(flow(project, ['auto', 'end', '--unfinished']), /Warning: these shared branches changed .*: main\./);
});

test('an open run makes no release', t => {
  const { code, output } = tryScript(startAuto(t), 'release', 'start', '--version', '1.0.0');

  assert.equal(code, 1);
  assert.match(output, /must not make a release/);
});

test('a change of flow.yaml during the run is refused', t => {
  const project = startWork(t, { finish: [{ run: 'make docs' }] }, 'x');
  const file = path.join(project, '.ai-factory/flow.yaml');

  writeFiles(project, { '.ai-factory/flow.yaml': readFileSync(file, 'utf8').replace('make docs', 'touch other.txt') });
  assertRefused(project, ['next'], /flow\.yaml changed after the start/);
  assertRefused(project, ['finish'], /flow\.yaml changed after the start/);
  assert.match(tryScript(project, 'branch', 'push').output, /flow\.yaml changed after the start/);
  flow(project, ['auto', 'end', '--unfinished']);
  assert.match(flow(project, ['report']), /not complete/);
});

test('the start script does not permit the decisions of the user', t => {
  const project = startWork(t, {}, 'x');
  const tryInRun = (...args) => tryNode(project, ['.ai-factory/extensions/aif-ext-flow/scripts/flow.mjs', ...args], { variables: { AIF_WORKFLOW_AUTO: '1' } });

  for (const args of [['auto', 'end', '--unfinished'], ['--unfinished', 'close'], ['--', 'unblock']]) {
    assert.match(tryInRun(...args).output, /Only the user decides this/);
  }

  assert.equal(tryInRun('next').code, 0);
});

test('an agent can delete only a file of the project that Git can restore', t => {
  const project = startWork(t, {}, 'x');
  const outside = createTempDir(t);

  writeFiles(outside, { 'other.txt': 'x\n' });
  const protectedFiles = ['.husky/pre-commit', '.mcp.json', 'lefthook.yml', 'sub/.claude/settings.json', '.Agents/skills/a/SKILL.md', 'own-hooks/pre-commit'];

  writeFiles(project, { 'src/new.txt': 'x\n', ...Object.fromEntries(protectedFiles.map(file => [file, 'x\n'])) });
  // Git follows the link, so the real folder is protected.
  symlinkSync('own-hooks', path.join(project, 'hooks-link'));
  git(project, ['config', 'core.hooksPath', 'hooks-link']);
  symlinkSync(outside, path.join(project, 'link'));

  for (const file of ['.ai-factory/flow.yaml', 'src/../.ai-factory/flow.yaml', '.git/HEAD', 'src', '.', path.join(outside, 'other.txt'), 'link/other.txt', ...protectedFiles]) {
    assertRefused(project, ['remove', file], /is not a file that this command can delete/);
  }

  assertRefused(project, ['remove', 'src/new.txt'], /not in a commit/);
  assertRefused(project, ['remove', 'none.txt'], /does not exist/);
  flow(project, ['remove', 'file.txt']);
  assert.ok(!existsSync(path.join(project, 'file.txt')));
});

test('an incorrect record of a run is refused', t => {
  const project = startWork(t, {}, 'x');
  const state = readJson(path.join(project, STATE_FILE));

  state.auto.works[0].start = '--output=file.txt';
  writeFiles(project, { [STATE_FILE]: state });
  assertRefused(project, ['report'], /is incorrect/);
});

const readPermissions = text => createPermissions(parseConfig(text).config).permissions;

test('the permission list contains the checks, and no push without a permission', () => {
  const checks = '{ name: test, run: "cd api && make test | tee log", proves: behaviour }, { name: units, run: "run-tests tests/*.txt", proves: behaviour }';
  const { allow, deny } = readPermissions(`git: { flow: simple }\nchecks: [${checks}]\n`);

  assert.ok(allow.includes('Bash(make test)') && allow.includes('Bash(tee log)'));
  assert.ok(!allow.some(rule => /push|release|^Bash$|Bash\(\*|Bash\(cd/.test(rule)), allow.join('\n'));

  for (const rule of ['Bash(git push *)', 'Bash(gh *)', 'Bash(git switch *)', 'Bash(git commit *)', 'Edit(./.ai-factory/flow.yaml)', 'Edit(./**/.claude/**)', 'Edit(./**/.agents/**)', 'Edit(./.git/**)', 'Edit(./.mcp.json)', 'Edit(./.husky/**)', 'Edit(./.config/lefthook-local.yml)', 'Edit(./.pre-commit-config.yaml)', 'Bash(git restore *)']) {
    assert.ok(deny.includes(rule), rule);
  }

  const open = readPermissions('git: { flow: staged, push: true, draft_request: true, host: github }\n');

  // "branch.mjs" does these things, and examines the branch and the repository.
  assert.ok(open.deny.includes('Bash(git push *)') && open.deny.includes('Bash(gh *)'));
  // A "*" in a check would permit each command with the same start.
  assert.ok(![...allow, ...open.allow].some(rule => /run-tests|git commit|gh |glab /.test(rule)));
});

// A small program with the name of Claude Code writes its arguments into a file.
test('the start command gives the prompt, the permission list and the budget', { skip: process.platform === 'win32' }, t => {
  const programs = createTempDir(t);
  const project = createProject(t, { flow: 'simple' }, { origin: false, checks: [TEST_CHECK, { name: 'units', run: 'run-tests tests/*.txt', proves: 'behaviour' }], auto: { budget: 2.5 } });
  const auto = (...args) => tryNode(project, ['.ai-factory/extensions/aif-ext-flow/scripts/auto.mjs', ...args], { variables: { PATH: `${programs}:${process.env.PATH}`, OUTPUT: path.join(programs, 'args.json') } });

  writeFiles(programs, { claude: `#!${process.execPath}\nrequire('node:fs').writeFileSync(process.env.OUTPUT, JSON.stringify(process.argv.slice(2).concat(process.env.AIF_WORKFLOW_AUTO)));\nprocess.exit(process.argv[3].includes('next') ? 1 : 0);\n` });
  chmodSync(path.join(programs, 'claude'), 0o755);

  const { code, output } = auto('start', 'Add "an export"; $(now)');

  assert.equal(code, 0, output);
  assert.match(output, /will refuse the check "run-tests tests\/\*\.txt"/);
  const args = readJson(path.join(programs, 'args.json'));

  assert.deepEqual(args.slice(0, 5), ['--print', '/aif-flow auto Add "an export"; $(now)', '--permission-mode', 'dontAsk', '--settings']);
  assert.deepEqual(JSON.parse(args[5]), JSON.parse(auto('permissions').output));
  writeFiles(project, { 'own-hooks/pre-commit': 'x\n' });
  git(project, ['config', 'core.hooksPath', 'own-hooks']);
  assert.ok(JSON.parse(auto('permissions').output).permissions.deny.includes('Edit(./own-hooks/**)'));
  assert.deepEqual(args.slice(6), ['--max-budget-usd', '2.5', '1']);

  const stopped = auto('next');

  assert.equal(stopped.code, 1);
  assert.match(stopped.output, /stopped with an error or a limit/);
  assert.equal(auto('start').code, 1);
});
