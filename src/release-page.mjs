// Creates the page of a release on the host, with the tool "gh" or "glab".
import { spawnSync } from 'node:child_process';
import { UserError } from './user-error.mjs';

const HOSTS = {
  github: { program: 'gh', createArguments: tag => ['release', 'create', tag, '--verify-tag', '--title', tag, '--notes-file', '-'] },
  gitlab: { program: 'glab', createArguments: tag => ['release', 'create', tag, '--name', tag, '--notes-file', '-'] },
};

/**
 * @param {string} project - The root folder of the project.
 * @param {"github" | "gitlab"} host
 * @param {string} tag
 * @returns {boolean} True when the page exists. False is not a proof, because the program can fail.
 */
export const hasPage = (project, host, tag) => spawnSync(HOSTS[host].program, ['release', 'view', tag], { cwd: project }).status === 0;

/**
 * @param {string} project - The root folder of the project.
 * @param {"github" | "gitlab"} host
 * @param {{ tag: string, notes: string }} release
 * @throws {UserError} When the program is not installed, or the host refuses.
 */
export function createPage(project, host, { tag, notes }) {
  const { program, createArguments } = HOSTS[host];
  const { status, error, stdout, stderr } = spawnSync(program, createArguments(tag), { cwd: project, input: notes || tag, encoding: 'utf8' });

  if (error) {
    throw new UserError(`The program "${program}" did not start, so the release page does not exist. Install it, and run the command again. All other steps are complete.`);
  }

  if (status !== 0) {
    throw new UserError(`"${program} release create" failed. Correct the problem, and run the command again. All other steps are complete.\n${(stderr + stdout).trim()}`);
  }
}
