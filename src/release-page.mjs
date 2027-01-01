// Creates the page of a release on the host.
import { getHostProgram, runHost } from './host.mjs';
import { UserError } from './user-error.mjs';

const CREATE_OPTIONS = {
  github: tag => ['--verify-tag', '--title', tag, '--notes-file', '-'],
  gitlab: tag => ['--name', tag, '--notes-file', '-'],
};

/**
 * @param {string} project - The root folder of the project.
 * @param {"github" | "gitlab"} host
 * @param {string} tag
 * @returns {boolean} True when the page exists. False is not a proof, because the program can fail.
 */
export const hasPage = (project, host, tag) => runHost(project, host, ['release', 'view', tag]).isComplete;

/**
 * @param {string} project - The root folder of the project.
 * @param {"github" | "gitlab"} host
 * @param {{ tag: string, notes: string }} release
 * @throws {UserError} When the program is not installed, or the host refuses.
 */
export function createPage(project, host, { tag, notes }) {
  const program = getHostProgram(host);
  const { isStarted, isComplete, output } = runHost(project, host, ['release', 'create', tag, ...CREATE_OPTIONS[host](tag)], notes || tag);

  if (!isStarted) {
    throw new UserError(`The program "${program}" did not start, so the release page does not exist. Install it, and run the command again. All other steps are complete.`);
  }

  if (!isComplete) {
    throw new UserError(`"${program} release create" failed. Correct the problem, and run the command again. All other steps are complete.\n${output}`);
  }
}
