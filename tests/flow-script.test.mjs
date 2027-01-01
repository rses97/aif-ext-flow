import assert from 'node:assert/strict';
import { existsSync, readFileSync, renameSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { formatGateBlock } from './support/gate-block.mjs';
import { commit, createProject, hashOf, tryScriptWithInput } from './support/repository.mjs';
import { createTempDir, git, readJson, repoRoot, writeFiles } from './support/sandbox.mjs';

const STATE_FILE = '.ai-factory/flow-state.json';
const PLAN_FILE = '.ai-factory/plans/feature-export.md';
const formatPlan = (first, second) => `# Plan\n\n## Tasks\n\n- [${first}] Task 1: Add the export\n- [${second}] **Task 2: Add the button**\n`;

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

// The output must name the step, and a guide that exists.
function assertStep(output, step) {
  const [, name, guide] = /^Next step: (.+)\. Read (\S+) and follow it\.$/m.exec(output) ?? [];

  assert.equal(name, step, output);
  assert.ok(existsSync(path.join(repoRoot, guide.replace('.ai-factory/extensions/aif-ext-flow/', ''))), guide);
}

const gate = (project, name, status) => flow(project, ['gate', name], formatGateBlock(name, status));

function startWork(t, groups = {}) {
  const project = createProject(t, {}, { origin: false, ...groups });

  git(project, ['switch', '--quiet', '--create', 'feature/export']);
  assertStep(flow(project, ['start'], 'Add an export.\nKeep the order.\n'), 'plan');

  return project;
}

// All tasks are complete, and each one is a commit.
function completeTasks(project) {
  writeFiles(project, { [PLAN_FILE]: formatPlan('x', 'x') });
  flow(project, ['plan', PLAN_FILE]);

  return commit(project, 'feat: add the export', { 'file.txt': 'two\n' });
}

function startReviewed(t, groups) {
  const project = startWork(t, groups);

  completeTasks(project);
  gate(project, 'verify', 'pass');

  return { project, output: gate(project, 'review', 'warn') };
}

test('a request goes from the plan to the end', t => {
  const project = startWork(t);
  const start = hashOf(project, 'HEAD');

  assert.match(flow(project, ['next']), /Request:\nAdd an export\.\nKeep the order\.\n/);
  writeFiles(project, { [PLAN_FILE]: formatPlan(' ', ' ') });
  const planned = flow(project, ['plan', path.join(project, PLAN_FILE)]);

  assertStep(planned, 'implement');
  assert.match(planned, /0 of 2 tasks are complete\nNext task: Task 1: Add the export/);

  writeFiles(project, { [PLAN_FILE]: formatPlan('x', ' ') });
  assert.match(flow(project, ['next']), /1 of 2 tasks are complete\nNext task: Task 2: Add the button/);

  writeFiles(project, { [PLAN_FILE]: formatPlan('x', 'x'), 'file.txt': 'two\n' });
  const interrupted = flow(project, ['next']);

  assertStep(interrupted, 'implement');
  assert.match(interrupted, /Files that are not in a commit: 1\n\nAll tasks are complete, but/);

  commit(project, 'feat: add the button');
  assertStep(flow(project, ['next']), 'verify');
  assertStep(gate(project, 'verify', 'pass'), 'review');
  const reviewed = gate(project, 'review', 'pass');

  assertStep(reviewed, 'close');
  assert.ok(reviewed.includes(`Start commit: ${start}\n`));
  assert.match(reviewed, /Push: not permitted/);
  flow(project, ['close']);
  assert.match(flow(project, ['next']), /no open work/);
  assert.equal(git(project, ['status', '--porcelain']), '');
});

test('"next" names the notes of the branch, and the missing description of the project', t => {
  const project = startWork(t);
  const notes = `.ai-factory/notes/${git(project, ['branch', '--show-current']).trim().replaceAll('/', '-')}.md`;

  assert.doesNotMatch(flow(project, ['next']), /notes|ARCHITECTURE/);
  writeFiles(project, { [notes]: '- The user does not want a second button.\n' });
  assert.ok(flow(project, ['next']).endsWith(`Read the notes about this branch first: ${notes}\n`));
  assert.ok(flow(project, ['next', '--hook']).includes(notes));

  flow(project, ['close', '--unfinished']);
  assert.match(flow(project, ['next']), /DESCRIPTION\.md and \.ai-factory\/ARCHITECTURE\.md do not exist/);
  writeFiles(project, { '.ai-factory/DESCRIPTION.md': '# D\n', '.ai-factory/ARCHITECTURE.md': '# A\n' });
  assert.doesNotMatch(flow(project, ['next']), /do not exist/);
  assert.equal(flow(project, ['next', '--hook']).trim(), '');
});

test('a blocked result goes to a fix round, and then to the same gate again', t => {
  const project = startWork(t);

  completeTasks(project);
  const failed = gate(project, 'verify', 'fail');

  assertStep(failed, 'fix (verify)');
  assert.match(failed, /Blockers:\n- file\.txt: A value is missing\./);

  writeFiles(project, { 'file.txt': 'three\n' });
  assertStep(flow(project, ['next']), 'fix (verify)');
  commit(project, 'fix: add the value');
  assertStep(flow(project, ['next']), 'verify');
  assertStep(gate(project, 'verify', 'pass'), 'review');

  for (const round of [1, 2, 3]) {
    const output = gate(project, 'review', 'fail');

    assertStep(output, 'fix (review)');
    assert.equal(/Ask the user before you correct/.test(output), round === 3, output);
    // The same result for the same commit is not a new round.
    assert.match(gate(project, 'review', 'fail'), new RegExp(`Review: fail .*, ${round} without success`));
    commit(project, 'fix: try again', { 'file.txt': `round ${round}\n` });
    assertStep(flow(project, ['next']), 'review');
  }

  assertStep(gate(project, 'review', 'pass'), 'close');
});

test('an old fix plan is shown, because "aif-fix" does it first', t => {
  const project = startWork(t);

  completeTasks(project);
  gate(project, 'verify', 'fail');
  writeFiles(project, { '.ai-factory/FIX_PLAN.md': 'Old.\n' });
  assert.match(flow(project, ['next']), /FIX_PLAN\.md exists/);
});

test('a commit after the review needs a new review', t => {
  const { project, output } = startReviewed(t);

  assertStep(output, 'close');
  writeFiles(project, { 'file.txt': 'suggestion\n' });
  assertStep(flow(project, ['next']), 'commit');
  commit(project, 'refactor: use the suggestion');
  assertStep(flow(project, ['next']), 'review');
  assertRefused(project, ['close'], /not complete/);
  assertStep(gate(project, 'review', 'pass'), 'close');
});

test('finish does the steps in sequence, and continues after a stop', t => {
  const { project, output } = startReviewed(t, {
    finish: [{ run: 'echo one >> steps.txt' }, { instruction: 'Write the guide.' }, { run: 'test -f guide.txt' }, { run: 'echo two >> steps.txt' }],
  });

  assertStep(output, 'finish');
  assertRefused(project, ['close'], /not complete/);
  assertRefused(project, ['finish', '--done'], /No instruction is open/);
  assert.match(flow(project, ['finish']), /Run: echo one >> steps\.txt\n.*--done":\nWrite the guide\./s);
  assert.match(flow(project, ['finish']), /--done":\nWrite the guide\./);
  assert.match(flow(project, ['next']), /Finish: 1 of 4 steps are complete/);

  const failed = tryScriptWithInput(project, '', 'flow', 'finish', '--done');

  assert.equal(failed.code, 1);
  assert.match(failed.output, /"test -f guide\.txt" from "finish" in flow\.yaml failed/);
  writeFiles(project, { 'guide.txt': 'Guide.\n' });
  assertStep(flow(project, ['finish']), 'commit');
  assert.equal(readFileSync(path.join(project, 'steps.txt'), 'utf8'), 'one\ntwo\n');
  commit(project, 'docs: add the guide');
  assertStep(flow(project, ['next']), 'close');
});

test('a correction during finish needs a review, and the steps start again', t => {
  const { project } = startReviewed(t, { finish: [{ run: 'echo one' }, { run: 'test -f correct.txt' }] });

  assert.equal(tryScriptWithInput(project, '', 'flow', 'finish').code, 1);
  commit(project, 'fix: add the file', { 'correct.txt': 'x\n' });
  assertStep(flow(project, ['next']), 'review');
  assertRefused(project, ['finish'], /come after the review/);
  assertStep(gate(project, 'review', 'pass'), 'finish');
  assert.match(flow(project, ['finish']), /Run: echo one/);
});

test('a step is refused when the previous one is not complete', t => {
  const project = startWork(t);
  const pass = name => formatGateBlock(name, 'pass');

  assertRefused(project, ['start'], /already has open work/, 'Again');
  assertRefused(project, ['gate', 'verify'], /has no plan/, pass('verify'));
  assertRefused(project, ['plan', 'missing.md'], /does not exist/);
  assertRefused(project, ['plan', '../plan.md'], /must be a path inside the project/);
  writeFiles(project, { [PLAN_FILE]: '# Plan\n\n- [ ] first\n' });
  assertRefused(project, ['plan', PLAN_FILE], /has no tasks/);
  writeFiles(project, { [PLAN_FILE]: `${formatPlan(' ', ' ')}\n## Commit Plan\n- **Commit 1** (after tasks 1-2): "feat: a"\n` });
  assertRefused(project, ['plan', PLAN_FILE], /has commit groups/);

  writeFiles(project, { [PLAN_FILE]: formatPlan('x', ' ') });
  flow(project, ['plan', PLAN_FILE]);
  assertRefused(project, ['gate', 'verify'], /open task: Task 2: Add the button/, pass('verify'));
  writeFiles(project, { [PLAN_FILE]: formatPlan('x', 'x'), 'file.txt': 'two\n' });
  assertRefused(project, ['gate', 'verify'], /not in a commit/, pass('verify'));
  commit(project, 'feat: add the export');
  assertRefused(project, ['gate', 'review'], /"verify" must pass before "review"/, pass('review'));
  assertRefused(project, ['gate', 'verify'], /has no block/, 'The work is good.');
  assertRefused(project, ['finish'], /has no steps/);
  assertRefused(project, ['gate', 'other'], /arguments are incorrect/);
  assertRefused(project, ['next', '--done'], /arguments are incorrect/);
});

test('start needs a clean work branch, and a state file that Git ignores', t => {
  const project = createProject(t, {}, { origin: false });

  assertRefused(project, ['start'], /is a shared branch/, 'Text');
  git(project, ['switch', '--quiet', '--create', 'export']);
  assertRefused(project, ['start'], /must start with a type/, 'Text');
  git(project, ['switch', '--quiet', '--create', 'feature/export']);
  assertRefused(project, ['start'], /request is empty/, ' \n');
  writeFiles(project, { 'new.txt': 'x' });
  assertRefused(project, ['start'], /not clean/, 'Text');
  commit(project, 'chore: change the ignored files', { '.gitignore': '.ai-factory/extensions/\n' });
  assertRefused(project, ['start'], /does not ignore .*flow update --no-download/, 'Text');
  git(project, ['switch', '--quiet', '--detach']);
  assertRefused(project, ['start'], /No branch is selected/, 'Text');
});

test('each branch has its own work, and the hook is silent without work', t => {
  const project = startWork(t);

  assert.match(flow(project, ['next', '--hook']), /^This project has open work of "aif-flow"\.[\s\S]*Next step: plan/);
  git(project, ['switch', '--quiet', 'main']);
  assert.equal(flow(project, ['next', '--hook']), '');
  assert.match(flow(project, ['next']), /Open work on other branches:\n- feature\/export\n/);
  git(project, ['switch', '--quiet', '--create', 'bugfix/order']);
  flow(project, ['start'], 'Correct the order.');
  assert.deepEqual(Object.keys(readJson(path.join(project, STATE_FILE)).runs), ['feature/export', 'bugfix/order']);

  assertRefused(project, ['close'], /not complete/);
  flow(project, ['close', '--unfinished']);
  git(project, ['switch', '--quiet', 'main']);
  git(project, ['branch', '--quiet', '--delete', '--force', 'feature/export']);
  assert.doesNotMatch(flow(project, ['next']), /feature\/export/);
});

test('an incorrect state file is not replaced', t => {
  const project = startWork(t);

  for (const text of [
    '{', '{ "version": 2, "runs": {} }', 'null', '{ "version": 1, "runs": { "feature/export": null } }',
    // Git must not read a value from the file as an option.
    '{ "version": 1, "runs": { "feature/export": { "start": "--output=file.txt" } } }',
    '{ "version": 1, "runs": {}, "epics": { "epic.md": { "planBase": "--output=file.txt", "features": {} } } }',
    '{ "version": 1, "runs": {}, "epics": { "epic.md": { "planBase": null, "features": { "1": { "commit": "--all" } } } } }',
  ]) {
    writeFiles(project, { [STATE_FILE]: text });
    assertRefused(project, ['next'], /flow-state\.json is incorrect/);
  }
});

test('a link in the project does not lead a write to a different place', t => {
  const project = startWork(t);
  const outside = createTempDir(t);
  const target = path.join(outside, 'own.txt');

  writeFiles(outside, { 'own.txt': 'own' });
  symlinkSync(target, path.join(project, `${STATE_FILE}.new`));
  writeFiles(project, { [PLAN_FILE]: formatPlan(' ', ' ') });
  assertStep(flow(project, ['plan', PLAN_FILE]), 'implement');
  assert.equal(readFileSync(target, 'utf8'), 'own');

  // The same for the state file itself.
  renameSync(path.join(project, STATE_FILE), path.join(outside, 'state.json'));
  symlinkSync(path.join(outside, 'state.json'), path.join(project, STATE_FILE));
  assertRefused(project, ['close', '--unfinished'], /link to a place outside the project/);
});
