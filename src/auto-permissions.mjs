// The permission list of Claude Code for an autonomous run. With the permission mode "dontAsk", Claude Code refuses each
// action that the list does not contain. The list limits mistakes. It is not a sandbox, because a check runs project code.
import { HOOK_FILES } from './hooks.mjs';
import { MCP_FILES } from './mcp.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';

/** The start script sets this variable. Then "flow.mjs" refuses the decisions that only the user makes. */
export const AUTO_VARIABLE = 'AIF_WORKFLOW_AUTO';

const FLOW_SCRIPTS = ['flow', 'branch', 'rules', 'commits'];
const GIT_COMMANDS = ['add', 'merge', 'status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'merge-base', 'blame'];
/** The files that an agent must not change or delete in an autonomous run, as patterns. */
export const PROTECTED_FILES = [
  // The agent must not change its own limits, or the record of its work.
  '.ai-factory/flow.yaml', '.ai-factory/flow-state.json', '.ai-factory/flow-files.json', '.ai-factory/extensions/**', '.ai-factory/tools/**',
  // These files give permissions, or start programs without a question, also after this run. A skill can do both.
  '**/.claude/**', '**/.agents/**', '**/.opencode/**', '**/.codex/**', '**/.cursor/**', 'opencode.jsonc', '.git/**',
  ...HOOK_FILES,
  ...MCP_FILES,
];
// Git accepts a short form of a long option, so some rules contain only its start. "--output" writes a file.
const DENIED_GIT = [
  'push *', 'diff *--out*', 'log *--out*', 'show *--out*',
  // "branch.mjs" replaces these. It refuses a shared branch, and it cannot skip a hook or delete a change.
  'switch *', 'checkout *', 'commit *', 'restore *', 'merge *--no-v*',
];

const toBash = command => `Bash(${command})`;
const toGit = command => toBash(`git ${command}`);

/**
 * In a permission, each "*" accepts all text, so such a check would permit other commands also.
 * @param {object} config - The values of flow.yaml.
 * @returns {string[]} The commands from "checks" that the list cannot contain.
 */
export const listOpenChecks = config => listCheckCommands(config).filter(command => command.includes('*'));

// A check gets no "*" at its end, because an argument can start different work, for example a second target of "make".
// Claude Code examines each part of a joined command alone. It permits "cd" into a folder of the project itself.
function listCheckCommands({ checks, areas }) {
  const commands = [...checks, ...Object.values(areas).flatMap(area => area.checks)]
    .flatMap(({ run }) => run.split(/\s*(?:&&|\|\||;|\|)\s*/))
    .filter(command => command && !command.startsWith('cd '));

  return [...new Set(commands)];
}

/**
 * @param {object} config - The values of flow.yaml.
 * @param {string | null} [hooksFolder] - The result of "findOwnHooksFolder".
 * @returns {{ permissions: { allow: string[], deny: string[] } }} Settings for the option "--settings" of Claude Code.
 */
export function createPermissions(config, hooksFolder = null) {
  const openChecks = listOpenChecks(config);

  return {
    permissions: {
      allow: [
        'Edit(./**)',
        'Skill',
        ...FLOW_SCRIPTS.map(name => toBash(`node ${SCRIPTS_FOLDER}/${name}.mjs *`)),
        ...GIT_COMMANDS.map(command => toGit(`${command} *`)),
        ...listCheckCommands(config).filter(command => !openChecks.includes(command)).map(toBash),
      ],
      // A rule here has priority over each permission of the user.
      deny: [
        ...[...PROTECTED_FILES, ...(hooksFolder ? [`${hooksFolder}/**`] : [])].map(file => `Edit(./${file})`),
        ...DENIED_GIT.map(toGit),
        // "branch.mjs request" creates a draft, and always in the repository of the project.
        toBash('gh *'), toBash('glab *'),
        toBash(`node ${SCRIPTS_FOLDER}/release.mjs *`),
      ],
    },
  };
}
