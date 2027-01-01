// All other content of the repository belongs to the extension. Thus a new folder is
// published, and examined for neutral names, without a change in this list.
const DEVELOPMENT_ENTRIES = new Set([
  '.ai-factory', '.claude', '.github', '.gitignore', 'CHANGELOG.md', 'CLAUDE.md', 'README.md', 'build', 'docs', 'package-lock.json', 'package.json', 'tests',
]);

/**
 * @param {string} file - A path, relative to the root folder of the repository.
 * @returns {boolean} True when the file goes to the branch "dist".
 */
export function isExtensionFile(file) {
  return !DEVELOPMENT_ENTRIES.has(file.split('/')[0]);
}
