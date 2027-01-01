// Finds the rules, the skills and the checks for a list of files.
// A rule or a topic of the architecture is a Markdown file. "when" and "paths" at its start say when an agent must read it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { listProjectFiles } from './changed-files.mjs';
import { findLessonProblems } from './lessons.mjs';
import { createMatcher } from './patterns.mjs';
import { group, PATTERNS_RULE, text } from './schema.mjs';
import { SCRIPTS_FOLDER } from './script.mjs';
import { listSkills, SHARED_SKILLS_FOLDER } from './shared-skills.mjs';
import { getArchitectureFolder, readUpstreamPaths } from './upstream-paths.mjs';
import { UserError } from './user-error.mjs';
import { parseYaml } from './yaml-reader.mjs';

/** The folder with one folder for each area. */
export const AREAS_FOLDER = '.ai-factory/areas';

const AGENTS_FILE = 'AGENTS.md';
const CONTEXT_FOLDER = '.ai-factory/skill-context';
const SIZE_GUIDE = `${path.posix.dirname(SCRIPTS_FOLDER)}/guides/size-limits.md`;

const HEADER_RULE = group({ when: text({ fallback: null }), paths: PATTERNS_RULE });

const isFile = file => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

function listMarkdown(project, folder) {
  if (!existsSync(path.join(project, folder))) {
    return [];
  }

  return readdirSync(path.join(project, folder), { recursive: true })
    .filter(file => file.endsWith('.md') && isFile(path.join(project, folder, file)))
    .map(file => path.posix.join(folder, file.split(path.sep).join('/')))
    .toSorted();
}

function readTopic(project, file, area) {
  const content = readFileSync(path.join(project, file), 'utf8').replace(/^\uFEFF/, '');
  const yaml = /^---[ \t]*\r?\n([\s\S]*?)^---[ \t]*$/m.exec(content);
  const topic = { file, area, content, when: null, paths: [], problems: [] };

  if (yaml?.index !== 0) {
    return topic;
  }

  try {
    // The empty line replaces the first "---", so an error has the correct line number.
    return { ...topic, ...parseYaml(`\n${yaml[1]}`, { file, rules: HEADER_RULE }).value };
  } catch (error) {
    if (!(error instanceof UserError)) {
      throw error;
    }

    // An agent must not miss a rule because its header is incorrect, so the rule applies to each change.
    return { ...topic, problems: error.message.split('\n') };
  }
}

const listExisting = (project, files) => files.filter(file => isFile(path.join(project, file)));

/**
 * Lists the files about the architecture and all rule files. A later file is stronger, so the architecture comes first, and
 * the shared rules come before the rules of an area.
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @returns {object[]} The file, its content, its area or null, "when", "paths", and the problems of its header.
 */
export function listTopics(project, config) {
  const { architecture, rules, rules_file: rulesFile } = readUpstreamPaths(project);
  const architectureTopics = listMarkdown(project, getArchitectureFolder(architecture));
  const shared = [...listExisting(project, [architecture]), ...architectureTopics, ...listExisting(project, [rulesFile]), ...listMarkdown(project, rules)];

  return [
    ...[...new Set(shared)].map(file => ({
      ...readTopic(project, file, null),
      isArchitecture: file === architecture || architectureTopics.includes(file),
    })),
    ...Object.keys(config.areas).flatMap(area => (
      listMarkdown(project, `${AREAS_FOLDER}/${area}/rules`).map(file => readTopic(project, file, area))
    )),
  ];
}

// A skill of an area has no condition, so it replaces the same skill with a condition.
function selectSkills(config, areas, files) {
  const shared = config.skills.filter(({ paths }) => paths.length === 0 || files.some(createMatcher(paths)));
  const ofAreas = areas.flatMap(area => area.skills).map(name => ({ name, when: null }));

  return [...new Map([...shared, ...ofAreas].map(({ name, when }) => [name, { name, when }])).values()];
}

/**
 * Finds what applies to a change of the given files.
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @param {string[]} files - Paths, relative to the root folder.
 * @returns {{ areas: string[], topics: object[], skills: { name: string, when: string | null }[], checks: object[] }}
 */
export function selectForFiles(project, config, files) {
  const areas = Object.entries(config.areas)
    .map(([name, area]) => ({ name, ...area, files: files.filter(createMatcher(area.paths)) }))
    .filter(area => area.files.length > 0);
  const topics = listTopics(project, config).filter(topic => {
    const candidates = topic.area === null ? files : areas.find(area => area.name === topic.area)?.files;

    if (!candidates) {
      return false;
    }

    return topic.paths.length === 0 || candidates.some(createMatcher(topic.paths));
  });

  return {
    areas: areas.map(area => area.name),
    topics,
    skills: selectSkills(config, areas, files),
    checks: [
      ...config.checks.map(check => ({ ...check, area: null })),
      ...areas.flatMap(area => area.checks.map(check => ({ ...check, area: area.name }))),
    ],
  };
}

function decodeName(target) {
  try {
    return decodeURIComponent(target);
  } catch {
    // The name contains a "%" that is not a code.
    return target;
  }
}

function findBrokenLinks(project, { file, content }) {
  const prose = content.replace(/^(```|~~~)[\s\S]*?^\1/gm, block => block.replace(/[^\n]/g, '')).replace(/`[^`\n]*`/g, '');
  const links = [...prose.matchAll(/\]\(\s*(?:<([^>\n]+)>|([^)\s]+))/g)].map(match => match[1] ?? match[2]);

  return links.filter(link => {
    const target = link.replace(/[#?].*$/, '');

    if (target === '' || /^[a-z][a-z\d+.-]*:|^\/\//i.test(target)) {
      return false;
    }

    const name = decodeName(target);

    // As on a Git server, "/" is the root folder of the project.
    return !existsSync(name.startsWith('/') ? path.join(project, name) : path.join(project, path.dirname(file), name));
  });
}

function listInstalledSkills(project) {
  const file = path.join(project, '.ai-factory.json');

  if (!existsSync(file)) {
    return null;
  }

  const { agents = [] } = JSON.parse(readFileSync(file, 'utf8'));

  return new Set([SHARED_SKILLS_FOLDER, ...agents.map(({ skillsDir }) => skillsDir)].flatMap(folder => listSkills(path.join(project, folder))));
}

// An agent does not pay for the spaces that align a table.
const countCharacters = content => content.replace(/-{4,}/g, '---').replace(/(?<=\S) {2,}/g, ' ').length;

function findSizeProblems({ file, content }, limit) {
  const size = countCharacters(content);

  return size > limit ? [`${file}: The file has ${size} characters, and the maximum is ${limit}. Follow ${SIZE_GUIDE}.`] : [];
}

// "skill-context/<skill>/references/a.md" is visible only when the SKILL.md of this folder names it.
function findUnnamedFiles(files) {
  return files.flatMap(({ file }) => {
    const [folder] = file.slice(CONTEXT_FOLDER.length + 1).split('/');
    const main = files.find(other => other.file === `${CONTEXT_FOLDER}/${folder}/SKILL.md`);
    const name = file.slice(CONTEXT_FOLDER.length + folder.length + 2);

    return !main || main.file === file || main.content.includes(name) ? [] : [`${file}: ${main.file} does not name "${name}", so no agent reads the file.`];
  });
}

// The files that an agent reads without the list of this script.
function findContextProblems(project, { rules }) {
  const read = files => files.map(file => ({ file, content: readFileSync(path.join(project, file), 'utf8') }));
  const context = read(listMarkdown(project, CONTEXT_FOLDER));
  const findAll = (files, limit) => files.flatMap(item => findSizeProblems(item, limit));

  return [
    ...findAll(read(listExisting(project, [AGENTS_FILE])), rules.max_agents_file_characters),
    ...findAll([...read(listExisting(project, [readUpstreamPaths(project).description])), ...context], rules.max_characters),
    ...findUnnamedFiles(context),
  ];
}

const findUnusedPatterns = (list, files) => list.filter(pattern => !files.some(createMatcher([pattern])));

function findTopicProblems(project, topic, { files, config }) {
  const { file, content, area, when, paths, isArchitecture = false } = topic;
  const { max_lines: maxLines, max_characters: maxCharacters } = config.rules;
  const lineCount = content.trimEnd().split('\n').length;
  // A long text about the architecture can have many short lines, for example a tree of folders.
  const hasTooManyLines = !isArchitecture && lineCount > maxLines;
  const needsCondition = isArchitecture && file !== readUpstreamPaths(project).architecture && !when && topic.problems.length === 0;
  const candidates = area === null ? files : files.filter(createMatcher(config.areas[area].paths));
  const place = area === null ? '' : ` of the area "${area}"`;

  return [
    ...topic.problems,
    ...(needsCondition ? [`${file}: The header has no "when", so each change must read the file.`] : []),
    ...(content.trim() === '' ? [`${file}: The file is empty.`] : []),
    ...(hasTooManyLines ? [`${file}: The file has ${lineCount} lines, and the maximum is ${maxLines}. Follow ${SIZE_GUIDE}.`] : []),
    ...findSizeProblems(topic, maxCharacters),
    ...findBrokenLinks(project, topic).map(link => `${file}: The link "${link}" leads to no file.`),
    ...findUnusedPatterns(paths, candidates).map(pattern => `${file}: The pattern "${pattern}" selects no file${place}.`),
  ];
}

function findSelectionProblems(project, { files, config }) {
  const installed = listInstalledSkills(project);
  const findProblems = (place, paths, skills) => [
    ...findUnusedPatterns(paths, files).map(pattern => `${place}: The pattern "${pattern}" selects no file.`),
    ...skills.filter(skill => installed && !installed.has(skill)).map(skill => `${place}: The skill "${skill}" is not installed.`),
  ];

  return [
    ...Object.entries(config.areas).flatMap(([name, area]) => findProblems(`Area "${name}"`, area.paths, area.skills)),
    ...config.skills.flatMap(({ name, paths }) => findProblems('The list "skills"', paths, [name])),
  ];
}

function findUnknownAreas(project, { areas }) {
  const folder = path.join(project, AREAS_FOLDER);

  if (!existsSync(folder)) {
    return [];
  }

  return readdirSync(folder, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !Object.hasOwn(areas, entry.name))
    .map(({ name }) => `${AREAS_FOLDER}/${name}: The area "${name}" is not in flow.yaml, so no agent reads its rules.`);
}

/**
 * Finds each problem that makes a rule too large, incorrect or not visible.
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @returns {string[]} One text for each problem.
 */
export function findRuleProblems(project, config) {
  const context = { files: listProjectFiles(project), config };

  return [
    ...listTopics(project, config).flatMap(topic => findTopicProblems(project, topic, context)),
    ...findContextProblems(project, config),
    ...findSelectionProblems(project, context),
    ...findUnknownAreas(project, config),
    ...findLessonProblems(project),
  ];
}
