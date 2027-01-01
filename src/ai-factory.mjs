// The connection to the installed ai-factory. It started this process, so its location is known.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { UserError } from './user-error.mjs';

const cli = realpathSync(process.argv[1]);
const skillsFolder = path.resolve(cli, '../../skills');

/** The skills that the flow calls. The other upstream skills are optional. */
export const MINIMUM_SKILLS = ['aif-plan', 'aif-implement', 'aif-verify', 'aif-review', 'aif-commit', 'aif-fix'];

/** The agents that the extension supports, as options of the wizard. */
export const SUPPORTED_AGENTS = [
  { value: 'claude', label: 'Claude Code' },
  { value: 'opencode', label: 'opencode' },
  { value: 'codex', label: 'Codex' },
  { value: 'cursor', label: 'Cursor' },
];

/**
 * @param {string} project - The root folder of the project.
 * @param {string[]} args - The arguments of the command.
 * @param {object} [options]
 * @param {boolean} [options.capture] - Return the output, and do not show it.
 * @returns {string} The output, or an empty text without "capture".
 * @throws {UserError} When the command fails.
 */
export function runAiFactory(project, args, { capture = false } = {}) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    cwd: project,
    encoding: 'utf8',
    // Warnings always go to the terminal, so "capture" returns only the normal output.
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    const details = capture ? `\n${result.stdout}` : '';

    throw new UserError(`The command "ai-factory ${args.join(' ')}" failed with exit code ${result.status}.${details}`);
  }

  return result.stdout ?? '';
}

/**
 * @returns {string[]} The skills that the installed ai-factory contains.
 * @throws {UserError} When the folder with the skills does not exist.
 */
export function listAvailableSkills() {
  if (!existsSync(skillsFolder)) {
    throw new UserError(`The skills of ai-factory are not in ${skillsFolder}.`);
  }

  return readdirSync(skillsFolder, { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name).toSorted();
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {{ id: string, skills: string[], servers: string[] }[]} The agents that ai-factory installed, with their upstream skills.
 */
export function readInstallation(project) {
  const { agents } = JSON.parse(readFileSync(path.join(project, '.ai-factory.json'), 'utf8'));
  const available = new Set(listAvailableSkills());

  return agents.map(({ id, installedSkills, mcp }) => ({
    id,
    // The extension installs its own skills. "ai-factory init" does not accept their names.
    skills: installedSkills.filter(skill => available.has(skill)),
    servers: Object.keys(mcp ?? {}).filter(name => mcp[name]),
  }));
}

const SERVER_NAMES = { chromeDevtools: 'chrome-devtools' };

/**
 * @param {object[]} installation - A result of "readInstallation".
 * @param {string[]} agents - The agents that the project must have.
 * @param {string[]} skills - The upstream skills that each agent must have.
 * @returns {string[] | null} The arguments for "ai-factory init", or null when the installation is already correct.
 */
export function planInstallation(installation, agents, skills) {
  const sameAgents = installation.length === agents.length && installation.every(agent => agents.includes(agent.id));
  // ai-factory adds this skill itself, because "aif" calls its scripts.
  const wanted = new Set(skills.includes('aif') ? [...skills, 'aif-skill-generator'] : skills);
  const sameSkills = installation.every(agent => agent.skills.length === wanted.size && agent.skills.every(skill => wanted.has(skill)));

  if (sameAgents && sameSkills) {
    return null;
  }

  const args = ['init', '--agents', agents.join(','), '--skills', [...wanted].join(',')];
  // "--mcp" applies to all agents, so only a server that all of them have can stay in the state file.
  const shared = installation[0]?.servers.filter(name => installation.every(agent => agent.servers.includes(name))) ?? [];

  if (shared.length > 0) {
    args.push('--mcp', shared.map(name => SERVER_NAMES[name] ?? name).join(','));
  }

  return args;
}
