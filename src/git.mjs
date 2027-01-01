// Runs Git. A script and the command "flow" use only these functions to call it.
import { spawnSync } from 'node:child_process';
import { UserError } from './user-error.mjs';

/**
 * @param {string} project - The root folder of the project.
 * @param {string[]} args - The arguments of Git.
 * @param {object} [options]
 * @param {string} [options.input] - The text for the standard input.
 * @returns {{ status: number, stdout: string, stderr: string }} The result, also when Git fails.
 * @throws {Error} When Git cannot start.
 */
export function runGit(project, args, { input } = {}) {
  const result = spawnSync('git', args, {
    cwd: project,
    input,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    // An agent cannot type a password, so Git must fail and not wait.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });

  // A hook can stop Git before it reads the input. Then the exit code and the text of Git give the real reason.
  if (result.error && result.error.code !== 'EPIPE') {
    throw result.error;
  }

  return result;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string[]} args - The arguments of Git.
 * @returns {string | null} The output, or null when Git fails.
 */
export function readGit(project, args) {
  const result = runGit(project, args);

  return result.status === 0 ? result.stdout : null;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string[]} args - The arguments of Git.
 * @param {object} [options] - The options of "runGit".
 * @returns {string} The output.
 * @throws {UserError} When Git fails. The error contains the text of Git.
 */
export function callGit(project, args, options) {
  const result = runGit(project, args, options);

  if (result.status !== 0) {
    throw new UserError(`"git ${args[0]}" failed with exit code ${result.status}.\n${(result.stderr + result.stdout).trim()}`);
  }

  return result.stdout;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} name - A commit, a branch or a tag.
 * @returns {string | null} The full hash of the commit, or null when it does not exist.
 */
export const findCommit = (project, name) => (
  readGit(project, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`])?.trim() ?? null
);

/** @type {(text: string) => string[]} */
export const splitLines = text => text.split('\n').filter(Boolean);
