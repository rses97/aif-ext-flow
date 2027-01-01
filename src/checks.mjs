// Finds check commands. ai-factory reads the scripts of package managers and runs no project code.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runAiFactory } from './ai-factory.mjs';

const BEHAVIOUR_COMMANDS = ['test', 'test:unit', 'typecheck', 'type-check', 'types', 'build'];
const STYLE_COMMANDS = ['lint', 'format:check'];
const KNOWN_COMMANDS = [...BEHAVIOUR_COMMANDS, ...STYLE_COMMANDS];

const TASK_FILES = ['Makefile', 'Taskfile.yml', 'Taskfile.yaml', 'justfile', 'Justfile'];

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

export function findChecks(project, folder = '.') {
  const { commands } = JSON.parse(runAiFactory(project, ['commands', '--json', folder], { capture: true }));
  const checks = commands
    .filter(command => KNOWN_COMMANDS.includes(command.name) && !isPlaceholder(project, command))
    .map(command => {
      const manager = command.argv ? null : findManager(project, folder);
      const argv = command.argv ?? (manager && command.reason === 'package-manager-unknown-or-conflicting' ? [manager, 'run', command.name] : null);

      return argv && { name: command.name, run: toFolderCommand(folder, argv.join(' ')), proves: getPurpose(command.name) };
    })
    .filter(Boolean)
    .sort((a, b) => KNOWN_COMMANDS.indexOf(a.name) - KNOWN_COMMANDS.indexOf(b.name));

  // Two package managers can have a script with the same name in one folder.
  return checks.filter((check, index) => checks.findIndex(other => other.name === check.name) === index);
}

export const getPurpose = name => (STYLE_COMMANDS.includes(name) ? 'style' : 'behaviour');

export function toFolderCommand(folder, command) {
  return folder === '.' ? command : `cd ${/\s/.test(folder) ? `"${folder}"` : folder} && ${command}`;
}

export function findTaskFiles(project, folder = '.') {
  return TASK_FILES.filter(file => existsSync(path.join(project, folder, file)));
}
