// The texts of "flow.mjs" about the open work.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { GATES } from './gate-result.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';

const GUIDES_FOLDER = `${path.posix.dirname(SCRIPTS_FOLDER)}/guides/flow`;
const GUIDE_OF_STEP = {
  plan: 'plan.md', implement: 'implement.md', verify: 'verify.md', review: 'review.md', fix: 'fix.md', finish: 'finish.md', commit: 'finish.md', close: 'finish.md',
};
const STATUS_TEXTS = { new: 'not started', open: 'in work', delivered: 'complete, but not merged', merged: 'merged' };
// After this number, more rounds without a person seldom help.
const MAX_ROUNDS = 3;

const shorten = commit => commit.slice(0, 7);

function formatGate(name, { status, commit, rounds }) {
  return `${name[0].toUpperCase()}${name.slice(1)}: ${status} for the commit ${shorten(commit)}${rounds > 0 ? `, ${rounds} without success` : ''}`;
}

function formatFix(project, { status, blockers, rounds }) {
  const { fix_plan: fixPlan } = readUpstreamPaths(project);

  return [
    ...(status === 'fail' ? ['Blockers:', ...blockers.map(({ file, summary }) => `- ${file ? `${file}: ` : ''}${summary}`)] : []),
    ...(rounds >= MAX_ROUNDS ? [`This gate failed ${rounds} times. Ask the user before you correct the code again.`] : []),
    ...(existsSync(path.join(project, fixPlan)) ? [`The file ${fixPlan} exists, and "aif-fix" does this old plan first. Ask the user what to do with it.`] : []),
  ];
}

// A change in a file that the plan names.
const formatChangedFiles = (files, plan) => (files.length > 0 ? [`These files changed after ${plan} was written, so it is possibly old:`, ...files.map(file => `- ${file}`)] : []);

function formatPermissions({ git }) {
  const push = git.push ? 'permitted for this branch' : 'not permitted';

  return `Push: ${push}. Draft merge request: ${git.draft_request ? `permitted (${git.host})` : 'not permitted'}.`;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @param {object} work - The facts from "FlowRun.describe".
 * @returns {string} The open work and its next step, for the agent.
 */
export function formatWork(project, config, work) {
  const { branch, request, start, plan, gates, finished, tasks, openFiles, changedFiles, epic, step } = work;
  const openTask = tasks.find(task => !task.isComplete);
  const lines = [
    `Branch: ${branch}`,
    `Start commit: ${start}`,
    ...(epic ? [`Epic: ${epic.file}, feature ${epic.feature}`] : []),
    // The plan contains the full request.
    plan ? `Plan: ${plan}, ${tasks.filter(task => task.isComplete).length} of ${tasks.length} tasks are complete` : `Request:\n${request}\n`,
    ...(openTask ? [`Next task: ${openTask.text}`] : []),
    ...formatChangedFiles(changedFiles, 'the plan'),
    ...GATES.filter(gate => gates[gate]).map(gate => formatGate(gate, gates[gate])),
    ...(config.finish.length > 0 && finished > 0 ? [`Finish: ${finished} of ${config.finish.length} steps are complete`] : []),
    ...(openFiles.length > 0 ? [`Files that are not in a commit: ${openFiles.length}`] : []),
    ...(step.name === 'fix' ? formatFix(project, gates[step.gate]) : []),
    ...(step.name === 'close' ? [formatPermissions(config)] : []),
    '',
    ...(step.reason ? [step.reason] : []),
    `Next step: ${step.name}${step.gate && step.name === 'fix' ? ` (${step.gate})` : ''}. Read ${GUIDES_FOLDER}/${GUIDE_OF_STEP[step.name]} and follow it.`,
  ];

  return lines.join('\n');
}

/**
 * @param {object} config - The values of flow.yaml.
 * @param {object} epic - The facts from "EpicWork.describe".
 * @returns {string} The features of the epic and the next step, for the agent.
 */
export function formatEpic(config, { file, plan, features, step, changedFiles }) {
  const merged = features.filter(feature => feature.status === 'merged');

  return [
    `Epic: ${file}, ${merged.length} of ${features.length} features are merged`,
    ...(plan.branch ? [`Epic branch: ${plan.branch}`] : []),
    ...features.map(({ number, title, branch, status, overlaps }) => (
      `- Feature ${number}: ${title} (${branch}): ${STATUS_TEXTS[status]}${overlaps.length > 0 ? `, changes the same files as feature ${overlaps.join(', ')}` : ''}`
    )),
    ...formatChangedFiles(changedFiles, 'the epic plan'),
    ...(step.name === 'close' ? [formatPermissions(config)] : []),
    ...(step.name === 'wait' ? ['If a person already merged a feature, but this list does not show it, run "flow.mjs merged <number>".'] : []),
    '',
    `Next step: epic, ${step.name}${step.features.length > 0 ? ` feature ${step.features.map(({ number }) => number).join(', ')}` : ''}. Read ${GUIDES_FOLDER}/epic.md and follow it.`,
  ].join('\n');
}
