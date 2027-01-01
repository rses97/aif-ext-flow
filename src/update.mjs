// The command "ai-factory flow update".
import { agreeAndWrite, createDecision, printToolProblems } from './agreement.mjs';
import { planInstallation, readInstallation, runAiFactory } from './ai-factory.mjs';
import { CONFIG_FILE, readConfig } from './config.mjs';
import { planUnusedFiles, version } from './installed-extension.mjs';
import { planOwnedParts } from './owned-parts.mjs';
import { planSkillLinks } from './shared-skills.mjs';
import { openTerminal } from './terminal.mjs';
import { UserError } from './user-error.mjs';

function downloadAndRestart(project, defaults) {
  // Without "--force", ai-factory reads the version with the GitHub API, and it cannot do this for a private repository.
  runAiFactory(project, ['extension', 'update', 'aif-ext-flow', '--force']);
  // This process still has the code of the old version, so a new process does the second step.
  runAiFactory(project, ['flow', 'update', '--no-download', ...(defaults ? ['--defaults'] : [])]);
}

async function updateFiles(terminal, project, config) {
  const installed = readInstallation(project);
  const agents = installed.map(agent => agent.id);
  const { changes, kept } = await planOwnedParts(project, config, { agents, decide: createDecision(terminal) });
  const isWritten = await agreeAndWrite({
    project,
    terminal,
    kept,
    changes: [...planUnusedFiles(project), ...changes, ...planSkillLinks(project, agents)],
    // A new version of ai-factory can have new skills, and "ai-factory update" does not add them.
    installation: planInstallation(installed, agents),
  });

  if (isWritten) {
    terminal.print(`\nThe files of the project agree with aif-ext-flow ${version}.`);
  }

  printToolProblems(text => terminal.print(text), project, config);
}

/**
 * Installs the newest version of the extension, and updates its files in the project.
 * @param {string} project - The root folder of the project.
 * @param {object} [options]
 * @param {boolean} [options.defaults] - Ask nothing, and keep each file that the user changed.
 * @param {boolean} [options.download] - "false" uses the installed version.
 * @returns {Promise<void>}
 * @throws {UserError} When the project has no flow.yaml, or a file of the project is incorrect.
 */
export async function updateProject(project, { defaults = false, download = true } = {}) {
  const existing = readConfig(project);

  if (!existing) {
    throw new UserError(`${CONFIG_FILE} does not exist. Run "ai-factory flow init" first.`);
  }

  if (download) {
    downloadAndRestart(project, defaults);

    return;
  }

  const terminal = openTerminal({ defaults });

  try {
    await updateFiles(terminal, project, existing.config);
  } finally {
    terminal.close();
  }
}
