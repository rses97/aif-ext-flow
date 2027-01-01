// Finds who manages the Git hooks of a project. The extension never replaces a hook that it does not own.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';

/** The command that the hook "commit-msg" runs. */
export const MESSAGE_COMMAND = `node ${SCRIPTS_FOLDER}/commits.mjs --file "$1"`;

// Until version 0.9.0, the extension had the name "aif-workflow". The script in such a hook does not exist now.
const OLD_HOOK_MARK = '# aif-workflow hook';

const LEFTHOOK_FILES = ['', '.', '.config/'].flatMap(prefix => (
  ['yml', 'yaml', 'toml', 'json', 'jsonc'].map(extension => `${prefix}lefthook.${extension}`)
));

const HOOK_MANAGERS = {
  lefthook: LEFTHOOK_FILES,
  husky: ['.husky'],
  'pre-commit': ['.pre-commit-config.yaml', '.pre-commit-config.yml'],
  'simple-git-hooks': ['.simple-git-hooks.json', '.simple-git-hooks.js', '.simple-git-hooks.cjs', '.simple-git-hooks.mjs', 'simple-git-hooks.json'],
  overcommit: ['.overcommit.yml'],
  captainhook: ['captainhook.json'],
};

/** The settings of all hook managers, as patterns. A local file of lefthook also adds commands to a hook. */
export const HOOK_FILES = [
  ...Object.values(HOOK_MANAGERS).flat().map(file => (file === '.husky' ? '.husky/**' : file)),
  ...LEFTHOOK_FILES.map(file => file.replace('lefthook.', 'lefthook-local.')),
];

const readIfExists = (project, file) => (existsSync(path.join(project, file)) ? readFileSync(path.join(project, file), 'utf8') : '');

const isOwnLefthookFile = (project, file) => file === 'lefthook.yml' && readIfExists(project, file).includes('# aif-ext-flow:start');

const readHooksPath = project => readGit(project, ['config', '--get', 'core.hooksPath'])?.trim() || null;

// Returns null without a repository.
function findHookFile(project) {
  const file = readGit(project, ['rev-parse', '--git-path', 'hooks/commit-msg'])?.trim();

  return file ? path.resolve(project, file) : null;
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The folder that Git uses for hooks, without links and relative to the root folder. The result is
 * null when it is not a folder in the project.
 */
export function findOwnHooksFolder(project) {
  const file = readGit(project, ['rev-parse', '--git-path', 'hooks'])?.trim();
  const folder = file && path.resolve(project, file);

  if (!folder || !existsSync(folder)) {
    return null;
  }

  const name = path.relative(realpathSync(project), realpathSync(folder)).split(path.sep).join('/');

  return !name || name === '..' || name.startsWith('../') || path.isAbsolute(name) ? null : name;
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The settings file of lefthook.
 */
export function findLefthookFile(project) {
  return LEFTHOOK_FILES.find(file => existsSync(path.join(project, file))) ?? null;
}

/**
 * Reads the hook "commit-msg", and finds who wrote it.
 * @param {string} project - The root folder of the project.
 * @returns {{ file: string | null, owner: "extension" | "lefthook" | "orphan" | "project" | null, text: string }} The owner
 * "orphan" means that the hook does not work now: lefthook wrote it and its settings do not exist, or it has the old name of
 * the extension. "file" is null without a repository.
 */
export function readHook(project) {
  const file = findHookFile(project);
  const text = file && existsSync(file) ? readFileSync(file, 'utf8') : null;

  if (text === null) {
    return { file, owner: null, text: '' };
  }

  if (text.includes('# aif-ext-flow hook')) {
    return { file, owner: 'extension', text };
  }

  if (text.includes(OLD_HOOK_MARK)) {
    return { file, owner: 'orphan', text };
  }

  if (!text.includes('call_lefthook')) {
    return { file, owner: 'project', text };
  }

  const settings = findLefthookFile(project);

  if (!settings) {
    return { file, owner: 'orphan', text };
  }

  return { file, owner: isOwnLefthookFile(project, settings) ? 'lefthook' : 'project', text };
}

// These facts are in the files of the project, so each developer gets the same result.
function findSharedManager(project) {
  for (const [name, files] of Object.entries(HOOK_MANAGERS)) {
    if (files.some(file => existsSync(path.join(project, file)) && !isOwnLefthookFile(project, file))) {
      return name;
    }
  }

  return /"simple-git-hooks"\s*:\s*\{/.test(readIfExists(project, 'package.json')) ? 'simple-git-hooks' : null;
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The hook manager that is only on this computer, as a text for the user.
 */
export function findLocalManager(project) {
  const folder = readHooksPath(project);

  if (folder) {
    return `the folder "${folder}" from the Git setting "core.hooksPath"`;
  }

  return readHook(project).owner === 'project' ? 'the file "commit-msg" in the hooks folder of Git' : null;
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string | null} The hook manager that the extension does not replace, as a text for the user.
 */
export const findHookManager = project => findSharedManager(project) ?? findLocalManager(project);

/**
 * @param {string} project - The root folder of the project.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {boolean} True when the extension writes the hook.
 */
export function isHookOfExtension(project, { hook_manager: manager }) {
  return manager === 'auto' ? findSharedManager(project) === null : manager === 'extension';
}

/**
 * Looks for the command in the places where the known managers keep it.
 * @param {string} project - The root folder of the project.
 * @returns {boolean} True when a hook of the project examines the commit messages.
 */
export function hasMessageCheck(project) {
  const folder = readHooksPath(project);
  const places = [
    ...Object.values(HOOK_MANAGERS).flat().filter(file => file !== '.husky'), '.husky/commit-msg', 'package.json',
    ...(folder ? [path.relative(project, path.resolve(project, folder, 'commit-msg'))] : []),
  ];

  return readHook(project).text.includes('commits.mjs') || places.some(file => readIfExists(project, file).includes('commits.mjs'));
}
