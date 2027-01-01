// Runs the tool of the host: "gh" for GitHub, and "glab" for GitLab.
import { spawnSync } from 'node:child_process';

const PROGRAMS = { github: 'gh', gitlab: 'glab' };

/** @type {(host: "github" | "gitlab") => string} */
export const getHostProgram = host => PROGRAMS[host];

/**
 * @param {string} project - The root folder of the project.
 * @param {"github" | "gitlab"} host
 * @param {string[]} args - The arguments of the program.
 * @param {string} [input] - The text for the standard input.
 * @returns {{ isStarted: boolean, isComplete: boolean, output: string }} "isStarted" is false when the program is not installed.
 */
export function runHost(project, host, args, input) {
  const { status, error, stdout, stderr } = spawnSync(getHostProgram(host), args, { cwd: project, input, encoding: 'utf8' });
  // The program possibly ends before it reads the input. Then its exit code and its text give the real reason.
  const isStarted = !error || error.code === 'EPIPE';

  return { isStarted, isComplete: isStarted && status === 0, output: isStarted ? `${stderr}${stdout}`.trim() : '' };
}
