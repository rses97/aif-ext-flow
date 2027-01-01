// The rules for branch names: Conventional Branch 1.1.0, or the pattern of the project.
// "epic" and "rc" are additions of this workflow.
import { findBranchProblem } from './schema.mjs';

const WORK_TYPES = ['feature', 'feat', 'bugfix', 'fix', 'chore', 'ai', 'claude', 'codex', 'copilot', 'cursor'];
const RELEASE_TYPES = ['hotfix', 'release', 'rc'];
const ALL_TYPES = [...WORK_TYPES, 'epic', ...RELEASE_TYPES];

const DESCRIPTION_PATTERN = /^[a-z\d]+(\.[a-z\d]+)*(-[a-z\d]+(\.[a-z\d]+)*)*$/;
// A ticket key is at the start of the description, for example "ABC-12" in "feature/ABC-12-export".
const TICKET_PATTERN = /^([^/]+\/)([A-Za-z][A-Za-z\d]*-\d+)(?=-|$)/;

const lowerTicket = name => name.replace(TICKET_PATTERN, (_, type, ticket) => type + ticket.toLowerCase());

/** @type {(name: string) => boolean} */
export const isEpic = name => name.startsWith('epic/');
/** @type {(name: string) => boolean} */
export const isReleaseWork = name => RELEASE_TYPES.includes(name.split('/')[0]);

/**
 * @param {string} name - The name of a branch.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string} The name, with a lowercase ticket key when "ticket_case" is "lower".
 */
export function correctTicketCase(name, { branch_names: pattern, ticket_case: ticketCase }) {
  return pattern === 'conventional' && ticketCase === 'lower' ? lowerTicket(name) : name;
}

/**
 * @param {string} name - The name of a branch.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string | null} The problem, or null when the name is correct.
 */
export function findNameProblem(name, { branch_names: pattern, ticket_case: ticketCase }) {
  const problem = findBranchProblem(name);

  if (problem) {
    return `The name "${name}" ${problem}.`;
  }

  if (pattern !== 'conventional') {
    return new RegExp(pattern).test(name) ? null : `The name "${name}" does not match "git.branch_names": ${pattern}`;
  }

  const [type, ...rest] = (ticketCase === 'keep' ? lowerTicket(name) : name).split('/');

  if (rest.length === 0 || !ALL_TYPES.includes(type)) {
    return `The name "${name}" must start with a type and "/", for example "feature/export-orders". The types are: ${ALL_TYPES.join(', ')}.`;
  }

  if (DESCRIPTION_PATTERN.test(rest.join('/'))) {
    return null;
  }

  return `The text after "${type}/" in "${name}" must contain only lowercase letters, digits, and single "-" or "." between them.`;
}

/**
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string[]} The branches that accept the work, the best one first.
 */
export function listBaseBranches({ flow, branches: { production, integration } }) {
  return flow === 'simple' ? [production] : [integration, production];
}

/**
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {string[]} The branches that exist all the time. They have no type in the name.
 */
export function listSharedBranches({ flow, branches: { production, integration, qa } }) {
  return flow === 'simple' ? [production] : [production, integration, qa].filter(Boolean);
}
