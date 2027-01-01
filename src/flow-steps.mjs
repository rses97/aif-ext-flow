// Finds the next step of "aif-flow" from facts: the plan, the commits and the results of the gates. No file records the
// step itself, so a stop at any time cannot make it incorrect.
import { GATES } from './gate-result.mjs';

/**
 * The word before the number can be in a different language.
 * @type {(task: { text: string }) => number}
 */
export const getTaskNumber = ({ text }) => Number(/\d+/.exec(text)[0]);

/**
 * @param {import('./flow-state.mjs').Run} run
 * @param {{ text: string, isComplete: boolean }[]} tasks - The tasks of the plan.
 * @returns {{ text: string, isComplete: boolean }[]} The open tasks that no recorded reason stops.
 */
export function listPossibleTasks({ blocked = [] }, tasks) {
  const numbers = new Set(blocked.map(({ task }) => task));

  return tasks.filter(task => !task.isComplete && !numbers.has(getTaskNumber(task)));
}

/**
 * @param {import('./flow-state.mjs').Run} run
 * @param {{ text: string, isComplete: boolean }[]} tasks - The tasks of the plan.
 * @returns {boolean} True when an agent cannot continue this work without the user.
 */
export function isWorkBlocked(run, tasks) {
  const { blocked = [] } = run;
  const hasOpenTask = tasks.some(task => !task.isComplete);

  return blocked.some(({ task }) => task === null) || (hasOpenTask && listPossibleTasks(run, tasks).length === 0);
}

function findGateStep(run, gate, { commit, isClean }) {
  const result = run.gates[gate];

  if (!result) {
    return isClean ? { name: gate } : { name: 'implement', reason: 'All tasks are complete, but some files are not in a commit.' };
  }

  if (result.status !== 'fail') {
    return null;
  }

  // A new commit after the result is the correction, so the gate must examine it.
  return result.commit === commit && isClean
    ? { name: 'fix', gate }
    : { name: isClean ? gate : 'fix', gate, reason: isClean ? 'The correction is in a commit.' : 'The correction is not in a commit.' };
}

function findLastStep(run, { commit, isClean, finishCount }) {
  const isFinished = finishCount > 0 && run.finished >= finishCount;

  if (!isFinished && run.gates.review.commit !== commit) {
    return isClean
      ? { name: 'review', reason: 'The branch has a commit that the review did not examine.' }
      : { name: 'commit', reason: 'After this commit, the review must examine the branch again.' };
  }

  if (!isFinished && finishCount > 0) {
    return { name: 'finish' };
  }

  return { name: isClean ? 'close' : 'commit' };
}

/**
 * @param {import('./flow-state.mjs').Run} run
 * @param {object} facts
 * @param {{ isComplete: boolean }[]} facts.tasks - The tasks of the plan. Without a plan, the list is empty.
 * @param {string} facts.commit - The newest commit of the branch.
 * @param {boolean} facts.isClean - False when a file is not in a commit.
 * @param {number} facts.finishCount - The number of steps in "finish" of flow.yaml.
 * @param {boolean} [facts.isAuto] - The agent works without the user, so a recorded reason stops the work.
 * @returns {{ name: string, gate?: string, reason?: string }} The name is "plan", "implement", "verify", "review", "fix",
 * "finish", "commit", "close" or "blocked".
 */
export function findNextStep(run, facts) {
  if (facts.isAuto && isWorkBlocked(run, facts.tasks)) {
    return { name: 'blocked' };
  }

  if (!run.plan) {
    return { name: 'plan' };
  }

  if (facts.tasks.some(task => !task.isComplete)) {
    return { name: 'implement' };
  }

  for (const gate of GATES) {
    const step = findGateStep(run, gate, facts);

    if (step) {
      return step;
    }
  }

  return findLastStep(run, facts);
}
