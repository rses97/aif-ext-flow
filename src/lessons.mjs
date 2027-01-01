// A lesson is the record that "aif-fix" writes after a corrected error. guides/lesson-to-rule.md describes the lines
// that an agent adds: "**Rule:**" with the result, and "**General:** yes" for a lesson that fits other projects.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { readUpstreamPaths } from './upstream-paths.mjs';

const readLine = (content, name) => new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*(.*?)[ \\t]*$`, 'mi').exec(content)?.[1] || null;

export function listLessons(project) {
  const folder = readUpstreamPaths(project).patches;

  if (!existsSync(path.join(project, folder))) {
    return [];
  }

  return readdirSync(path.join(project, folder)).filter(name => name.endsWith('.md')).sort().map(name => {
    const file = path.posix.join(folder, name);
    const content = readFileSync(path.join(project, file), 'utf8').replaceAll('\r\n', '\n');

    return {
      file,
      title: /^#\s+(.+)$/m.exec(content)?.[1].trim() ?? name,
      rule: readLine(content, 'Rule'),
      general: /^yes\b/i.test(readLine(content, 'General') ?? ''),
    };
  });
}

// "**Rule:** none, because ..." means that the lesson needs no rule.
export function findLessonProblems(project) {
  return listLessons(project)
    .filter(({ rule }) => rule && !/^none\b/i.test(rule))
    .map(({ file, rule }) => ({ file, target: rule.replace(/^`(.*)`$/, '$1') }))
    .filter(({ target }) => !existsSync(path.join(project, target)))
    .map(({ file, target }) => `${file}: The rule "${target}" does not exist.`);
}
