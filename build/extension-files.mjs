// All other content of the repository belongs to the extension. Thus a new folder is
// published, and examined for neutral names, without a change in this list.
const notExtension = new Set([
  '.github', '.gitignore', 'README.md', 'build', 'docs', 'package-lock.json', 'package.json', 'tests',
]);

export function isExtensionFile(file) {
  return !notExtension.has(file.split('/')[0]);
}
