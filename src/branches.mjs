// Starts, refreshes and joins branches. Each function makes sure that the result is correct before it changes something.
import { correctTicketCase, findNameProblem, isEpic, isReleaseWork, listSharedBranches } from './branch-names.mjs';
import { findMessageProblems } from './commit-messages.mjs';
import { callGit, findCommit, readGit, runGit } from './git.mjs';
import { UserError } from './user-error.mjs';

const formatCommit = commit => commit.slice(0, 7);
const formatCount = (number, name) => `${number} ${name}${number === 1 ? '' : 's'}`;
const hasCommit = (project, commit, older) => runGit(project, ['merge-base', '--is-ancestor', older, commit]).status === 0;
const countCommits = (project, from, to) => Number(callGit(project, ['rev-list', '--count', `${from}..${to}`]));

export const readCurrentBranch = project => readGit(project, ['symbolic-ref', '--quiet', '--short', 'HEAD'])?.trim() ?? null;

function assertRepository(project) {
  if (!findCommit(project, 'HEAD')) {
    throw new UserError('The project must be a Git repository with one commit or more.');
  }
}

// A new file also counts, because it can enter a commit of the new branch by accident.
function assertClean(project) {
  const files = callGit(project, ['status', '--porcelain']).trimEnd().split('\n').filter(Boolean);

  if (files.length === 0) {
    return;
  }

  const shown = files.slice(0, 10).map(file => `  ${file}`);

  if (files.length > shown.length) {
    shown.push(`  and ${files.length - shown.length} more`);
  }

  throw new UserError(`The working tree is not clean. Commit, stash or ignore these files first:\n${shown.join('\n')}`);
}

function assertName(name, settings) {
  const problem = findNameProblem(name, settings);

  if (problem) {
    throw new UserError(problem);
  }
}

// Returns the branches of "origin" with their commits, or null when the repository has no "origin".
function readRemote(project, offline) {
  if (readGit(project, ['remote', 'get-url', 'origin']) === null) {
    return null;
  }

  const read = (text, prefix) => new Map(text.split('\n').filter(Boolean).map(line => {
    const [commit, ref] = line.split(/\s+/);

    return [ref.slice(prefix.length), commit];
  }));

  if (offline) {
    return read(callGit(project, ['for-each-ref', '--format=%(objectname) %(refname)', 'refs/remotes/origin']), 'refs/remotes/origin/');
  }

  const result = runGit(project, ['ls-remote', '--heads', 'origin']);

  if (result.status === 0) {
    return read(result.stdout, 'refs/heads/');
  }

  throw new UserError(`Git cannot read "origin", so the base is possibly old. Correct the connection. To use the last known state, add "--offline".\n${result.stderr.trim()}`);
}

// Finds the newest commit of a branch, on this computer or in "origin".
function findNewest(project, name, remote, offline) {
  const local = findCommit(project, `refs/heads/${name}`);
  let other = remote?.get(name) ?? null;

  if (other && !offline) {
    callGit(project, ['fetch', '--quiet', '--no-tags', 'origin', `+refs/heads/${name}:refs/remotes/origin/${name}`]);
    other = findCommit(project, `refs/remotes/origin/${name}`);
  }

  if (!local && !other) {
    return null;
  }

  if (!other || (local && hasCommit(project, local, other))) {
    return { name, label: name, commit: local, local, ahead: other ? countCommits(project, other, local) : 0 };
  }

  if (local && !hasCommit(project, other, local)) {
    throw new UserError(`The branch "${name}" and its copy in "origin" have different commits. Join them first, and run the command again.`);
  }

  return { name, label: `origin/${name}`, commit: other, local, ahead: 0 };
}

// Accepted work comes to a shared branch through "origin", so a local commit in it is a mistake.
function findSharedBase(project, name, remote, offline) {
  const base = findNewest(project, name, remote, offline);

  if (!base) {
    throw new UserError(`The branch "${name}" does not exist. Correct "git.branches" in flow.yaml, or ask a person to create the branch.`);
  }

  if (base.ahead > 0) {
    throw new UserError(`The local branch "${name}" has ${formatCount(base.ahead, 'commit')} that "origin" does not have. Move the work to its own branch, or push it, and run the command again.`);
  }

  return base;
}

function findEpic(project, name, remote, offline) {
  if (!isEpic(name)) {
    throw new UserError(`"${name}" is not the name of an epic branch. Such a name starts with "epic/".`);
  }

  const epic = findNewest(project, name, remote, offline);

  if (!epic) {
    throw new UserError(`The epic branch "${name}" does not exist.`);
  }

  return epic;
}

function assertEpicFlow({ flow }) {
  if (flow === 'simple') {
    throw new UserError('In the flow "simple", an epic is only a plan. Start each feature from the main branch.');
  }

  if (flow === 'own') {
    throw new UserError('The epic commands work only in the flow "staged". Follow your rule file.');
  }
}

// A difference only in the letter case is not possible in each file system.
function assertFree(name, names, place) {
  const same = names.find(other => other.toLowerCase() === name.toLowerCase());

  if (same) {
    throw new UserError(`The branch "${same}" already exists ${place}. Use a new name, also for a correction of merged work.`);
  }
}

const listLocalBranches = project => callGit(project, ['for-each-ref', '--format=%(refname)', 'refs/heads'])
  .split('\n').filter(Boolean).map(ref => ref.slice('refs/heads/'.length));

export function startBranch(project, settings, wanted, { epic: epicName, base: baseName, offline = false } = {}) {
  const { flow, branches } = settings;

  if (flow === 'own' && !baseName) {
    throw new UserError('In the flow "own", give the base with "--base <branch>". Your rule file says which one is correct.');
  }

  if (flow !== 'own' && baseName) {
    throw new UserError(`In the flow "${flow}", the script selects the base itself. Remove "--base".`);
  }

  const name = correctTicketCase(wanted, settings);

  if (epicName || isEpic(name)) {
    assertEpicFlow(settings);
  }

  if (epicName && isEpic(name)) {
    throw new UserError('An epic cannot start from a different epic.');
  }

  assertName(name, settings);

  if (flow !== 'own' && isReleaseWork(name)) {
    throw new UserError('This version does not start a release or a hotfix. A person does this work.');
  }

  assertRepository(project);
  assertClean(project);
  assertFree(name, listLocalBranches(project), 'on this computer');

  const remote = readRemote(project, offline);

  assertFree(name, [...(remote?.keys() ?? [])], 'in "origin"');
  const shared = baseName ?? (flow === 'simple' ? branches.production : branches.integration);
  let base = findSharedBase(project, shared, remote, offline);

  if (epicName) {
    const epic = findEpic(project, epicName, remote, offline);

    if (!hasCommit(project, epic.commit, base.commit)) {
      throw new UserError(`The epic "${epicName}" is old, because it does not contain the newest "${shared}". Run "branch.mjs refresh ${epicName}" first.`);
    }

    base = epic;
  }

  callGit(project, ['switch', '--quiet', '--no-track', '--create', name, base.commit]);

  return `Created the branch "${name}" from ${base.label} (${formatCommit(base.commit)}).`;
}

// Selects the local branch at its newest commit, and returns a function that goes back.
function switchTo(project, { name, commit, local }) {
  const branch = readCurrentBranch(project);
  const before = branch ? [branch] : ['--detach', findCommit(project, 'HEAD')];

  callGit(project, ['switch', '--quiet', ...(local ? [name] : ['--no-track', '--create', name, commit])]);
  const goBack = () => callGit(project, ['switch', '--quiet', ...before]);

  if (local && local !== commit) {
    try {
      callGit(project, ['merge', '--quiet', '--ff-only', commit]);
    } catch (error) {
      goBack();
      throw error;
    }
  }

  return goBack;
}

export function refreshEpic(project, settings, name, { offline = false } = {}) {
  assertEpicFlow(settings);
  assertRepository(project);
  assertClean(project);
  const remote = readRemote(project, offline);
  const { integration } = settings.branches;
  const epic = findEpic(project, name, remote, offline);
  const base = findSharedBase(project, integration, remote, offline);

  if (hasCommit(project, epic.commit, base.commit)) {
    return `The epic "${name}" already contains the newest "${integration}".`;
  }

  const goBack = switchTo(project, epic);
  const result = runGit(project, ['merge', '--quiet', '--no-ff', '--message', `Merge branch '${integration}' into ${name}`, base.commit]);

  if (result.status !== 0) {
    const files = callGit(project, ['diff', '--name-only', '--diff-filter=U']).trim();

    runGit(project, ['merge', '--abort']);
    goBack();

    if (!files) {
      throw new UserError(`Git cannot merge "${integration}" into "${name}". No branch has a new commit.\n${(result.stderr + result.stdout).trim()}`);
    }

    throw new UserError(`"${integration}" and "${name}" change the same lines. No branch has a new commit. Run "git switch ${name}" and "git merge ${base.label}", and correct these files:\n${files}`);
  }

  goBack();

  return `Merged ${base.label} (${formatCommit(base.commit)}) into "${name}". In each open feature of the epic, run "git merge ${name}".`;
}

// Puts all commits of a feature into its epic as one commit.
export function squashFeature(project, settings, name, { into, message, offline = false }) {
  assertEpicFlow(settings);

  if (isEpic(name) || listSharedBranches(settings).includes(name)) {
    throw new UserError(`"${name}" is not the branch of a feature.`);
  }

  assertRepository(project);
  assertClean(project);
  const problems = findMessageProblems(project, settings, message);

  if (problems) {
    throw new UserError(`The message is incorrect:\n${problems}`);
  }

  const remote = readRemote(project, offline);
  const epic = findEpic(project, into, remote, offline);
  const feature = findNewest(project, name, remote, offline);

  if (!feature) {
    throw new UserError(`The branch "${name}" does not exist.`);
  }

  if (feature.local !== feature.commit) {
    throw new UserError(`The branch "${name}" on this computer is not the newest one. Run "git switch ${name}" and "git merge ${feature.label}", and run the checks again.`);
  }

  // Thus the epic gets exactly the files that the checks examined.
  if (!hasCommit(project, feature.commit, epic.commit)) {
    throw new UserError(`"${name}" does not contain the newest "${into}". Run "git switch ${name}" and "git merge ${epic.label}", and run the checks again. If the epic already contains this feature, start a new branch for a correction.`);
  }

  if (runGit(project, ['diff', '--quiet', epic.commit, feature.commit]).status === 0) {
    throw new UserError(`"${name}" has no changes that "${into}" does not have.`);
  }

  const goBack = switchTo(project, epic);

  try {
    callGit(project, ['merge', '--quiet', '--squash', feature.commit]);
    callGit(project, ['commit', '--quiet', '--file', '-'], { input: message });
  } catch (error) {
    // The tree was clean before, so this removes only the changes of the squash.
    callGit(project, ['reset', '--quiet', '--hard', epic.commit]);
    goBack();
    throw error;
  }

  return `"${into}" has the feature "${name}" as one commit (${formatCommit(findCommit(project, 'HEAD'))}), and it is the current branch now. Do not use "${name}" again. A correction gets a new branch.`;
}

export function checkBranchName(project, settings, wanted) {
  const name = wanted ?? readCurrentBranch(project);

  if (!name) {
    throw new UserError('No branch is selected. Give the name, for example "branch.mjs check feature/export-orders".');
  }

  if (listSharedBranches(settings).includes(name)) {
    return `"${name}" is a shared branch.`;
  }

  assertName(name, settings);

  return `The name "${name}" is correct.`;
}
