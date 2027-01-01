// Reads and writes the JSON settings files of a project. A file keeps its indent, and the other keys stay the same.
import { UserError } from './user-error.mjs';

const isGroup = value => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} value
 * @param {string | number} [indent]
 * @returns {string} The JSON text with a line end.
 */
export const formatJson = (value, indent = 2) => `${JSON.stringify(value, null, indent)}\n`;

/**
 * @param {string | null} text - The text of a JSON file.
 * @returns {string | undefined} The indent of its first key.
 */
export const findIndent = text => /^([ \t]+)"/m.exec(text ?? '')?.[1];

/**
 * @param {string | null} text - The text of the file, or null when the file does not exist.
 * @param {object} options
 * @param {string} options.file - The path of the file for the error messages.
 * @param {string} options.key - A key that must contain a group of names, if it exists.
 * @param {string} options.advice - The text that tells the user what to do with a file that is not correct JSON.
 * @returns {object} The values. An empty file has no values.
 * @throws {UserError} When the text is not correct JSON, or the key has a different type.
 */
export function parseJsonSettings(text, { file, key, advice }) {
  let settings;

  try {
    settings = JSON.parse(text?.trim() ? text : '{}');
  } catch (error) {
    throw new UserError(`${file} is not correct JSON, or it contains comments. ${advice}`, { cause: error });
  }

  if (!isGroup(settings) || (settings[key] !== undefined && !isGroup(settings[key]))) {
    throw new UserError(`${file} must contain a group of names in "${key}". Correct the file, and run the command again.`);
  }

  return settings;
}
