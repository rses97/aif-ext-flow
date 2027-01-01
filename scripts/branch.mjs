// Starts, refreshes, joins and examines branches. It needs only Node and Git.
import { AutoMode } from '../src/auto-mode.mjs';
import { checkBranchName, commitWork, pushBranch, refreshEpic, selectBranch, squashFeature, startBranch } from '../src/branches.mjs';
import { readConfig } from '../src/config.mjs';
import { createDraftRequest } from '../src/draft-request.mjs';
import { Repository } from '../src/repository.mjs';
import { findProject, readArguments, readInput, runScript } from '../src/script.mjs';
import { findToolProblems } from '../src/tools.mjs';
import { getResearchFolder } from '../src/upstream-paths.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node branch.mjs <command> [options]

  start <type>/<text>      create a branch from the newest base, and select it
    --epic <branch>        start a feature from this epic branch
    --base <branch>        the base, only in the flow "own"
  refresh <epic branch>    merge the newest base into the epic
  squash <branch>          put a feature into its epic as one commit
    --into <branch>        the epic branch
    --message <text>       the message of the commit
  select <branch>          select a work branch. It refuses a shared branch
  unstage <file>           remove a file from the next commit. The file itself does not change
  commit                   make a commit of the staged files in a work branch. The standard input is the message
  request                  push the selected work branch, and create a draft request, if flow.yaml permits it
                           The standard input is the title in the first line, and then the description
    --into <branch>        the target, which is the base of the branch
  push                     push the selected work branch, if flow.yaml permits it
  check [<branch>]         examine the name of the branch, or of the current one

  --offline                use the last known state of "origin"
  --help                   show this text

The command "start" in flow "staged" uses the integration branch as base, and in flow "simple" the main branch.`;

const COMMANDS = {
  start: {
    options: ['epic', 'base', 'offline'],
    run(context, name, options) {
      // The user examines a subject before the work branch exists, so the new branch takes the result.
      const result = startBranch(context, name, { ...options, openFiles: [getResearchFolder(context.project)] });
      const notes = findToolProblems(context.project, context.settings).map(problem => `Tell the user: ${problem}`);

      return [result, ...notes].join('\n');
    },
  },
  refresh: { options: ['offline'], run: refreshEpic },
  squash: { options: ['into', 'message', 'offline'], necessary: ['into', 'message'], run: squashFeature },
  select: { options: [], run: selectBranch },
  unstage: {
    options: [],
    run({ repository }, file) {
      repository.unstage(file);

      return `The next commit does not contain "${file}".`;
    },
  },
  commit: { options: [], hasNoName: true, run: context => commitWork(context, readInput(USAGE)) },
  request: {
    options: ['into'],
    necessary: ['into'],
    hasNoName: true,
    run: (context, _name, { into }) => createDraftRequest(context, { into, text: readInput(USAGE) }),
  },
  push: { options: [], hasNoName: true, run: pushBranch },
  check: { options: [], nameIsOptional: true, run: checkBranchName },
};

function run() {
  const { values, positionals: [commandName, name, ...rest] } = readArguments({
    epic: { type: 'string' }, base: { type: 'string' }, into: { type: 'string' }, message: { type: 'string' }, offline: { type: 'boolean' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const command = Object.hasOwn(COMMANDS, commandName ?? '') ? COMMANDS[commandName] : null;
  const isCorrect = command && rest.length === 0 && (command.hasNoName ? !name : name || command.nameIsOptional)
    && Object.keys(values).every(option => command.options.includes(option))
    && (command.necessary ?? []).every(option => values[option]);

  if (!isCorrect) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  const project = findProject();
  const { config } = readConfig(project);

  // For example, an agent must not permit its own push.
  new AutoMode(project, config).assertSameSettings();
  const context = { project, settings: config.git, repository: new Repository(project, { offline: values.offline }) };

  return console.log(command.run(context, name, values));
}

runScript(run);
