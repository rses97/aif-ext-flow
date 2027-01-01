// The parts of a project that the extension owns: complete files from "templates/", marked blocks, MCP servers, and a hook.
// ".ai-factory/flow-files.json" keeps a hash of each part, so an update finds the changes of a user.
import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { formatHook, HOOK_NAME, HOOKS_FILE, readAgentHook, replaceAgentHook } from './agent-hooks.mjs';
import { BLOCK_FILES, readBlock, replaceBlock } from './block.mjs';
import { createChange, diffTexts, hashText, isSameText, readText } from './changes.mjs';
import { NOTES_FOLDER, STATE_FILE } from './flow-state.mjs';
import { isHookOfExtension } from './hooks.mjs';
import { listTemplates, readTemplate, version } from './installed-extension.mjs';
import { findSettingsFile, listServers } from './mcp.mjs';
import { findPathProblem } from './schema.mjs';
import { TOOLS_FOLDER } from './tools.mjs';
import { readUpstreamPaths } from './upstream-paths.mjs';
import { UserError } from './user-error.mjs';

const RECORD_FILE = '.ai-factory/flow-files.json';
const RECORD_NOTE = 'The list of the parts that the extension owns, with a hash of each part.';

// Nobody reads the lines of this file, so the user sees only its purpose.
const CHANGE_NOTES = { [`${TOOLS_FOLDER}/package-lock.json`]: 'The exact version and the hash of each package.' };

const BLOCK_ID = /^([^#]+)#block$/;
const HOOK_ID = `${HOOKS_FILE}#hook:${HOOK_NAME}`;
const SERVER_ID = /^([^#]+)#server:([A-Za-z][\w-]*)$/;

// npm removes each ".gitignore" from a package, so the template has the name without the dot.
const toTargetFile = file => file.replace(/(^|\/)gitignore$/, '$1.gitignore');

const listTemplateParts = (folder, target) => listTemplates(folder).map(file => [toTargetFile(file.replace(folder, target)), readTemplate(file)]);

function listIgnoreParts(project, { plans: { tracked } }) {
  const { plans, plan, fix_plan: fixPlan } = readUpstreamPaths(project);
  const planFiles = tracked ? [] : ['# The plans of the agents are local files.', ...[plans, plan, fixPlan].map(file => `/${file.replace(/^\//, '')}`)];

  return [['.gitignore#block', ['# The open work of this computer.', `/${STATE_FILE}*`, `/${NOTES_FOLDER}/`, ...planFiles, ''].join('\n')]];
}

function listToolParts(project, { git }) {
  if (git.tools !== 'packages') {
    return [];
  }

  const hook = isHookOfExtension(project, git) ? [['lefthook.yml#block', readTemplate('templates/lefthook-block.yml')]] : [];

  return [...listTemplateParts('templates/tools', TOOLS_FOLDER), ...hook];
}

// The two browser servers can do the same work, so the agent needs a rule only when the project has both.
const needsBrowserRule = ({ mcp }) => ['browser', 'browser-diagnostics'].every(set => mcp.sets.includes(set));

const createAgentsBlock = config => [
  readTemplate('templates/agents-block.md'),
  ...(needsBrowserRule(config) ? [readTemplate('templates/agents-block-browsers.md')] : []),
].join('');

// Returns the content of each part that the project must have.
function listWantedParts(project, config, agents) {
  return new Map([
    ...listTemplateParts('templates/ai-factory', '.ai-factory'),
    ['AGENTS.md#block', createAgentsBlock(config)],
    ...listIgnoreParts(project, config),
    ...listToolParts(project, config),
    ...(agents.includes('claude') ? [[HOOK_ID, formatHook()]] : []),
    ...listServers(config.mcp, agents).map(({ settings, name, content }) => [`${settings.file}#server:${name}`, content]),
  ]);
}

// Returns the file of a part, and the functions that read and replace the part in the text of this file.
function parsePart(id) {
  const [, blockFile] = BLOCK_ID.exec(id) ?? [];

  if (blockFile) {
    return {
      file: blockFile,
      read: text => readBlock(text, blockFile),
      replace: (text, content) => replaceBlock(text, blockFile, content),
    };
  }

  if (id === HOOK_ID) {
    return { file: HOOKS_FILE, read: readAgentHook, replace: replaceAgentHook };
  }

  const [, serverFile, server] = SERVER_ID.exec(id) ?? [];

  if (serverFile) {
    const settings = findSettingsFile(serverFile);

    return {
      file: serverFile,
      read: text => settings.read(text, server),
      replace: (text, content) => settings.replace(text, server, content),
    };
  }

  return { file: id, read: text => text, replace: (_text, content) => content };
}

// An update deletes parts from the record, so an incorrect path in it must not lead to other files.
function isOwnedPlace(id) {
  const [, blockFile] = BLOCK_ID.exec(id) ?? [];

  if (blockFile) {
    return BLOCK_FILES.includes(blockFile);
  }

  const [, serverFile] = SERVER_ID.exec(id) ?? [];

  if (serverFile) {
    return Boolean(findSettingsFile(serverFile));
  }

  return id === HOOK_ID || (id.startsWith('.ai-factory/') && !id.includes('#') && !findPathProblem(id));
}

// Returns null when the text is not a correct record.
function parseRecord(text) {
  try {
    const { parts } = JSON.parse(text);
    const isCorrect = parts && typeof parts === 'object' && Object.keys(parts).every(isOwnedPlace);

    return isCorrect ? parts : null;
  } catch {
    return null;
  }
}

function readRecord(project) {
  const text = readText(project, RECORD_FILE);
  const record = text === null ? {} : parseRecord(text);

  if (!record) {
    throw new UserError(`${RECORD_FILE} is incorrect. Get the file from Git again. If this is not possible, delete it, and run "ai-factory flow init".`);
  }

  return record;
}

const formatPartName = id => id
  .replace(HOOK_ID, `the hook for open work in ${HOOKS_FILE}`)
  .replace(BLOCK_ID, 'the aif-ext-flow block in $1')
  .replace(SERVER_ID, 'the MCP server "$2" in $1');

// Returns "none" when the part is correct, "replace", or "keep" for the version of the user.
async function chooseAction({ id, current, content }, { record, decide, askAgain }) {
  if (isSameText(current, content)) {
    return 'none';
  }

  const isKnown = Object.hasOwn(record, id);
  const isUnchanged = isKnown ? current !== null && record[id] === hashText(current) : current === null;

  if (isUnchanged) {
    return 'replace';
  }

  // The record "null" means that the user decided to keep the part, so it belongs to the project.
  if (isKnown && record[id] === null && !askAgain) {
    return 'keep';
  }

  const isAccepted = await decide({ name: formatPartName(id), content, difference: diffTexts(current ?? '', content ?? '') });

  return isAccepted ? 'replace' : 'keep';
}

// One file can have more than one part, so the edits of a file go in sequence.
function createFileChange(project, file, edits) {
  const edit = text => edits.reduce((result, replace) => replace(result), text);
  const change = createChange(project, { file, after: edit(readText(project, file)), note: CHANGE_NOTES[file] });

  return change && { ...change, edit };
}

function createRecordChange(project, record) {
  const sorted = Object.fromEntries([...record].toSorted(([first], [second]) => (first < second ? -1 : 1)));

  return createChange(project, {
    file: RECORD_FILE, after: `${JSON.stringify({ version, parts: sorted }, null, 2)}\n`, note: RECORD_NOTE,
  });
}

/**
 * Plans the changes that give the project the newest version of each part.
 * @param {string} project - The root folder of the project.
 * @param {object} config - The values of flow.yaml.
 * @param {object} options
 * @param {string[]} options.agents - The agents of the project.
 * @param {(part: { name: string, content: string | null, difference: string }) => Promise<boolean>} options.decide - Gets
 * each part that the user changed, and returns true to replace it. "content: null" means that the part goes away.
 * @param {boolean} [options.askAgain] - Ask also about a part that the user decided to keep.
 * @returns {Promise<{ changes: object[], kept: string[] }>} The changes, and the names of the parts that stay.
 * @throws {UserError} When a file of the project is incorrect.
 */
export async function planOwnedParts(project, config, { agents, decide, askAgain = false }) {
  const record = readRecord(project);
  const wanted = listWantedParts(project, config, agents);
  const nextRecord = new Map();
  const edits = new Map();
  const kept = [];

  for (const id of new Set([...wanted.keys(), ...Object.keys(record)])) {
    const content = wanted.get(id) ?? null;
    const { file, read, replace } = parsePart(id);
    const current = read(readText(project, file));
    const action = await chooseAction({ id, current, content }, { record, decide, askAgain });

    if (action === 'keep') {
      kept.push(formatPartName(id));
    }

    if (action === 'replace') {
      edits.set(file, [...(edits.get(file) ?? []), text => replace(text, content)]);
    }

    if (content !== null) {
      nextRecord.set(id, action === 'keep' ? null : hashText(content));
    }
  }

  const changes = [...edits].map(([file, fileEdits]) => createFileChange(project, file, fileEdits));

  return { changes: [...changes, createRecordChange(project, nextRecord)].filter(Boolean), kept };
}

/**
 * Plans the line that includes AGENTS.md in CLAUDE.md, because Claude Code reads only CLAUDE.md.
 * @param {string} project - The root folder of the project.
 * @returns {object | null} The change, or null when no change is necessary.
 */
export function planClaudeFile(project) {
  const files = ['CLAUDE.md', 'AGENTS.md'].map(file => path.join(project, file));

  // One file with two names must not include itself.
  if (files.every(file => existsSync(file)) && realpathSync(files[0]) === realpathSync(files[1])) {
    return null;
  }

  const text = readText(project, 'CLAUDE.md');

  if (text !== null && /(^|\s)@(\.\/)?AGENTS\.md(\s|$)/m.test(text)) {
    return null;
  }

  return createChange(project, { file: 'CLAUDE.md', after: text === null ? '@AGENTS.md\n' : `@AGENTS.md\n\n${text}` });
}
