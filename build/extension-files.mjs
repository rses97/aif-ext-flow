// All other content of the repository belongs to the extension. Thus a new folder is
// published, and examined for neutral names, without a change in this list.
const DEVELOPMENT_ENTRIES = new Set([
  '.github', '.gitignore', 'CLAUDE.md', 'README.md', 'build', 'docs', 'package-lock.json', 'package.json', 'tests',
]);

export function isExtensionFile(file) {
  return !DEVELOPMENT_ENTRIES.has(file.split('/')[0]);
}
