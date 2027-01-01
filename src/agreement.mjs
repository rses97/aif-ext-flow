// The steps that "flow init" and "flow update" share: show the changes, ask the user, and write.
import { runAiFactory } from './ai-factory.mjs';
import { formatChange, writeChanges } from './changes.mjs';
import { findToolProblems } from './tools.mjs';

/**
 * @param {object} terminal - A result of "openTerminal".
 * @returns {(part: object) => Promise<boolean>} Asks if a new version replaces a part that the user changed. Without
 * questions, the version of the user stays.
 */
export function createDecision(terminal) {
  return async ({ name, content, difference }) => {
    if (!terminal.isInteractive) {
      return false;
    }

    terminal.print(`\nThe project has a different version of ${name}. The new version of the extension makes this change:\n${difference}`);

    return terminal.askYesNo(content === null ? 'Delete it?' : 'Replace it?', false);
  };
}

function printKept(terminal, kept) {
  for (const name of kept) {
    terminal.print(`Not changed, because it contains your changes: ${name}`);
  }
}

function printChanges(terminal, changes, installation) {
  terminal.print('\nChanges:\n');

  if (installation) {
    terminal.print(`Run "ai-factory ${installation.join(' ')}"`);
    terminal.print('  This installs the selected upstream skills again, and deletes the ones that you did not select. It replaces');
    terminal.print('  your changes in the files of an upstream skill.\n');
  }

  for (const change of changes) {
    terminal.print(formatChange(change));
  }
}

/**
 * Shows the changes, asks the user, and writes them.
 * @param {object} options
 * @param {string} options.project - The root folder of the project.
 * @param {object} options.terminal - A result of "openTerminal".
 * @param {object[]} options.changes - The changes of the files.
 * @param {string[]} options.kept - The names of the parts that stay, because the user changed them.
 * @param {string[] | null} [options.installation] - The arguments of an "ai-factory" command that must run first.
 * @returns {Promise<boolean>} True when it wrote the changes.
 */
export async function agreeAndWrite({ project, terminal, changes, kept, installation = null }) {
  if (changes.length === 0 && !installation) {
    terminal.print('\nAll files are correct. There is nothing to change.');
    printKept(terminal, kept);

    return false;
  }

  printChanges(terminal, changes, installation);
  printKept(terminal, kept);

  if (!await terminal.askYesNo('Make these changes?', true)) {
    terminal.print('No file was changed.');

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

/**
 * Shows the Git tools that are not ready on this computer.
 * @param {(text: string) => void} print - Shows one text.
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 */
export function printToolProblems(print, project, config) {
  const problems = findToolProblems(project, config.git);

  if (problems.length > 0) {
    print(`\nThe Git tools are not ready on this computer:\n${problems.map(problem => `- ${problem}`).join('\n')}`);
  }
}
