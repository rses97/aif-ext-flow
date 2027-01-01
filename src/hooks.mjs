// Finds who manages the Git hooks of a project. The extension never replaces a hook that it does not own.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';

export const MESSAGE_COMMAND = `node ${SCRIPTS_FOLDER}/commits.mjs --file "$1"`;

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

const readIfExists = (project, file) => (existsSync(path.join(project, file)) ? readFileSync(path.join(project, file), 'utf8') : '');

const isOwnLefthookFile = (project, file) => file === 'lefthook.yml' && readIfExists(project, file).includes('# aif-workflow:start');

const readHooksPath = project => readGit(project, ['config', '--get', 'core.hooksPath'])?.trim() || null;

// Returns null without a repository.
function findHookFile(project) {
  const file = readGit(project, ['rev-parse', '--git-path', 'hooks/commit-msg'])?.trim();

  return file ? path.resolve(project, file) : null;
}

export function findLefthookFile(project) {
  return LEFTHOOK_FILES.find(file => existsSync(path.join(project, file))) ?? null;
}

// "extension": written by this extension. "orphan": lefthook wrote it, but its settings do not exist now.
export function readHook(project) {
  const file = findHookFile(project);
  const text = file && existsSync(file) ? readFileSync(file, 'utf8') : null;

  if (text === null) {
    return { file, owner: null, text: '' };
  }

  if (text.includes('# aif-workflow hook')) {
    return { file, owner: 'extension', text };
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

// These facts are only on this computer.
export function findLocalManager(project) {
  const folder = readHooksPath(project);

  if (folder) {
    return `the folder "${folder}" from the Git setting "core.hooksPath"`;
  }

  return readHook(project).owner === 'project' ? 'the file "commit-msg" in the hooks folder of Git' : null;
}

export const findHookManager = project => findSharedManager(project) ?? findLocalManager(project);

export function isHookOfExtension(project, { hook_manager: manager }) {
  return manager === 'auto' ? findSharedManager(project) === null : manager === 'extension';
}

// Looks for the command in the places where the known managers keep it.
export function hasMessageCheck(project) {
  const folder = readHooksPath(project);
  const places = [
    ...Object.values(HOOK_MANAGERS).flat().filter(file => file !== '.husky'), '.husky/commit-msg', 'package.json',
    ...(folder ? [path.relative(project, path.resolve(project, folder, 'commit-msg'))] : []),
  ];

  return readHook(project).text.includes('commits.mjs') || places.some(file => readIfExists(project, file).includes('commits.mjs'));
}
