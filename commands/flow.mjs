import { printToolProblems } from '../src/agreement.mjs';
import { CONFIG_FILE, readConfig } from '../src/config.mjs';
import { initProject } from '../src/init.mjs';
import { version } from '../src/installed-extension.mjs';
import { updateProject } from '../src/update.mjs';
import { UserError } from '../src/user-error.mjs';

function showState(project) {
  console.log(`aif-workflow ${version}`);
  const found = readConfig(project);

  console.log(found ? `${CONFIG_FILE} is correct.` : 'The project is not set up. Run "ai-factory flow init".');

  if (found) {
    printToolProblems(console.log, project, found.config);
  }
}

// Shows an error that the user can correct without a stack trace.
function createAction(run) {
  return async options => {
    try {
      await run(process.cwd(), options);
    } catch (error) {
      if (!(error instanceof UserError)) {
        throw error;
      }

      console.error(`\n${error.message}`);
      process.exitCode = 1;
    }
  };
}

/**
 * Adds the command "flow". ai-factory calls this function.
 * @param {object} program - The command line program of ai-factory.
 */
export function register(program) {
  const flow = program
    .command('flow')
    .description('Set up and manage the aif-workflow extension')
    .allowExcessArguments(false)
    .action(createAction(showState));

  flow
    .command('init')
    .description('Select what the project uses, and write the settings')
    .option('--defaults', 'Ask nothing, and keep each file that you changed')
    .allowExcessArguments(false)
    .action(createAction(initProject));
  flow
    .command('update')
    .description('Install the newest version of the extension, and update its files in the project')
    .option('--defaults', 'Ask nothing, and keep each file that you changed')
    .option('--no-download', 'Use the installed version of the extension')
    .allowExcessArguments(false)
    .action(createAction(updateProject));
}
