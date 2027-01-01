// The local file with the open work of "aif-flow", one record for each branch. It contains only the facts that the plan
// and Git do not have. It is not in Git, because it describes the work on one computer.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readText } from './changes.mjs';
import { formatJson } from './json-text.mjs';
import { UserError } from './user-error.mjs';

/** The path of the file, relative to the root folder of the project. */
export const STATE_FILE = '.ai-factory/flow-state.json';

const FORMAT_VERSION = 1;

/**
 * The record of one branch.
 * @typedef {object} Run
 * @property {string} request - The text of the user.
 * @property {string} start - The commit before the first change.
 * @property {string | null} plan - The path of the plan.
 * @property {Record<string, { status: string, commit: string, blockers: object[], rounds: number }>} gates - The last result of each gate.
 * @property {number} finished - The number of complete steps from "finish" in flow.yaml.
 */

const isGroup = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function parseState(text) {
  try {
    const state = JSON.parse(text);

    return state.version === FORMAT_VERSION && isGroup(state.runs) ? state : null;
  } catch {
    return null;
  }
}

function readState(project) {
  const text = readText(project, STATE_FILE);
  const state = text === null ? { version: FORMAT_VERSION, runs: {} } : parseState(text);

  if (!state) {
    throw new UserError(`${STATE_FILE} is incorrect, or a newer version of the extension wrote it. If you delete it, the plans and the commits stay, but the results of the checks and the review are lost.`);
  }

  return state;
}

function saveState(project, state) {
  const target = path.join(project, STATE_FILE);
  const temporary = `${target}.new`;

  mkdirSync(path.dirname(target), { recursive: true });
  // A link with this name can lead outside the project. "readState" examined only the folder and the file itself.
  rmSync(temporary, { force: true });
  // A stop during the write must not damage the old file.
  writeFileSync(temporary, formatJson(state), { flag: 'wx' });
  renameSync(temporary, target);
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {Map<string, Run>} The name of each branch with open work, and its record.
 * @throws {UserError} When the file is incorrect.
 */
export function readRuns(project) {
  return new Map(Object.entries(readState(project).runs));
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} branch
 * @param {Run | null} run - The new record. Null deletes the record.
 */
export function saveRun(project, branch, run) {
  const state = readState(project);
  const runs = new Map(Object.entries(state.runs));

  if (run) {
    runs.set(branch, run);
  } else {
    runs.delete(branch);
  }

  saveState(project, { ...state, runs: Object.fromEntries(runs) });
}
