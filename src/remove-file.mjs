// Deletes one file of the project for an autonomous run. The permission list does not permit "rm" and "git rm", because
// a pattern for their paths cannot protect the files of the workflow.
import { lstatSync, realpathSync, rmSync } from 'node:fs';
import path from 'node:path';
import { runGit } from './git.mjs';
import { UserError } from './user-error.mjs';

const PROTECTED_FOLDERS = ['.git', '.ai-factory', '.claude'];

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path of the file. Git must have its content, so a person can restore it.
 * @returns {string} The result for the agent.
 * @throws {UserError} When the path is not a file of the project, or its content is not in a commit.
 */
export function removeFile(project, file) {
  const target = path.resolve(file);

  if (!lstatSync(target, { throwIfNoEntry: false })) {
    throw new UserError(`The file "${file}" does not exist.`);
  }

  // A link in the path must not lead to a different place. The file itself can be a link, and then only the link goes away.
  const real = path.join(realpathSync(path.dirname(target)), path.basename(target));
  const name = path.relative(realpathSync(project), real).split(path.sep).join('/');

  if (name.startsWith('../') || path.isAbsolute(name) || PROTECTED_FOLDERS.includes(name.split('/')[0].toLowerCase()) || lstatSync(target).isDirectory()) {
    throw new UserError(`"${file}" is not a file that this command can delete. It deletes one file of the project, and no folder and no file of the workflow.`);
  }

  const isInCommit = runGit(project, ['cat-file', '-e', `HEAD:./${name}`]).status === 0
    && runGit(project, ['diff', '--quiet', 'HEAD', '--', `:(literal)${name}`]).status === 0;

  if (!isInCommit) {
    throw new UserError(`The content of "${file}" is not in a commit, so nobody could restore it. Make the commit first.`);
  }

  rmSync(target);

  return `Deleted "${name}". Add the change with "git add", as each other change.`;
}
