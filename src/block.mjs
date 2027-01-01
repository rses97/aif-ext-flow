// A block is the part of a project file that the extension owns. All text outside the marks belongs to the project.
import { UserError } from './user-error.mjs';

const HTML_MARKS = { start: '<!-- aif-workflow:start -->', end: '<!-- aif-workflow:end -->' };
const HASH_MARKS = { start: '# aif-workflow:start', end: '# aif-workflow:end' };

const MARKS_OF_FILE = { 'AGENTS.md': HTML_MARKS, '.gitignore': HASH_MARKS, 'lefthook.yml': HASH_MARKS };

/** The files that can contain a block. */
export const BLOCK_FILES = Object.keys(MARKS_OF_FILE);

// Returns null for "range" when the text has no block.
function splitBlock(text, file) {
  const { start, end } = MARKS_OF_FILE[file];
  const lines = text.split(/\r?\n/);
  const findPlaces = mark => lines.flatMap((line, index) => (line.trim() === mark ? [index] : []));
  const [starts, ends] = [findPlaces(start), findPlaces(end)];

  if (starts.length === 0 && ends.length === 0) {
    return { lines, range: null };
  }

  if (starts.length !== 1 || ends.length !== 1 || starts[0] > ends[0]) {
    throw new UserError(`${file} must contain "${start}" one time, and then "${end}" one time. Correct the file, and run the command again.`);
  }

  return { lines, range: { first: starts[0], last: ends[0] } };
}

/**
 * @param {string | null} text - The text of the file, or null when the file does not exist.
 * @param {string} file - One of the files in "BLOCK_FILES".
 * @returns {string | null} The text between the marks, or null when there is no block.
 * @throws {UserError} When the marks are not in the correct sequence.
 */
export function readBlock(text, file) {
  if (text === null) {
    return null;
  }

  const { lines, range } = splitBlock(text, file);

  return range && lines.slice(range.first + 1, range.last).map(line => `${line}\n`).join('');
}

function deleteBlock(lines, { first, last }) {
  // The empty line above the block came with it.
  const end = lines[first - 1] === '' ? first - 1 : first;

  return [...lines.slice(0, end), ...lines.slice(last + 1)].join('\n');
}

function addBlock(text, block) {
  const own = `${block.join('\n')}\n`;

  if (!text?.trim()) {
    return own;
  }

  return `${text}${text.endsWith('\n') ? '' : '\n'}\n${own}`;
}

/**
 * @param {string | null} text - The text of the file, or null when the file does not exist.
 * @param {string} file - One of the files in "BLOCK_FILES".
 * @param {string | null} content - The new text between the marks. Null deletes the block.
 * @returns {string | null} The new text of the file, or null when the file has no other text, so the caller can delete it.
 * @throws {UserError} When the marks are not in the correct sequence.
 */
export function replaceBlock(text, file, content) {
  const { lines, range } = splitBlock(text ?? '', file);

  if (content === null) {
    const rest = range ? deleteBlock(lines, range) : text;

    return range && rest.trim() === '' ? null : rest;
  }

  const { start, end } = MARKS_OF_FILE[file];
  const block = [start, ...content.trimEnd().split('\n'), end];

  return range ? lines.toSpliced(range.first, range.last - range.first + 1, ...block).join('\n') : addBlock(text, block);
}
