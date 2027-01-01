// The permission list of Claude Code for an autonomous run. With the permission mode "dontAsk", Claude Code refuses each
// action that the list does not contain. The list limits mistakes. It is not a sandbox, because a check runs project code.
import { SCRIPTS_FOLDER } from './script.mjs';

/** The start script sets this variable. Then "flow.mjs" refuses the decisions that only the user makes. */
export const AUTO_VARIABLE = 'AIF_WORKFLOW_AUTO';

const FLOW_SCRIPTS = ['flow', 'branch', 'rules', 'commits'];
const GIT_COMMANDS = ['add', 'commit -m', 'commit --message', 'commit --file', 'commit --amend', 'merge', 'restore --staged', 'status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'merge-base', 'blame'];
// The agent must not change its own limits, or the record of its work.
const PROTECTED_FILES = ['.ai-factory/flow.yaml', '.ai-factory/flow-state.json', '.ai-factory/flow-files.json', '.ai-factory/extensions/**', '.ai-factory/tools/**'];
// Git accepts a short form of a long option, so some rules contain only its start. "--output" writes a file.
const DENIED_GIT = [
  'push *', 'diff *--out*', 'log *--out*', 'show *--out*',
  // "branch.mjs select" replaces these, because it refuses a shared branch.
  'switch *', 'checkout *',
  'commit *--no-v*', 'commit * -n*',
];
const REQUEST_COMMANDS = { github: 'gh pr create --draft', gitlab: 'glab mr create --draft' };

const toBash = command => `Bash(${command})`;
const toGit = command => toBash(`git ${command}`);

// A check has no "*", because an argument can start different work, for example a second target of "make".
// Claude Code examines each part of a joined command alone. It permits "cd" into a folder of the project itself.
function listCheckCommands({ checks, areas }) {
  const commands = [...checks, ...Object.values(areas).flatMap(area => area.checks)]
    .flatMap(({ run }) => run.split(/\s*(?:&&|\|\||;|\|)\s*/))
    .filter(command => command && !command.startsWith('cd '));

  return [...new Set(commands)];
}

/**
 * @param {object} config - The values of flow.yaml.
 * @returns {{ permissions: { allow: string[], deny: string[] } }} Settings for the option "--settings" of Claude Code.
 */
export function createPermissions(config) {
  const { git } = config;
  const request = git.push && git.draft_request ? REQUEST_COMMANDS[git.host] : null;

  return {
    permissions: {
      allow: [
        'Edit(./**)',
        'Skill',
        ...FLOW_SCRIPTS.map(name => toBash(`node ${SCRIPTS_FOLDER}/${name}.mjs *`)),
        ...GIT_COMMANDS.map(command => toGit(`${command} *`)),
        ...listCheckCommands(config).map(command => toBash(command)),
        ...(request ? [toBash(`${request} *`)] : []),
      ],
      // A rule here has priority over each permission of the user.
      deny: [
        ...PROTECTED_FILES.map(file => `Edit(./${file})`),
        ...DENIED_GIT.map(toGit),
        // The request must go to the repository of the project.
        ...(request ? ['--repo', '-R'].map(option => toBash(`${request} *${option}*`)) : [toBash('gh *'), toBash('glab *')]),
        toBash(`node ${SCRIPTS_FOLDER}/release.mjs *`),
      ],
    },
  };
}
