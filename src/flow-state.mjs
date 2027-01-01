// The local file with the open work of "aif-flow", one record for each branch. It contains only the facts that the plan
// and Git do not have. It is not in Git, because it describes the work on one computer.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readText } from './changes.mjs';
import { runGit } from './git.mjs';
import { formatJson } from './json-text.mjs';
import { UserError } from './user-error.mjs';

/** The path of the file, relative to the root folder of the project. */
export const STATE_FILE = '.ai-factory/flow-state.json';

const FORMAT_VERSION = 1;

/**
 * If Git sees the file, each step makes the working tree dirty, and the file can enter a commit.
 * @param {string} project - The root folder of the project.
 * @throws {UserError} When Git does not ignore the state file.
 */
export function assertStateIgnored(project) {
  if (runGit(project, ['check-ignore', '--quiet', STATE_FILE]).status !== 0) {
    throw new UserError(`Git does not ignore ${STATE_FILE}. Run "ai-factory flow update --no-download", and commit the change of .gitignore.`);
  }
}

/**
 * The record of one branch.
 * @typedef {object} Run
 * @property {string} request - The text of the user.
 * @property {string} start - The commit before the first change.
 * @property {string | null} plan - The path of the plan.
 * @property {Record<string, { status: string, commit: string, blockers: object[], rounds: number }>} gates - The last result of each gate.
 * @property {number} finished - The number of complete steps from "finish" in flow.yaml.
 * @property {string | null} [planBase] - The commit of the base branch when the plan was recorded.
 * @property {{ file: string, feature: number, branch: string | null }} [epic] - The plan of the epic, the number of the
 * feature, and the epic branch.
 */

/**
 * The record of one epic. Its plan contains the features.
 * @typedef {object} Epic
 * @property {string | null} planBase - The commit of the base branch when the plan was recorded.
 * @property {Record<string, { commit: string | null, isMerged: boolean }>} features - The complete features. "commit" is
 * the last commit of the feature, or null when a person reported the merge.
 */

const isGroup = value => value !== null && typeof value === 'object' && !Array.isArray(value);

const isCommit = value => value === undefined || value === null || (typeof value === 'string' && /^[\da-f]{40,64}$/.test(value));
const hasCorrectCommits = (records, listCommits) => Object.values(records).every(record => isGroup(record) && listCommits(record).every(isCommit));

// A commit goes to Git as an argument. A file from a different person must not change the command.
function isState({ version, runs, epics = {} }) {
  return version === FORMAT_VERSION && isGroup(runs) && isGroup(epics)
    && hasCorrectCommits(runs, ({ start, planBase, gates = {} }) => [start, planBase, ...Object.values(gates).map(gate => gate.commit)])
    && hasCorrectCommits(epics, ({ planBase, features = {} }) => [planBase, ...Object.values(features).map(feature => feature.commit)]);
}

function parseState(text) {
  try {
    const state = JSON.parse(text);

    return isState(state) ? state : null;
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

function readGroup(project, group) {
  return new Map(Object.entries(readState(project)[group] ?? {}));
}

function saveRecord(project, group, key, record) {
  const state = readState(project);
  const records = new Map(Object.entries(state[group] ?? {}));

  if (record) {
    records.set(key, record);
  } else {
    records.delete(key);
  }

  saveState(project, { ...state, [group]: Object.fromEntries(records) });
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {Map<string, Run>} The name of each branch with open work, and its record.
 * @throws {UserError} When the file is incorrect.
 */
export const readRuns = project => readGroup(project, 'runs');

/**
 * @param {string} project - The root folder of the project.
 * @param {string} branch
 * @param {Run | null} run - The new record. Null deletes the record.
 */
export const saveRun = (project, branch, run) => saveRecord(project, 'runs', branch, run);

/**
 * @param {string} project - The root folder of the project.
 * @returns {Map<string, Epic>} The path of the plan of each open epic, and its record.
 * @throws {UserError} When the file is incorrect.
 */
export const readEpics = project => readGroup(project, 'epics');

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path of the plan.
 * @param {Epic | null} epic - The new record. Null deletes the record.
 */
export const saveEpic = (project, file, epic) => saveRecord(project, 'epics', file, epic);
