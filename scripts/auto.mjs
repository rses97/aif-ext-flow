// Starts an autonomous run in Claude Code, with a permission list and the budget from flow.yaml.
import { spawnSync } from 'node:child_process';
import { AUTO_VARIABLE, createPermissions, listOpenChecks } from '../src/auto-permissions.mjs';
import { readConfig } from '../src/config.mjs';
import { findOwnHooksFolder } from '../src/hooks.mjs';
import { formatJson } from '../src/json-text.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node auto.mjs <command>

  start <request>     do a request without questions. Use quotation marks around the request
  next                continue the run after a stop, for example after a usage limit
  permissions         show the permission list, and start nothing

  --help              show this text

Claude Code refuses each action that the permission list does not contain. It asks nothing. The run stops when it costs more
than "auto.budget" in flow.yaml.`;

const PROMPTS = { start: request => `/aif-flow auto ${request}`, next: () => '/aif-flow auto next' };

/**
 * @param {string} prompt
 * @param {object} config - The values of flow.yaml.
 * @param {object} permissions - The result of "createPermissions".
 * @returns {string[]} The arguments for the program "claude".
 */
function createArguments(prompt, config, permissions) {
  const { budget } = config.auto;

  return [
    '--print', prompt, '--permission-mode', 'dontAsk', '--settings', JSON.stringify(permissions),
    ...(budget ? ['--max-budget-usd', String(budget)] : []),
  ];
}

function startClaude(project, args) {
  const { status, error } = spawnSync('claude', args, { cwd: project, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, [AUTO_VARIABLE]: '1' } });

  if (error?.code === 'ENOENT') {
    throw new UserError('The program "claude" does not exist. Install Claude Code, or start the run in your agent with "/aif-flow auto <request>".', { cause: error });
  }

  if (error) {
    throw error;
  }

  if (status !== 0) {
    throw new UserError('Claude Code stopped with an error or a limit. The complete tasks are in commits. To see the state, run "flow.mjs next". To continue, run "auto.mjs next".');
  }
}

function run() {
  const { values, positionals: [name, request, ...rest] } = readArguments({}, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const isCorrect = ['start', 'next', 'permissions'].includes(name) && rest.length === 0 && Boolean(request?.trim()) === (name === 'start');

  if (!isCorrect) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  const project = findProject();
  const { config } = readConfig(project);
  const permissions = createPermissions(config, findOwnHooksFolder(project));

  if (name === 'permissions') {
    return console.log(formatJson(permissions).trimEnd());
  }

  if (config.auto === 'off') {
    throw new UserError('"auto: off" in flow.yaml forbids the mode without questions in this project.');
  }

  for (const command of listOpenChecks(config)) {
    console.error(`Claude Code will refuse the check "${command}", because a permission cannot contain "*". Put the command into a script or a build file, and name this in "checks".`);
  }

  return startClaude(project, createArguments(PROMPTS[name](request), config, permissions));
}

runScript(run);
