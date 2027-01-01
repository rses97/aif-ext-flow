// The rules for branch names: Conventional Branch 1.1.0, or the pattern of the project.
// "epic" and "rc" are additions of this workflow.
import { branchProblem } from './schema.mjs';

const workTypes = ['feature', 'feat', 'bugfix', 'fix', 'chore', 'ai', 'claude', 'codex', 'copilot', 'cursor'];
const releaseTypes = ['hotfix', 'release', 'rc'];
const allTypes = [...workTypes, 'epic', ...releaseTypes];

const descriptionPattern = /^[a-z\d]+(\.[a-z\d]+)*(-[a-z\d]+(\.[a-z\d]+)*)*$/;
// A ticket key is at the start of the description, for example "ABC-12" in "feature/ABC-12-export".
const ticketPattern = /^([^/]+\/)([A-Za-z][A-Za-z\d]*-\d+)(?=-|$)/;

const lowerTicket = name => name.replace(ticketPattern, (_, type, ticket) => type + ticket.toLowerCase());

export const isEpic = name => name.startsWith('epic/');
export const isReleaseWork = name => releaseTypes.includes(name.split('/')[0]);

export function correctTicketCase(name, { branch_names: pattern, ticket_case: ticketCase }) {
  return pattern === 'conventional' && ticketCase === 'lower' ? lowerTicket(name) : name;
}

export function findNameProblem(name, { branch_names: pattern, ticket_case: ticketCase }) {
  const problem = branchProblem(name);

  if (problem) {
    return `The name "${name}" ${problem}.`;
  }

  if (pattern !== 'conventional') {
    return new RegExp(pattern).test(name) ? null : `The name "${name}" does not match "git.branch_names": ${pattern}`;
  }

  const [type, ...rest] = (ticketCase === 'keep' ? lowerTicket(name) : name).split('/');

  if (rest.length === 0 || !allTypes.includes(type)) {
    return `The name "${name}" must start with a type and "/", for example "feature/export-orders". The types are: ${allTypes.join(', ')}.`;
  }

  if (descriptionPattern.test(rest.join('/'))) {
    return null;
  }

  return `The text after "${type}/" in "${name}" must contain only lowercase letters, digits, and single "-" or "." between them.`;
}

// The branches that exist all the time. They have no type in the name.
export function listSharedBranches({ flow, branches: { production, integration, qa } }) {
  return flow === 'simple' ? [production] : [production, integration, qa].filter(Boolean);
}
