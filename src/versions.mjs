// Version numbers of releases: "1.2.3", and their tags "v1.2.3". Other tags do not belong to the release commands.
import { readGit } from './git.mjs';

const VERSION_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const PARTS = ['major', 'minor', 'patch'];

/** @type {(text: string) => boolean} */
export const isVersion = text => VERSION_PATTERN.test(text);
/** @type {(version: string) => string} */
export const toTag = version => `v${version}`;

/**
 * @param {string} first
 * @param {string} second
 * @returns {number} A positive number when the first version is newer, and 0 when they are equal.
 */
export function compareVersions(first, second) {
  const [firstParts, secondParts] = [first, second].map(version => version.split('.').map(Number));
  const index = firstParts.findIndex((part, place) => part !== secondParts[place]);

  return index === -1 ? 0 : firstParts[index] - secondParts[index];
}

/**
 * @param {string} version
 * @param {"major" | "minor" | "patch"} part - The part that increases.
 * @returns {string} The next version.
 */
export function incrementVersion(version, part) {
  const place = PARTS.indexOf(part);

  return version.split('.').map((value, index) => {
    if (index === place) {
      return Number(value) + 1;
    }

    return index < place ? value : 0;
  }).join('.');
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} [commit] - Only the versions in the history of this commit.
 * @returns {string | null} The newest version that has a tag, or null without a release.
 */
export function findLastVersion(project, commit) {
  const tags = (readGit(project, ['tag', '--list', 'v*', ...(commit ? ['--merged', commit] : [])]) ?? '').split('\n');

  return tags.map(tag => tag.slice(1)).filter(isVersion).toSorted(compareVersions).at(-1) ?? null;
}
