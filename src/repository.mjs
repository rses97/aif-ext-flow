// The branches of a repository, on this computer and in "origin". The class reads "origin" one time, and only when necessary.
import { callGit, findCommit, readGit, runGit, splitLines } from './git.mjs';
import { UserError } from './user-error.mjs';

const MAX_SHOWN_FILES = 10;
const LOCAL_PREFIX = 'refs/heads/';
const REMOTE_PREFIX = 'refs/remotes/origin/';

const parseBranches = (text, prefix) => new Map(splitLines(text).map(line => {
  const [commit, ref] = line.split(/\s+/);

  return [ref.slice(prefix.length), commit];
}));

// A difference only in the letter case is not possible in each file system.
function assertFree(name, names, place) {
  const existing = names.find(other => other.toLowerCase() === name.toLowerCase());

  if (existing) {
    throw new UserError(`The branch "${existing}" already exists ${place}. Use a new name, also for a correction of merged work.`);
  }
}

/** Reads and changes the branches of one project. */
export class Repository {
  #project;
  #isOffline;
  #remoteBranches;

  /**
   * @param {string} project - The root folder of the project.
   * @param {object} [options]
   * @param {boolean} [options.offline] - Use the last known state of "origin".
   */
  constructor(project, { offline = false } = {}) {
    this.#project = project;
    this.#isOffline = offline;
  }

  /** @returns {string | null} The name of the selected branch, or null when no branch is selected. */
  findCurrentBranch() {
    // The short form of Git is different when a tag has the same name, for example "heads/main".
    const ref = this.#read(['symbolic-ref', '--quiet', 'HEAD'])?.trim();

    return ref?.startsWith(LOCAL_PREFIX) ? ref.slice(LOCAL_PREFIX.length) : null;
  }

  /** @returns {string} The commit of the selected branch. */
  getCurrentCommit() {
    return this.#call(['rev-parse', 'HEAD']).trim();
  }

  /**
   * @param {string[]} [except] - Files that do not count, relative to the root folder of the project.
   * @returns {string[]} One line of "git status" for each file that is not in a commit. A new file also counts.
   */
  listOpenFiles(except = []) {
    const paths = except.length > 0 ? ['--', ':/', ...except.map(file => `:(exclude,literal)${file}`)] : [];

    return splitLines(this.#call(['status', '--porcelain', ...paths]).trimEnd());
  }

  /**
   * A new file also counts, because it can enter a commit of the new branch by accident.
   * @param {string[]} [except] - Files that the new branch can take, for example the plan of an epic.
   * @throws {UserError} When the repository has no commit, or a file is not in a commit.
   */
  assertReady(except = []) {
    if (!findCommit(this.#project, 'HEAD')) {
      throw new UserError('The project must be a Git repository with one commit or more.');
    }

    const files = this.listOpenFiles(except);

    if (files.length === 0) {
      return;
    }

    const shown = files.slice(0, MAX_SHOWN_FILES).map(file => `  ${file}`);

    if (files.length > shown.length) {
      shown.push(`  and ${files.length - shown.length} more`);
    }

    throw new UserError(`The working tree is not clean. Commit, stash or ignore these files first:\n${shown.join('\n')}`);
  }

  /** @returns {string[]} The exact names of the branches on this computer. */
  listLocalNames() {
    return splitLines(this.#call(['for-each-ref', '--format=%(refname)', LOCAL_PREFIX])).map(ref => ref.slice(LOCAL_PREFIX.length));
  }

  /** @returns {string} The address of "origin", without a user name and a password. */
  getOriginUrl() {
    return this.#call(['remote', 'get-url', 'origin']).trim().replace(/^(https?:\/\/)[^/]*@/i, '$1');
  }

  /**
   * @param {string} name
   * @returns {string | null} The commit of the branch on this computer, or null when it does not exist here.
   */
  findLocalCommit(name) {
    return findCommit(this.#project, LOCAL_PREFIX + name);
  }

  /**
   * @param {string} name
   * @returns {string[]} The commits of the branch in the last known state of "origin" and on this computer.
   */
  listKnownCommits(name) {
    return [REMOTE_PREFIX, LOCAL_PREFIX].map(prefix => findCommit(this.#project, prefix + name)).filter(Boolean);
  }

  /**
   * @param {string} name - The name of a new branch.
   * @throws {UserError} When the branch exists on this computer or in "origin".
   */
  assertFreeName(name) {
    assertFree(name, this.listLocalNames(), 'on this computer');
    assertFree(name, [...this.#readRemoteBranches().keys()], 'in "origin"');
  }

  /**
   * @param {string} commit
   * @param {string} older
   * @returns {boolean} True when the history of "commit" contains "older".
   */
  hasCommit(commit, older) {
    return runGit(this.#project, ['merge-base', '--is-ancestor', older, commit]).status === 0;
  }

  /** @returns {string | null} The newest commit that is in both histories. */
  findCommonCommit(first, second) {
    return this.#read(['merge-base', first, second])?.trim() ?? null;
  }

  /** @returns {boolean} True when both commits have the same files. */
  hasSameFiles(first, second) {
    return runGit(this.#project, ['diff', '--quiet', first, second]).status === 0;
  }

  /**
   * Finds a merge of each type: with a merge commit, as one commit, or as new commits.
   * @param {string} target - A commit of the branch that accepts the work.
   * @param {string} commit - The last commit of the work.
   * @returns {boolean} True when the target has all changes of the commit. False is not a proof, because a later change
   * of the same lines hides the merge.
   */
  hasChangesOf(target, commit) {
    if (this.hasCommit(target, commit)) {
      return true;
    }

    // Git before version 2.38 does not have this command, and then the result is false.
    const result = runGit(this.#project, ['merge-tree', '--write-tree', target, commit]);

    return result.status === 0 && result.stdout.trim() === this.#read(['rev-parse', `${target}^{tree}`])?.trim();
  }

  /**
   * Finds the newest commit of a branch, on this computer or in "origin".
   * @param {string} name
   * @returns {{ name: string, label: string, commit: string, local: string | null, ahead: number } | null} "local" is the
   * commit on this computer, and "ahead" is the number of commits that "origin" does not have.
   * @throws {UserError} When both places have different commits, or Git cannot read "origin".
   */
  findNewest(name) {
    const local = findCommit(this.#project, LOCAL_PREFIX + name);
    const remote = this.#findRemoteCommit(name);

    if (!local && !remote) {
      return null;
    }

    if (!remote || (local && this.hasCommit(local, remote))) {
      return { name, label: name, commit: local, local, ahead: remote ? this.#countCommits(remote, local) : 0 };
    }

    if (local && !this.hasCommit(remote, local)) {
      throw new UserError(`The branch "${name}" and its copy in "origin" have different commits. Join them first, and run the command again.`);
    }

    return { name, label: `origin/${name}`, commit: remote, local, ahead: 0 };
  }

  /**
   * Pushes a branch to the branch with the same name in "origin". Git refuses this when "origin" has other commits.
   * @param {string} name - A branch on this computer.
   */
  push(name) {
    this.#call(['push', '--quiet', '--set-upstream', 'origin', `${LOCAL_PREFIX}${name}:${LOCAL_PREFIX}${name}`]);
  }

  /**
   * Makes a commit of the staged files in the selected branch.
   * @param {string} message
   */
  commit(message) {
    this.#call(['commit', '--quiet', '--file', '-'], { input: message });
  }

  /**
   * Removes a file from the next commit. The file itself stays as it is.
   * @param {string} file - A path, relative to the root folder of the project.
   */
  unstage(file) {
    this.#call(['restore', '--staged', '--', `:(literal)${file}`]);
  }

  /** @param {string} name - A branch on this computer. */
  select(name) {
    this.#call(['switch', '--quiet', '--no-guess', name]);
  }

  /** Creates a branch without an upstream branch, and selects it. */
  createBranch(name, commit) {
    this.#call(['switch', '--quiet', '--no-track', '--create', name, commit]);
  }

  /**
   * Selects a branch, and moves it to its newest commit.
   * @param {{ name: string, commit: string, local: string | null }} branch - A result of "findNewest".
   * @returns {() => void} Selects the previous branch again.
   */
  selectNewest({ name, commit, local }) {
    const branch = this.findCurrentBranch();
    const previous = branch ? [branch] : ['--detach', this.getCurrentCommit()];
    const goBack = () => this.#call(['switch', '--quiet', ...previous]);

    if (!local) {
      this.createBranch(name, commit);

      return goBack;
    }

    this.#call(['switch', '--quiet', name]);

    if (local === commit) {
      return goBack;
    }

    try {
      this.#call(['merge', '--quiet', '--ff-only', commit]);
    } catch (error) {
      goBack();

      throw error;
    }

    return goBack;
  }

  /**
   * Merges a commit into the selected branch. After a failure the branch stays as it was.
   * @returns {{ files: string, details: string } | null} Null after a merge. "files" are the files with a conflict.
   */
  tryMerge(commit, message) {
    const result = runGit(this.#project, ['merge', '--quiet', '--no-ff', '--message', message, commit]);

    if (result.status === 0) {
      return null;
    }

    const files = this.#call(['diff', '--name-only', '--diff-filter=U']).trim();

    runGit(this.#project, ['merge', '--abort']);

    return { files, details: `${result.stderr}${result.stdout}`.trim() };
  }

  /**
   * Adds all changes of a commit to the selected branch as one commit. After a failure the branch stays as it was.
   * @throws {UserError} When Git or a hook refuses the commit.
   */
  commitSquash(commit, message) {
    const start = this.getCurrentCommit();

    try {
      this.#call(['merge', '--quiet', '--squash', commit]);
      this.commit(message);
    } catch (error) {
      // The caller made sure that the tree is clean, so this removes only the changes of the squash.
      this.#call(['reset', '--quiet', '--hard', start]);

      throw error;
    }
  }

  #call(args, options) {
    return callGit(this.#project, args, options);
  }

  #read(args) {
    return readGit(this.#project, args);
  }

  #countCommits(from, to) {
    return Number(this.#call(['rev-list', '--count', `${from}..${to}`]));
  }

  #findRemoteCommit(name) {
    const commit = this.#readRemoteBranches().get(name) ?? null;

    if (!commit || this.#isOffline) {
      return commit;
    }

    this.#call(['fetch', '--quiet', '--no-tags', 'origin', `+${LOCAL_PREFIX}${name}:${REMOTE_PREFIX}${name}`]);

    return findCommit(this.#project, REMOTE_PREFIX + name);
  }

  // Without "origin" the result is empty.
  #readRemoteBranches() {
    if (!this.#remoteBranches) {
      this.#remoteBranches = this.#loadRemoteBranches();
    }

    return this.#remoteBranches;
  }

  #loadRemoteBranches() {
    if (this.#read(['remote', 'get-url', 'origin']) === null) {
      return new Map();
    }

    if (this.#isOffline) {
      return parseBranches(this.#call(['for-each-ref', '--format=%(objectname) %(refname)', REMOTE_PREFIX]), REMOTE_PREFIX);
    }

    const result = runGit(this.#project, ['ls-remote', '--heads', 'origin']);

    if (result.status === 0) {
      return parseBranches(result.stdout, LOCAL_PREFIX);
    }

    throw new UserError(`Git cannot read "origin", so the base is possibly old. Correct the connection. To use the last known state, add "--offline".\n${result.stderr.trim()}`);
  }
}
