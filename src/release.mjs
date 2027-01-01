// Prepares a release and a hotfix, up to the merge request. Each command reads the facts from Git and "origin" again, so a
// second run is safe, also after a stop.
import { findNameProblem } from './branch-names.mjs';
import { getSharedBase } from './branches.mjs';
import { CHANGELOG_FILE, readNotes, writeChangelog } from './changelog.mjs';
import { readText } from './changes.mjs';
import { findVersionPart, readLog } from './commit-log.mjs';
import { findMessageProblems } from './commit-messages.mjs';
import { callGit } from './git.mjs';
import { getReleaseBranch, HOTFIX_PREFIX, isHotfix, RELEASE_BRANCH_PATTERN, ReleaseFacts } from './release-facts.mjs';
import { UserError } from './user-error.mjs';
import { writeVersion } from './version-files.mjs';
import { compareVersions, findLastVersion, incrementVersion, isVersion, toTag } from './versions.mjs';

const formatMessage = version => `chore: release ${toTag(version)}`;
const shorten = commit => commit.slice(0, 7);

function assertVersion(version) {
  if (!isVersion(version)) {
    throw new UserError(`"${version}" is not a correct version. Use three numbers, for example "1.2.0".`);
  }
}

/** The release commands of one project. */
export class Release {
  #project;
  #settings;
  #repository;
  #facts;
  #versionFiles;

  /**
   * @param {object} context
   * @param {string} context.project - The root folder of the project.
   * @param {object} context.config - The values of flow.yaml.
   * @param {import('./repository.mjs').Repository} context.repository
   * @throws {UserError} When the flow of the project has no release commands.
   */
  constructor(context) {
    this.#project = context.project;
    this.#settings = context.config.git;
    this.#repository = context.repository;
    this.#facts = new ReleaseFacts(context);
    this.#versionFiles = context.config.release.version_files;
  }

  /**
   * Creates the branch of a release from the newest accepted work, and selects it.
   * @param {{ version?: string }} options - The default version comes from the commits.
   * @returns {string} The result for the user.
   * @throws {UserError} When a different release is open, or the version is not clear.
   */
  start({ version: wanted }) {
    this.#repository.assertReady();
    this.#facts.fetchTags();
    const production = this.#facts.getProduction();
    const base = this.#settings.flow === 'staged' ? getSharedBase(this.#repository, this.#settings.branches.integration) : production;
    const open = this.#facts.listOpenBranches(production).filter(name => !isHotfix(name));

    if (open.length > 0) {
      throw new UserError(`The release branch "${open[0]}" is already open. Select it, and run "release.mjs cut". If you do not need it, delete it on this computer and in "origin".`);
    }

    this.#assertNoOpenRelease(production);

    if (!this.#repository.hasChangesOf(base.commit, production.commit)) {
      throw new UserError(`"${base.name}" does not have all changes of "${production.name}", so the release would delete them. Complete the last hotfix with "release.mjs finish --hotfix", or merge "${production.name}" into "${base.name}".`);
    }

    const { version, entries, dropped, last } = this.#planVersion(base.commit, wanted);
    const name = getReleaseBranch(this.#settings, version);

    this.#repository.assertFreeName(name);
    this.#repository.createBranch(name, base.commit);

    return [
      `Created the branch "${name}" from ${base.label} (${shorten(base.commit)}). The last release is ${last ? toTag(last) : 'not known'}.`,
      ...entries.map(({ header }) => `- ${header}`),
      ...this.#formatDropped(dropped),
      ...(this.#versionFiles.length === 0 ? ['"release.version_files" in flow.yaml is empty, so no file of the product gets the version.'] : []),
      '',
      `Next: test this branch. Put corrections into it as commits. Then run "release.mjs cut".`,
    ].join('\n');
  }

  /**
   * Creates the branch of a hotfix from the newest released work, and selects it.
   * @param {string} text - The name, with or without "hotfix/".
   * @returns {string} The result for the user.
   * @throws {UserError} When the name is not correct, or the last release is not complete.
   */
  startHotfix(text) {
    const name = isHotfix(text) ? text : HOTFIX_PREFIX + text;
    const problem = findNameProblem(name, this.#settings);

    if (problem) {
      throw new UserError(problem);
    }

    this.#repository.assertReady();
    this.#repository.assertFreeName(name);
    this.#facts.fetchTags();
    const production = this.#facts.getProduction();

    this.#assertNoOpenRelease(production);
    const open = this.#facts.listOpenBranches(production).filter(other => !isHotfix(other));

    this.#repository.createBranch(name, production.commit);

    return [
      `Created the branch "${name}" from ${production.label} (${shorten(production.commit)}).`,
      ...open.map(other => `Warning: the release branch "${other}" is open. After the hotfix, merge "${production.name}" into it, and run "release.mjs cut" there again.`),
      '',
      'Next: correct the error, and make the commits. Then run "release.mjs cut".',
    ].join('\n');
  }

  /**
   * Writes the version and the changelog, and makes the release commit on the selected branch. It makes no tag.
   * @param {{ version?: string }} options - The default is the version in the name of the branch, or the next one.
   * @returns {string} The result for the user.
   * @throws {UserError} When the branch is not correct. Then nothing changes.
   */
  cut({ version: wanted }) {
    const branch = this.#repository.findCurrentBranch() ?? '';
    const branchVersion = RELEASE_BRANCH_PATTERN.exec(branch)?.[1];

    if (!branchVersion && !isHotfix(branch)) {
      throw new UserError('Select a release branch or a hotfix branch first. "release.mjs start" and "release.mjs hotfix <text>" create them.');
    }

    if (branchVersion && wanted && wanted !== branchVersion) {
      throw new UserError(`The version of this branch is ${branchVersion}. For a different version, delete the branch and start the release again.`);
    }

    this.#repository.assertReady();
    this.#facts.fetchTags();
    const production = this.#facts.getProduction();

    if (!this.#repository.hasCommit('HEAD', production.commit)) {
      throw new UserError(`The branch does not contain the newest "${production.name}", so the changelog would not describe the release. Run "git merge ${production.label}", and run this command again.`);
    }

    const { version, last, dropped } = this.#planVersion('HEAD', branchVersion ?? wanted);

    if (this.#readHeader('HEAD') === formatMessage(version)) {
      return `The release commit of ${toTag(version)} is already the newest commit.\n\n${this.#formatRequest(branch, production)}`;
    }

    this.#commitRelease(version, last);

    return [
      `Created the release commit of ${toTag(version)} (${shorten(this.#repository.getCurrentCommit())}). ${CHANGELOG_FILE}:`, '',
      readNotes(readText(this.#project, CHANGELOG_FILE), version), '',
      ...this.#formatDropped(dropped),
      this.#formatRequest(branch, production),
    ].join('\n');
  }

  /** @returns {string} The last release, the open branches, and the next command. */
  describe() {
    this.#facts.fetchTags();
    const production = this.#facts.getProduction();
    const last = findLastVersion(this.#project);
    const merged = this.#facts.readMergedVersion(production.commit);
    const open = this.#facts.listOpenBranches(production);

    return [
      `Last release: ${last ? toTag(last) : 'none'}`,
      ...open.map(name => `Open: ${name}. Select it, and run "release.mjs cut". Then a person merges it into "${production.name}".`),
      ...(this.#facts.isOpenRelease(merged) ? [`${toTag(merged)} is merged, but it has no tag. Run "release.mjs finish", or "release.mjs finish --hotfix" after a hotfix.`] : []),
      ...(open.length === 0 && !this.#facts.isOpenRelease(merged) ? ['No release is open. To complete a step that stopped after the tag, run "release.mjs finish".'] : []),
    ].join('\n');
  }

  #git(...args) {
    return callGit(this.#project, args);
  }

  #readHeader(commit) {
    return this.#git('log', '-1', '--format=%s', commit).trim();
  }

  #assertNoOpenRelease(production) {
    const merged = this.#facts.readMergedVersion(production.commit);

    if (this.#facts.isOpenRelease(merged)) {
      throw new UserError(`The release ${toTag(merged)} is merged, but it has no tag. Run "release.mjs finish" first.`);
    }
  }

  #planVersion(commit, wanted) {
    const last = findLastVersion(this.#project, commit);
    const newest = findLastVersion(this.#project);

    if (newest && newest !== last) {
      throw new UserError(`The work does not contain the last release ${toTag(newest)}. Run "release.mjs finish" to complete that release.`);
    }

    const { entries, dropped } = readLog(this.#project, last && toTag(last), commit);
    const part = findVersionPart(entries);

    if (wanted) {
      assertVersion(wanted);

      if (last && compareVersions(wanted, last) <= 0) {
        throw new UserError(`The version ${wanted} must be newer than the last release ${last}.`);
      }

      return { version: wanted, last, entries, dropped };
    }

    if (!last) {
      throw new UserError('The project has no release with a tag such as "v1.2.0", so give the first version, for example "--version 1.0.0".');
    }

    if (!part) {
      throw new UserError(`No commit after ${toTag(last)} changes something for users, so the next version is not clear. If you want a release, add "--version".`);
    }

    return { version: incrementVersion(last, part), last, entries, dropped };
  }

  #formatDropped(dropped) {
    return dropped.length > 0 ? ['The changelog does not contain these commits, because their messages have no type:', ...dropped.map(({ hash, header }) => `- ${shorten(hash)} ${header}`)] : [];
  }

  #formatRequest(branch, production) {
    return `Next: push the branch with "git push --set-upstream origin ${branch}", and create a merge request into "${production.name}". After the merge, run "release.mjs finish${isHotfix(branch) ? ' --hotfix' : ''}".`;
  }

  #commitRelease(version, lastVersion) {
    const start = this.#repository.getCurrentCommit();
    const message = formatMessage(version);
    const problems = findMessageProblems(this.#project, this.#settings, message);

    if (problems) {
      throw new UserError(problems);
    }

    try {
      writeVersion(this.#project, this.#versionFiles, version);
      writeChangelog(this.#project, this.#settings, { version, lastVersion });
      this.#git('add', '--', CHANGELOG_FILE, ...this.#versionFiles);
      this.#git('commit', '--quiet', '--message', message);
    } catch (error) {
      // The tree was clean, so this removes only the changes of this command.
      this.#git('add', '--all', '--', ...[CHANGELOG_FILE].filter(file => readText(this.#project, file) !== null));
      this.#git('reset', '--quiet', '--hard', start);

      throw error;
    }
  }
}
