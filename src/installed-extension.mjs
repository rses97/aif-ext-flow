// The files of the installed extension itself, in ".ai-factory/extensions/aif-ext-flow/" of a project.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const extensionRoot = fileURLToPath(new URL('../', import.meta.url));
const readJson = file => JSON.parse(readFileSync(path.join(extensionRoot, file), 'utf8'));
const toSlashes = file => file.split(path.sep).join('/');

/** The version of the extension. */
export const { version } = readJson('extension.json');

// ai-factory keeps a file that the new version does not have, so the folder can contain old files.
// The publish script writes the list of the correct files. A local copy of the repository has no list.
const publishedFiles = existsSync(path.join(extensionRoot, 'files.json')) ? new Set([...readJson('files.json'), 'files.json']) : null;

const isPublished = file => !publishedFiles || publishedFiles.has(file);

const listFiles = folder => readdirSync(path.join(extensionRoot, folder), { recursive: true, withFileTypes: true })
  .filter(entry => !entry.isDirectory())
  .map(entry => toSlashes(path.relative(extensionRoot, path.join(entry.parentPath, entry.name))));

/**
 * @param {string} file - The path of a template, relative to the root folder of the extension.
 * @returns {string} The text with "\n" as line end.
 */
export function readTemplate(file) {
  return readFileSync(path.join(extensionRoot, file), 'utf8').replaceAll('\r\n', '\n');
}

/**
 * @param {string} folder - A folder of the extension, for example "templates/tools".
 * @returns {string[]} The files that belong to this version, relative to the root folder of the extension.
 */
export function listTemplates(folder) {
  return listFiles(folder).filter(isPublished);
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {object[]} One change for each file that this version of the extension does not have.
 */
export function planUnusedFiles(project) {
  const folder = toSlashes(path.relative(realpathSync(project), realpathSync(extensionRoot)));

  return listFiles('.').filter(file => !isPublished(file)).map(file => ({
    file: `${folder}/${file}`,
    before: '',
    after: null,
    note: 'The new version of the extension does not have this file.',
  }));
}
