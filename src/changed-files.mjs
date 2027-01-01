// Finds the files that the current work changes: commits after the base branch, and changes without a commit.
import { listBaseBranches } from './branch-names.mjs';
import { findCommit, readGit } from './git.mjs';
import { UserError } from './user-error.mjs';

const parseFileList = output => (output ?? '').split('\0').filter(Boolean);

/**
 * @param {string} project - The root folder of the project.
 * @param {string} [folder] - A folder of the project.
 * @returns {string[]} All files that Git does not ignore. Without a repository the list is empty.
 */
export function listProjectFiles(project, folder = '.') {
  return parseFileList(readGit(project, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', folder]));
}

// The copy of the remote branch is first, because a local branch is often old.
function findBase(project, settings, wanted) {
  const names = wanted ? [wanted] : listBaseBranches(settings);

  for (const name of names) {
    for (const ref of [`refs/remotes/origin/${name}`, `refs/heads/${name}`, ...(wanted ? [name] : [])]) {
      const commit = findCommit(project, ref);

      if (commit) {
        return { name: ref.replace(/^refs\/(remotes|heads)\//, ''), commit };
      }
    }
  }

  if (wanted) {
    throw new UserError(`The base "${wanted}" does not exist.`);
  }

  return null;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {object} settings - The group "git" of flow.yaml.
 * @param {string} [wanted] - The base. The default is the base branch of the flow.
 * @returns {{ files: string[], base: string | null }} The files, and the name of the base, or null when no base branch exists.
 * @throws {UserError} When the project is not a repository, or the base does not exist.
 */
export function findChangedFiles(project, settings, wanted) {
  if (readGit(project, ['rev-parse', '--git-dir']) === null) {
    throw new UserError('The project is not a Git repository, so the changed files are unknown. Give the paths, for example "src/file".');
  }

  const base = findBase(project, settings, wanted);

  if (!findCommit(project, 'HEAD')) {
    return { files: listProjectFiles(project), base: null };
  }

  // A copy of a repository with a short history possibly has no common commit. Then the list is longer than necessary.
  const start = base ? readGit(project, ['merge-base', base.commit, 'HEAD'])?.trim() || base.commit : 'HEAD';
  const changed = readGit(project, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--relative', start, '--']);

  if (changed === null) {
    throw new UserError('"git diff" failed. Make sure that the repository is correct.');
  }

  const added = parseFileList(readGit(project, ['ls-files', '-z', '--others', '--exclude-standard']));

  return { files: [...new Set([...parseFileList(changed), ...added])].toSorted(), base: base?.name ?? null };
}
