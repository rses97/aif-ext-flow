// The facts about releases: the tags, the changelog in the production branch, and the open branches.
import { getSharedBase } from './branches.mjs';
import { CHANGELOG_FILE, findNewestVersion } from './changelog.mjs';
import { callGit, findCommit, readGit, splitLines } from './git.mjs';
import { UserError } from './user-error.mjs';
import { findLastVersion, toTag } from './versions.mjs';

/** The name of a release branch. Its first group is the version. */
export const RELEASE_BRANCH_PATTERN = /^(?:rc\/|chore\/release-)v(\d+\.\d+\.\d+)$/;
export const HOTFIX_PREFIX = 'hotfix/';

/** @type {(name: string) => boolean} */
export const isHotfix = name => name.startsWith(HOTFIX_PREFIX);
/** @type {(settings: object, version: string) => string} */
export const getReleaseBranch = ({ flow }, version) => (flow === 'staged' ? `rc/${toTag(version)}` : `chore/release-${toTag(version)}`);

/** Reads the facts of one project. */
export class ReleaseFacts {
  #project;
  #settings;
  #repository;

  /**
   * @param {object} context
   * @param {string} context.project - The root folder of the project.
   * @param {object} context.config - The values of flow.yaml.
   * @param {import('./repository.mjs').Repository} context.repository
   * @throws {UserError} When the flow of the project has no release commands.
   */
  constructor({ project, config, repository }) {
    this.#project = project;
    this.#settings = config.git;
    this.#repository = repository;

    if (this.#settings.flow === 'own') {
      throw new UserError('The release commands do not work in the flow "own". Follow your rule file.');
    }
  }

  /**
   * Gets the branches and the tags from "origin", and forgets the branches that the host deleted. A tag with a different commit on this computer is an error of Git, and the user must see it.
   * @throws {UserError} When "origin" does not exist, or Git cannot read it.
   */
  fetchTags() {
    if (readGit(this.#project, ['remote', 'get-url', 'origin']) === null) {
      throw new UserError('The repository has no "origin", and a release needs one.');
    }

    callGit(this.#project, ['fetch', '--quiet', '--prune', '--tags', 'origin']);
  }

  /** @returns {object} The production branch, as from "Repository.findNewest". */
  getProduction() {
    return getSharedBase(this.#repository, this.#settings.branches.production);
  }

  /**
   * @param {string} commit - A commit of the production branch.
   * @returns {string | null} The newest version in its changelog.
   */
  readMergedVersion(commit) {
    return findNewestVersion(readGit(this.#project, ['show', `${commit}:./${CHANGELOG_FILE}`]));
  }

  /**
   * @param {string | null} version - The result of "readMergedVersion".
   * @returns {boolean} True when a release is merged, but has no tag. An old changelog in a project without tags does not count.
   */
  isOpenRelease(version) {
    return version !== null && !findCommit(this.#project, `refs/tags/${toTag(version)}`) && findLastVersion(this.#project) !== null;
  }

  /**
   * @param {object} production - The result of "getProduction".
   * @returns {string[]} The branches of releases and hotfixes that production does not have yet.
   */
  listOpenBranches(production) {
    const names = splitLines(callGit(this.#project, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin']))
      .map(ref => ref.replace(/^refs\/(heads|remotes\/origin)\//, ''))
      .filter(name => RELEASE_BRANCH_PATTERN.test(name) || isHotfix(name));

    return [...new Set(names)].filter(name => this.listTips(name).some(tip => !this.#repository.hasChangesOf(production.commit, tip)));
  }

  /**
   * @param {string} name - A branch.
   * @returns {string[]} Its commits on this computer and in "origin". The branch possibly does not exist in one place.
   */
  listTips(name) {
    return this.#repository.listKnownCommits(name);
  }
}
