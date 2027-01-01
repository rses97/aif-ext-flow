// Completes a release after the merge into the production branch. It finds the steps that are not complete, shows them, and
// does them when a person agrees.
import { getSharedBase } from './branches.mjs';
import { CHANGELOG_FILE, readNotes } from './changelog.mjs';
import { readLog } from './commit-log.mjs';
import { callGit, findCommit, splitLines } from './git.mjs';
import { getReleaseBranch, ReleaseFacts } from './release-facts.mjs';
import { createPage, hasPage } from './release-page.mjs';
import { UserError } from './user-error.mjs';
import { findLastVersion, toTag } from './versions.mjs';

const shorten = commit => commit.slice(0, 7);

/** The last part of a release. */
export class ReleaseFinish {
  #project;
  #settings;
  #repository;
  #facts;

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
  }

  /**
   * Completes a release after the merge into the production branch.
   * @param {object} options
   * @param {boolean} [options.yes] - A person agreed. Without it, the function only shows the steps.
   * @param {boolean} [options.hotfix] - Merge the hotfix into the other branches, and do not create them again.
   * @param {boolean} [options.keep] - The same for a release, when the integration branch has newer work.
   * @param {(text: string) => void} options.print - Shows one text.
   * @returns {string} The result for the user.
   * @throws {UserError} When the release is not merged, or a step would delete work that is not released.
   */
  run({ yes = false, hotfix = false, keep = false, print }) {
    this.#repository.assertReady();
    this.#facts.fetchTags();
    const release = this.#findRelease();
    const steps = [
      ...this.#planTag(release),
      ...(this.#settings.flow === 'staged' ? this.#planBranches(release, hotfix || keep) : []),
      ...this.#planCleanup(release),
      ...this.#planPage(release),
    ];
    const open = this.#facts.listOpenBranches(release.production);

    if (steps.length === 0) {
      if (open.length > 0) {
        throw new UserError(`The release ${release.tag} is complete, but "${open[0]}" is not merged into "${release.production.name}". A person must merge it first.`);
      }

      return `The release ${release.tag} is complete. There is nothing to do.`;
    }

    const notes = [...this.#formatMissing(release), ...open.map(name => `Note: "${name}" is not merged into "${release.production.name}".`)];
    const list = [`Release ${release.tag}, commit ${shorten(release.commit)} of "${release.production.name}":`, ...steps.map(({ text }) => `- ${text}`), ...notes].join('\n');

    if (!yes) {
      return `${list}\n\nNothing changed. These steps change shared branches or the host. When a person agrees, run the command again with "--yes".`;
    }

    print(list);
    this.#repository.selectNewest(release.production);

    for (const { text, run } of steps) {
      run();
      print(`Complete: ${text}`);
    }

    return `The release ${release.tag} is complete.`;
  }

  // The changelog in production says which release is merged, also when the branch of the release does not exist now.
  #findRelease() {
    const production = this.#facts.getProduction();
    const version = this.#facts.readMergedVersion(production.commit);

    if (!version) {
      throw new UserError(`${CHANGELOG_FILE} in "${production.name}" contains no release. A person must merge the release branch first.`);
    }

    const tag = toTag(version);
    const tagged = findCommit(this.#project, `refs/tags/${tag}`);

    // A tag that exists must not hide a release that never got a correct one. "origin" has the same tag, or the command
    // already stopped, because Git refuses to get a different one.
    if (tagged && !(this.#repository.hasCommit(production.commit, tagged) && this.#facts.readMergedVersion(tagged) === version)) {
      throw new UserError(`The tag ${tag} exists, but its commit ${shorten(tagged)} is not the release ${version} in "${production.name}". Find out who made the tag. Delete it on this computer and in "origin" only when nobody uses it, and run the command again.`);
    }

    return { production, version, tag, commit: tagged ?? this.#findReleaseCommit(production, version) };
  }

  // The commit of the merge, and not a later one. The release is the last change of the changelog before it.
  #findReleaseCommit(production, version) {
    const commits = splitLines(this.#git('log', '--first-parent', '--format=%H', production.commit, '--', CHANGELOG_FILE));

    return commits.find(commit => this.#facts.readMergedVersion(commit) === version) ?? production.commit;
  }

  #planTag({ tag, commit }) {
    const remote = this.#git('ls-remote', '--tags', 'origin', `refs/tags/${tag}`).trim();

    return remote ? [] : [{
      text: `create the tag ${tag} and push it`,
      run: () => {
        if (!findCommit(this.#project, `refs/tags/${tag}`)) {
          this.#git('tag', '--annotate', tag, commit, '--message', tag);
        }

        this.#git('push', '--quiet', 'origin', `refs/tags/${tag}`);
      },
    }];
  }

  #planBranches(release, isForward) {
    const { integration, qa } = this.#settings.branches;

    return [integration, qa].filter(Boolean).flatMap(name => {
      const branch = this.#repository.findNewest(name);

      if (!branch || branch.commit === release.production.commit) {
        return [];
      }

      return isForward ? this.#planForward(release, branch) : this.#planNew(release, name === integration ? getSharedBase(this.#repository, name) : branch, name === integration);
    });
  }

  #planForward({ production }, branch) {
    return this.#repository.hasCommit(branch.commit, production.commit) ? [] : [{
      text: `merge "${production.name}" into "${branch.name}", and push "${branch.name}"`,
      run: () => this.#mergeForward(production, branch),
    }];
  }

  #planNew(release, branch, isProtected) {
    if (isProtected && !this.#isReleased(release, branch.commit)) {
      throw new UserError(`"${branch.name}" has work that is not in the release ${release.tag}, so the command does not create this branch again. To keep the work, run the command with "--keep". Then it merges "${release.production.name}" into "${branch.name}".`);
    }

    return [{
      text: `create "${branch.name}" again from "${release.production.name}", and push it. Its old commit is ${shorten(branch.commit)}`,
      run: () => {
        // The last argument makes sure that nobody added a commit after the plan.
        this.#git('push', '--quiet', 'origin', `${release.production.commit}:refs/heads/${branch.name}`, `--force-with-lease=refs/heads/${branch.name}:${branch.commit}`);

        if (branch.local) {
          this.#git('branch', '--quiet', '--force', '--no-track', branch.name, release.production.commit);
        }
      },
    }];
  }

  // A squash merge hides the history, but the branch of the release still has it.
  #isReleased({ production, version }, commit) {
    const tips = this.#facts.listTips(getReleaseBranch(this.#settings, version));

    return tips.some(tip => this.#repository.hasCommit(tip, commit) && this.#repository.hasChangesOf(production.commit, tip))
      || this.#repository.hasChangesOf(production.commit, commit);
  }

  #mergeForward(production, branch) {
    const goBack = this.#repository.selectNewest(branch);
    const failure = this.#repository.tryMerge(production.commit, `Merge branch '${production.name}' into ${branch.name}`);

    if (failure) {
      goBack();

      throw new UserError(`Git cannot merge "${production.name}" into "${branch.name}". Make this merge on a work branch, and create a merge request into "${branch.name}". Then run this command again.\n${failure.files || failure.details}`);
    }

    try {
      this.#git('push', '--quiet', 'origin', branch.name);
    } catch (error) {
      goBack();
      this.#git('branch', '--quiet', '--force', branch.name, branch.commit);

      throw error;
    }

    goBack();
  }

  #planCleanup({ production, version }) {
    const name = getReleaseBranch(this.#settings, version);
    const tips = this.#facts.listTips(name);
    const isMerged = tips.length > 0 && tips.every(tip => this.#repository.hasChangesOf(production.commit, tip));
    const newest = isMerged ? this.#repository.findNewest(name) : null;

    return newest ? [{
      text: `delete the merged branch "${name}"`,
      run: () => {
        if (newest.local) {
          this.#git('branch', '--quiet', '--delete', '--force', name);
        }

        if (this.#git('ls-remote', '--heads', 'origin', `refs/heads/${name}`).trim()) {
          this.#git('push', '--quiet', 'origin', `:refs/heads/${name}`);
        }
      },
    }] : [];
  }

  #planPage({ production, version, tag }) {
    const { host } = this.#settings;

    if (host === 'none' || hasPage(this.#project, host, tag)) {
      return [];
    }

    const notes = readNotes(this.#git('show', `${production.commit}:./${CHANGELOG_FILE}`), version);

    return [{ text: `create the release page of ${tag} on ${host}`, run: () => createPage(this.#project, host, { tag, notes }) }];
  }

  // Work that came into production between the release commit and its merge. The tag has it, but the changelog does not.
  #formatMissing({ commit, version, production }) {
    const previous = findLastVersion(this.#project, `${commit}^`);
    const notes = readNotes(this.#git('show', `${production.commit}:./${CHANGELOG_FILE}`), version);
    const missing = readLog(this.#project, previous && toTag(previous), `${commit}^`).entries.filter(({ hash }) => !notes.includes(shorten(hash)));

    return missing.length > 0 ? ['Note: these commits are in the release, but the changelog does not contain them:', ...missing.map(({ hash, header }) => `  ${shorten(hash)} ${header}`)] : [];
  }

  #git(...args) {
    return callGit(this.#project, args);
  }
}
