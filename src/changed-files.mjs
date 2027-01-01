// Finds the files that the current work changes: commits after the base branch, and changes without a commit.
import { spawnSync } from 'node:child_process';
import { UserError } from './user-error.mjs';

function git(project, args) {
  const result = spawnSync('git', args, { cwd: project, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result.status === 0 ? result.stdout : null;
}

const split = output => (output ?? '').split('\0').filter(Boolean);

// All files that Git does not ignore. Without a repository the list is empty.
export function listProjectFiles(project, folder = '.') {
  return split(git(project, ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', folder]));
}

const findCommit = (project, name) => git(project, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`])?.trim();

// The copy of the remote branch is first, because a local branch is often old.
function findBase(project, settings, wanted) {
  const { production, integration } = settings.branches;
  const names = wanted ? [wanted] : settings.flow === 'simple' ? [production] : [integration, production];
  for (const name of names) {
    for (const ref of [`refs/remotes/origin/${name}`, `refs/heads/${name}`, ...(wanted ? [name] : [])]) {
      const commit = findCommit(project, ref);
      if (commit) return { name: ref.replace(/^refs\/(remotes|heads)\//, ''), commit };
    }
  }
  if (wanted) throw new UserError(`The base "${wanted}" does not exist.`);
  return null;
}

// Returns the files, and the name of the base, or null when no base branch exists.
export function findChangedFiles(project, settings, wanted) {
  if (git(project, ['rev-parse', '--git-dir']) === null) {
    throw new UserError('The project is not a Git repository, so the changed files are unknown. Give the paths, for example "src/file".');
  }
  const base = findBase(project, settings, wanted);
  if (!findCommit(project, 'HEAD')) return { files: listProjectFiles(project), base: null };
  // A copy of a repository with a short history possibly has no common commit. Then the list is longer than necessary.
  const start = base ? git(project, ['merge-base', base.commit, 'HEAD'])?.trim() || base.commit : 'HEAD';
  const changed = git(project, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--relative', start, '--']);
  if (changed === null) throw new UserError('"git diff" failed. Make sure that the repository is correct.');
  const added = split(git(project, ['ls-files', '-z', '--others', '--exclude-standard']));
  return { files: [...new Set([...split(changed), ...added])].sort(), base: base?.name ?? null };
}
