import { spawnSync } from 'node:child_process';
import { UserError } from './user-error.mjs';

export function runGit(project, args, { input } = {}) {
  const result = spawnSync('git', args, {
    cwd: project,
    input,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    // An agent cannot type a password, so Git must fail and not wait.
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });

  if (result.error) {
    throw result.error;
  }

  return result;
}

// Returns null when Git fails.
export function readGit(project, args) {
  const result = runGit(project, args);

  return result.status === 0 ? result.stdout : null;
}

// Shows the text of Git when it fails.
export function callGit(project, args, options) {
  const result = runGit(project, args, options);

  if (result.status !== 0) {
    throw new UserError(`"git ${args[0]}" failed with exit code ${result.status}.\n${(result.stderr + result.stdout).trim()}`);
  }

  return result.stdout;
}

export const findCommit = (project, name) => (
  readGit(project, ['rev-parse', '--verify', '--quiet', '--end-of-options', `${name}^{commit}`])?.trim() ?? null
);
