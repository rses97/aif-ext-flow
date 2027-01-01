// A plan is possibly old when a different person or feature changed a file that the plan names.
import { findCommit, readGit } from './git.mjs';

const splitWords = text => new Set(text.split(/[\s`"'()[\]{},;]+/).map(word => word.replace(/^\.\//, '').replace(/[.:]+$/, '')));

/**
 * @param {string} project - The root folder of the project.
 * @param {string} text - The text of the plan. It names files, and folders with "/", "/*" or "/**" at the end.
 * @param {{ from: string, to: string }} range - The base when the plan was written, and the base now.
 * @returns {string[]} The files from the plan that changed. The list is empty when Git does not have the commits.
 */
export function findChangedPlanFiles(project, text, { from, to }) {
  const [start, end] = [from, to].map(commit => findCommit(project, commit));

  if (!start || !end || start === end) {
    return [];
  }

  const changed = (readGit(project, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--relative', start, end, '--']) ?? '').split('\0').filter(Boolean);
  const words = splitWords(text);
  const folders = [...words].filter(word => /[^/]\/\**$/.test(word)).map(word => word.replace(/\*+$/, ''));

  return changed.filter(file => words.has(file) || folders.some(folder => file.startsWith(folder)));
}
