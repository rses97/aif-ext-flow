// Shows an agent the rules, the skills and the checks for its change. It needs only Node and Git.
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { findChangedFiles, listProjectFiles } from '../src/changed-files.mjs';
import { configFile, readConfig } from '../src/config.mjs';
import { listLessons } from '../src/lessons.mjs';
import { findRuleProblems, listTopics, selectForFiles } from '../src/rules.mjs';
import { UserError } from '../src/user-error.mjs';

const usage = `Usage: node rules.mjs [options] [path ...]

Without a path, the script uses the files that the current branch changes.

  --base <branch>  compare with this branch, and not with the one in flow.yaml
  --map            show all rules
  --check          examine the size, the header and the links of all rules
  --lessons        show the lessons without a decision, and the general ones
  --help           show this text`;

function findProject() {
  for (let folder = process.cwd(); ; folder = path.dirname(folder)) {
    if (existsSync(path.join(folder, configFile))) return folder;
    if (folder === path.dirname(folder)) {
      throw new UserError(`${configFile} does not exist in this folder or above it. Run "ai-factory flow init".`);
    }
  }
}

// A path can be a file that does not exist yet. A folder means all files in it.
function readPaths(project, values) {
  return [...new Set(values.flatMap(value => {
    const full = path.resolve(value);
    const file = path.relative(project, full).split(path.sep).join('/');
    if (file === '..' || file.startsWith('../') || path.isAbsolute(file)) throw new UserError(`"${value}" is outside the project.`);
    const isFolder = statSync(full, { throwIfNoEntry: false })?.isDirectory();
    return [...(file === '' ? [] : [file]), ...(isFolder ? listProjectFiles(project, file || '.') : [])];
  }))];
}

function describeTopic({ file, when, paths }, withPaths = false) {
  return `- ${file}${when ? ` - ${when.replace(/\s+/g, ' ').trim()}` : ''}${withPaths && paths.length > 0 ? ` (${paths.join(', ')})` : ''}`;
}

function showSelection(project, config, values, wantedBase) {
  const { files, base } = values.length > 0
    ? { files: readPaths(project, values), base: null }
    : findChangedFiles(project, config.git, wantedBase);
  const { areas, topics, skills, checks } = selectForFiles(project, config, files);
  const lines = [];
  if (values.length === 0) {
    lines.push(base ? `Changed files after ${base}: ${files.length}` : `Changed files without a commit: ${files.length}. No base branch exists.`);
    if (files.length === 0) lines.push('Give the paths that you will change, to get the rules of their area.');
  }
  if (Object.keys(config.areas).length > 0) lines.push(`Areas: ${areas.join(', ') || 'none, only the shared rules apply'}`);
  lines.push('');
  if (topics.length > 0) {
    lines.push('Rules. Read each one, unless its condition does not fit your change. A later rule is stronger:', ...topics.map(topic => describeTopic(topic)));
  } else {
    lines.push('Rules: none');
  }
  if (skills.length > 0) lines.push('', 'Skills for this change:', ...skills.map(skill => `- ${skill}`));
  lines.push('', ...(checks.length > 0
    ? ['Checks. Run them after the last change:', ...checks.map(({ area, name, run, proves }) => `- ${area ? `${area}, ` : ''}${name} (${proves}): ${run}`)]
    : [`Checks: none in ${configFile}`]));
  const problems = topics.flatMap(topic => topic.problems);
  if (problems.length > 0) lines.push('', 'Tell the user about these problems:', ...problems.map(problem => `- ${problem}`));
  console.log(lines.join('\n'));
}

function showMap(project, config) {
  const topics = listTopics(project, config);
  const show = area => topics.filter(topic => topic.area === area).map(topic => describeTopic(topic, true));
  const lines = ['Shared rules:', ...show(null)];
  for (const [name, { paths }] of Object.entries(config.areas)) lines.push('', `Area ${name} (${paths.join(', ')}):`, ...show(name));
  console.log(lines.join('\n'));
}

function showLessons(project) {
  const lessons = listLessons(project);
  const show = list => (list.length > 0 ? list.map(({ file, title }) => `- ${file} - ${title}`) : ['- none']);
  console.log([
    'Lessons without a decision:', ...show(lessons.filter(lesson => !lesson.rule)),
    '', 'General lessons:', ...show(lessons.filter(lesson => lesson.general)),
  ].join('\n'));
}

function check(project, config) {
  const problems = findRuleProblems(project, config);
  if (problems.length > 0) throw new UserError(problems.join('\n'));
  console.log(`The rules are correct. Number of files: ${listTopics(project, config).length}.`);
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        base: { type: 'string' }, map: { type: 'boolean' }, check: { type: 'boolean' }, lessons: { type: 'boolean' }, help: { type: 'boolean' },
      },
    });
  } catch (error) {
    throw new UserError(`${error.message}\n\n${usage}`);
  }
}

function run() {
  const { values, positionals } = readArguments();
  if (values.help) return console.log(usage);
  const modes = ['map', 'check', 'lessons'].filter(name => values[name]);
  if (modes.length + (values.base !== undefined || positionals.length > 0 ? 1 : 0) > 1 || (values.base !== undefined && positionals.length > 0)) {
    throw new UserError(`These arguments do not work together.\n\n${usage}`);
  }
  const project = findProject();
  const { config } = readConfig(project);
  if (values.map) return showMap(project, config);
  if (values.check) return check(project, config);
  if (values.lessons) return showLessons(project);
  return showSelection(project, config, positionals, values.base);
}

try {
  run();
} catch (error) {
  if (!(error instanceof UserError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
