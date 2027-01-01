// Finds the rules, the skills and the checks for a list of files.
// A rule is a Markdown file. "when" and "paths" at its start say when an agent must read it.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { listProjectFiles } from './changed-files.mjs';
import { findLessonProblems } from './lessons.mjs';
import { createMatcher } from './patterns.mjs';
import { group, PATTERNS_RULE, text } from './schema.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';
import { UserError } from './user-error.mjs';
import { parseYaml } from './yaml-reader.mjs';

export const AREAS_FOLDER = '.ai-factory/areas';

const HEADER_RULE = group({ when: text({ fallback: null }), paths: PATTERNS_RULE });

const isFile = file => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

function listMarkdown(project, folder) {
  if (!existsSync(path.join(project, folder))) {
    return [];
  }

  return readdirSync(path.join(project, folder), { recursive: true })
    .filter(file => file.endsWith('.md') && isFile(path.join(project, folder, file)))
    .map(file => path.posix.join(folder, file.split(path.sep).join('/')))
    .sort();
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

// The shared rules come first, because a later rule is stronger.
export function listTopics(project, config) {
  const { rules, rules_file: rulesFile } = readUpstreamPaths(project);
  const shared = [...(isFile(path.join(project, rulesFile)) ? [rulesFile] : []), ...listMarkdown(project, rules)];

  return [
    ...[...new Set(shared)].map(file => readTopic(project, file, null)),
    ...Object.keys(config.areas).flatMap(area => (
      listMarkdown(project, `${AREAS_FOLDER}/${area}/rules`).map(file => readTopic(project, file, area))
    )),
  ];
}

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
    skills: [...new Set(areas.flatMap(area => area.skills))],
    checks: [
      ...config.checks.map(check => ({ ...check, area: null })),
      ...areas.flatMap(area => area.checks.map(check => ({ ...check, area: area.name }))),
    ],
  };
}

function findBrokenLinks(project, { file, content }) {
  const prose = content.replace(/^(```|~~~)[\s\S]*?^\1/gm, block => block.replace(/[^\n]/g, '')).replace(/`[^`\n]*`/g, '');
  const links = [...prose.matchAll(/\]\(\s*(?:<([^>\n]+)>|([^)\s]+))/g)].map(match => match[1] ?? match[2]);

  return links.filter(link => {
    const target = link.replace(/[#?].*$/, '');

    if (target === '' || /^[a-z][a-z\d+.-]*:|^\/\//i.test(target)) {
      return false;
    }

    let name = target;

    try {
      name = decodeURIComponent(target);
    } catch { /* The name contains a "%" that is not a code. */ }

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

  return new Set(agents.flatMap(({ skillsDir }) => {
    const folder = path.join(project, skillsDir);

    return existsSync(folder) ? readdirSync(folder).filter(name => existsSync(path.join(folder, name, 'SKILL.md'))) : [];
  }));
}

// Returns one text for each problem that makes a rule too large, incorrect or not visible.
export function findRuleProblems(project, config) {
  const files = listProjectFiles(project);
  const problems = [];
  const unused = (list, candidates) => list.filter(pattern => !candidates.some(createMatcher([pattern])));

  for (const topic of listTopics(project, config)) {
    const { file, content, area, paths } = topic;

    problems.push(...topic.problems);
    const lines = content.trimEnd().split('\n').length;

    if (content.trim() === '') {
      problems.push(`${file}: The file is empty.`);
    }

    if (lines > config.rules.max_lines) {
      problems.push(`${file}: The file has ${lines} lines, and the maximum is ${config.rules.max_lines}. Divide it into topics.`);
    }

    for (const link of findBrokenLinks(project, topic)) {
      problems.push(`${file}: The link "${link}" leads to no file.`);
    }

    const candidates = area === null ? files : files.filter(createMatcher(config.areas[area].paths));

    for (const pattern of unused(paths, candidates)) {
      problems.push(`${file}: The pattern "${pattern}" selects no file${area === null ? '' : ` of the area "${area}"`}.`);
    }
  }

  const installed = listInstalledSkills(project);

  for (const [name, area] of Object.entries(config.areas)) {
    for (const pattern of unused(area.paths, files)) {
      problems.push(`Area "${name}": The pattern "${pattern}" selects no file.`);
    }

    for (const skill of area.skills) {
      if (installed && !installed.has(skill)) {
        problems.push(`Area "${name}": The skill "${skill}" is not installed.`);
      }
    }
  }

  const folder = path.join(project, AREAS_FOLDER);
  const folders = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter(entry => entry.isDirectory()) : [];

  for (const { name } of folders) {
    if (!Object.hasOwn(config.areas, name)) {
      problems.push(`${AREAS_FOLDER}/${name}: The area "${name}" is not in flow.yaml, so no agent reads its rules.`);
    }
  }

  return [...problems, ...findLessonProblems(project)];
}
