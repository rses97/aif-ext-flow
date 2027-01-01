// Finds check commands. ai-factory reads the scripts of package managers, and this file reads the task files. Nothing here
// runs code of the project.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isMap, parseDocument } from '../third-party/yaml.mjs';
import { runAiFactory } from './ai-factory.mjs';

const BEHAVIOUR_COMMANDS = ['test', 'test:unit', 'typecheck', 'type-check', 'types', 'build'];
const STYLE_COMMANDS = ['lint', 'format:check'];
const KNOWN_COMMANDS = [...BEHAVIOUR_COMMANDS, ...STYLE_COMMANDS];

const findNames = (text, pattern) => [...text.matchAll(pattern)].flatMap(([, names]) => names.trim().split(/\s+/));

// A line can have more than one target. ":=" and "::=" set a variable.
const listMakeTargets = text => findNames(text, /^([\w./-][\w./ -]*?)[ \t]*::?(?![:=])/gm);

// A recipe with parameters does not match, because the command needs their values.
const listJustRecipes = text => findNames(text, /^@?([A-Za-z_][\w-]*)[ \t]*:(?!=)/gm);

function listTasks(text) {
  const document = parseDocument(text);
  const tasks = document.errors.length === 0 && isMap(document.contents) ? document.toJS().tasks : null;

  return Object.entries(tasks ?? {}).filter(([, task]) => !task?.internal).map(([name]) => name);
}

const TASK_FILES = {
  Makefile: { program: 'make', listNames: listMakeTargets },
  'Taskfile.yml': { program: 'task', listNames: listTasks },
  'Taskfile.yaml': { program: 'task', listNames: listTasks },
  justfile: { program: 'just', listNames: listJustRecipes },
  Justfile: { program: 'just', listNames: listJustRecipes },
};

const LOCK_FILES = {
  'package-lock.json': 'npm', 'npm-shrinkwrap.json': 'npm', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn',
  'bun.lock': 'bun', 'bun.lockb': 'bun',
};

function readPackage(project, folder) {
  try {
    return JSON.parse(readFileSync(path.join(project, folder, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

// ai-factory looks for a lock file only in the folder itself. In a workspace it is in the root folder.
function findManager(project, folder) {
  for (const place of new Set([folder, '.'])) {
    const declared = readPackage(project, place)?.packageManager;
    const name = typeof declared === 'string' ? declared.split('@')[0] : null;

    if (['npm', 'pnpm', 'yarn', 'bun'].includes(name)) {
      return name;
    }

    const found = new Set(Object.keys(LOCK_FILES).filter(file => existsSync(path.join(project, place, file))).map(file => LOCK_FILES[file]));

    if (found.size === 1) {
      return [...found][0];
    }

    if (found.size > 1) {
      return null;
    }
  }

  return 'npm';
}

// "npm init" writes this script. It always fails.
function isPlaceholder(project, { kind, cwd, name }) {
  return kind === 'package' && /no test specified/.test(readPackage(project, cwd)?.scripts?.[name]);
}

const createCheck = (folder, name, command) => ({ name, run: toFolderCommand(folder, command), proves: getPurpose(name) });

function findPackageChecks(project, folder) {
  const { commands } = JSON.parse(runAiFactory(project, ['commands', '--json', folder], { capture: true }));

  return commands
    .filter(command => KNOWN_COMMANDS.includes(command.name) && !isPlaceholder(project, command))
    .map(command => {
      const manager = command.argv ? null : findManager(project, folder);
      const argv = command.argv ?? (manager && command.reason === 'package-manager-unknown-or-conflicting' ? [manager, 'run', command.name] : null);

      return argv && createCheck(folder, command.name, argv.join(' '));
    })
    .filter(Boolean);
}

/**
 * Finds the known check commands in the task files of a folder.
 * @param {string} project - The root folder of the project.
 * @param {string} folder - A folder of the project.
 * @returns {{ name: string, run: string, proves: string }[]}
 */
export const findTaskChecks = (project, folder) => findTaskFiles(project, folder).flatMap(file => {
  const { program, listNames } = TASK_FILES[file];

  return listNames(readFileSync(path.join(project, folder, file), 'utf8'))
    .filter(name => KNOWN_COMMANDS.includes(name))
    .map(name => createCheck(folder, name, `${program} ${name}`));
});

/**
 * Finds the known check commands of a folder in the package managers and in the task files.
 * @param {string} project - The root folder of the project.
 * @param {string} [folder] - A folder of the project.
 * @returns {{ name: string, run: string, proves: string }[]} The commands. They run from the root folder.
 * @throws {UserError} When ai-factory fails.
 */
export function findChecks(project, folder = '.') {
  const checks = [...findPackageChecks(project, folder), ...findTaskChecks(project, folder)]
    .toSorted((first, second) => KNOWN_COMMANDS.indexOf(first.name) - KNOWN_COMMANDS.indexOf(second.name));

  // Two files can have a command with the same name. The script of a package manager is first.
  return checks.filter((check, index) => checks.findIndex(other => other.name === check.name) === index);
}

/**
 * @param {string} name - The name of a check.
 * @returns {"behaviour" | "style"} What the check proves.
 */
export const getPurpose = name => (STYLE_COMMANDS.includes(name) ? 'style' : 'behaviour');

/**
 * @param {string} folder - A folder of the project.
 * @param {string} command - A command that runs in this folder.
 * @returns {string} The same command for the root folder.
 */
export function toFolderCommand(folder, command) {
  return folder === '.' ? command : `cd ${/\s/.test(folder) ? `"${folder}"` : folder} && ${command}`;
}

/**
 * Finds the task files, for example a Makefile. They can contain more commands than "findChecks" knows.
 * @param {string} project - The root folder of the project.
 * @param {string} [folder] - A folder of the project.
 * @returns {string[]}
 */
export function findTaskFiles(project, folder = '.') {
  return Object.keys(TASK_FILES).filter(file => existsSync(path.join(project, folder, file)));
}
