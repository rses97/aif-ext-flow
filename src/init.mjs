import { MINIMUM_SKILLS, planInstallation, readInstallation, runAiFactory } from './ai-factory.mjs';
import { formatChange, createChange, writeChanges } from './changes.mjs';
import { findChecks } from './checks.mjs';
import { changeConfigText, CONFIG_FILE, createConfigText, createDefaultConfig, parseConfig, readConfig } from './config.mjs';
import { findLocalManager } from './hooks.mjs';
import { planClaudeFile, planOwnedParts } from './owned-parts.mjs';
import { findHost, findProductionBranch } from './project-facts.mjs';
import { openTerminal } from './terminal.mjs';
import { findToolProblems } from './tools.mjs';
import { runWizard } from './wizard.mjs';

function proposeConfig(project) {
  const config = createDefaultConfig();

  config.git.host = findHost(project);
  const { branches } = config.git;
  const production = findProductionBranch(project);

  if (production && production !== branches.integration && production !== branches.qa) {
    branches.production = production;
  }

  // The other developers cannot find a manager that is only on this computer, so the file must name it.
  if (findLocalManager(project)) {
    config.git.hook_manager = 'project';
  }

  config.checks = findChecks(project);

  return config;
}

// Asks about a part that the user changed. Without a terminal, the version of the user stays.
export function createDecision(terminal) {
  return async ({ name, content, difference }) => {
    if (!terminal) {
      return false;
    }

    terminal.print(`\nThe project has a different version of ${name}. The new version of the extension makes this change:\n${difference}`);

    return terminal.askYesNo(content === null ? 'Delete it?' : 'Replace it?', false);
  };
}

// Returns true when it wrote the changes.
export async function agreeAndWrite({ project, terminal, changes, kept, installation = null }) {
  const print = terminal?.print ?? console.log;

  if (changes.length === 0 && !installation) {
    print('\nAll files are correct. There is nothing to change.');
    printKept(print, kept);

    return false;
  }

  print('\nChanges:\n');

  if (installation) {
    print(`Run "ai-factory ${installation.join(' ')}"`);
    print('  This installs the selected upstream skills again, and deletes the ones that you did not select. It replaces');
    print('  your changes in the files of an upstream skill.\n');
  }

  for (const change of changes) {
    print(formatChange(change));
  }

  printKept(print, kept);

  if (terminal && !await terminal.askYesNo('Make these changes?', true)) {
    print('No file was changed.');

    return false;
  }

  // If ai-factory fails, no other file is changed.
  if (installation) {
    // Its normal output recommends skills that are possibly not installed, so only warnings are visible.
    runAiFactory(project, installation, { capture: true });
  }

  writeChanges(project, changes);

  return true;
}

function printKept(print, kept) {
  for (const name of kept) {
    print(`Not changed, because it contains your changes: ${name}`);
  }
}

export async function initProject(project, { defaults = false } = {}) {
  const existing = readConfig(project);
  const terminal = defaults ? null : openTerminal();

  try {
    const installed = readInstallation(project);
    const state = {
      project,
      config: structuredClone(existing?.config ?? proposeConfig(project)),
      agents: installed.map(agent => agent.id),
      // The skills that the project already has stay, unless the user selects a different set.
      skills: [...new Set([...MINIMUM_SKILLS, ...installed.flatMap(agent => agent.skills)])],
    };

    if (terminal && !await runWizard(terminal, state)) {
      terminal.print('No file was changed.');

      return;
    }

    const text = existing ? changeConfigText(existing, state.config) : createConfigText(state.config);
    // A second read proves that the new text is correct.
    const { config } = parseConfig(text);
    const { changes, kept } = await planOwnedParts(project, config, { agents: state.agents, decide: createDecision(terminal), askAgain: true });
    const claude = state.agents.includes('claude') ? planClaudeFile(project) : null;
    const written = await agreeAndWrite({
      project,
      terminal,
      kept,
      changes: [createChange(project, CONFIG_FILE, text), claude, ...changes].filter(Boolean),
      installation: planInstallation(installed, state.agents, state.skills),
    });

    if (written) {
      printEnd(terminal?.print ?? console.log, project, config);
    }
  } finally {
    terminal?.close();
  }
}

export function printToolProblems(print, project, config) {
  const problems = findToolProblems(project, config.git);

  if (problems.length > 0) {
    print(`\nThe Git tools are not ready on this computer:\n${problems.map(problem => `- ${problem}`).join('\n')}`);
  }
}

function printEnd(print, project, config) {
  print('\nThe setup is complete. Commit the changed files, so other developers get the same setup.');
  const all = [...config.checks, ...Object.values(config.areas).flatMap(area => area.checks)];

  if (!all.some(check => check.proves === 'behaviour')) {
    print(`No check shows that the code works. Add one to "checks" in ${CONFIG_FILE}, or run "ai-factory flow init" again.`);
  }

  printToolProblems(print, project, config);
}
