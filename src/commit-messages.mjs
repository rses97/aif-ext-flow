// Examines commit messages, with commitlint or with the rules in this file. docs/git-flow.md describes the rules.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { callGit, findCommit } from './git.mjs';
import { hasGitTools, INSTALL_COMMAND, TOOLS_FOLDER } from './tools.mjs';
import { UserError } from './user-error.mjs';

const MESSAGE_TYPES = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'];
const MAX_HEADER_LENGTH = 100;

// Git and the hosts write these messages themselves. commitlint also accepts them.
const AUTOMATIC_MESSAGES = [
  /^Merge (pull request|branch|tag|remote-tracking branch) /, /^Merge .+ into /, /^Merged .+ in(to)? /, /^Merged PR .+: /,
  /^Automatic merge/, /^Auto-merged .+ into /, /^(Revert|Reapply) /, /^(amend|fixup|squash)!/, /^v?\d+\.\d+\.\d+(-[\w.-]+)?$/,
];

function findRuleViolations(message) {
  const [header, second = ''] = message.split('\n');

  if (message.trim() === '') {
    return ['The message is empty.'];
  }

  if (AUTOMATIC_MESSAGES.some(pattern => pattern.test(header))) {
    return [];
  }

  const problems = [];
  const parts = /^(\w*)(?:\(.*\))?!?: (.*)$/.exec(header);

  if (!parts) {
    problems.push('The first line must have the form "type: text" or "type(scope): text", for example "fix: keep the order of the list".');
  } else if (!MESSAGE_TYPES.includes(parts[1])) {
    problems.push(`"${parts[1]}" is not a known type. The types are: ${MESSAGE_TYPES.join(', ')}.`);
  }

  if (parts?.[2].trim() === '') {
    problems.push('The text after the type is empty.');
  }

  if (header !== header.trim()) {
    problems.push('The first line must not start or end with a space.');
  }

  if (/(^|[^.])\.$/.test(header)) {
    problems.push('The first line must not end with a full stop.');
  }

  if (header.length > MAX_HEADER_LENGTH) {
    problems.push(`The first line has ${header.length} characters, and the maximum is ${MAX_HEADER_LENGTH}.`);
  }

  if (second.trim() !== '') {
    problems.push('The second line must be empty.');
  }

  return problems;
}

function runCommitlint(project, args, input) {
  const cli = path.join(project, TOOLS_FOLDER, 'node_modules/@commitlint/cli/cli.js');

  if (!existsSync(cli)) {
    throw new UserError(`The Git tools are not installed, so nothing examined the message. Run "${INSTALL_COMMAND}".`);
  }

  const config = path.join(project, TOOLS_FOLDER, 'commitlint.config.mjs');
  const result = spawnSync(process.execPath, [cli, '--config', config, '--color', 'false', ...args], { cwd: project, input, encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }

  return result.status === 0 ? null : (result.stdout + result.stderr).trim();
}

function findPackageRangeProblems(project, { start, end }) {
  return runCommitlint(project, ['--from', start, '--to', end]);
}

function findBuiltinProblems(_project, message) {
  const problems = findRuleViolations(message.replace(/\n+$/, ''));

  return problems.length > 0 ? problems.map(problem => `- ${problem}`).join('\n') : null;
}

function findBuiltinRangeProblems(project, { commits }) {
  const problems = commits.flatMap(({ hash, message }) => {
    const found = findBuiltinProblems(project, message);

    return found ? [`${hash.slice(0, 7)} ${message.split('\n')[0]}\n${found}`] : [];
  });

  return problems.join('\n\n') || null;
}

// One entry for each value of "git.tools" that examines messages.
const CHECKERS = {
  packages: { findProblems: (project, message) => runCommitlint(project, [], message), findRangeProblems: findPackageRangeProblems },
  builtin: { findProblems: findBuiltinProblems, findRangeProblems: findBuiltinRangeProblems },
};

/**
 * Examines one message.
 * @param {string} project - The root folder of the project.
 * @param {{ tools: string }} settings - The group "git" of flow.yaml.
 * @param {string} message - The complete message, without comments.
 * @returns {string | null} The problems, or null when the message is correct or the extension does not examine messages.
 * @throws {UserError} When the packages are not installed.
 */
export function findMessageProblems(project, settings, message) {
  return hasGitTools(settings) ? CHECKERS[settings.tools].findProblems(project, message) : null;
}

/**
 * Deletes the comments of Git, and the difference below a cut line, from the file of an open commit.
 * @param {string} project - The root folder of the project.
 * @param {string} text - The content of the file.
 * @returns {string} The message that Git will use.
 */
export function cleanMessage(project, text) {
  const [message] = text.split(/^.{1,10} -{24} >8 -{24}$/m);

  return callGit(project, ['stripspace', '--strip-comments'], { input: message });
}

function listCommits(project, start) {
  return callGit(project, ['log', '--format=%H%n%B%x00', `${start}..HEAD`])
    .split('\0')
    .map(text => text.trimStart())
    .filter(Boolean)
    .map(text => {
      const [hash, ...lines] = text.split('\n');

      return { hash, message: lines.join('\n') };
    });
}

/**
 * Examines the commits that are in HEAD and not in "from".
 * @param {string} project - The root folder of the project.
 * @param {{ tools: string }} settings - The group "git" of flow.yaml, with a tool that examines messages.
 * @param {string} from - A commit or a branch.
 * @returns {{ count: number, problems: string | null }} The number of commits, and their problems.
 * @throws {UserError} When "from" does not exist, or the packages are not installed.
 */
export function findRangeProblems(project, settings, from) {
  const start = findCommit(project, from);

  if (!start) {
    throw new UserError(`The commit "${from}" does not exist. In CI, get the full history of the repository.`);
  }

  const commits = listCommits(project, start);

  if (commits.length === 0) {
    return { count: 0, problems: null };
  }

  const range = { start, end: findCommit(project, 'HEAD'), commits };

  return { count: commits.length, problems: CHECKERS[settings.tools].findRangeProblems(project, range) };
}
