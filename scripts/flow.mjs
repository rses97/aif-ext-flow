// Keeps the state of "aif-flow" for the selected branch, and tells an agent the next step. It needs only Node and Git.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readConfig } from '../src/config.mjs';
import { formatWork } from '../src/flow-report.mjs';
import { FlowRun } from '../src/flow-run.mjs';
import { GATES } from '../src/gate-result.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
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

const readInput = () => {
  if (process.stdin.isTTY) {
    throw new UserError(`This command reads the standard input.\n\n${USAGE}`);
  }

  return readFileSync(0, 'utf8');
};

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
