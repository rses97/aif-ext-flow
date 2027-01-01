// The common parts of the scripts that agents, hooks and CI run. They need only Node and Git.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CONFIG_FILE } from './config.mjs';
import { UserError } from './user-error.mjs';

/** The folder with the scripts of the extension in a project. */
export const SCRIPTS_FOLDER = '.ai-factory/extensions/aif-workflow/scripts';

/**
 * @returns {string} The nearest folder that contains flow.yaml, from the current folder up.
 * @throws {UserError} When no such folder exists.
 */
export function findProject() {
  for (let folder = process.cwd(); ; folder = path.dirname(folder)) {
    if (existsSync(path.join(folder, CONFIG_FILE))) {
      return folder;
    }

    if (folder === path.dirname(folder)) {
      throw new UserError(`${CONFIG_FILE} does not exist in this folder or above it. Run "ai-factory flow init".`);
    }
  }
}

/**
 * @param {object} options - The options, as for "parseArgs" of Node. The function adds "--help".
 * @param {string} usage - The help text for the error.
 * @returns {{ values: object, positionals: string[] }}
 * @throws {UserError} When an option is not known.
 */
export function readArguments(options, usage) {
  try {
    return parseArgs({ allowPositionals: true, options: { ...options, help: { type: 'boolean' } } });
  } catch (error) {
    throw new UserError(`${error.message}\n\n${usage}`, { cause: error });
  }
}

/**
 * @param {string} usage - The help text for the error.
 * @returns {string} The complete standard input.
 * @throws {UserError} When the standard input is a terminal.
 */
export function readInput(usage) {
  if (process.stdin.isTTY) {
    throw new UserError(`This command reads the standard input.\n\n${usage}`);
  }

  return readFileSync(0, 'utf8');
}

/**
 * Runs a script, and shows an error that the user can correct without a stack trace.
 * @param {() => void} run - The function of the script.
 */
export function runScript(run) {
  try {
    run();
  } catch (error) {
    if (!(error instanceof UserError)) {
      throw error;
    }

    console.error(error.message);
    process.exitCode = 1;
  }
}
