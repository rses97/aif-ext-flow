// The MCP servers in a JSON settings file. The other keys of the file stay the same.
import { UserError } from './user-error.mjs';

const formatJson = (value, indent = 2) => `${JSON.stringify(value, null, indent)}\n`;
const findIndent = text => /^([ \t]+)"/m.exec(text ?? '')?.[1];
const isGroup = value => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseSettings(text, file, key) {
  let settings;

  try {
    settings = JSON.parse(text?.trim() ? text : '{}');
  } catch (error) {
    throw new UserError(`${file} is not correct JSON, or it contains comments. The extension cannot change its MCP servers. Correct the file, or remove the servers from "mcp" in flow.yaml.`, { cause: error });
  }

  if (!isGroup(settings) || (settings[key] !== undefined && !isGroup(settings[key]))) {
    throw new UserError(`${file} must contain a group of names in "${key}". Correct the file, and run the command again.`);
  }

  return settings;
}

/**
 * @param {string} file - The path of the settings file, relative to the root folder of the project.
 * @param {string} key - The key that contains the servers.
 * @param {(server: object) => object} toSettings - Gives a server the form that the agent reads.
 * @returns {object} The functions that format, read and replace one server in the text of the file.
 */
export function createJsonFile(file, key, toSettings) {
  return {
    file,
    formatServer: (_name, server) => formatJson(toSettings(server)),
    read(text, name) {
      const servers = parseSettings(text, file, key)[key] ?? {};

      return Object.hasOwn(servers, name) ? formatJson(servers[name]) : null;
    },
    replace(text, name, content) {
      const settings = parseSettings(text, file, key);
      const servers = { ...settings[key] };

      if (content === null) {
        delete servers[name];
      } else {
        servers[name] = JSON.parse(content);
      }

      if (Object.keys(servers).length > 0) {
        return formatJson({ ...settings, [key]: servers }, findIndent(text));
      }

      const { [key]: _servers, ...rest } = settings;

      return Object.keys(rest).length === 0 ? null : formatJson(rest, findIndent(text));
    },
  };
}
