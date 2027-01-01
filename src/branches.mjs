// Starts, refreshes and joins branches. Each function makes sure that the result is correct before it changes something.
// "context" contains the project folder, the group "git" of flow.yaml as "settings", and a "Repository".
import { correctTicketCase, findNameProblem, isEpic, isReleaseWork, listBaseBranches, listSharedBranches } from './branch-names.mjs';
import { findMessageProblems } from './commit-messages.mjs';
import { UserError } from './user-error.mjs';

const formatCommit = commit => commit.slice(0, 7);
const formatCount = (number, name) => `${number} ${name}${number === 1 ? '' : 's'}`;

function assertName(name, settings) {
  const problem = findNameProblem(name, settings);

  if (problem) {
    throw new UserError(problem);
  }
}

// A file system possibly ignores the letter case, and then "Main" and "main" are one branch.
const isShared = (name, settings) => listSharedBranches(settings).some(shared => shared.toLowerCase() === name.toLowerCase());

function assertWorkBranch(name, settings) {
  if (isShared(name, settings) || isReleaseWork(name)) {
    throw new UserError(`"${name}" is not a work branch. Only a person changes it.`);
  }

  assertName(name, settings);
}

/**
 * @param {object} settings - The group "git" of flow.yaml.
 * @param {import('./repository.mjs').Repository} repository
 * @returns {string} The selected branch.
 * @throws {UserError} When no branch is selected, or it is a shared branch or a release.
 */
export function getWorkBranch(settings, repository) {
  const name = repository.findCurrentBranch();

  if (!name) {
    throw new UserError('No branch is selected. Select the work branch first.');
  }

  assertWorkBranch(name, settings);

  return name;
}

function assertEpicFlow({ flow }) {
  if (flow === 'own') {
    throw new UserError('The epic commands do not work in the flow "own". Follow your rule file.');
  }
}

/**
 * Accepted work comes to a shared branch through "origin", so a local commit in it is a mistake.
 * @param {import('./repository.mjs').Repository} repository
 * @param {string} name - A shared branch.
 * @returns {object} The result of "findNewest".
 * @throws {UserError} When the branch does not exist, or has a commit that "origin" does not have.
 */
export function getSharedBase(repository, name) {
  const base = repository.findNewest(name);

  if (!base) {
    throw new UserError(`The branch "${name}" does not exist. Correct "git.branches" in flow.yaml, or ask a person to create the branch.`);
  }

  if (base.ahead > 0) {
    throw new UserError(`The local branch "${name}" has ${formatCount(base.ahead, 'commit')} that "origin" does not have. Move the work to its own branch, or push it, and run the command again.`);
  }

  return base;
}

function getEpic(repository, name) {
  if (!isEpic(name)) {
    throw new UserError(`"${name}" is not the name of an epic branch. Such a name starts with "epic/".`);
  }

  const epic = repository.findNewest(name);

  if (!epic) {
    throw new UserError(`The epic branch "${name}" does not exist.`);
  }

  return epic;
}

function assertBaseOption({ flow }, base) {
  if (flow === 'own' && !base) {
    throw new UserError('In the flow "own", give the base with "--base <branch>". Your rule file says which one is correct.');
  }

  if (flow !== 'own' && base) {
    throw new UserError(`In the flow "${flow}", the script selects the base itself. Remove "--base".`);
  }
}

function assertNewName(name, settings, epicName) {
  if (epicName || isEpic(name)) {
    assertEpicFlow(settings);
  }

  if (epicName && isEpic(name)) {
    throw new UserError('An epic cannot start from a different epic.');
  }

  assertName(name, settings);

  if (settings.flow !== 'own' && isReleaseWork(name)) {
    throw new UserError('A person starts a release or a hotfix with "release.mjs start" or "release.mjs hotfix <text>".');
  }
}

function getFreshEpic(repository, epicName, base) {
  const epic = getEpic(repository, epicName);

  if (!repository.hasCommit(epic.commit, base.commit)) {
    throw new UserError(`The epic "${epicName}" is old, because it does not contain the newest "${base.name}". Run "branch.mjs refresh ${epicName}" first.`);
  }

  return epic;
}

/**
 * Creates a work branch from the newest base, and selects it.
 * @param {{ settings: object, repository: object }} context
 * @param {string} wantedName - The name of the branch. The function corrects the letter case of a ticket key.
 * @param {object} [options]
 * @param {string} [options.epic] - The epic branch that the feature starts from.
 * @param {string} [options.base] - The base. It is necessary in the flow "own", and not permitted in the other flows.
 * @param {string[]} [options.openFiles] - Files without a commit that the new branch can take.
 * @returns {string} The result for the user.
 * @throws {UserError} When the name, the working tree or the base is not correct.
 */
export function startBranch({ settings, repository }, wantedName, { epic: epicName, base: baseName, openFiles } = {}) {
  const name = correctTicketCase(wantedName, settings);

  assertBaseOption(settings, baseName);
  assertNewName(name, settings, epicName);
  repository.assertReady(openFiles);
  repository.assertFreeName(name);

  const shared = getSharedBase(repository, baseName ?? listBaseBranches(settings)[0]);
  const base = epicName ? getFreshEpic(repository, epicName, shared) : shared;

  repository.createBranch(name, base.commit);

  return `Created the branch "${name}" from ${base.label} (${formatCommit(base.commit)}).`;
}

/**
 * Merges the newest base into an epic. The selected branch stays the same.
 * @param {{ settings: object, repository: object }} context
 * @param {string} name - The epic branch.
 * @returns {string} The result for the user.
 * @throws {UserError} When the merge is not possible. Then no branch has a new commit.
 */
export function refreshEpic({ settings, repository }, name) {
  assertEpicFlow(settings);
  repository.assertReady();
  const [baseName] = listBaseBranches(settings);
  const epic = getEpic(repository, name);
  const base = getSharedBase(repository, baseName);

  if (repository.hasCommit(epic.commit, base.commit)) {
    return `The epic "${name}" already contains the newest "${baseName}".`;
  }

  const goBack = repository.selectNewest(epic);
  const failure = repository.tryMerge(base.commit, `Merge branch '${baseName}' into ${name}`);

  goBack();

  if (failure?.files) {
    throw new UserError(`"${baseName}" and "${name}" change the same lines. No branch has a new commit. Run "git switch ${name}" and "git merge ${base.label}", and correct these files:\n${failure.files}`);
  }

  if (failure) {
    throw new UserError(`Git cannot merge "${baseName}" into "${name}". No branch has a new commit.\n${failure.details}`);
  }

  return `Merged ${base.label} (${formatCommit(base.commit)}) into "${name}". In each open feature of the epic, run "git merge ${name}".`;
}

// Returns the feature and the epic when the squash gives the epic exactly the files that the checks examined.
function getSquashBranches(repository, name, epicName) {
  const epic = getEpic(repository, epicName);
  const feature = repository.findNewest(name);

  if (!feature) {
    throw new UserError(`The branch "${name}" does not exist.`);
  }

  if (feature.local !== feature.commit) {
    throw new UserError(`The branch "${name}" on this computer is not the newest one. Run "git switch ${name}" and "git merge ${feature.label}", and run the checks again.`);
  }

  if (!repository.hasCommit(feature.commit, epic.commit)) {
    throw new UserError(`"${name}" does not contain the newest "${epicName}". Run "git switch ${name}" and "git merge ${epic.label}", and run the checks again. If the epic already contains this feature, start a new branch for a correction.`);
  }

  if (repository.hasSameFiles(epic.commit, feature.commit)) {
    throw new UserError(`"${name}" has no changes that "${epicName}" does not have.`);
  }

  return { epic, feature };
}

/**
 * Puts all commits of a feature into its epic as one commit, and selects the epic.
 * @param {{ project: string, settings: object, repository: object }} context
 * @param {string} name - The branch of the feature.
 * @param {object} options
 * @param {string} options.into - The epic branch.
 * @param {string} options.message - The message of the commit.
 * @returns {string} The result for the user.
 * @throws {UserError} When a condition is not correct, or a hook refuses the commit. Then the branches stay as they were.
 */
export function squashFeature({ project, settings, repository }, name, { into, message }) {
  assertEpicFlow(settings);

  if (isEpic(name) || isShared(name, settings)) {
    throw new UserError(`"${name}" is not the branch of a feature.`);
  }

  repository.assertReady();
  const problems = findMessageProblems(project, settings, message);

  if (problems) {
    throw new UserError(`The message is incorrect:\n${problems}`);
  }

  const { epic, feature } = getSquashBranches(repository, name, into);
  const goBack = repository.selectNewest(epic);

  try {
    repository.commitSquash(feature.commit, message);
  } catch (error) {
    goBack();

    throw error;
  }

  return `"${into}" has the feature "${name}" as one commit (${formatCommit(repository.getCurrentCommit())}), and it is the current branch now. Do not use "${name}" again. A correction gets a new branch.`;
}

/**
 * Selects a work branch. An autonomous run uses this, and not "git switch", so it cannot make a commit in a shared branch.
 * @param {{ settings: object, repository: object }} context
 * @param {string} name - A branch on this computer.
 * @returns {string} The result for the user.
 * @throws {UserError} When the branch is not a work branch or does not exist, or a file is not in a commit.
 */
export function selectBranch({ settings, repository }, name) {
  assertWorkBranch(name, settings);

  if (!repository.listLocalNames().includes(name)) {
    throw new UserError(`The branch "${name}" does not exist on this computer.`);
  }

  repository.assertReady();
  repository.select(name);

  return `Selected the branch "${name}".`;
}

/**
 * Makes a commit of the staged files. An autonomous run uses this, and not "git commit", so it cannot skip a hook, or make a
 * commit in a shared branch.
 * @param {{ project: string, settings: object, repository: object }} context
 * @param {string} message - The complete message.
 * @returns {string} The result for the user.
 * @throws {UserError} When the branch or the message is not correct, or Git or a hook refuses the commit.
 */
export function commitWork({ project, settings, repository }, message) {
  const name = getWorkBranch(settings, repository);
  const problems = findMessageProblems(project, settings, message);

  if (problems) {
    throw new UserError(`The message is incorrect:\n${problems}`);
  }

  repository.commit(message);

  return `Made the commit ${formatCommit(repository.getCurrentCommit())} in "${name}".`;
}

/**
 * Pushes the selected work branch. The function accepts no name, so an agent cannot push a different branch by mistake.
 * @param {{ settings: object, repository: object }} context
 * @returns {string} The result for the user.
 * @throws {UserError} When flow.yaml does not permit a push, or the branch is not a work branch.
 */
export function pushBranch({ settings, repository }) {
  if (!settings.push) {
    throw new UserError('"git.push" in flow.yaml does not permit a push. A person does this.');
  }

  const name = getWorkBranch(settings, repository);

  repository.push(name);

  return `Pushed the branch "${name}" to "origin".`;
}

/**
 * Examines the name of a branch.
 * @param {{ settings: object, repository: object }} context
 * @param {string} [wantedName] - The default is the selected branch.
 * @returns {string} The result for the user.
 * @throws {UserError} When the name is not correct.
 */
export function checkBranchName({ settings, repository }, wantedName) {
  const name = wantedName ?? repository.findCurrentBranch();

  if (!name) {
    throw new UserError('No branch is selected. Give the name, for example "branch.mjs check feature/export-orders".');
  }

  if (listSharedBranches(settings).includes(name)) {
    return `"${name}" is a shared branch.`;
  }

  assertName(name, settings);

  return `The name "${name}" is correct.`;
}
