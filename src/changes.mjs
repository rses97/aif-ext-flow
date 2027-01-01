// Plans the changes in the project, shows them, and writes them only after an agreement.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync,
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

export function readText(project, file) {
  assertInside(project, file);
  const target = path.join(project, file);

  return existsSync(target) ? readFileSync(target, 'utf8') : null;
}

const toUnixLines = text => text.replaceAll('\r\n', '\n');

// Git can change the line ends of a file, and this is not a change by the user.
export function isSameText(a, b) {
  return a === null || b === null ? a === b : toUnixLines(a) === toUnixLines(b);
}

export function hashText(text) {
  return createHash('sha256').update(toUnixLines(text)).digest('hex');
}

const keepLineEnds = (before, after) => (
  before?.includes('\r\n') && after !== null ? toUnixLines(after).replaceAll('\n', '\r\n') : after
);

// "after: null" deletes the file. A change with a "note" shows this text and not its lines.
export function createChange(project, file, after, note) {
  const before = readText(project, file);

  after = keepLineEnds(before, after);

  return isSameText(before, after) ? null : { file, before, after, note };
}

export function formatChange({ file, before, after, note }) {
  const action = before === null ? 'Create' : after === null ? 'Delete' : 'Change';

  if (note) {
    return `${action} ${file}\n  ${note}\n`;
  }

  return `${action} ${file}\n${after === null ? '' : diffTexts(before ?? '', after)}`;
}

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

export function writeChanges(project, changes) {
  for (const { file, before, after: planned, edit } of changes) {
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
