// Examines commit messages, with commitlint or with the rules in this file. docs/git-flow.md describes the rules.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { callGit, findCommit } from './git.mjs';
import { installCommand, toolsFolder } from './tools.mjs';
import { UserError } from './user-error.mjs';

const types = ['build', 'chore', 'ci', 'docs', 'feat', 'fix', 'perf', 'refactor', 'revert', 'style', 'test'];
const maxHeader = 100;

// Git and the hosts write these messages themselves. commitlint also accepts them.
const automatic = [
  /^Merge (pull request|branch|tag|remote-tracking branch) /, /^Merge .+ into /, /^Merged .+ in(to)? /, /^Merged PR .+: /,
  /^Automatic merge/, /^Auto-merged .+ into /, /^(Revert|Reapply) /, /^(amend|fixup|squash)!/, /^v?\d+\.\d+\.\d+(-[\w.-]+)?$/,
];

function listProblems(message) {
  const [header, second = ''] = message.split('\n');

  if (message.trim() === '') {
    return ['The message is empty.'];
  }

  if (automatic.some(pattern => pattern.test(header))) {
    return [];
  }

  const problems = [];
  const parts = /^(\w*)(?:\(.*\))?!?: (.*)$/.exec(header);

  if (!parts) {
    problems.push('The first line must have the form "type: text" or "type(scope): text", for example "fix: keep the order of the list".');
  } else if (!types.includes(parts[1])) {
    problems.push(`"${parts[1]}" is not a known type. The types are: ${types.join(', ')}.`);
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

  if (header.length > maxHeader) {
    problems.push(`The first line has ${header.length} characters, and the maximum is ${maxHeader}.`);
  }

  if (second.trim() !== '') {
    problems.push('The second line must be empty.');
  }

  return problems;
}

function runCommitlint(project, args, input) {
  const cli = path.join(project, toolsFolder, 'node_modules/@commitlint/cli/cli.js');

  if (!existsSync(cli)) {
    throw new UserError(`The Git tools are not installed, so nothing examined the message. Run "${installCommand}".`);
  }

  const config = path.join(project, toolsFolder, 'commitlint.config.mjs');
  const result = spawnSync(process.execPath, [cli, '--config', config, '--color', 'false', ...args], { cwd: project, input, encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }

  return result.status === 0 ? null : (result.stdout + result.stderr).trim();
}

export const examinesMessages = ({ tools }) => ['packages', 'builtin'].includes(tools);

// Returns a text, or null when the message is correct or the extension does not examine messages.
export function findMessageProblems(project, settings, message) {
  if (!examinesMessages(settings)) {
    return null;
  }

  if (settings.tools === 'packages') {
    return runCommitlint(project, [], message);
  }

  const problems = listProblems(message.replace(/\n+$/, ''));

  return problems.length > 0 ? problems.map(problem => `- ${problem}`).join('\n') : null;
}

// The file of an open commit also contains the comments of Git, and possibly the difference below a cut line.
export function cleanMessage(project, text) {
  const [message] = text.split(/^.{1,10} -{24} >8 -{24}$/m);

  return callGit(project, ['stripspace', '--strip-comments'], { input: message });
}

// Examines the commits that are in HEAD and not in "from".
export function findRangeProblems(project, settings, from) {
  const start = findCommit(project, from);

  if (!start) {
    throw new UserError(`The commit "${from}" does not exist. In CI, get the full history of the repository.`);
  }

  const commits = callGit(project, ['log', '--format=%H%n%B%x00', `${start}..HEAD`]).split('\0').map(text => text.trimStart()).filter(Boolean);

  if (commits.length === 0) {
    return { count: 0, problems: null };
  }

  if (settings.tools === 'packages') {
    return { count: commits.length, problems: runCommitlint(project, ['--from', start, '--to', findCommit(project, 'HEAD')]) };
  }

  const problems = commits.flatMap(text => {
    const [commit, ...lines] = text.split('\n');
    const found = findMessageProblems(project, settings, lines.join('\n'));

    return found ? [`${commit.slice(0, 7)} ${lines[0]}\n${found}`] : [];
  });

  return { count: commits.length, problems: problems.join('\n\n') || null };
}
