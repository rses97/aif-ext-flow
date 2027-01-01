// The command "ai-factory flow init".
import { existsSync } from 'node:fs';
import path from 'node:path';
import { agreeAndWrite, createDecision, printToolProblems } from './agreement.mjs';
import { planInstallation, readInstallation } from './ai-factory.mjs';
import { createChange } from './changes.mjs';
import { findChecks } from './checks.mjs';
import { changeConfigText, CONFIG_FILE, createConfigText, createDefaultConfig, parseConfig, readConfig } from './config.mjs';
import { findLocalManager } from './hooks.mjs';
import { planClaudeFile, planOwnedParts } from './owned-parts.mjs';
import { findHost, findMissingContext, findProductionBranch } from './project-facts.mjs';
import { planSkillLinks } from './shared-skills.mjs';
import { openTerminal } from './terminal.mjs';
import { findVersionFiles } from './version-files.mjs';
import { runWizard } from './wizard.mjs';

// The default values, with the facts of the project.
function proposeConfig(project) {
  const config = createDefaultConfig();
  const { git } = config;
  const production = findProductionBranch(project);
  const isFree = production && production !== git.branches.integration && production !== git.branches.qa;

  return {
    ...config,
    git: {
      ...git,
      host: findHost(project),
      branches: isFree ? { ...git.branches, production } : git.branches,
      // The other developers cannot find a manager that is only on this computer, so the file must name it.
      hook_manager: findLocalManager(project) ? 'project' : git.hook_manager,
    },
    checks: findChecks(project),
    release: { version_files: findVersionFiles(project) },
  };
}

// The values that the wizard shows and changes.
function createState(project, existing, installed) {
  return {
    project,
    config: structuredClone(existing?.config ?? proposeConfig(project)),
    agents: installed.map(agent => agent.id),
  };
}

async function writeSetup(terminal, { state, existing, installed }) {
  const { project, agents } = state;
  const text = existing ? changeConfigText(existing, state.config) : createConfigText(state.config);
  // A second read proves that the new text is correct.
  const { config } = parseConfig(text);
  const { changes, kept } = await planOwnedParts(project, config, { agents, decide: createDecision(terminal), askAgain: true });
  const claude = agents.includes('claude') ? planClaudeFile(project) : null;
  const isWritten = await agreeAndWrite({
    project,
    terminal,
    kept,
    changes: [createChange(project, { file: CONFIG_FILE, after: text }), claude, ...changes, ...planSkillLinks(project, agents)].filter(Boolean),
    installation: planInstallation(installed, agents),
  });

  if (isWritten) {
    printEnd(terminal, project, config);
    printUnusedFolders(terminal, project, installed.filter(agent => !agents.includes(agent.id)));
  }
}

// ai-factory deletes the skills of an agent that the user removed, but not a skill with a text from an extension.
function printUnusedFolders(terminal, project, removedAgents) {
  for (const { id, skillsDir } of removedAgents.filter(agent => existsSync(path.join(project, agent.skillsDir)))) {
    terminal.print(`The project does not use ${id} now, but some skills are still in ${skillsDir}. Examine this folder, and delete the skills that you do not need.`);
  }
}

function printEnd(terminal, project, config) {
  terminal.print('\nThe setup is complete. Commit the changed files, so other developers get the same setup.');
  const checks = [...config.checks, ...Object.values(config.areas).flatMap(area => area.checks)];

  if (!checks.some(check => check.proves === 'behaviour')) {
    terminal.print(`No check shows that the code works. Add one to "checks" in ${CONFIG_FILE}, or run "ai-factory flow init" again.`);
  }

  const missing = findMissingContext(project);

  if (missing) {
    terminal.print(missing);
  }

  printToolProblems(text => terminal.print(text), project, config);
}

/**
 * Asks what the project uses, and writes the settings after the user agrees.
 * @param {string} project - The root folder of the project.
 * @param {object} [options]
 * @param {boolean} [options.defaults] - Ask nothing, and keep each file that the user changed.
 * @returns {Promise<void>}
 * @throws {UserError} When a file of the project is incorrect.
 */
export async function initProject(project, { defaults = false } = {}) {
  const existing = readConfig(project);
  const terminal = openTerminal({ defaults });

  try {
    const installed = readInstallation(project);
    const state = createState(project, existing, installed);

    if (terminal.isInteractive && !await runWizard(terminal, state)) {
      terminal.print('No file was changed.');

      return;
    }

    await writeSetup(terminal, { state, existing, installed });
  } finally {
    terminal.close();
  }
}
