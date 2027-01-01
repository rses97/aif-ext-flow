// The MCP servers in a JSON settings file. The other keys of the file stay the same.
import { findIndent, formatJson, parseJsonSettings } from './json-text.mjs';

const ADVICE = 'The extension cannot change its MCP servers. Correct the file, or remove the servers from "mcp" in flow.yaml.';

/**
 * @param {string} file - The path of the settings file, relative to the root folder of the project.
 * @param {string} key - The key that contains the servers.
 * @param {(server: object) => object} toSettings - Gives a server the form that the agent reads.
 * @param {object} [initial] - Keys that a new file also gets.
 * @returns {object} The functions that format, read and replace one server in the text of the file.
 */
export function createJsonFile(file, key, toSettings, initial = {}) {
  const parseSettings = text => parseJsonSettings(text, { file, key, advice: ADVICE });

  return {
    file,
    formatServer: (_name, server) => formatJson(toSettings(server)),
    read(text, name) {
      const servers = parseSettings(text)[key] ?? {};

      return Object.hasOwn(servers, name) ? formatJson(servers[name]) : null;
    },
    replace(text, name, content) {
      const settings = parseSettings(text);
      const servers = { ...settings[key] };

      if (content === null) {
        delete servers[name];
      } else {
        servers[name] = JSON.parse(content);
      }

      if (Object.keys(servers).length > 0) {
        return formatJson({ ...(text === null ? initial : {}), ...settings, [key]: servers }, findIndent(text));
      }

      const { [key]: _servers, ...rest } = settings;

      return Object.keys(rest).every(name => rest[name] === initial[name]) ? null : formatJson(rest, findIndent(text));
    },
  };
}
