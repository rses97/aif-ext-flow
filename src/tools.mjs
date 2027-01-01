// Installs the Git tools on one computer, and finds the parts that are not installed.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { findLefthookFile, findLocalManager, hasMessageCheck, isHookOfExtension, MESSAGE_COMMAND, readHook } from './hooks.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { UserError } from './user-error.mjs';

/** The folder with the packages of the Git tools. */
export const TOOLS_FOLDER = '.ai-factory/tools';
/** The command that prepares one computer. */
export const INSTALL_COMMAND = `node ${SCRIPTS_FOLDER}/tools.mjs install`;

const COMMITS_SCRIPT = `${SCRIPTS_FOLDER}/commits.mjs`;

// An old commit possibly does not have the script. Then the hook does nothing.
const HOOK_TEXT = `#!/bin/sh
# aif-workflow hook. "${INSTALL_COMMAND}" writes this file.
[ -f ${COMMITS_SCRIPT} ] || exit 0
exec ${MESSAGE_COMMAND}
`;

const LEFTHOOK_PROGRAM = `${TOOLS_FOLDER}/node_modules/lefthook/bin/index.js`;

/**
 * @param {{ tools: string }} settings - The group "git" of flow.yaml.
 * @returns {boolean} True when the extension supplies the Git tools.
 */
export const hasGitTools = ({ tools }) => ['packages', 'builtin'].includes(tools);

const usesPackages = ({ tools }) => tools === 'packages';
const getHookOwner = settings => (usesPackages(settings) ? 'lefthook' : 'extension');

// A file that does not exist or is incorrect is the same as a package that is not installed.
function findManifest(...folders) {
  try {
    return JSON.parse(readFileSync(path.join(...folders, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

function findPackageProblems(project) {
  const folder = path.join(project, TOOLS_FOLDER);
  const wanted = findManifest(folder)?.devDependencies;

  if (!wanted) {
    return [`${TOOLS_FOLDER}/package.json does not exist or is incorrect. Run "ai-factory flow init".`];
  }

  const incorrect = Object.entries(wanted)
    .filter(([name, version]) => findManifest(folder, 'node_modules', name)?.version !== version)
    .map(([name, version]) => `${name} ${version}`);

  return incorrect.length > 0 ? [`These packages are not installed: ${incorrect.join(', ')}. Run "${INSTALL_COMMAND}".`] : [];
}

function findHookProblems(project, settings) {
  if (isHookOfExtension(project, settings)) {
    const isInstalled = readHook(project).owner === getHookOwner(settings) && !findLocalManager(project);

    return isInstalled ? [] : [`No Git hook examines the commit messages on this computer. Run "${INSTALL_COMMAND}".`];
  }

  if (hasMessageCheck(project)) {
    return [];
  }

  return [`The hook manager of the project does not examine the commit messages. Add this command to its hook "commit-msg": ${MESSAGE_COMMAND}`];
}

/**
 * @param {string} project - The root folder of the project.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string[]} One text for each part that is not ready on this computer.
 */
export function findToolProblems(project, settings) {
  if (!hasGitTools(settings)) {
    return [];
  }

  return [...(usesPackages(settings) ? findPackageProblems(project) : []), ...findHookProblems(project, settings)];
}

function runOrFail(command, args, options) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });

  if (result.error) {
    throw new UserError(`The command "${command}" did not start. ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new UserError(`"${path.basename(command)} ${args.join(' ')}" failed with exit code ${result.status}.\n${(result.stderr + result.stdout).trim()}`);
  }
}

function installPackages(project) {
  // Without "--ignore-scripts", lefthook changes the hooks also when the project has its own hook manager.
  runOrFail('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: path.join(project, TOOLS_FOLDER),
    // On Windows, "npm" is a script file, and only a shell can start it.
    shell: process.platform === 'win32',
  });
}

function assertHookIsPossible(project) {
  const advice = `Set "git.hook_manager: project" in flow.yaml, and add this command to your hook "commit-msg": ${MESSAGE_COMMAND}`;
  const prefix = readGit(project, ['rev-parse', '--show-prefix'])?.trim();

  if (prefix === undefined) {
    throw new UserError('The project is not a Git repository, so it cannot have a hook.');
  }

  if (prefix) {
    throw new UserError(`The project is not the root folder of the repository, so the extension cannot write the hook. ${advice}`);
  }

  const manager = findLocalManager(project);

  if (manager) {
    throw new UserError(`This repository already uses ${manager}. The extension does not replace it. ${advice}`);
  }
}

function writeOwnHook(file) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, HOOK_TEXT);
  chmodSync(file, 0o755);
}

function runLefthook(project) {
  // Without this file, lefthook creates an empty one.
  if (!findLefthookFile(project)) {
    throw new UserError('The file "lefthook.yml" does not exist. Run "ai-factory flow init".');
  }

  runOrFail(process.execPath, [path.join(project, LEFTHOOK_PROGRAM), 'install'], { cwd: project });
}

function installHook(project, settings) {
  const { file, owner } = readHook(project);
  const wantedOwner = getHookOwner(settings);

  // lefthook keeps a copy of each other hook, so an old hook of the extension must go first.
  if (owner && owner !== wantedOwner) {
    rmSync(file);
  }

  if (wantedOwner === 'extension') {
    writeOwnHook(file);
  } else {
    runLefthook(project);
  }
}

// The functions below return a text for each change.

function updatePackages(project) {
  if (!existsSync(path.join(project, TOOLS_FOLDER, 'package-lock.json'))) {
    throw new UserError(`${TOOLS_FOLDER}/package-lock.json does not exist. Run "ai-factory flow init".`);
  }

  if (findPackageProblems(project).length === 0) {
    return [];
  }

  installPackages(project);

  return [`Installed the packages in ${TOOLS_FOLDER}.`];
}

function deleteOldPackages(project) {
  const folder = path.join(project, TOOLS_FOLDER);
  const packages = path.join(folder, 'node_modules');

  // With a "package.json", the folder belongs to the project.
  if (!existsSync(packages) || existsSync(path.join(folder, 'package.json'))) {
    return [];
  }

  rmSync(packages, { recursive: true });

  return [`Deleted the packages in ${TOOLS_FOLDER}, because flow.yaml does not use them.`];
}

function updateHook(project, settings) {
  if (findHookProblems(project, settings).length === 0) {
    return [];
  }

  installHook(project, settings);

  return ['Installed the Git hook "commit-msg".'];
}

function deleteOldHook(project) {
  const { file, owner } = readHook(project);

  if (!['extension', 'orphan'].includes(owner)) {
    return [];
  }

  rmSync(file);

  return ['Deleted the Git hook "commit-msg" of the extension.'];
}

/**
 * Makes this computer agree with flow.yaml.
 * @param {string} project - The root folder of the project.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string[]} One text for each change.
 * @throws {UserError} When the extension cannot write the hook, or an install fails.
 */
export function installTools(project, settings) {
  const needsHook = hasGitTools(settings) && isHookOfExtension(project, settings);

  if (needsHook) {
    assertHookIsPossible(project);
  }

  return [
    ...(usesPackages(settings) ? updatePackages(project) : deleteOldPackages(project)),
    ...(needsHook ? updateHook(project, settings) : deleteOldHook(project)),
  ];
}
