// Reads and writes ".ai-factory/flow.yaml". The project owns this file, so a write keeps its comments.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Document, isMap, isScalar } from '../third-party/yaml.mjs';
import { findConflicts, SCHEMA } from './schema.mjs';
import { parseYaml } from './yaml-reader.mjs';

/** The settings of the project. */
export const CONFIG_FILE = '.ai-factory/flow.yaml';

/**
 * @returns {object} The values of an empty flow.yaml.
 */
export function createDefaultConfig() {
  return parseConfig('').config;
}

/**
 * @param {string} text - The YAML text.
 * @param {string} [file] - The name of the file for the error messages.
 * @returns {{ text: string, config: object, document: object }} The text, its values, and the parsed document with its comments.
 * @throws {UserError} When a value is incorrect.
 */
export function parseConfig(text, file = CONFIG_FILE) {
  const { value, document } = parseYaml(text, { file, rules: SCHEMA, findConflicts });

  return { text, config: value, document };
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {{ text: string, config: object, document: object } | null} Null when the project has no flow.yaml.
 * @throws {UserError} When a value is incorrect.
 */
export function readConfig(project) {
  const file = path.join(project, CONFIG_FILE);

  if (!existsSync(file)) {
    return null;
  }

  const text = readFileSync(file, 'utf8');

  return parseConfig(text);
}

const HEADER_COMMENT = ` The settings of the aif-workflow extension. An update of the extension does not change this file.
 The description of each key is in docs/configuration.md of the extension repository.
 To change these settings with questions, run "ai-factory flow init".`;

const KEY_COMMENTS = {
  'git.flow': 'staged | simple | own',
  'git.branch_names': 'conventional | a regular expression',
  'git.ticket_case': 'lower | keep',
  'git.tools': 'packages | builtin | own | none',
  'git.hook_manager': 'auto | extension | project',
  'git.host': 'github | gitlab | none',
  'rules.max_lines': 'the maximum number of lines in one rule file',
  'rules.max_characters': 'the maximum size of each file that the agents read',
  'rules.max_agents_file_characters': 'the maximum size of AGENTS.md, which each session reads',
  'auto.budget': 'the maximum cost of one run in US dollars, null for no limit',
};

/**
 * @param {object} config - The values of flow.yaml.
 * @returns {string} The text of a new flow.yaml, with comments.
 */
export function createConfigText(config) {
  const visible = structuredClone(config);
  const { git } = visible;

  if (git.flow !== 'own') {
    delete git.rules;
  }

  if (git.flow === 'simple') {
    git.branches = { production: git.branches.production };
  }

  const document = new Document(visible);

  document.commentBefore = HEADER_COMMENT;

  for (const [name, comment] of Object.entries(KEY_COMMENTS)) {
    const node = document.getIn(name.split('.'), true);

    if (node) {
      node.comment = ` ${comment}`;
    }
  }

  for (const pair of document.contents.items.slice(1)) {
    pair.key.spaceBefore = true;
  }

  return formatDocument(document);
}

/**
 * Changes only the keys that are different, so the other lines and the comments stay.
 * @param {{ text: string, document: object, config: object }} existing - A result of "readConfig". The function changes its document.
 * @param {object} after - The new values.
 * @returns {string} The new text.
 */
export function changeConfigText({ text, document, config: before }, after) {
  if (isDeepStrictEqual(before, after)) {
    return text;
  }

  if (!isMap(document.contents)) {
    return createConfigText(after);
  }

  const visit = (from, to, keys) => {
    for (const key of Object.keys(to)) {
      if (isDeepStrictEqual(from[key], to[key])) {
        continue;
      }

      const next = [...keys, key];
      const canMerge = keys.length < 2 && [from[key], to[key]].every(value => value && typeof value === 'object' && !Array.isArray(value))
        && key !== 'areas' && isMap(document.getIn(next, true));

      if (canMerge) {
        visit(from[key], to[key], next);
      } else {
        setValue(document, next, to[key]);
      }
    }
  };

  visit(before, after, []);

  return formatDocument(document);
}

function setValue(document, keys, value) {
  const node = document.getIn(keys, true);

  // A simple value keeps its comment only when its node stays.
  if (isScalar(node) && (value === null || typeof value !== 'object')) {
    node.value = value;

    return;
  }

  // "git:" without a value has no map, so it cannot get a child.
  for (let end = 1; end < keys.length; end += 1) {
    const parent = keys.slice(0, end);

    if (!isMap(document.getIn(parent, true))) {
      document.setIn(parent, document.createNode({}));
    }
  }

  document.setIn(keys, document.createNode(value));
}

function formatDocument(document) {
  return document.toString({ lineWidth: 0 });
}
