// A block is the part of a project file that the extension owns. All text outside the marks belongs to the project.
import { UserError } from './user-error.mjs';

const BLOCK_MARKS = {
  html: { start: '<!-- aif-workflow:start -->', end: '<!-- aif-workflow:end -->' },
  hash: { start: '# aif-workflow:start', end: '# aif-workflow:end' },
};

function findBlock(text, style, file) {
  const { start, end } = BLOCK_MARKS[style];
  const lines = text.split(/\r?\n/);
  const places = mark => lines.flatMap((line, index) => (line.trim() === mark ? [index] : []));
  const [starts, ends] = [places(start), places(end)];

  if (starts.length === 0 && ends.length === 0) {
    return { lines, first: -1, last: -1 };
  }

  if (starts.length !== 1 || ends.length !== 1 || starts[0] > ends[0]) {
    throw new UserError(`${file} must contain "${start}" one time, and then "${end}" one time. Correct the file, and run the command again.`);
  }

  return { lines, first: starts[0], last: ends[0] };
}

// Returns the text between the marks, or null when there is no block.
export function readBlock(text, style, file) {
  if (text === null) {
    return null;
  }

  const { lines, first, last } = findBlock(text, style, file);

  return first < 0 ? null : lines.slice(first + 1, last).map(line => `${line}\n`).join('');
}

// "content: null" deletes the block. Returns null when the file has no other text, so the caller can delete it.
export function replaceBlock(text, style, content, file) {
  const { lines, first, last } = findBlock(text ?? '', style, file);
  const { start, end } = BLOCK_MARKS[style];
  const block = content === null ? [] : [start, ...content.trimEnd().split('\n'), end];

  if (first >= 0) {
    const before = lines.slice(0, first);

    // The empty line above the block came with it.
    if (content === null && before.at(-1) === '') {
      before.pop();
    }

    const result = [...before, ...block, ...lines.slice(last + 1)].join('\n');

    return result.trim() === '' ? null : result;
  }

  if (content === null) {
    return text;
  }

  const own = `${block.join('\n')}\n`;

  if (!text?.trim()) {
    return own;
  }

  return `${text}${/\n$/.test(text) ? '' : '\n'}\n${own}`;
}
