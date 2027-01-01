// Installs the Git tools on one computer, and finds the parts that are not installed.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { hasMessageCheck, findLefthookFile, findLocalManager, isHookOfExtension, MESSAGE_COMMAND, readHook } from './hooks.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { UserError } from './user-error.mjs';

export const TOOLS_FOLDER = '.ai-factory/tools';
export const INSTALL_COMMAND = `node ${SCRIPTS_FOLDER}/tools.mjs install`;

const COMMITS_SCRIPT = `${SCRIPTS_FOLDER}/commits.mjs`;

// An old commit possibly does not have the script. Then the hook does nothing.
const HOOK_TEXT = `#!/bin/sh
# aif-workflow hook. "${INSTALL_COMMAND}" writes this file.
[ -f ${COMMITS_SCRIPT} ] || exit 0
exec ${MESSAGE_COMMAND}
`;

const readVersion = (file, read) => {
  try {
    return read(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
};

function findPackageProblems(project) {
  const folder = path.join(project, TOOLS_FOLDER);
  const wanted = readVersion(path.join(folder, 'package.json'), content => content.devDependencies);

  if (!wanted) {
    return [`${TOOLS_FOLDER}/package.json does not exist or is incorrect. Run "ai-factory flow init".`];
  }

  const incorrect = Object.entries(wanted)
    .filter(([name, version]) => readVersion(path.join(folder, 'node_modules', name, 'package.json'), content => content.version) !== version)
    .map(([name, version]) => `${name} ${version}`);

  return incorrect.length > 0 ? [`These packages are not installed: ${incorrect.join(', ')}. Run "${INSTALL_COMMAND}".`] : [];
}

function findHookProblems(project, settings) {
  if (isHookOfExtension(project, settings)) {
    const wanted = settings.tools === 'packages' ? 'lefthook' : 'extension';
    const correct = readHook(project).owner === wanted && !findLocalManager(project);

    return correct ? [] : [`No Git hook examines the commit messages on this computer. Run "${INSTALL_COMMAND}".`];
  }

  if (hasMessageCheck(project)) {
    return [];
  }

  return [`The hook manager of the project does not examine the commit messages. Add this command to its hook "commit-msg": ${MESSAGE_COMMAND}`];
}

// Returns one text for each part that is not ready on this computer.
export function findToolProblems(project, settings) {
  if (!['packages', 'builtin'].includes(settings.tools)) {
    return [];
  }

  return [...(settings.tools === 'packages' ? findPackageProblems(project) : []), ...findHookProblems(project, settings)];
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

function installHook(project, settings) {
  const { file, owner } = readHook(project);
  const wanted = settings.tools === 'packages' ? 'lefthook' : 'extension';

  // lefthook keeps a copy of each other hook, so an old hook of the extension must go first.
  if (owner && owner !== wanted) {
    rmSync(file);
  }

  if (wanted === 'extension') {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, HOOK_TEXT);
    chmodSync(file, 0o755);

    return;
  }

  // Without this file, lefthook creates an empty one.
  if (!findLefthookFile(project)) {
    throw new UserError('The file "lefthook.yml" does not exist. Run "ai-factory flow init".');
  }

  runOrFail(process.execPath, [path.join(project, TOOLS_FOLDER, 'node_modules/lefthook/bin/index.js'), 'install'], { cwd: project });
}

// Makes this computer agree with flow.yaml. Returns the changes as texts.
export function installTools(project, settings) {
  const done = [];
  const active = ['packages', 'builtin'].includes(settings.tools);
  const ownHook = active && isHookOfExtension(project, settings);

  if (ownHook) {
    assertHookIsPossible(project);
  }

  const packages = path.join(project, TOOLS_FOLDER, 'node_modules');

  if (settings.tools === 'packages') {
    if (!existsSync(path.join(project, TOOLS_FOLDER, 'package-lock.json'))) {
      throw new UserError(`${TOOLS_FOLDER}/package-lock.json does not exist. Run "ai-factory flow init".`);
    }

    if (findPackageProblems(project).length > 0) {
      installPackages(project);
      done.push(`Installed the packages in ${TOOLS_FOLDER}.`);
    }
  } else if (existsSync(packages) && !existsSync(path.join(project, TOOLS_FOLDER, 'package.json'))) {
    rmSync(packages, { recursive: true });
    done.push(`Deleted the packages in ${TOOLS_FOLDER}, because flow.yaml does not use them.`);
  }

  if (ownHook) {
    if (findHookProblems(project, settings).length > 0) {
      installHook(project, settings);
      done.push('Installed the Git hook "commit-msg".');
    }

    return done;
  }

  const { file, owner } = readHook(project);

  if (['extension', 'orphan'].includes(owner)) {
    rmSync(file);
    done.push('Deleted the Git hook "commit-msg" of the extension.');
  }

  return done;
}
