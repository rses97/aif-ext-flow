// The hook of Claude Code that shows the open work after a context summary. The hook is one item in a list of the
// settings file, and the other hooks belong to the project.
import { findIndent, formatJson, parseJsonSettings } from './json-text.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { UserError } from './user-error.mjs';

/** The settings file of Claude Code that the developers share. */
export const HOOKS_FILE = '.claude/settings.json';
/** The name of the hook in the record of the extension. */
export const HOOK_NAME = 'open-work';

const EVENT = 'SessionStart';
const SCRIPT = `${SCRIPTS_FOLDER}/flow.mjs`;
const ADVICE = 'The extension cannot change its hook. Correct the file, and run the command again.';

// With "args", Claude Code starts the program without a shell, so this also works on Windows.
const HOOK = {
  matcher: 'compact',
  hooks: [{ type: 'command', command: 'node', args: [`\${CLAUDE_PROJECT_DIR}/${SCRIPT}`, 'next', '--hook'], timeout: 30 }],
};

const isOwn = item => JSON.stringify(item ?? null).includes(SCRIPT);

function readSettings(text) {
  const settings = parseJsonSettings(text, { file: HOOKS_FILE, key: 'hooks', advice: ADVICE });
  const items = settings.hooks?.[EVENT] ?? [];

  if (!Array.isArray(items)) {
    throw new UserError(`${HOOKS_FILE} must contain a list in "hooks.${EVENT}". Correct the file, and run the command again.`);
  }

  return { settings, items };
}

const withoutEmpty = (group, key, value, isEmpty) => {
  const { [key]: _old, ...rest } = group;

  return isEmpty ? rest : { ...group, [key]: value };
};

/** @returns {string} The text of the hook. */
export const formatHook = () => formatJson(HOOK);

/**
 * @param {string | null} text - The text of the settings file, or null when it does not exist.
 * @returns {string | null} The hook of the extension, or null when the file does not contain it.
 * @throws {UserError} When the file is incorrect.
 */
export function readAgentHook(text) {
  const item = readSettings(text).items.find(isOwn);

  return item ? formatJson(item) : null;
}

/**
 * @param {string | null} text - The text of the settings file, or null when it does not exist.
 * @param {string | null} content - The new text of the hook. Null deletes the hook.
 * @returns {string | null} The new text of the file, or null when nothing stays in it.
 * @throws {UserError} When the file is incorrect.
 */
export function replaceAgentHook(text, content) {
  const { settings, items } = readSettings(text);
  const place = items.findIndex(isOwn);
  const own = content === null ? [] : [JSON.parse(content)];
  const nextItems = place === -1 ? [...items, ...own] : items.toSpliced(place, 1, ...own);
  const hooks = withoutEmpty(settings.hooks ?? {}, EVENT, nextItems, nextItems.length === 0);
  const next = withoutEmpty(settings, 'hooks', hooks, Object.keys(hooks).length === 0);

  return Object.keys(next).length === 0 ? null : formatJson(next, findIndent(text));
}
