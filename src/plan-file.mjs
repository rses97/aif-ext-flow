// Reads the tasks of a plan that "aif-plan" wrote. The checkboxes in the plan are the only record of the progress.
import { readText } from './changes.mjs';
import { findPathProblem } from './schema.mjs';
import { UserError } from './user-error.mjs';

// The word before the number can be in a different language.
const TASK_PATTERN = /^\s*[-*] \[([ xX])\] (?:\*\*)?(\p{L}+ \d+\b.*)$/gmu;
// With one of these parts, "aif-implement" makes its own commits for groups of tasks.
const COMMIT_PARTS = [/^## Commit Plan\s*$/m, /^\s*<!-- aif:task-kind:commit -->\s*$/m];

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path of the plan, relative to the root folder.
 * @returns {{ text: string, isComplete: boolean }[]} The tasks.
 * @throws {UserError} When the file does not exist or has no tasks.
 */
export function readTasks(project, file) {
  const text = readText(project, file);

  if (text === null) {
    throw new UserError(`The plan "${file}" does not exist. Restore it, or record a new plan with "flow.mjs plan <file>".`);
  }

  const tasks = [...text.matchAll(TASK_PATTERN)].map(([, mark, title]) => ({ text: title.replaceAll('**', '').trim(), isComplete: mark !== ' ' }));

  if (tasks.length === 0) {
    throw new UserError(`The plan "${file}" has no tasks. Each task must be one line, for example "- [ ] Task 1: Add the export".`);
  }

  return tasks;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path of the plan, relative to the root folder.
 * @throws {UserError} When the flow cannot use the plan.
 */
export function assertPlan(project, file) {
  const problem = findPathProblem(file);

  if (problem) {
    throw new UserError(`The path "${file}" ${problem}.`);
  }

  readTasks(project, file);

  if (COMMIT_PARTS.some(pattern => pattern.test(readText(project, file)))) {
    throw new UserError(`The plan "${file}" has commit groups. In this flow, each task is one commit. Remove the section "## Commit Plan" and each commit task, and run the command again.`);
  }
}
