// The parts of a project that the extension owns: complete files from "templates/", and marked blocks.
// ".ai-factory/flow-files.json" keeps a hash of each part, so an update finds the changes of a user.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMap, parseDocument } from '../third-party/yaml.mjs';
import { readBlock, replaceBlock } from './block.mjs';
import { diffTexts, hashText, isSameText, makeChange, readText } from './changes.mjs';
import { pathProblem } from './schema.mjs';
import { UserError } from './user-error.mjs';

export const recordFile = '.ai-factory/flow-files.json';
export const extensionRoot = fileURLToPath(new URL('../', import.meta.url));

const readTemplate = file => readFileSync(path.join(extensionRoot, file), 'utf8').replaceAll('\r\n', '\n');

export const { version } = JSON.parse(readFileSync(path.join(extensionRoot, 'extension.json'), 'utf8'));

// The user can move the plans in the configuration of ai-factory.
function listPlanPaths(project) {
  const text = readText(project, '.ai-factory/config.yaml');
  const document = parseDocument(text ?? '');
  const paths = document.errors.length === 0 && isMap(document.contents) ? document.toJS().paths : null;
  return [
    paths?.plans ?? '.ai-factory/plans/',
    paths?.plan ?? '.ai-factory/PLAN.md',
    paths?.fix_plan ?? '.ai-factory/FIX_PLAN.md',
  ].map(file => `/${String(file).replace(/^\.?\//, '')}`);
}

// ai-factory keeps a file that the new version does not have, so the folder can contain old files.
// The publish script writes the list of the correct files. A local copy of the repository has no list.
const publishedFiles = existsSync(path.join(extensionRoot, 'files.json'))
  ? new Set([...JSON.parse(readFileSync(path.join(extensionRoot, 'files.json'), 'utf8')), 'files.json'])
  : null;

const listFiles = folder => readdirSync(path.join(extensionRoot, folder), { recursive: true, withFileTypes: true })
  .filter(entry => !entry.isDirectory())
  .map(entry => path.relative(extensionRoot, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

const isPublished = file => !publishedFiles || publishedFiles.has(file);

function listWantedParts(project, config) {
  const parts = new Map();
  for (const file of listFiles('templates/ai-factory').filter(isPublished)) {
    parts.set(file.replace('templates/ai-factory', '.ai-factory'), readTemplate(file));
  }
  parts.set('AGENTS.md#block', readTemplate('templates/agents-block.md'));
  if (!config.plans.tracked) {
    parts.set('.gitignore#block', ['# The plans of the agents are local files.', ...listPlanPaths(project), ''].join('\n'));
  }
  return parts;
}

const blockStyle = file => (file === '.gitignore' ? 'hash' : 'html');

function readPart(project, id) {
  const [file, block] = id.split('#');
  const text = readText(project, file);
  return block ? readBlock(text, blockStyle(file), file) : text;
}

function changePart(project, id, content) {
  const [file, block] = id.split('#');
  return makeChange(project, file, block ? replaceBlock(readText(project, file), blockStyle(file), content, file) : content);
}

// An update deletes parts from the record, so an incorrect path in it must not lead to other files.
const isOwnedPlace = id => ['AGENTS.md#block', '.gitignore#block'].includes(id)
  || (id.startsWith('.ai-factory/') && !id.includes('#') && !pathProblem(id));

function readRecord(project) {
  const text = readText(project, recordFile);
  if (text === null) return {};
  try {
    const { parts } = JSON.parse(text);
    if (parts && typeof parts === 'object' && Object.keys(parts).every(isOwnedPlace)) return parts;
  } catch { /* The error below names the file. */ }
  throw new UserError(`${recordFile} is incorrect. Get the file from Git again. If this is not possible, delete it, and run "ai-factory flow init".`);
}

const nameOf = id => id.replace(/^(.*)#block$/, 'the aif-workflow block in $1');

// "decide" gets each part that the user changed, and returns true to replace it.
// A part with the record "null" belongs to the project, because the user decided to keep it.
export async function planOwnedParts(project, config, { decide, askAgain = false }) {
  const record = readRecord(project);
  const wanted = listWantedParts(project, config);
  const next = {};
  const changes = [];
  const kept = [];
  for (const id of new Set([...wanted.keys(), ...Object.keys(record)])) {
    const content = wanted.get(id) ?? null;
    const current = readPart(project, id);
    const known = Object.hasOwn(record, id);
    if (!isSameText(current, content)) {
      const unchanged = known ? current !== null && record[id] === hashText(current) : current === null;
      const mustKeep = known && record[id] === null && !askAgain;
      // There is nothing to delete when the user deleted a part that is not necessary now.
      const nothingToDo = current === null && content === null;
      if (!unchanged && !nothingToDo) {
        const replace = !mustKeep && await decide({
          name: nameOf(id), current, content, difference: diffTexts(current ?? '', content ?? ''),
        });
        if (!replace) {
          kept.push(nameOf(id));
          if (content !== null) next[id] = null;
          continue;
        }
      }
      if (!nothingToDo) changes.push(changePart(project, id, content));
    }
    if (content !== null) next[id] = hashText(content);
  }
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)));
  const text = `${JSON.stringify({ version, parts: sorted }, null, 2)}\n`;
  changes.push(makeChange(project, recordFile, text, 'The list of the parts that the extension owns, with a hash of each part.'));
  return { changes: changes.filter(Boolean), kept };
}

// Claude Code reads CLAUDE.md, and this line includes AGENTS.md in it.
export function planClaudeFile(project) {
  const files = ['CLAUDE.md', 'AGENTS.md'].map(file => path.join(project, file));
  if (files.every(file => existsSync(file)) && realpathSync(files[0]) === realpathSync(files[1])) return null;
  const text = readText(project, 'CLAUDE.md');
  if (text === null) return makeChange(project, 'CLAUDE.md', '@AGENTS.md\n');
  if (/(^|\s)@(\.\/)?AGENTS\.md(\s|$)/m.test(text)) return null;
  return makeChange(project, 'CLAUDE.md', `@AGENTS.md\n\n${text}`);
}

export function planUnusedFiles(project) {
  const folder = path.relative(realpathSync(project), realpathSync(extensionRoot)).split(path.sep).join('/');
  return listFiles('.').filter(file => !isPublished(file)).map(file => ({
    file: `${folder}/${file}`,
    before: '',
    after: null,
    note: 'The new version of the extension does not have this file.',
  }));
}
