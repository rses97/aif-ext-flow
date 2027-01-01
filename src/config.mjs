// Reads and writes ".ai-factory/flow.yaml". The project owns this file, so a write keeps its comments.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Document, isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument } from '../third-party/yaml.mjs';
import { findConflicts, SCHEMA } from './schema.mjs';
import { UserError } from './user-error.mjs';

export const CONFIG_FILE = '.ai-factory/flow.yaml';

const EXPECTED_TEXTS = {
  text: 'a text',
  flag: '"true" or "false"',
  number: 'a number',
  list: 'a list',
  map: 'a group of names',
  group: 'a group of keys',
};

const formatKeyName = keys => keys.reduce((name, key) => {
  if (typeof key === 'number') {
    return `${name}[${key + 1}]`;
  }

  return name ? `${name}.${key}` : key;
}, '');

const isPlainText = node => isScalar(node) && typeof node.value === 'string' && node.value.trim() !== '';

// Returns the key at the path, or the last key above it that the file contains.
function findNearestNode(document, keys) {
  let nearest = null;
  let parent = document.contents;

  for (const key of keys) {
    if (isAlias(parent)) {
      parent = parent.resolve(document);
    }

    const pair = isMap(parent) ? parent.items.find(item => String(item.key.value) === key) : null;
    const next = isSeq(parent) ? parent.items[key] : pair?.value;

    if (!next) {
      break;
    }

    nearest = pair?.key ?? next;
    parent = next;
  }

  return nearest;
}

export function createDefaultConfig() {
  return parseConfig('').config;
}

export function parseConfig(text, file = CONFIG_FILE) {
  const { value, document } = parseYaml(text, file, SCHEMA, findConflicts);

  return { text, config: value, document };
}

// Returns the value with all default values. Throws one error that names each incorrect key.
export function parseYaml(text, file, rules, findProblems = () => []) {
  const lines = new LineCounter();
  const document = parseDocument(text, { lineCounter: lines, prettyErrors: false });
  const problems = [];
  const report = (offset, message) => problems.push({ line: lines.linePos(offset ?? 0).line, message });

  if (document.errors.length > 0) {
    for (const error of document.errors) {
      report(error.pos[0], `The YAML text is incorrect. ${error.message}`);
    }

    fail();
  }

  function fail() {
    problems.sort((a, b) => a.line - b.line);
    throw new UserError(problems.map(({ line, message }) => `${file}:${line}: ${message}`).join('\n'));
  }

  function incorrect(node, keys, message) {
    report(node?.range?.[0], keys.length > 0 ? `"${formatKeyName(keys)}" ${message}.` : `The file ${message}.`);

    return undefined;
  }

  function read(input, rule, keys, position) {
    const node = isAlias(input) ? input.resolve(document) : input;
    const empty = !node || (isScalar(node) && node.value === null);

    if (empty) {
      // A key without a value is the same as no key, but only if "null" has no other meaning.
      if (rule.nullable && node) {
        return null;
      }

      if (rule.type === 'group') {
        return readGroup(null, rule, keys, node ?? position);
      }

      if (rule.fallback === undefined || rule.required) {
        return incorrect(node ?? position, keys, 'is necessary');
      }

      return structuredClone(rule.fallback);
    }

    switch (rule.type) {
      case 'text': {
        if (!isPlainText(node)) {
          return incorrect(node, keys, `must be ${EXPECTED_TEXTS.text}`);
        }

        const problem = rule.problem?.(node.value);

        return problem ? incorrect(node, keys, problem) : node.value;
      }

      case 'choice':
        if (isScalar(node) && rule.values.includes(node.value)) {
          return node.value;
        }

        return incorrect(node, keys, `must be one of these values: ${rule.values.join(', ')}`);
      case 'flag':
        if (isScalar(node) && typeof node.value === 'boolean') {
          return node.value;
        }

        return incorrect(node, keys, `must be ${EXPECTED_TEXTS.flag}`);

      case 'number': {
        const correct = isScalar(node) && typeof node.value === 'number' && Number.isFinite(node.value) && node.value > 0
          && (!rule.whole || Number.isInteger(node.value));

        if (correct) {
          return node.value;
        }

        return incorrect(node, keys, `must be a ${rule.whole ? 'whole ' : ''}number that is more than 0`);
      }

      case 'list':
        if (!isSeq(node)) {
          return incorrect(node, keys, `must be ${EXPECTED_TEXTS.list}`);
        }

        if (rule.required && node.items.length === 0) {
          return incorrect(node, keys, 'must have one item or more');
        }

        return node.items.map((item, index) => read(item, rule.of, [...keys, index], node));
      case 'map':
        if (!isMap(node)) {
          return incorrect(node, keys, `must be ${EXPECTED_TEXTS.map}`);
        }

        return Object.fromEntries(node.items.map(({ key, value }) => {
          const name = String(key.value ?? key);
          const problem = rule.keyProblem?.(name);

          if (problem) {
            incorrect(key, [...keys, name], problem);
          }

          return [name, read(value, rule.of, [...keys, name], key)];
        }));
      case 'group':
        if (rule.canBeOff && isScalar(node) && (node.value === 'off' || node.value === false)) {
          return 'off';
        }

        if (!isMap(node)) {
          return incorrect(node, keys, `must be ${EXPECTED_TEXTS.group}${rule.canBeOff ? ' or "off"' : ''}`);
        }

        return readGroup(node, rule, keys, node);
      default:
        throw new Error(`Unknown type "${rule.type}" in the schema.`);
    }
  }

  function readGroup(node, rule, keys, position) {
    const known = Object.keys(rule.keys);
    const values = new Map();

    for (const { key, value } of node?.items ?? []) {
      const name = String(key.value ?? key);

      if (known.includes(name)) {
        values.set(name, value ?? key);
      } else {
        incorrect(key, [...keys, name], `is not a known key. The known keys here are: ${known.join(', ')}`);
      }

      // The parser gives no node for "key:" without a value in some positions.
      if (value === null) {
        values.delete(name);
      }
    }

    return Object.fromEntries(known.map(name => [name, read(values.get(name), rule.keys[name], [...keys, name], position)]));
  }

  const value = read(document.contents, rules, [], null);

  if (problems.length > 0) {
    fail();
  }

  for (const [keys, message] of findProblems(value)) {
    incorrect(findNearestNode(document, keys), keys, message);
  }

  if (problems.length > 0) {
    fail();
  }

  return { value, document };
}

// Returns null when the project has no configuration.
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
  'auto.budget': 'the maximum cost of one run in US dollars, null for no limit',
};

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

// Changes only the keys that are different, so the other lines and the comments stay.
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
