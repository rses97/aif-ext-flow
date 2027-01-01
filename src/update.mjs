import { readInstallation, runAiFactory } from './ai-factory.mjs';
import { CONFIG_FILE, readConfig } from './config.mjs';
import { agreeAndWrite, createDecision, printToolProblems } from './init.mjs';
import { planOwnedParts, planUnusedFiles, version } from './owned-parts.mjs';
import { openTerminal } from './terminal.mjs';
import { UserError } from './user-error.mjs';

export async function updateProject(project, { defaults = false, download = true } = {}) {
  const existing = readConfig(project);

  if (!existing) {
    throw new UserError(`${CONFIG_FILE} does not exist. Run "ai-factory flow init" first.`);
  }

  if (download) {
    // Without "--force", ai-factory reads the version with the GitHub API, and it cannot do this for a private repository.
    runAiFactory(project, ['extension', 'update', 'aif-workflow', '--force']);
    // This process still has the code of the old version, so a new process does the second step.
    runAiFactory(project, ['flow', 'update', '--no-download', ...(defaults ? ['--defaults'] : [])]);

    return;
  }

  const terminal = defaults ? null : openTerminal();

  try {
    const agents = readInstallation(project).map(agent => agent.id);
    const { changes, kept } = await planOwnedParts(project, existing.config, { agents, decide: createDecision(terminal) });
    const written = await agreeAndWrite({ project, terminal, kept, changes: [...planUnusedFiles(project), ...changes] });
    const print = terminal?.print ?? console.log;

    if (written) {
      print(`\nThe files of the project agree with aif-workflow ${version}.`);
    }

    printToolProblems(print, project, existing.config);
  } finally {
    terminal?.close();
  }
}
