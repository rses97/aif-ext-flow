// Makes a release and a hotfix. Only a person decides about them. It needs only Node and Git, and "gh" or "glab" for the
// release page.
import { AutoMode } from '../src/auto-mode.mjs';
import { readConfig } from '../src/config.mjs';
import { Release } from '../src/release.mjs';
import { ReleaseFinish } from '../src/release-finish.mjs';
import { Repository } from '../src/repository.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node release.mjs <command> [options]

  status                   show the last release, the open branches and the next command
  start                    create the branch of a release, and find the version in the commits
    --version <version>    the version. It is necessary for the first release
  hotfix <text>            create the branch "hotfix/<text>" from the released work
  cut                      write the version and the changelog, and make the release commit
    --version <version>    the version of a hotfix
  finish                   show the steps after the merge: the tag, the shared branches and the release page
    --hotfix               merge the hotfix into the other shared branches
    --keep                 the same for a release, when the integration branch has newer work
    --yes                  a person agreed, so do the steps

  --help                   show this text

"start", "hotfix" and "cut" change only this computer. "finish --yes" changes "origin" and the host.`;

const COMMANDS = {
  status: { options: [], run: context => new Release(context).describe() },
  start: { options: ['version'], run: (context, _text, options) => new Release(context).start(options) },
  hotfix: { options: [], hasText: true, run: (context, text) => new Release(context).startHotfix(text) },
  cut: { options: ['version'], run: (context, _text, options) => new Release(context).cut(options) },
  finish: {
    options: ['yes', 'hotfix', 'keep'],
    run: (context, _text, options) => new ReleaseFinish(context).run({ ...options, print: text => console.log(text) }),
  },
};

function run() {
  const { values, positionals: [name, text, ...rest] } = readArguments({
    version: { type: 'string' }, yes: { type: 'boolean' }, hotfix: { type: 'boolean' }, keep: { type: 'boolean' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const command = Object.hasOwn(COMMANDS, name ?? '') ? COMMANDS[name] : null;
  const isCorrect = command && rest.length === 0 && Boolean(text) === Boolean(command.hasText)
    && Object.keys(values).every(option => command.options.includes(option));

  if (!isCorrect) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  const project = findProject();
  const { config } = readConfig(project);

  if (name !== 'status' && new AutoMode(project, config).isOpen) {
    throw new UserError('An autonomous run is open, and it must not make a release. Complete the run first, or stop it with "flow.mjs auto end --unfinished".');
  }

  return console.log(command.run({ project, config, repository: new Repository(project) }, text, values));
}

runScript(run);
