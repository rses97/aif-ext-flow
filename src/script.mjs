// The common parts of the scripts that agents, hooks and CI run. They need only Node and Git.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CONFIG_FILE } from './config.mjs';
import { UserError } from './user-error.mjs';

export const SCRIPTS_FOLDER = '.ai-factory/extensions/aif-workflow/scripts';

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

export function readArguments(options, usage) {
  try {
    return parseArgs({ allowPositionals: true, options: { ...options, help: { type: 'boolean' } } });
  } catch (error) {
    throw new UserError(`${error.message}\n\n${usage}`, { cause: error });
  }
}

// Shows an error that the user can correct without a stack trace.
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
