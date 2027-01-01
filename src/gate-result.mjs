// Reads the result that the skills "aif-verify" and "aif-review" write at the end of their report.
// The contract is in the file "GATE-RESULT-CONTRACT.md" of "aif-verify". Only this block is important, and not the text above it.
import { UserError } from './user-error.mjs';

/** The gates of the flow, in their sequence. */
export const GATES = ['verify', 'review'];

const BLOCK_PATTERN = /^[ \t]*```aif-gate-result[ \t]*\n([\s\S]*?)\n[ \t]*```[ \t]*$/gm;
const STATUSES = ['pass', 'warn', 'fail'];
// The review writes this blocker when it could not complete its own work. A correction of the code does not help then.
const INCOMPLETE_REVIEW = 'review-validation-failed';

const isText = value => typeof value === 'string' && value.trim() !== '';
const toLine = value => (isText(value) ? value.replace(/\s+/g, ' ').trim() : null);

function parseBlock(text, gate) {
  const block = [...text.replaceAll('\r\n', '\n').matchAll(BLOCK_PATTERN)].at(-1)?.[1];

  if (!block) {
    throw new UserError(`The text has no block "aif-gate-result". Get the block from the end of the report of "aif-${gate}", and do not write it yourself. If the report has no block, run the skill again.`);
  }

  try {
    return JSON.parse(block);
  } catch (error) {
    throw new UserError(`The last block "aif-gate-result" is not correct JSON. Run "aif-${gate}" again.`, { cause: error });
  }
}

function findProblem(result, gate) {
  if (result?.schema_version !== 1) {
    return '"schema_version" must be 1';
  }

  if (result.gate !== gate) {
    return `"gate" must be "${gate}"`;
  }

  if (!STATUSES.includes(result.status)) {
    return `"status" must be one of: ${STATUSES.join(', ')}`;
  }

  if (typeof result.blocking !== 'boolean') {
    return '"blocking" must be true or false';
  }

  if (!Array.isArray(result.blockers) || !result.blockers.every(blocker => isText(blocker?.summary))) {
    return '"blockers" must be a list, and each item needs a "summary"';
  }

  return null;
}

/**
 * @param {string} text - The report of a gate, or only its last block.
 * @param {string} gate - One of "GATES".
 * @returns {{ status: "pass" | "warn" | "fail", blockers: { file: string | null, summary: string }[] }} The status is
 * "fail" when one of the fields shows that the gate is blocked.
 * @throws {UserError} When the text has no correct result, or the review is not complete.
 */
export function parseGateResult(text, gate) {
  const result = parseBlock(text, gate);
  const problem = findProblem(result, gate);

  if (problem) {
    throw new UserError(`The last block "aif-gate-result" is incorrect: ${problem}. Run "aif-${gate}" again.`);
  }

  if (result.blockers.some(({ id }) => id === INCOMPLETE_REVIEW)) {
    throw new UserError('The review is not complete, because it could not examine its own findings. Do not correct the code now. Run "aif-review" again, and add "+check" to its arguments.');
  }

  const isBlocked = result.status === 'fail' || result.blocking || result.blockers.length > 0;

  return {
    status: isBlocked ? 'fail' : result.status,
    blockers: result.blockers.map(({ file, summary }) => ({ file: toLine(file), summary: toLine(summary) })),
  };
}
