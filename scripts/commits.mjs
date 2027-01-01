// Examines commit messages for a Git hook, for CI or for an agent. It uses the tools from "git.tools" in flow.yaml.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cleanMessage, findMessageProblems, findRangeProblems } from '../src/commit-messages.mjs';
import { readConfig } from '../src/config.mjs';
import { readGit } from '../src/git.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { hasGitTools } from '../src/tools.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node commits.mjs <option>

  --file <path>      examine the message in this file, for the Git hook "commit-msg"
  --from <commit>    examine each commit after this commit or branch
  --message <text>   examine this text, for example the title of a merge request
  --help             show this text`;

// Git gives a path relative to the root folder of the repository, and the project can be in a subfolder.
function readMessage(project, file) {
  const root = readGit(project, ['rev-parse', '--show-toplevel'])?.trim() ?? project;
  const found = [path.resolve(file), path.resolve(root, file)].find(place => existsSync(place));

  if (!found) {
    throw new UserError(`The file "${file}" does not exist.`);
  }

  return cleanMessage(project, readFileSync(found, 'utf8'));
}

function run() {
  const { values, positionals } = readArguments({
    file: { type: 'string' }, from: { type: 'string' }, message: { type: 'string' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const modes = ['file', 'from', 'message'].filter(name => values[name] !== undefined);

  if (modes.length !== 1 || positionals.length > 0) {
    throw new UserError(`The arguments are incorrect.\n\n${USAGE}`);
  }

  const project = findProject();
  const settings = readConfig(project).config.git;

  if (!hasGitTools(settings)) {
    return console.log(`"git.tools" in flow.yaml is "${settings.tools}", so nothing examined the messages.`);
  }

  if (modes[0] === 'from') {
    const { count, problems } = findRangeProblems(project, settings, values.from);

    if (problems) {
      throw new UserError(`Incorrect commit messages:\n\n${problems}`);
    }

    return console.log(`The messages are correct. Number of commits: ${count}.`);
  }

  const message = modes[0] === 'file' ? readMessage(project, values.file) : values.message;
  const problems = findMessageProblems(project, settings, message);

  if (problems) {
    throw new UserError(`The commit message is incorrect:\n${problems}`);
  }

  return undefined;
}

runScript(run);
