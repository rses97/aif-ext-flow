// The texts of "flow.mjs" about the open work.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { GATES } from './gate-result.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';

const GUIDES_FOLDER = `${path.posix.dirname(SCRIPTS_FOLDER)}/guides/flow`;
const GUIDE_OF_STEP = {
  plan: 'plan.md', implement: 'implement.md', verify: 'verify.md', review: 'review.md', fix: 'fix.md', finish: 'finish.md', commit: 'finish.md', close: 'finish.md', blocked: 'auto.md',
};
const STATUS_TEXTS = { new: 'not started', open: 'in work', blocked: 'blocked', delivered: 'complete, but not merged', merged: 'merged' };
// After this number, more rounds without a person seldom help.
const MAX_ROUNDS = 3;

const shorten = commit => commit.slice(0, 7);

function formatGate(name, { status, commit, rounds }) {
  return `${name[0].toUpperCase()}${name.slice(1)}: ${status} for the commit ${shorten(commit)}${rounds > 0 ? `, ${rounds} without success` : ''}`;
}

function formatFix(project, { status, blockers, rounds }, isAuto) {
  const { fix_plan: fixPlan } = readUpstreamPaths(project);

  return [
    ...(status === 'fail' ? ['Blockers:', ...blockers.map(({ file, summary }) => `- ${file ? `${file}: ` : ''}${summary}`)] : []),
    ...(rounds >= MAX_ROUNDS && !isAuto ? [`This gate failed ${rounds} times. Ask the user before you correct the code again.`] : []),
    ...(existsSync(path.join(project, fixPlan)) ? [`The file ${fixPlan} exists, and "aif-fix" does this old plan first. ${isAuto ? 'Do not use "aif-fix", and correct the error yourself.' : 'Ask the user what to do with it.'}`] : []),
  ];
}

// A change in a file that the plan names.
const formatChangedFiles = (files, plan) => (files.length > 0 ? [`These files changed after ${plan} was written, so it is possibly old:`, ...files.map(file => `- ${file}`)] : []);

function formatPermissions({ git }) {
  const push = git.push ? 'permitted for this branch' : 'not permitted';

  return `Push: ${push}. Draft merge request: ${git.draft_request ? `permitted (${git.host})` : 'not permitted'}.`;
}

/** The first line of each output in an autonomous run. */
export const AUTO_TEXT = `Mode: auto. The user cannot answer. ${GUIDES_FOLDER}/auto.md replaces each question in the other guides, so read it first.`;

const formatBlocked = ({ task, reason }) => `${task === null ? 'The complete work' : `Task ${task}`}: ${reason}`;

function formatBlockedList(blocked, isAuto) {
  const advice = isAuto ? [] : ['If the user solved this, run "flow.mjs unblock".'];

  return blocked.length > 0 ? ['Blocked in an autonomous run:', ...blocked.map(item => `- ${formatBlocked(item)}`), ...advice] : [];
}

/**
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @param {object} work - The facts from "FlowRun.describe".
 * @returns {string} The open work and its next step, for the agent.
 */
export function formatWork(project, config, work) {
  const { branch, isAuto, request, start, plan, gates, finished, tasks, nextTask, openFiles, changedFiles, epic, step, blocked = [] } = work;
  const lines = [
    ...(isAuto ? [AUTO_TEXT] : []),
    `Branch: ${branch}`,
    `Start commit: ${start}`,
    ...(epic ? [`Epic: ${epic.file}, feature ${epic.feature}`] : []),
    // The plan contains the full request.
    plan ? `Plan: ${plan}, ${tasks.filter(task => task.isComplete).length} of ${tasks.length} tasks are complete` : `Request:\n${request}\n`,
    ...(nextTask ? [`Next task: ${nextTask.text}`] : []),
    ...formatBlockedList(blocked, isAuto),
    ...formatChangedFiles(changedFiles, 'the plan'),
    ...GATES.filter(gate => gates[gate]).map(gate => formatGate(gate, gates[gate])),
    ...(config.finish.length > 0 && finished > 0 ? [`Finish: ${finished} of ${config.finish.length} steps are complete`] : []),
    ...(openFiles.length > 0 ? [`Files that are not in a commit: ${openFiles.length}`] : []),
    ...(step.name === 'fix' ? formatFix(project, gates[step.gate], isAuto) : []),
    ...(step.name === 'close' ? [formatPermissions(config)] : []),
    '',
    ...(step.reason ? [step.reason] : []),
    `Next step: ${step.name}${step.gate && step.name === 'fix' ? ` (${step.gate})` : ''}. Read ${GUIDES_FOLDER}/${GUIDE_OF_STEP[step.name]} and follow it.`,
  ];

  return lines.join('\n');
}

const formatCommits = (start, end) => (end && end !== start ? `commits ${shorten(start)}..${shorten(end)}` : 'no commits');
const formatGates = (gates = {}) => GATES.map(gate => `${gate} ${gates[gate] ?? 'did not run'}`).join(', ');

const formatBlockedWork = ({ branch, start, tip, blocked }) => [
  `- ${branch}: ${formatCommits(start, tip)}. Nobody examined the complete work of this branch.`,
  ...blocked.map(item => `  - ${formatBlocked(item)}`),
];

/**
 * @param {object} report - The facts from "AutoMode.describe".
 * @param {object | null} epic - The facts from "EpicWork.describe", when the epic is still open.
 * @returns {string} The report of an autonomous run, for the user. The decisions are first, because nobody examined them.
 */
export function formatAutoReport({ isOpen, request, works, epic, decisions, problem, moved }, openEpic) {
  const complete = works.filter(work => work.commit);
  const blocked = works.filter(work => work.blocked.length > 0);
  const other = works.filter(work => !work.commit && work.blocked.length === 0);
  const notMerged = openEpic ? openEpic.features.filter(({ status }) => status !== 'merged') : [];
  const isComplete = !isOpen && !problem && complete.length > 0 && complete.length === works.length && notMerged.length === 0;

  return [
    `Autonomous run: ${isComplete ? 'complete' : `not complete${isOpen ? ', the run is still open' : ''}`}`,
    `Request:\n${request}`,
    '',
    'Decisions that the agent made without you. Examine them first:',
    ...(decisions.length > 0 ? decisions.map(({ branch, decision, reason, risk }, index) => `${index + 1}. ${decision}\n   Reason: ${reason}\n   If it is incorrect: ${risk}\n   Branch: ${branch ?? 'none'}`) : ['none']),
    '',
    'Blocked:',
    ...(problem ? [`- Before the first branch: ${problem}`] : []),
    ...blocked.flatMap(formatBlockedWork),
    ...(blocked.length > 0 ? ['To continue, solve the problem, run "git switch <branch>" and "flow.mjs unblock", and start "aif-flow" with "next".'] : []),
    ...(problem || blocked.length > 0 ? [] : ['none']),
    '',
    'Complete:',
    ...(complete.length > 0 ? complete.map(({ branch, start, commit, gates }) => `- ${branch}: ${formatCommits(start, commit)}. Gates: ${formatGates(gates)}`) : ['none']),
    ...(other.length > 0 ? ['', 'Not complete, and not blocked:', ...other.map(({ branch }) => `- ${branch}`)] : []),
    ...(epic ? ['', `Epic: ${epic.file}${epic.branch ? `, in the branch ${epic.branch}` : ''}`, ...notMerged.map(({ number, title, status }) => `- Feature ${number}: ${title}: ${STATUS_TEXTS[status]}`)] : []),
    ...(moved.length > 0 ? ['', `Warning: these shared branches changed on this computer during the run: ${moved.join(', ')}. Examine them before you push.`] : []),
  ].join('\n');
}

/**
 * @param {object} config - The values of flow.yaml.
 * @param {object} epic - The facts from "EpicWork.describe".
 * @param {object} [options]
 * @param {boolean} [options.isAuto] - The agent works without the user.
 * @returns {string} The features of the epic and the next step, for the agent.
 */
export function formatEpic(config, { file, plan, features, step, changedFiles }, { isAuto = false } = {}) {
  const merged = features.filter(feature => feature.status === 'merged');

  return [
    ...(isAuto ? [AUTO_TEXT] : []),
    `Epic: ${file}, ${merged.length} of ${features.length} features are merged`,
    ...(plan.branch ? [`Epic branch: ${plan.branch}`] : []),
    ...features.map(({ number, title, branch, status, overlaps }) => (
      `- Feature ${number}: ${title} (${branch}): ${STATUS_TEXTS[status]}${overlaps.length > 0 ? `, changes the same files as feature ${overlaps.join(', ')}` : ''}`
    )),
    ...formatChangedFiles(changedFiles, 'the epic plan'),
    ...(step.name === 'close' ? [formatPermissions(config)] : []),
    ...(step.name === 'wait' ? ['If a person already merged a feature, but this list does not show it, run "flow.mjs merged <number>".'] : []),
    '',
    `Next step: epic, ${step.name}${step.features.length > 0 ? ` feature ${step.features.map(({ number }) => number).join(', ')}` : ''}. Read ${GUIDES_FOLDER}/${step.name === 'stop' ? 'auto.md' : 'epic.md'} and follow it.`,
  ].join('\n');
}
