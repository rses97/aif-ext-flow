import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { findEpicStep } from '../src/epic-steps.mjs';
import { formatGateBlock } from './support/gate-block.mjs';
import { cloneProject, commit, createProject, currentBranch, hashOf, readState, runScript, tryScript, tryScriptWithInput } from './support/repository.mjs';
import { git, readJson, writeFiles } from './support/sandbox.mjs';

const EPIC_FILE = '.ai-factory/plans/epic-orders.md';
const EPIC_BRANCH = 'epic/orders';
const STATE_FILE = '.ai-factory/flow-state.json';

const formatFeature = (number, { branch = `feature/part-${number}`, after = 'none', files = `src/part-${number}.txt` } = {}) => `### Feature ${number}: Part ${number}

- Branch: \`${branch}\`
- Depends on: ${after}
- Files: \`${files}\`
- Result: The user sees part ${number}.
- Check: \`make test\`
`;

// The third feature needs the first one, and the second one is independent.
const FEATURES = [formatFeature(1), formatFeature(2), formatFeature(3, { after: '1', files: 'src/part-1.txt' })];
const formatEpicPlan = (branch, features = FEATURES) => `# Epic: Orders\n\n- Branch: ${branch}\n\n## Features\n\n${features.join('\n')}`;

const flow = (project, ...args) => runScript(project, 'flow', ...args);

function assertRefused(project, args, message) {
  const before = [readState(project), existsSync(path.join(project, STATE_FILE)) && readJson(path.join(project, STATE_FILE))];
  const { code, output } = tryScript(project, 'flow', ...args);

  assert.equal(code, 1, output);
  assert.match(output, message);
  assert.doesNotMatch(output, /\n\s+at /);
  assert.deepEqual([readState(project), existsSync(path.join(project, STATE_FILE)) && readJson(path.join(project, STATE_FILE))], before);
}

const assertEpicStep = (output, step) => assert.ok(output.includes(`\nNext step: epic, ${step}. Read `), output);

function createEpic(t, kind, groups) {
  const project = createProject(t, { flow: kind }, groups);
  const isStaged = kind === 'staged';

  if (isStaged) {
    runScript(project, 'branch', 'start', EPIC_BRANCH);
  }

  writeFiles(project, { [EPIC_FILE]: formatEpicPlan(isStaged ? EPIC_BRANCH : 'none') });
  assertEpicStep(flow(project, 'epic', EPIC_FILE), 'start feature 1');

  return project;
}

// Does all steps of the selected feature, from the plan to the end.
function completeFeature(project, files, message = 'feat: add a part') {
  const plan = `.ai-factory/plans/${currentBranch(project).replaceAll('/', '-')}.md`;

  writeFiles(project, { [plan]: '# Plan\n\n- [x] Task 1: Add the part\n' });
  flow(project, 'plan', plan);
  commit(project, message, files);

  for (const gate of ['verify', 'review']) {
    const { code, output } = tryScriptWithInput(project, formatGateBlock(gate, 'pass'), 'flow', 'gate', gate);

    assert.equal(code, 0, output);
  }

  return flow(project, 'close');
}

const squash = (project, branch) => runScript(project, 'branch', 'squash', branch, '--into', EPIC_BRANCH, '--message', 'feat: add a part');

// A person accepts a request in "origin". "merge" gets the copy of the repository and the branch.
function acceptRequest(t, project, branch, merge) {
  git(project, ['push', '--quiet', 'origin', branch]);
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'main']);
  merge(other, `origin/${branch}`);
  git(other, ['push', '--quiet', 'origin', 'main']);
}

const MERGES = {
  'a merge commit': (other, ref) => git(other, ['merge', '--quiet', '--no-ff', '--message', 'Merge', ref]),
  'one commit': (other, ref) => {
    git(other, ['merge', '--quiet', '--squash', ref]);
    git(other, ['commit', '--quiet', '--message', 'feat: the part']);
  },
  'new commits': (other, ref) => git(other, ['cherry-pick', `HEAD..${ref}`]),
};

test('staged: an epic with three features goes to the end', t => {
  const project = createEpic(t, 'staged');
  const start = hashOf(project, EPIC_BRANCH);

  for (const number of [1, 2, 3]) {
    const branch = `feature/part-${number}`;
    const started = flow(project, 'feature');

    assert.match(started, new RegExp(`Created the branch "${branch}" from epic/orders`));
    assert.match(started, new RegExp(`Epic: ${EPIC_FILE}, feature ${number}\\nRequest:\\nFeature ${number}: Part ${number}\\n`));
    assert.match(started, /Next step: plan\./);
    assert.equal(hashOf(project, 'HEAD'), hashOf(project, EPIC_BRANCH));
    assertRefused(project, ['feature'], new RegExp(`First complete feature ${number}`));

    const files = number === 3 ? { 'src/part-1.txt': 'one and three\n' } : { [`src/part-${number}.txt`]: 'text\n' };

    assertEpicStep(completeFeature(project, files), `merge feature ${number}`);
    assertRefused(project, ['close', '--epic', EPIC_FILE], /not merged/);
    squash(project, branch);
  }

  const output = flow(project, 'next');

  assert.match(output, /3 of 3 features are merged/);
  assert.match(output, /Push: not permitted/);
  assertEpicStep(output, 'close');
  assert.equal(git(project, ['rev-list', '--count', `${start}..${EPIC_BRANCH}`]), '3\n');
  assert.match(flow(project, 'close', '--epic', EPIC_FILE), /The epic is closed/);
  assert.match(flow(project, 'next'), /no open work/);
  assert.equal(git(project, ['status', '--porcelain']), '');
});

test('simple: a dependent feature waits for the merge, and each type of merge is found', t => {
  const project = createEpic(t, 'simple');

  assertRefused(project, ['feature', '3'], /depends on work that is not merged: feature 1/);
  flow(project, 'feature');
  assertEpicStep(completeFeature(project, { 'src/part-1.txt': 'one\n' }), 'start feature 2');
  flow(project, 'feature');
  assertEpicStep(completeFeature(project, { 'src/part-2.txt': 'two\n' }), 'wait feature 1, 2');
  assertRefused(project, ['feature'], /already complete, but it is not merged/);

  acceptRequest(t, project, 'feature/part-2', MERGES['new commits']);
  assertEpicStep(flow(project, 'next'), 'wait feature 1');
  acceptRequest(t, project, 'feature/part-1', MERGES['one commit']);
  const output = flow(project, 'next');

  assert.match(output, /2 of 3 features are merged/);
  // Feature 3 changes a file that feature 1 created.
  assert.match(output, /changed after the epic plan was written, so it is possibly old:\n- src\/part-1\.txt\n\nNext step/);
  flow(project, 'feature');
  assert.equal(hashOf(project, 'HEAD'), hashOf(project, 'origin/main'));
  completeFeature(project, { 'src/part-1.txt': 'one and three\n' });
  acceptRequest(t, project, 'feature/part-3', MERGES['a merge commit']);
  assertEpicStep(flow(project, 'next'), 'close');
});

test('simple: a feature waits when a complete one changed the same files', t => {
  const project = createEpic(t, 'simple');

  writeFiles(project, { [EPIC_FILE]: formatEpicPlan('none', [formatFeature(1), formatFeature(2, { files: 'src/' }), formatFeature(3)]) });
  flow(project, 'epic', EPIC_FILE);
  flow(project, 'feature');
  const output = completeFeature(project, { 'src/part-1.txt': 'one\n' });

  assert.match(output, /Part 2 \(feature\/part-2\): not started, changes the same files as feature 1\n/);
  assertEpicStep(output, 'start feature 3');
  flow(project, 'feature');
  const waiting = completeFeature(project, { 'src/part-3.txt': 'three\n' });

  assertEpicStep(waiting, 'wait feature 1, 3');
  assert.match(waiting, /run "flow\.mjs merged <number>"/);
  acceptRequest(t, project, 'feature/part-1', MERGES['one commit']);
  acceptRequest(t, project, 'feature/part-3', MERGES['one commit']);
  assertEpicStep(flow(project, 'next'), 'start feature 2');
});

test('a merge with a correction of the reviewer is found, and a hidden one can be recorded', t => {
  const project = createEpic(t, 'simple');

  flow(project, 'feature');
  completeFeature(project, { 'src/part-1.txt': 'one\n' });
  git(project, ['push', '--quiet', 'origin', 'feature/part-1']);
  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'feature/part-1']);
  commit(other, 'fix: correct the text', { 'src/part-1.txt': 'correct\n' });
  git(other, ['push', '--quiet', 'origin', 'feature/part-1']);
  git(project, ['fetch', '--quiet', 'origin']);
  git(other, ['switch', '--quiet', 'main']);
  MERGES['one commit'](other, 'feature/part-1');
  git(other, ['push', '--quiet', 'origin', 'main']);
  assert.match(flow(project, 'next'), /Part 1 \(feature\/part-1\): merged/);

  flow(project, 'feature');
  assertRefused(project, ['merged', '2'], /work on feature 2 is not complete/);
  completeFeature(project, { 'src/part-2.txt': 'two\n' });
  assert.match(flow(project, 'merged', '2'), /Part 2 \(feature\/part-2\): merged/);
  assertRefused(project, ['merged', '4'], /has no feature 4/);
});

test('a network problem stops "next" for an epic, but not "close" and the hook', t => {
  const project = createEpic(t, 'simple');

  flow(project, 'feature');
  git(project, ['remote', 'set-url', 'origin', path.join(project, 'missing')]);
  assertEpicStep(completeFeature(project, { 'src/part-1.txt': 'one\n' }), 'start feature 2');
  assertRefused(project, ['next'], /cannot read "origin"[\s\S]*--offline/);
  assertEpicStep(flow(project, 'next', '--offline'), 'start feature 2');
  assert.match(flow(project, 'next', '--hook'), /^This project has open work[\s\S]*Next step: epic, start feature 2/);
});

test('work that grows becomes the first feature of an epic', t => {
  const project = createProject(t, { flow: 'staged' });

  runScript(project, 'branch', 'start', 'feature/part-1');
  tryScriptWithInput(project, 'All parts.', 'flow', 'start');
  commit(project, 'feat: first task', { 'src/part-1.txt': 'one\n' });
  writeFiles(project, { [EPIC_FILE]: formatEpicPlan(EPIC_BRANCH) });
  assertRefused(project, ['epic', EPIC_FILE], /epic branch "epic\/orders" does not exist/);
  runScript(project, 'branch', 'start', EPIC_BRANCH);

  const output = flow(project, 'epic', EPIC_FILE);

  assert.match(output, /^The open work on "feature\/part-1" is a part of this epic now/);
  assertEpicStep(output, 'continue feature 1');
  git(project, ['switch', '--quiet', 'feature/part-1']);
  assert.match(flow(project, 'next'), /feature 1\nRequest:\nFeature 1: Part 1/);
  assertEpicStep(completeFeature(project, { 'src/part-1.txt': 'complete\n' }), 'merge feature 1');
  squash(project, 'feature/part-1');
  assertEpicStep(flow(project, 'next'), 'start feature 2');
});

test('the plan of a feature is old when the base changes a file that it names', t => {
  const project = createProject(t, { flow: 'staged' });
  const plan = '.ai-factory/plans/feature-list.md';

  runScript(project, 'branch', 'start', 'feature/list');
  tryScriptWithInput(project, 'A list.', 'flow', 'start');
  writeFiles(project, { [plan]: '# Plan\n\n- [ ] Task 1: Add the list\n  - Files: `src/list.txt`, `docs/`\n' });
  assert.doesNotMatch(flow(project, 'plan', plan), /possibly old/);

  const other = cloneProject(t, project);

  git(other, ['switch', '--quiet', 'integration']);
  commit(other, 'feat: other work', { 'src/list.txt': 'x\n', 'docs/a.md': 'x\n', 'src/other.txt': 'x\n' });
  git(other, ['push', '--quiet', 'origin', 'integration']);
  git(project, ['fetch', '--quiet', 'origin']);
  assert.match(flow(project, 'next'), /changed after the plan was written, so it is possibly old:\n- docs\/a\.md\n- src\/list\.txt\n\n/);
  // The agent read the changes, and recorded the plan again.
  assert.doesNotMatch(flow(project, 'plan', plan), /possibly old/);
});

test('plans in Git: the plan of the epic goes into the branch of the first feature', t => {
  const project = createEpic(t, 'simple', { plans: { tracked: true } });

  commit(project, 'chore: keep the plans', { '.gitignore': '.ai-factory/extensions/\n.ai-factory/flow-state.json*\n' });
  git(project, ['reset', '--quiet', '--soft', 'HEAD~1']);
  git(project, ['restore', '--staged', EPIC_FILE]);
  git(project, ['commit', '--quiet', '--message', 'chore: keep the plans']);
  git(project, ['push', '--quiet', 'origin', 'main']);
  assert.match(git(project, ['status', '--porcelain']), /^\?\? /);
  writeFiles(project, { 'other.txt': 'x' });
  assertRefused(project, ['feature'], /not clean[\s\S]*other\.txt/);
  git(project, ['clean', '--quiet', '--force', 'other.txt']);
  flow(project, 'feature');
  assert.equal(currentBranch(project), 'feature/part-1');
});

test('an incorrect epic plan is refused', t => {
  const project = createProject(t, { flow: 'staged' });

  runScript(project, 'branch', 'start', EPIC_BRANCH);

  for (const [text, message] of [
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1)]), /must have 2 features or more/],
    [formatEpicPlan('none'), /does not name the branch of the epic/],
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1), formatFeature(3)]), /number 2 is "3"/],
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1, { after: '2' }), formatFeature(2)]), /Feature 1 can only depend on a feature with a smaller number/],
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1), formatFeature(2, { after: 'the list' })]), /"Depends on" must be "none" or the numbers/],
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1), formatFeature(2, { branch: 'feature/part-1' })]), /Two features have the branch/],
    [formatEpicPlan(EPIC_BRANCH, [formatFeature(1), formatFeature(2, { branch: 'part' })]), /Feature 2: .*must start with a type/],
    [formatEpicPlan(EPIC_BRANCH).replace(/- Check.*\n/, ''), /Feature 1 does not have the line "- Check: \.\.\."/],
  ]) {
    writeFiles(project, { [EPIC_FILE]: text });
    assertRefused(project, ['epic', EPIC_FILE], message);
  }

  assertRefused(project, ['epic', 'missing.md'], /does not exist/);
  assertRefused(project, ['epic', '../epic.md'], /must be a path inside the project/);
  assertRefused(project, ['feature'], /No epic is open/);
  assertRefused(project, ['next', '--epic', EPIC_FILE], /is not open/);
});

test('with two open epics, the selected branch decides', t => {
  const project = createEpic(t, 'simple');
  const second = '.ai-factory/plans/epic-users.md';

  writeFiles(project, { [second]: formatEpicPlan('none', [formatFeature(1, { branch: 'feature/user-1' }), formatFeature(2, { branch: 'feature/user-2' })]) });
  flow(project, 'epic', second);
  assert.match(flow(project, 'next'), /Open epics:\n- \S+orders\.md\n- \S+users\.md\n/);
  assertRefused(project, ['feature'], /More than one epic is open/);
  flow(project, 'feature', '--epic', second);
  assert.equal(currentBranch(project), 'feature/user-1');
  assert.match(completeFeature(project, { 'user.txt': 'x\n' }), /Epic: \S+users\.md/);
  assert.match(flow(project, 'close', '--epic', second, '--unfinished'), /The epic is closed/);
  assert.match(flow(project, 'next'), /Epic: \S+orders\.md/);
});

test('an epic without a branch continues with independent work, and one with a branch merges first', () => {
  const features = [{ number: 1, dependsOn: [], overlaps: [], status: 'delivered' }, { number: 2, dependsOn: [], overlaps: [], status: 'new' }];

  assert.equal(findEpicStep(features, { hasBranch: false }).name, 'start');
  assert.equal(findEpicStep(features, { hasBranch: true }).name, 'merge');
});
