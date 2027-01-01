// Plans the changes in the project, shows them, and writes them only after an agreement.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { UserError } from './user-error.mjs';

// A link in the repository can lead to a different place on the computer, and a write must not go there.
// A link to a place inside the project is correct, for example from CLAUDE.md to AGENTS.md.
function assertInside(project, file) {
  const root = realpathSync(project);
  let place = path.join(root, file);

  while (!lstatSync(place, { throwIfNoEntry: false })) {
    place = path.dirname(place);
  }

  // A broken link has no real path, but a write creates its target.
  const real = existsSync(place) ? realpathSync(place) : null;

  if (real !== root && !real?.startsWith(root + path.sep)) {
    throw new UserError(`${file} is a link to a place outside the project, or a broken link. Replace the link, and run the command again.`);
  }
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path, relative to the root folder.
 * @returns {string | null} The text, or null when the file does not exist.
 * @throws {UserError} When the path leads outside the project.
 */
export function readText(project, file) {
  assertInside(project, file);
  const target = path.join(project, file);

  return existsSync(target) ? readFileSync(target, 'utf8') : null;
}

const toUnixLines = text => text.replaceAll('\r\n', '\n');

/**
 * Compares two texts without their line ends, because Git can change them, and this is not a change by the user.
 * @param {string | null} first
 * @param {string | null} second
 * @returns {boolean}
 */
export function isSameText(first, second) {
  return first === null || second === null ? first === second : toUnixLines(first) === toUnixLines(second);
}

/**
 * @param {string} text
 * @returns {string} A hash that does not depend on the line ends.
 */
export function hashText(text) {
  return createHash('sha256').update(toUnixLines(text)).digest('hex');
}

const keepLineEnds = (before, after) => (
  before?.includes('\r\n') && after !== null ? toUnixLines(after).replaceAll('\n', '\r\n') : after
);

/**
 * Plans the change of one file.
 * @param {string} project - The root folder of the project.
 * @param {object} options
 * @param {string} options.file - The path, relative to the root folder.
 * @param {string | null} options.after - The new text. Null deletes the file.
 * @param {string} [options.note] - The user sees this text, and not the changed lines.
 * @returns {{ file: string, before: string | null, after: string | null, note?: string } | null} Null when the file
 * already has this text.
 * @throws {UserError} When the path leads outside the project.
 */
export function createChange(project, { file, after: wanted, note }) {
  const before = readText(project, file);
  const after = keepLineEnds(before, wanted);

  return isSameText(before, after) ? null : { file, before, after, note };
}

function getAction({ before, after }) {
  if (before === null) {
    return 'Create';
  }

  return after === null ? 'Delete' : 'Change';
}

/**
 * @param {object} change - A result of "createChange" or "planSkillLinks".
 * @returns {string} The action, the file, and the changed lines or the note.
 */
export function formatChange(change) {
  const { file, before, after, note, link } = change;

  if (link) {
    return `Create ${file}\n  A link to ${link}\n`;
  }

  const action = getAction(change);

  if (note) {
    return `${action} ${file}\n  ${note}\n`;
  }

  return `${action} ${file}\n${after === null ? '' : diffTexts(before ?? '', after)}`;
}

/**
 * @param {string} before
 * @param {string} after
 * @returns {string} The changed lines, with two spaces before each line.
 */
export function diffTexts(before, after) {
  const folder = mkdtempSync(path.join(tmpdir(), 'aif-workflow-diff-'));

  try {
    writeFileSync(path.join(folder, 'before'), toUnixLines(before));
    writeFileSync(path.join(folder, 'after'), toUnixLines(after));
    const color = process.stdout.isTTY && !process.env.NO_COLOR ? 'always' : 'never';
    const result = spawnSync('git', ['diff', '--no-index', '--no-ext-diff', `--color=${color}`, 'before', 'after'], { cwd: folder, encoding: 'utf8' });

    if (result.error) {
      throw result.error;
    }

    // Exit code 1 means that the files are different.
    if (result.status > 1) {
      throw new Error(`"git diff" failed.\n${result.stderr}`);
    }

    const lines = result.stdout.trimEnd().split('\n');

    return lines.slice(lines.findIndex(line => line.includes('@@'))).map(line => `  ${line}\n`).join('');
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function writeLink(project, { file, link }) {
  assertInside(project, path.dirname(file));
  const target = path.join(project, file);

  // "ai-factory init" runs before this, and it can install a skill with the same name.
  if (lstatSync(target, { throwIfNoEntry: false })) {
    return;
  }

  mkdirSync(path.dirname(target), { recursive: true });

  try {
    symlinkSync(link, target, 'dir');
  } catch (error) {
    throw new UserError(`The link ${file} is not possible on this computer: ${error.message}. On Windows, switch on the developer mode. Or copy the skill folder to ${file}.`);
  }
}

/**
 * Writes the changes that the user accepted.
 * @param {string} project - The root folder of the project.
 * @param {object[]} changes - Results of "createChange" and "planSkillLinks". A change can have a function "edit" for a
 * file that is not the same now.
 * @throws {UserError} When a path leads outside the project, or a link is not possible.
 */
export function writeChanges(project, changes) {
  for (const change of changes.filter(({ link }) => link)) {
    writeLink(project, change);
  }

  for (const { file, before, after: planned, edit } of changes.filter(({ link }) => !link)) {
    // "ai-factory init" runs before this, and it can change the same file. Then the edit starts from the new text.
    const current = edit ? readText(project, file) : before;
    const after = isSameText(current, before) ? planned : keepLineEnds(current, edit(current));

    // To delete a link does not change its target, so only the folder is important.
    assertInside(project, after === null ? path.dirname(file) : file);
    const target = path.join(project, file);

    if (after === null) {
      rmSync(target, { force: true });
    } else {
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, after);
    }
  }
}
