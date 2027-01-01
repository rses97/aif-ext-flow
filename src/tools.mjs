// Installs the Git tools on one computer, and finds the parts that are not installed.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readGit } from './git.mjs';
import { callsMessageCheck, findLefthookFile, findLocalManager, isHookOfExtension, messageCommand, readHook } from './hooks.mjs';
import { scriptsFolder } from './script.mjs';
import { UserError } from './user-error.mjs';

export const toolsFolder = '.ai-factory/tools';
export const installCommand = `node ${scriptsFolder}/tools.mjs install`;

const script = `${scriptsFolder}/commits.mjs`;

// An old commit possibly does not have the script. Then the hook does nothing.
const hookText = `#!/bin/sh
# aif-workflow hook. "${installCommand}" writes this file.
[ -f ${script} ] || exit 0
exec ${messageCommand}
`;

const readVersion = (file, read) => {
  try {
    return read(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return null;
  }
};

function findPackageProblems(project) {
  const folder = path.join(project, toolsFolder);
  const wanted = readVersion(path.join(folder, 'package.json'), content => content.devDependencies);

  if (!wanted) {
    return [`${toolsFolder}/package.json does not exist or is incorrect. Run "ai-factory flow init".`];
  }

  const incorrect = Object.entries(wanted)
    .filter(([name, version]) => readVersion(path.join(folder, 'node_modules', name, 'package.json'), content => content.version) !== version)
    .map(([name, version]) => `${name} ${version}`);

  return incorrect.length > 0 ? [`These packages are not installed: ${incorrect.join(', ')}. Run "${installCommand}".`] : [];
}

function findHookProblems(project, settings) {
  if (isHookOfExtension(project, settings)) {
    const wanted = settings.tools === 'packages' ? 'lefthook' : 'extension';
    const correct = readHook(project).owner === wanted && !findLocalManager(project);

    return correct ? [] : [`No Git hook examines the commit messages on this computer. Run "${installCommand}".`];
  }

  if (callsMessageCheck(project)) {
    return [];
  }

  return [`The hook manager of the project does not examine the commit messages. Add this command to its hook "commit-msg": ${messageCommand}`];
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
    cwd: path.join(project, toolsFolder),
    // On Windows, "npm" is a script file, and only a shell can start it.
    shell: process.platform === 'win32',
  });
}

function assertHookIsPossible(project) {
  const advice = `Set "git.hook_manager: project" in flow.yaml, and add this command to your hook "commit-msg": ${messageCommand}`;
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
    writeFileSync(file, hookText);
    chmodSync(file, 0o755);

    return;
  }

  // Without this file, lefthook creates an empty one.
  if (!findLefthookFile(project)) {
    throw new UserError('The file "lefthook.yml" does not exist. Run "ai-factory flow init".');
  }

  runOrFail(process.execPath, [path.join(project, toolsFolder, 'node_modules/lefthook/bin/index.js'), 'install'], { cwd: project });
}

// Makes this computer agree with flow.yaml. Returns the changes as texts.
export function installTools(project, settings) {
  const done = [];
  const active = ['packages', 'builtin'].includes(settings.tools);
  const ownHook = active && isHookOfExtension(project, settings);

  if (ownHook) {
    assertHookIsPossible(project);
  }

  const packages = path.join(project, toolsFolder, 'node_modules');

  if (settings.tools === 'packages') {
    if (!existsSync(path.join(project, toolsFolder, 'package-lock.json'))) {
      throw new UserError(`${toolsFolder}/package-lock.json does not exist. Run "ai-factory flow init".`);
    }

    if (findPackageProblems(project).length > 0) {
      installPackages(project);
      done.push(`Installed the packages in ${toolsFolder}.`);
    }
  } else if (existsSync(packages) && !existsSync(path.join(project, toolsFolder, 'package.json'))) {
    rmSync(packages, { recursive: true });
    done.push(`Deleted the packages in ${toolsFolder}, because flow.yaml does not use them.`);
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
