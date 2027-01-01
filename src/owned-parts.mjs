// The parts of a project that the extension owns: complete files from "templates/", marked blocks, and MCP servers.
// ".ai-factory/flow-files.json" keeps a hash of each part, so an update finds the changes of a user.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBlock, replaceBlock } from './block.mjs';
import { diffTexts, hashText, isSameText, createChange, readText } from './changes.mjs';
import { isHookOfExtension } from './hooks.mjs';
import { findSettingsFile, listServers } from './mcp.mjs';
import { findPathProblem } from './schema.mjs';
import { TOOLS_FOLDER } from './tools.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';
import { UserError } from './user-error.mjs';

export const RECORD_FILE = '.ai-factory/flow-files.json';
export const extensionRoot = fileURLToPath(new URL('../', import.meta.url));

const readTemplate = file => readFileSync(path.join(extensionRoot, file), 'utf8').replaceAll('\r\n', '\n');

export const { version } = JSON.parse(readFileSync(path.join(extensionRoot, 'extension.json'), 'utf8'));

// ai-factory keeps a file that the new version does not have, so the folder can contain old files.
// The publish script writes the list of the correct files. A local copy of the repository has no list.
const publishedFiles = existsSync(path.join(extensionRoot, 'files.json'))
  ? new Set([...JSON.parse(readFileSync(path.join(extensionRoot, 'files.json'), 'utf8')), 'files.json'])
  : null;

const listFiles = folder => readdirSync(path.join(extensionRoot, folder), { recursive: true, withFileTypes: true })
  .filter(entry => !entry.isDirectory())
  .map(entry => path.relative(extensionRoot, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));

const isPublished = file => !publishedFiles || publishedFiles.has(file);

function listWantedParts(project, config, agents) {
  const parts = new Map();

  for (const file of listFiles('templates/ai-factory').filter(isPublished)) {
    parts.set(file.replace('templates/ai-factory', '.ai-factory'), readTemplate(file));
  }

  parts.set('AGENTS.md#block', readTemplate('templates/agents-block.md'));

  if (!config.plans.tracked) {
    const { plans, plan, fix_plan: fixPlan } = readUpstreamPaths(project);

    parts.set('.gitignore#block', ['# The plans of the agents are local files.', ...[plans, plan, fixPlan].map(file => `/${file.replace(/^\//, '')}`), ''].join('\n'));
  }

  if (config.git.tools === 'packages') {
    for (const file of listFiles('templates/tools').filter(isPublished)) {
      parts.set(file.replace('templates/tools', TOOLS_FOLDER), readTemplate(file));
    }

    if (isHookOfExtension(project, config.git)) {
      parts.set('lefthook.yml#block', readTemplate('templates/lefthook-block.yml'));
    }
  }

  for (const { settings, name, content } of listServers(config.mcp, agents)) {
    parts.set(`${settings.file}#server:${name}`, content);
  }

  return parts;
}

const BLOCK_FILES = ['AGENTS.md', '.gitignore', 'lefthook.yml'];
const blockStyle = file => (file === 'AGENTS.md' ? 'html' : 'hash');

// Nobody reads the lines of this file, so the user sees only its purpose.
const CHANGE_NOTES = { [`${TOOLS_FOLDER}/package-lock.json`]: 'The exact version and the hash of each package.' };

function parseId(id) {
  const [file, part = null] = id.split('#');

  return { file, part, server: part?.startsWith('server:') ? part.slice('server:'.length) : null };
}

function readPart(text, { file, part, server }) {
  if (server) {
    return findSettingsFile(file).read(text, server);
  }

  return part ? readBlock(text, blockStyle(file), file) : text;
}

function replacePart(text, { file, part, server }, content) {
  if (server) {
    return findSettingsFile(file).replace(text, server, content);
  }

  return part ? replaceBlock(text, blockStyle(file), content, file) : content;
}

// An update deletes parts from the record, so an incorrect path in it must not lead to other files.
function isOwnedPlace(id) {
  if (BLOCK_FILES.some(file => id === `${file}#block`)) {
    return true;
  }

  const server = /^([^#]+)#server:[A-Za-z][\w-]*$/.exec(id);

  if (server) {
    return Boolean(findSettingsFile(server[1]));
  }

  return id.startsWith('.ai-factory/') && !id.includes('#') && !findPathProblem(id);
}

function readRecord(project) {
  const text = readText(project, RECORD_FILE);

  if (text === null) {
    return {};
  }

  try {
    const { parts } = JSON.parse(text);

    if (parts && typeof parts === 'object' && Object.keys(parts).every(isOwnedPlace)) {
      return parts;
    }
  } catch { /* The error below names the file. */ }

  throw new UserError(`${RECORD_FILE} is incorrect. Get the file from Git again. If this is not possible, delete it, and run "ai-factory flow init".`);
}

const formatPartName = id => id
  .replace(/^(.*)#block$/, 'the aif-workflow block in $1')
  .replace(/^(.*)#server:(.*)$/, 'the MCP server "$2" in $1');

// "decide" gets each part that the user changed, and returns true to replace it.
// A part with the record "null" belongs to the project, because the user decided to keep it.
export async function planOwnedParts(project, config, { agents, decide, askAgain = false }) {
  const record = readRecord(project);
  const wanted = listWantedParts(project, config, agents);
  const next = {};
  // One file can have more than one part, so the edits of a file go in sequence.
  const edits = new Map();
  const kept = [];

  for (const id of new Set([...wanted.keys(), ...Object.keys(record)])) {
    const content = wanted.get(id) ?? null;
    const place = parseId(id);
    const current = readPart(readText(project, place.file), place);
    const known = Object.hasOwn(record, id);

    if (!isSameText(current, content)) {
      const unchanged = known ? current !== null && record[id] === hashText(current) : current === null;
      const mustKeep = known && record[id] === null && !askAgain;
      // There is nothing to delete when the user deleted a part that is not necessary now.
      const nothingToDo = current === null && content === null;

      if (!unchanged && !nothingToDo) {
        const replace = !mustKeep && await decide({
          name: formatPartName(id), current, content, difference: diffTexts(current ?? '', content ?? ''),
        });

        if (!replace) {
          kept.push(formatPartName(id));

          if (content !== null) {
            next[id] = null;
          }

          continue;
        }
      }

      if (!nothingToDo) {
        edits.set(place.file, [...(edits.get(place.file) ?? []), text => replacePart(text, place, content)]);
      }
    }

    if (content !== null) {
      next[id] = hashText(content);
    }
  }

  const changes = [...edits].map(([file, list]) => {
    const edit = text => list.reduce((result, change) => change(result), text);
    const change = createChange(project, file, edit(readText(project, file)), CHANGE_NOTES[file]);

    return change && { ...change, edit };
  });
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => (a < b ? -1 : 1)));
  const text = `${JSON.stringify({ version, parts: sorted }, null, 2)}\n`;

  changes.push(createChange(project, RECORD_FILE, text, 'The list of the parts that the extension owns, with a hash of each part.'));

  return { changes: changes.filter(Boolean), kept };
}

// Claude Code reads CLAUDE.md, and this line includes AGENTS.md in it.
export function planClaudeFile(project) {
  const files = ['CLAUDE.md', 'AGENTS.md'].map(file => path.join(project, file));

  if (files.every(file => existsSync(file)) && realpathSync(files[0]) === realpathSync(files[1])) {
    return null;
  }

  const text = readText(project, 'CLAUDE.md');

  if (text === null) {
    return createChange(project, 'CLAUDE.md', '@AGENTS.md\n');
  }

  if (/(^|\s)@(\.\/)?AGENTS\.md(\s|$)/m.test(text)) {
    return null;
  }

  return createChange(project, 'CLAUDE.md', `@AGENTS.md\n\n${text}`);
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
