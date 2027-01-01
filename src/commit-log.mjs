// Reads the history for a release: what users see, how large the change is, and which commits the changelog drops.
import { callGit } from './git.mjs';
import { isAutomaticMessage } from './commit-messages.mjs';

/** The sections of the changelog, in sequence. A commit of a different type is not visible for users. */
export const SECTIONS = {
  feat: 'Features', fix: 'Bug Fixes', perf: 'Performance Improvements', revert: 'Reverts',
};

const HEADER_PATTERN = /^(\w+)(?:\((.*)\))?(!)?: (.+)$/;
const BREAKING_PATTERN = /^BREAKING[ -]CHANGE: ([\s\S]+?)(?=\n\n|\n[\w-]+: |$(?![\s\S]))/m;
const SKIP_PATTERN = /^Changelog: *skip *$/im;
const REVERT_PATTERN = /This reverts commit ([\da-f]{7,40})/;

/**
 * @typedef {object} LogEntry
 * @property {string} hash
 * @property {string} header - The first line of the message.
 * @property {string | null} type - Null when the message has no type.
 * @property {string} [scope]
 * @property {string} [text]
 * @property {string | null} [breaking] - The description of a change that is not compatible.
 */

function parseEntry({ hash, message }) {
  const header = message.split('\n')[0];
  const [, type = null, scope, mark, text] = HEADER_PATTERN.exec(header) ?? [];
  const note = BREAKING_PATTERN.exec(message)?.[1].replace(/\s+/g, ' ').trim();

  return { hash, header, type, scope, text, breaking: type ? note ?? (mark ? text : null) : null };
}

// A change and its revert in the same release have no effect for users.
function removeReverted(commits) {
  const pairs = commits.flatMap(({ hash, message }) => {
    const target = REVERT_PATTERN.exec(message)?.[1];
    const reverted = target && commits.find(other => other.hash.startsWith(target));

    return reverted ? [hash, reverted.hash] : [];
  });

  return commits.filter(({ hash }) => !pairs.includes(hash));
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string | null} from - The commit or tag of the last release. Null means the complete history.
 * @param {string} to - The last commit.
 * @returns {{ hash: string, message: string }[]} The commits, the newest one first.
 */
export function listCommits(project, from, to) {
  return callGit(project, ['log', '--format=%H%n%B%x00', from ? `${from}..${to}` : to])
    .split('\0')
    .map(text => text.trimStart())
    .filter(Boolean)
    .map(text => {
      const [hash, ...lines] = text.split('\n');

      return { hash, message: lines.join('\n') };
    });
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string | null} from - The tag of the last release. Null means the complete history.
 * @param {string} to - The last commit of the release.
 * @returns {{ entries: LogEntry[], dropped: LogEntry[] }} "entries" are the changes that users see, and "dropped" are the
 * commits without a correct type. A commit with "Changelog: skip" is in no list.
 */
export function readLog(project, from, to) {
  const entries = removeReverted(listCommits(project, from, to).filter(({ message }) => !SKIP_PATTERN.test(message))).map(parseEntry);

  return {
    entries: entries.filter(({ type, breaking }) => Object.hasOwn(SECTIONS, type ?? '') || breaking),
    dropped: entries.filter(({ type, header }) => !type && !isAutomaticMessage(header)),
  };
}

/**
 * @param {LogEntry[]} entries
 * @returns {"major" | "minor" | "patch" | null} The part of the version that increases, or null when users see no change.
 */
export function findVersionPart(entries) {
  if (entries.some(({ breaking }) => breaking)) {
    return 'major';
  }

  if (entries.some(({ type }) => type === 'feat')) {
    return 'minor';
  }

  return entries.length > 0 ? 'patch' : null;
}
