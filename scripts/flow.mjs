// Keeps the state of "aif-flow" for the selected branch, and tells an agent the next step. It needs only Node and Git.
import path from 'node:path';
import { AutoMode } from '../src/auto-mode.mjs';
import { AUTO_VARIABLE } from '../src/auto-permissions.mjs';
import { readConfig } from '../src/config.mjs';
import { EpicWork } from '../src/epic-work.mjs';
import { AUTO_TEXT, formatAutoReport, formatEpic, formatWork } from '../src/flow-report.mjs';
import { FlowRun } from '../src/flow-run.mjs';
import { GATES } from '../src/gate-result.mjs';
import { findMissingContext } from '../src/project-facts.mjs';
import { removeFile } from '../src/remove-file.mjs';
import { findProject, readArguments, readInput, runScript } from '../src/script.mjs';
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

  auto start               start an autonomous run. The standard input is the request of the user
  auto end                 end the run, and show its report
    --unfinished           also when more work is possible
  report                   show the report of the last autonomous run
  decision                 record a decision of the agent. The standard input has "Decision:", "Reason:" and "If incorrect:"
  block [<task number>]    record why a task, or the complete work, cannot continue. The standard input is the reason
  remove <file>            delete one file that is in a commit
  unblock                  the user solved the problem, so continue the work

  --epic <file>            the epic for "next", "feature" and "merged", when more than one is open
  --offline                use the last known state of "origin"
  --help                   show this text`;

const HOOK_TEXT = 'This project has open work of "aif-flow". If you worked on it before the context became shorter, continue with the next step.';

const formatList = (title, names, advice) => (names.length > 0 ? [title, ...names.map(name => `- ${name}`), advice] : []);

// An autonomous run must not continue a different epic of the user.
function findEpicFile({ auto, epics }, wanted) {
  if (wanted || !auto.isOpen) {
    return epics.findFile(wanted);
  }

  return epics.listFiles().includes(auto.epicFile) ? auto.epicFile : null;
}

// The work of the selected branch is first. An epic is next, because it says which branch comes now.
function findOpenWork(context, wantedEpic) {
  const { project, config, auto, run, epics } = context;
  const work = run.isOpen && !wantedEpic ? run.describe() : null;

  // A blocked feature does not stop the other features of its epic.
  if (work && !(work.step.name === 'blocked' && work.epic)) {
    return formatWork(project, config, work);
  }

  const file = findEpicFile(context, wantedEpic);

  return file ? formatEpic(config, epics.describe(file), { isAuto: auto.isOpen }) : null;
}

const AUTO_START_TEXT = `${AUTO_TEXT}\nThe run has no branch. Continue with part 2 of the skill "aif-flow".`;
const AUTO_END_TEXT = 'The work of the autonomous run is complete. Next step: run "flow.mjs auto end".';

// The text when neither the selected branch nor an epic has open work.
function findAutoText({ auto }) {
  if (!auto.isOpen) {
    return null;
  }

  const { works, problem } = auto.describe();
  const openWork = works.find(work => !work.commit);

  if (openWork) {
    return `The autonomous run works on the branch "${openWork.branch}". Select it with "git switch ${openWork.branch}", and run this command again.`;
  }

  return works.length > 0 || problem ? AUTO_END_TEXT : AUTO_START_TEXT;
}

// True when the agent can do more work without the user.
function hasNextStep({ auto, run, epics }) {
  const { epicFile: file } = auto;

  if (file && epics.listFiles().includes(file)) {
    return epics.describe(file).step.name !== 'stop';
  }

  return run.isOpen ? run.describe().step.name !== 'blocked' : findAutoText({ auto }) !== AUTO_END_TEXT;
}

function showReport({ auto, epics }) {
  const report = auto.describe();

  if (!report) {
    throw new UserError('This computer has no autonomous run.');
  }

  const { epicFile: file } = auto;

  return formatAutoReport(report, file && epics.listFiles().includes(file) ? epics.describe(file) : null);
}

function showNext(context, { hook, epic }) {
  const { project, run } = context;
  const text = findOpenWork(context, epic) ?? findAutoText(context);

  if (text) {
    const notes = run.findNotes();
    const lines = [hook ? HOOK_TEXT : null, text, notes ? `Read the notes about this branch first: ${notes}` : null];

    return lines.filter(Boolean).join('\n\n');
  }

  const missing = findMissingContext(project);

  return hook ? null : [
    'The selected branch has no open work.',
    ...(missing ? [missing] : []),
    ...formatList('Open work on other branches:', run.listOtherBranches(), 'Select one with "git switch <branch>", and run this command again.'),
    ...formatList('Open epics:', context.epics.listFiles(), 'Select one with "flow.mjs next --epic <file>".'),
  ].join('\n');
}

function getEpicFile(context, wanted) {
  const { epics } = context;
  const file = findEpicFile(context, wanted);

  if (!file) {
    throw new UserError(epics.listFiles().length > 0 ? 'More than one epic is open, or the autonomous run does not include it. Add "--epic <file>".' : 'No epic is open. Record its plan with "flow.mjs epic <file>".');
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
      context.run.start(readInput(USAGE));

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
      context.run.setGateResult(gate, readInput(USAGE));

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

        return ['The epic is closed. Its plan, the branches and the commits stay.', findAutoText(context)].filter(Boolean).join('\n\n');
      }

      context.run.close({ unfinished });
      // The work is already closed, so a problem with the network must not look like a failure.
      const text = 'The work is closed. The branch and its commits stay.';

      return context.epics.listFiles().length > 0 || context.auto.isOpen ? `${text}\n\n${showNext(createContext({ ...context, offline: true }), {})}` : text;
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
  auto: {
    argument: value => ['start', 'end'].includes(value),
    options: ['unfinished', 'offline'],
    run(context, action, { unfinished }) {
      if (action === 'start') {
        if (context.run.isOpen) {
          throw new UserError('The selected branch has open work. Complete it first, or select a shared branch.');
        }

        context.auto.start(readInput(USAGE));

        return `The request is recorded, and the autonomous run is open.\n${AUTO_START_TEXT}`;
      }

      context.auto.end({ hasNextStep: hasNextStep(context), unfinished });

      return showReport(context);
    },
  },
  report: { options: ['offline'], run: context => showReport(context) },
  decision: {
    run(context) {
      context.auto.addDecision(readInput(USAGE));

      return 'The decision is in the report.';
    },
  },
  block: {
    argument: value => value === undefined || isNumber(value),
    run(context, task) {
      const reason = readInput(USAGE);

      if (context.run.isOpen || task) {
        context.run.block(reason, task ? Number(task) : null);
      } else {
        context.auto.setProblem(reason);
      }

      return showNext(createContext(context), {});
    },
  },
  remove: { argument: value => value !== undefined, run: ({ project }, file) => removeFile(project, file) },
  unblock: {
    run(context) {
      context.run.unblock();

      return showNext(createContext(context), {});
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
  return { project, config, offline, auto: new AutoMode(project, config), run: new FlowRun(project, config), epics: new EpicWork(project, config, { offline }) };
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

  if (process.env[AUTO_VARIABLE] && (values.unfinished || positionals[0] === 'unblock')) {
    throw new UserError('Only the user decides this, after the autonomous run. Use "flow.mjs block" to record a problem, and "flow.mjs auto end" to end the run.');
  }

  const project = findProject();
  const { config } = readConfig(project);
  const context = createContext({ project, config, offline: values.offline || values.hook });

  // The user must still be able to end the run and to read its report.
  if (!['auto', 'report'].includes(positionals[0])) {
    context.auto.assertSameSettings();
  }

  const text = command.run(context, positionals[1], { ...values, ...(values.epic && { epic: toProjectPath(project, values.epic) }) });

  return text === null ? undefined : console.log(text);
}

runScript(run);
