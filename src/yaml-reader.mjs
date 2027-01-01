// Reads a YAML text with the rules of a schema, and reports each incorrect key with its line.
import { isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument } from '../third-party/yaml.mjs';
import { UserError } from './user-error.mjs';

const EXPECTED_TEXTS = {
  text: 'a text',
  flag: '"true" or "false"',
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

const isNull = node => isScalar(node) && node.value === null;
const isPlainText = node => isScalar(node) && typeof node.value === 'string' && node.value.trim() !== '';
const isOff = node => isScalar(node) && (node.value === 'off' || node.value === false);
const isPositiveNumber = node => isScalar(node) && Number.isFinite(node.value) && node.value > 0;

/** Reads one YAML text. Each instance keeps the problems of its text. */
class YamlReader {
  #file;
  #document;
  #lines = new LineCounter();
  #problems = [];
  #readers = {
    text: (...args) => this.#readText(...args),
    choice: (...args) => this.#readChoice(...args),
    flag: (...args) => this.#readFlag(...args),
    number: (...args) => this.#readNumber(...args),
    list: (...args) => this.#readList(...args),
    map: (...args) => this.#readMap(...args),
    group: (...args) => this.#readGroup(...args),
  };

  constructor(text, file) {
    this.#file = file;
    this.#document = parseDocument(text, { lineCounter: this.#lines, prettyErrors: false });
  }

  get document() {
    return this.#document;
  }

  read(rules, findConflicts) {
    for (const error of this.#document.errors) {
      this.#report(error.pos[0], `The YAML text is incorrect. ${error.message}`);
    }

    this.#assertNoProblems();
    const value = this.#readValue(this.#document.contents, rules, { keys: [], position: null });

    this.#assertNoProblems();

    // The values are correct here, so only their combination can be incorrect.
    for (const [keys, message] of findConflicts(value)) {
      this.#reportKey(this.#findNearestNode(keys), keys, message);
    }

    this.#assertNoProblems();

    return value;
  }

  #report(offset, message) {
    this.#problems.push({ line: this.#lines.linePos(offset ?? 0).line, message });
  }

  // Returns nothing, so a reader can return its result as an unknown value.
  #reportKey(node, keys, message) {
    this.#report(node?.range?.[0], keys.length > 0 ? `"${formatKeyName(keys)}" ${message}.` : `The file ${message}.`);
  }

  #assertNoProblems() {
    if (this.#problems.length === 0) {
      return;
    }

    const sorted = this.#problems.toSorted((first, second) => first.line - second.line);

    throw new UserError(sorted.map(({ line, message }) => `${this.#file}:${line}: ${message}`).join('\n'));
  }

  // Returns the key at the path, or the last key above it that the file contains.
  #findNearestNode(keys) {
    let nearest = null;
    let parent = this.#document.contents;

    for (const key of keys) {
      parent = this.#resolveAlias(parent);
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

  #resolveAlias(node) {
    return isAlias(node) ? node.resolve(this.#document) : node;
  }

  // "place" contains the key path, and a node near it for a key that the file does not contain.
  #readValue(input, rule, place) {
    const node = this.#resolveAlias(input);

    if (!node || isNull(node)) {
      return this.#readEmpty(node, rule, place);
    }

    return this.#readers[rule.type](node, rule, place);
  }

  #readEmpty(node, rule, { keys, position }) {
    // A key without a value is the same as no key, but only if "null" has no other meaning.
    if (rule.nullable && node) {
      return null;
    }

    if (rule.type === 'group') {
      return this.#readKeys([], rule, { keys, position: node ?? position });
    }

    if (rule.fallback === undefined || rule.required) {
      return this.#reportKey(node ?? position, keys, 'is necessary');
    }

    return structuredClone(rule.fallback);
  }

  #readText(node, rule, { keys }) {
    if (!isPlainText(node)) {
      return this.#reportKey(node, keys, `must be ${EXPECTED_TEXTS.text}`);
    }

    const problem = rule.problem?.(node.value);

    return problem ? this.#reportKey(node, keys, problem) : node.value;
  }

  #readChoice(node, rule, { keys }) {
    if (isScalar(node) && rule.values.includes(node.value)) {
      return node.value;
    }

    return this.#reportKey(node, keys, `must be one of these values: ${rule.values.join(', ')}`);
  }

  #readFlag(node, rule, { keys }) {
    if (isScalar(node) && typeof node.value === 'boolean') {
      return node.value;
    }

    return this.#reportKey(node, keys, `must be ${EXPECTED_TEXTS.flag}`);
  }

  #readNumber(node, rule, { keys }) {
    if (isPositiveNumber(node) && (!rule.whole || Number.isInteger(node.value))) {
      return node.value;
    }

    return this.#reportKey(node, keys, `must be a ${rule.whole ? 'whole ' : ''}number that is more than 0`);
  }

  #readList(node, rule, { keys }) {
    if (!isSeq(node)) {
      return this.#reportKey(node, keys, `must be ${EXPECTED_TEXTS.list}`);
    }

    if (rule.required && node.items.length === 0) {
      return this.#reportKey(node, keys, 'must have one item or more');
    }

    return node.items.map((item, index) => this.#readValue(item, rule.of, { keys: [...keys, index], position: node }));
  }

  #readMap(node, rule, { keys }) {
    if (!isMap(node)) {
      return this.#reportKey(node, keys, `must be ${EXPECTED_TEXTS.map}`);
    }

    return Object.fromEntries(node.items.map(({ key, value }) => {
      const name = String(key.value ?? key);
      const place = { keys: [...keys, name], position: key };
      const problem = rule.keyProblem?.(name);

      if (problem) {
        this.#reportKey(key, place.keys, problem);
      }

      return [name, this.#readValue(value, rule.of, place)];
    }));
  }

  #readGroup(node, rule, { keys }) {
    if (rule.canBeOff && isOff(node)) {
      return 'off';
    }

    if (!isMap(node)) {
      return this.#reportKey(node, keys, `must be ${EXPECTED_TEXTS.group}${rule.canBeOff ? ' or "off"' : ''}`);
    }

    return this.#readKeys(node.items, rule, { keys, position: node });
  }

  #readKeys(pairs, rule, { keys, position }) {
    const known = Object.keys(rule.keys);
    const values = new Map();

    for (const { key, value } of pairs) {
      const name = String(key.value ?? key);

      if (!known.includes(name)) {
        this.#reportKey(key, [...keys, name], `is not a known key. The known keys here are: ${known.join(', ')}`);
      } else if (value !== null) {
        // The parser gives no node for "key:" without a value in some positions.
        values.set(name, value);
      }
    }

    return Object.fromEntries(known.map(name => [
      name, this.#readValue(values.get(name), rule.keys[name], { keys: [...keys, name], position }),
    ]));
  }
}

/**
 * Reads a YAML text, and fills in the default values.
 * @param {string} text - The YAML text.
 * @param {object} options
 * @param {string} options.file - The name of the file for the error messages.
 * @param {object} options.rules - The rule for the full text, as in "schema.mjs".
 * @param {(value: object) => [Array<string | number>, string][]} [options.findConflicts] - Finds values that are not possible together.
 * @returns {{ value: object, document: object }} The values, and the parsed document with its comments.
 * @throws {UserError} One error that names each incorrect key and its line.
 */
export function parseYaml(text, { file, rules, findConflicts = () => [] }) {
  const reader = new YamlReader(text, file);

  return { value: reader.read(rules, findConflicts), document: reader.document };
}
