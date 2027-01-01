// Shows an agent the rules, the skills and the checks for its change. It needs only Node and Git.
import { statSync } from 'node:fs';
import path from 'node:path';
import { findChangedFiles, listProjectFiles } from '../src/changed-files.mjs';
import { CONFIG_FILE, readConfig } from '../src/config.mjs';
import { listLessons } from '../src/lessons.mjs';
import { findRuleProblems, listTopics, selectForFiles } from '../src/rules.mjs';
import { findProject, readArguments, runScript } from '../src/script.mjs';
import { UserError } from '../src/user-error.mjs';

const USAGE = `Usage: node rules.mjs [options] [path ...]

Without a path, the script uses the files that the current branch changes.

  --base <branch>  compare with this branch, and not with the one in flow.yaml
  --map            show all rules and skills
  --check          examine the size, the header and the links of all rules, and the size of the other files for agents
  --lessons        show the lessons without a decision, and the general ones
  --help           show this text`;

// A path can be a file that does not exist yet. A folder means all files in it.
function readPaths(project, values) {
  return [...new Set(values.flatMap(value => {
    const full = path.resolve(value);
    const file = path.relative(project, full).split(path.sep).join('/');

    if (file === '..' || file.startsWith('../') || path.isAbsolute(file)) {
      throw new UserError(`"${value}" is outside the project.`);
    }

    const isFolder = statSync(full, { throwIfNoEntry: false })?.isDirectory();

    return [...(file === '' ? [] : [file]), ...(isFolder ? listProjectFiles(project, file || '.') : [])];
  }))];
}

function formatItem(name, { when, paths = [] }, withPaths = false) {
  return `- ${name}${when ? ` - ${when.replace(/\s+/g, ' ').trim()}` : ''}${withPaths && paths.length > 0 ? ` (${paths.join(', ')})` : ''}`;
}

const formatTopic = (topic, withPaths) => formatItem(topic.file, topic, withPaths);
const formatSkill = (skill, withPaths) => formatItem(skill.name, skill, withPaths);

function showSelection(project, config, { paths, base: wantedBase }) {
  const { files, base } = paths.length > 0
    ? { files: readPaths(project, paths), base: null }
    : findChangedFiles(project, config.git, wantedBase);
  const { areas, topics, skills, checks } = selectForFiles(project, config, files);
  const lines = [];

  if (paths.length === 0) {
    lines.push(base ? `Changed files after ${base}: ${files.length}` : `Changed files without a commit: ${files.length}. No base branch exists.`);

    if (files.length === 0) {
      lines.push('Give the paths that you will change, to get the rules of their area.');
    }
  }

  if (Object.keys(config.areas).length > 0) {
    lines.push(`Areas: ${areas.join(', ') || 'none, only the shared rules apply'}`);
  }

  lines.push('');

  if (topics.length > 0) {
    lines.push('Architecture and rules. Read each file completely, unless its condition does not fit your change. A later rule is stronger:', ...topics.map(topic => formatTopic(topic)));
  } else {
    lines.push('Rules: none');
  }

  if (skills.length > 0) {
    lines.push('', 'Skills. Use each one, unless its condition does not fit your change:', ...skills.map(skill => formatSkill(skill)));
  }

  lines.push('', ...(checks.length > 0
    ? ['Checks. Run them after the last change:', ...checks.map(({ area, name, run, proves }) => `- ${area ? `${area}, ` : ''}${name} (${proves}): ${run}`)]
    : [`Checks: none in ${CONFIG_FILE}`]));
  const problems = topics.flatMap(topic => topic.problems);

  if (problems.length > 0) {
    lines.push('', 'Tell the user about these problems:', ...problems.map(problem => `- ${problem}`));
  }

  console.log(lines.join('\n'));
}

function showMap(project, config) {
  const topics = listTopics(project, config);
  const show = area => topics.filter(topic => topic.area === area).map(topic => formatTopic(topic, true));
  const lines = ['Shared rules:', ...show(null)];

  if (config.skills.length > 0) {
    lines.push('', 'Shared skills:', ...config.skills.map(skill => formatSkill(skill, true)));
  }

  for (const [name, { paths, skills }] of Object.entries(config.areas)) {
    lines.push('', `Area ${name} (${paths.join(', ')}):`, ...show(name), ...(skills.length > 0 ? [`Skills: ${skills.join(', ')}`] : []));
  }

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

  if (problems.length > 0) {
    throw new UserError(problems.join('\n'));
  }

  console.log(`The rules are correct. Number of files: ${listTopics(project, config).length}.`);
}

function run() {
  const { values, positionals } = readArguments({
    base: { type: 'string' }, map: { type: 'boolean' }, check: { type: 'boolean' }, lessons: { type: 'boolean' },
  }, USAGE);

  if (values.help) {
    return console.log(USAGE);
  }

  const modes = ['map', 'check', 'lessons'].filter(name => values[name]);

  if (modes.length + (values.base !== undefined || positionals.length > 0 ? 1 : 0) > 1 || (values.base !== undefined && positionals.length > 0)) {
    throw new UserError(`These arguments do not work together.\n\n${USAGE}`);
  }

  const project = findProject();
  const { config } = readConfig(project);

  if (values.map) {
    return showMap(project, config);
  }

  if (values.check) {
    return check(project, config);
  }

  if (values.lessons) {
    return showLessons(project);
  }

  return showSelection(project, config, { paths: positionals, base: values.base });
}

runScript(run);
