// Installs the Git tools of the project on this computer, or shows what is not installed.
import { readConfig } from '../src/config.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { findToolProblems, installTools } from '../src/tools.mjs';
import { UserError } from '../src/user-error.mjs';

const usage = `Usage: node tools.mjs <command>

  install   install the packages and the Git hook that flow.yaml selects, and delete the old ones
  status    show the parts that are not installed
  --help    show this text`;

function run() {
  const { values, positionals } = readArguments({}, usage);

  if (values.help) {
    return console.log(usage);
  }

  const [command] = positionals;

  if (positionals.length !== 1 || !['install', 'status'].includes(command)) {
    throw new UserError(`The arguments are incorrect.\n\n${usage}`);
  }

  const project = findProject();
  const settings = readConfig(project).config.git;

  if (command === 'install') {
    for (const change of installTools(project, settings)) {
      console.log(change);
    }
  }

  const problems = findToolProblems(project, settings);

  if (problems.length > 0) {
    throw new UserError(problems.join('\n'));
  }

  return console.log(`The Git tools are ready. "git.tools" is "${settings.tools}".`);
}

runScript(run);
