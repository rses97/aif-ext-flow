// Keeps the state of "aif-flow" for the selected branch, and tells an agent the next step. It needs only Node and Git.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readConfig } from '../src/config.mjs';
import { EpicWork } from '../src/epic-work.mjs';
import { formatEpic, formatWork } from '../src/flow-report.mjs';
import { FlowRun } from '../src/flow-run.mjs';
import { GATES } from '../src/gate-result.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { findToolProblems } from '../src/tools.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node flow.mjs <command> [options]

  next                     show the open work of the branch, and the next step
    --hook                 show nothing without open work
  start                    record new work on the selected branch. The standard input is the request of the user
  plan <file>              record the plan
  gate verify | review     record the result of a gate. The standard input is its block "aif-gate-result"
  finish                   do the steps from "finish" in flow.yaml
    --done                 the last instruction from this command is complete
  close                    end the complete work. The branch and the commits stay
    --unfinished           also when the work is not complete

  epic <file>              record the plan of an epic, also after a change of the plan
  feature [<number>]       create the branch of the next feature, and record its work
    --base <branch>        the base, only in the flow "own"
  merged <number>          record a merge that the script did not find
  close --epic <file>      end the epic. The plan, the branches and the commits stay

  --epic <file>            the epic for "next", "feature" and "merged", when more than one is open
  --offline                use the last known state of "origin"
  --help                   show this text`;

const readInput = () => {
  if (process.stdin.isTTY) {
    throw new UserError(`This command reads the standard input.\n\n${USAGE}`);
  }

  return readFileSync(0, 'utf8');
};

const HOOK_TEXT = 'This project has open work of "aif-flow". If you worked on it before the context became shorter, continue with the next step.';

const formatList = (title, names, advice) => (names.length > 0 ? [title, ...names.map(name => `- ${name}`), advice] : []);

// The work of the selected branch is first. An epic is next, because it says which branch comes now.
function findOpenWork({ project, config, run, epics }, wantedEpic) {
  if (run.isOpen && !wantedEpic) {
    return formatWork(project, config, run.describe());
  }

  const file = epics.findFile(wantedEpic);

  return file ? formatEpic(config, epics.describe(file)) : null;
}

function showNext(context, { hook, epic }) {
  const text = findOpenWork(context, epic);

  if (text) {
    return hook ? `${HOOK_TEXT}\n\n${text}` : text;
  }

  return hook ? null : [
    'The selected branch has no open work.',
    ...formatList('Open work on other branches:', context.run.listOtherBranches(), 'Select one with "git switch <branch>", and run this command again.'),
    ...formatList('Open epics:', context.epics.listFiles(), 'Select one with "flow.mjs next --epic <file>".'),
  ].join('\n');
}

function getEpicFile({ epics }, wanted) {
  const file = epics.findFile(wanted);

  if (!file) {
    throw new UserError(epics.listFiles().length > 0 ? 'More than one epic is open. Add "--epic <file>".' : 'No epic is open. Record its plan with "flow.mjs epic <file>".');
  }

  return file;
}

// An agent can give an absolute path, or a path from a subfolder.
const toProjectPath = (project, file) => path.relative(project, path.resolve(file)).split(path.sep).join('/');
const isNumber = value => /^[1-9]\d*$/.test(value);

const COMMANDS = {
  next: { options: ['hook', 'epic', 'offline'], run: (context, _argument, values) => showNext(context, values) },
  start: {
    run(context) {
      context.run.start(readInput());

      return showNext(context, {});
    },
  },
  plan: {
    argument: value => value !== undefined,
    run(context, file) {
      context.run.setPlan(toProjectPath(context.project, file));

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
    options: ['unfinished', 'epic', 'offline'],
    run(context, _argument, { unfinished, epic }) {
      if (epic) {
        context.epics.close(getEpicFile(context, epic), { unfinished });

        return 'The epic is closed. Its plan, the branches and the commits stay.';
      }

      context.run.close({ unfinished });
      // The work is already closed, so a problem with the network must not look like a failure.
      const text = 'The work is closed. The branch and its commits stay.';

      return context.epics.listFiles().length > 0 ? `${text}\n\n${showNext(createContext({ ...context, offline: true }), {})}` : text;
    },
  },
  epic: {
    argument: value => value !== undefined,
    options: ['offline'],
    run(context, name) {
      const file = toProjectPath(context.project, name);
      const branches = context.epics.record(file);

      return [
        ...branches.map(branch => `The open work on "${branch}" is a part of this epic now. Its plan must contain only the tasks of its feature.`),
        showNext(createContext(context), { epic: file }),
      ].join('\n');
    },
  },
  feature: {
    argument: value => value === undefined || isNumber(value),
    options: ['epic', 'base', 'offline'],
    run(context, number, { epic, base }) {
      const result = context.epics.startFeature(getEpicFile(context, epic), { number: number && Number(number), base });
      const notes = findToolProblems(context.project, context.config.git).map(problem => `Tell the user: ${problem}`);

      return [result, ...notes, '', showNext(createContext(context), {})].join('\n');
    },
  },
  merged: {
    argument: value => isNumber(value),
    options: ['epic', 'offline'],
    run(context, number, { epic }) {
      const file = getEpicFile(context, epic);

      context.epics.setMerged(file, Number(number));

      return showNext(context, { epic: file });
    },
  },
};

// A command can change the selected branch and the records, and then the objects are old.
function createContext({ project, config, offline }) {
  return { project, config, offline, run: new FlowRun(project, config), epics: new EpicWork(project, config, { offline }) };
}

function findCommand([name, argument, ...rest], values) {
  const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null;
  const isCorrect = command && rest.length === 0
    && (command.argument ? command.argument(argument) : argument === undefined)
    && Object.keys(values).every(option => command.options?.includes(option));

  if (!isCorrect) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  return command;
}

function run() {
  const { values, positionals } = readArguments({
    hook: { type: 'boolean' }, done: { type: 'boolean' }, unfinished: { type: 'boolean' },
    epic: { type: 'string' }, base: { type: 'string' }, offline: { type: 'boolean' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const command = findCommand(positionals, values);
  const project = findProject();
  const { config } = readConfig(project);
  const context = createContext({ project, config, offline: values.offline || values.hook });
  const text = command.run(context, positionals[1], { ...values, ...(values.epic && { epic: toProjectPath(project, values.epic) }) });

  return text === null ? undefined : console.log(text);
}

runScript(run);
