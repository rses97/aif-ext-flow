// Keeps the state of "aif-flow" for the selected branch, and tells an agent the next step. It needs only Node and Git.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readConfig } from '../src/config.mjs';
import { FlowRun } from '../src/flow-run.mjs';
import { GATES } from '../src/gate-result.mjs';
import { findProject, readArguments, runScript, SCRIPTS_FOLDER } from '../src/script.mjs';
import { readUpstreamPaths } from '../src/upstream-paths.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node flow.mjs <command> [options]

  next                     show the open work of the branch, and the next step
    --hook                 show nothing when the branch has no open work
  start                    record new work on the selected branch. The standard input is the request of the user
  plan <file>              record the plan
  gate verify | review     record the result of a gate. The standard input is its block "aif-gate-result"
  finish                   do the steps from "finish" in flow.yaml
    --done                 the last instruction from this command is complete
  close                    end the complete work. The branch and the commits stay
    --unfinished           also when the work is not complete

  --help                   show this text`;

const GUIDES_FOLDER = `${path.posix.dirname(SCRIPTS_FOLDER)}/guides/flow`;
const GUIDE_OF_STEP = {
  plan: 'plan.md', implement: 'implement.md', verify: 'verify.md', review: 'review.md', fix: 'fix.md', finish: 'finish.md', commit: 'finish.md', close: 'finish.md',
};
// After this number, more rounds without a person seldom help.
const MAX_ROUNDS = 3;

const shorten = commit => commit.slice(0, 7);
const readInput = () => {
  if (process.stdin.isTTY) {
    throw new UserError(`This command reads the standard input.\n\n${USAGE}`);
  }

  return readFileSync(0, 'utf8');
};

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

function formatPermissions({ git }) {
  const push = git.push ? 'permitted for this branch' : 'not permitted';

  return `Push: ${push}. Draft merge request: ${git.draft_request ? `permitted (${git.host})` : 'not permitted'}.`;
}

function formatWork(project, config, work) {
  const { branch, request, start, plan, gates, finished, tasks, openFiles, step } = work;
  const openTask = tasks.find(task => !task.isComplete);
  const lines = [
    `Branch: ${branch}`,
    `Start commit: ${start}`,
    // The plan contains the full request.
    plan ? `Plan: ${plan}, ${tasks.filter(task => task.isComplete).length} of ${tasks.length} tasks are complete` : `Request:\n${request}\n`,
    ...(openTask ? [`Next task: ${openTask.text}`] : []),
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

function showNext({ project, config, run }, { hook }) {
  if (run.isOpen) {
    const text = formatWork(project, config, run.describe());

    return hook ? `The branch has open work of "aif-flow". If you worked on it before the context became shorter, continue with the next step.\n\n${text}` : text;
  }

  if (hook) {
    return null;
  }

  const others = run.listOtherBranches();

  return [
    'The selected branch has no open work.',
    ...(others.length > 0 ? ['Open work on other branches:', ...others.map(name => `- ${name}`), 'Select one with "git switch <branch>", and run this command again.'] : []),
  ].join('\n');
}

const COMMANDS = {
  next: { options: ['hook'], run: (context, _argument, values) => showNext(context, values) },
  start: {
    run(context) {
      context.run.start(readInput());

      return showNext(context, {});
    },
  },
  plan: {
    argument: () => true,
    run(context, file) {
      // An agent can give an absolute path, or a path from a subfolder.
      context.run.setPlan(path.relative(context.project, path.resolve(file)).split(path.sep).join('/'));

      return showNext(context, {});
    },
  },
  gate: {
    argument: value => GATES.includes(value),
    run(context, gate) {
      context.run.setGateResult(gate, readInput());

      return showNext(context, {});
    },
  },
  finish: {
    options: ['done'],
    run(context, _argument, { done = false }) {
      const instruction = context.run.finish({ isDone: done, print: text => console.log(text) });

      return instruction ? `Do this, and then run "flow.mjs finish --done":\n${instruction}` : showNext(context, {});
    },
  },
  close: {
    options: ['unfinished'],
    run(context, _argument, { unfinished }) {
      context.run.close({ unfinished });

      return 'The work is closed. The branch and its commits stay.';
    },
  },
};

function findCommand([name, argument, ...rest], values) {
  const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null;
  const isCorrect = command && rest.length === 0
    && (command.argument ? argument !== undefined && command.argument(argument) : argument === undefined)
    && Object.keys(values).every(option => command.options?.includes(option));

  if (!isCorrect) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  return command;
}

function run() {
  const { values, positionals } = readArguments({
    hook: { type: 'boolean' }, done: { type: 'boolean' }, unfinished: { type: 'boolean' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const command = findCommand(positionals, values);
  const project = findProject();
  const { config } = readConfig(project);
  const text = command.run({ project, config, run: new FlowRun(project, config) }, positionals[1], values);

  return text === null ? undefined : console.log(text);
}

runScript(run);
