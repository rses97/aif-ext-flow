// Reads facts about the project that give better first answers than fixed values.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';

const readGitValue = (project, args) => readGit(project, args)?.trim() ?? '';

/**
 * @param {string} project - The root folder of the project.
 * @returns {"github" | "gitlab" | "none"} The host in the address of "origin".
 */
export function findHost(project) {
  const url = readGitValue(project, ['remote', 'get-url', 'origin']);
  const host = /^(?:[a-z+]+:\/\/)?(?:[^@/]*@)?([^:/]+)/i.exec(url)?.[1] ?? '';

  if (/github/i.test(host)) {
    return 'github';
  }

  return /gitlab/i.test(host) ? 'gitlab' : 'none';
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The branch that probably contains the released work.
 */
export function findProductionBranch(project) {
  const refs = readGitValue(project, ['for-each-ref', '--format=%(refname)', 'refs/heads', 'refs/remotes/origin']).split('\n');
  const names = new Set(refs.map(ref => ref.replace(/^refs\/(heads|remotes\/origin)\//, '')));

  for (const name of ['main', 'master']) {
    if (names.has(name)) {
      return name;
    }
  }

  const remote = readGitValue(project, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).replace(/^origin\//, '');

  return remote || readGitValue(project, ['symbolic-ref', '--short', 'HEAD']) || null;
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The advice to the user when the skill "aif" did not describe the project yet.
 */
export function findMissingContext(project) {
  const { description, architecture } = readUpstreamPaths(project);
  const missing = [description, architecture].filter(file => !existsSync(path.join(project, file)));

  return missing.length > 0
    ? `The agents do not know this project yet, because ${missing.join(' and ')} ${missing.length > 1 ? 'do' : 'does'} not exist. Start the skill "aif" in your agent one time, for example "/aif" in Claude Code.`
    : null;
}
