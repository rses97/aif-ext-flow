// Writes the version into the files from "release.version_files" of flow.yaml.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { readText } from './changes.mjs';
import { findIndent, formatJson } from './json-text.mjs';
import { UserError } from './user-error.mjs';

const VERSION = String.raw`\d+\.\d+\.\d+(?:[-+][\w.+-]+)?`;
// A line with a name and the version, for example: "version": "1.2.3", version = "1.2.3", __version__ = '1.2.3'.
const LINE_PATTERN = new RegExp(String.raw`^(\s*(?:<version>|["']?_*version_*(?:Name)?["']?\s*[:=]?\s*["']?))${VERSION}`, 'im');
// A file that contains only the version.
const ONLY_PATTERN = new RegExp(String.raw`^(v?)${VERSION}(?=\s*$)`);
const LOCK_FILE = 'package-lock.json';
// The wizard proposes these files, and the user can add each other one.
const COMMON_FILES = ['package.json', LOCK_FILE, 'composer.json', 'pyproject.toml', 'Cargo.toml', 'VERSION', 'version.txt'];

// This file also contains the versions of all packages, so a search for a line is not safe.
function replaceInLock(text, version) {
  const lock = JSON.parse(text);
  const root = lock.packages?.[''];

  return formatJson({ ...lock, version, ...(root && { packages: { ...lock.packages, '': { ...root, version } } }) }, findIndent(text));
}

function replaceVersion(file, text, version) {
  if (path.basename(file) === LOCK_FILE) {
    return replaceInLock(text, version);
  }

  const pattern = [ONLY_PATTERN, LINE_PATTERN].find(candidate => candidate.test(text));

  if (!pattern) {
    throw new UserError(`"${file}" from "release.version_files" has no line with a version, for example: version = "1.2.3".`);
  }

  return text.replace(pattern, (_, start) => start + version);
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string[]} The files in the root folder that probably contain the version of the product.
 */
export function findVersionFiles(project) {
  return COMMON_FILES.filter(file => {
    const text = readText(project, file);

    return text !== null && [ONLY_PATTERN, LINE_PATTERN].some(pattern => pattern.test(text));
  });
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string[]} files - The paths, relative to the root folder.
 * @param {string} version - The new version.
 * @throws {UserError} When a file does not exist or has no version. Then no file changes.
 */
export function writeVersion(project, files, version) {
  const changes = files.map(file => {
    const text = readText(project, file);

    if (text === null) {
      throw new UserError(`"${file}" from "release.version_files" does not exist.`);
    }

    return [file, replaceVersion(file, text, version)];
  });

  for (const [file, text] of changes) {
    writeFileSync(path.join(project, file), text);
  }
}
