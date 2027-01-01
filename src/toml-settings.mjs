// The MCP servers in a TOML settings file. Each server is one table or more, and the other lines of the file stay the same.
import { UserError } from './user-error.mjs';

const isHeader = line => /^\s*\[\[?[^[\]]+\]\]?\s*(#.*)?$/.test(line);
const isEmptyOrComment = line => /^\s*(#.*)?$/.test(line);

function formatServer(name, { command, args, env, url, token }) {
  const formatList = values => `[${values.map(value => JSON.stringify(value)).join(', ')}]`;

  return [
    `[mcp_servers.${name}]`,
    ...(url ? [`url = ${JSON.stringify(url)}`] : [`command = ${JSON.stringify(command)}`]),
    ...(args?.length > 0 ? [`args = ${formatList(args)}`] : []),
    ...(env?.length > 0 ? [`env_vars = ${formatList(env)}`] : []),
    ...(token ? [`bearer_token_env_var = ${JSON.stringify(token)}`] : []),
    '',
  ].join('\n');
}

// Returns the line after the last line of the table that starts at "first".
function findTableEnd(lines, first) {
  const next = lines.findIndex((line, index) => index > first && isHeader(line));
  let end = next < 0 ? lines.length : next;

  // The empty lines and the comments above the next table belong to that table.
  while (isEmptyOrComment(lines[end - 1])) {
    end -= 1;
  }

  return end;
}

// Returns the tables of the server as [first line, line after the last one].
function findTables(lines, file, name) {
  if (lines.some(line => /^\s*mcp_servers\s*[.=]/.test(line))) {
    throw new UserError(`${file} contains "mcp_servers" without a table. Write each server as a table, for example "[mcp_servers.name]", and run the command again.`);
  }

  const ownHeader = new RegExp(`^\\s*\\[\\s*mcp_servers\\s*\\.\\s*(?:${name}|"${name}"|'${name}')\\s*[.\\]]`);

  return lines.flatMap((line, index) => (ownHeader.test(line) ? [[index, findTableEnd(lines, index)]] : []));
}

const splitLines = text => (text ?? '').split(/\r?\n/);

function addServer(text, content) {
  return text?.trim() ? `${splitLines(text).join('\n').trimEnd()}\n\n${content}` : content;
}

// The new content replaces the first table. "content: null" only deletes the tables.
function replaceTables(lines, tables, content) {
  // The last table goes first, so the line numbers of the other tables stay correct.
  return tables.reduceRight((result, [first, end], index) => {
    const isReplaced = index === 0 && content !== null;
    // The empty line above a deleted table came with it.
    const start = !isReplaced && first > 0 && result[first - 1].trim() === '' ? first - 1 : first;

    return result.toSpliced(start, end - start, ...(isReplaced ? content.trimEnd().split('\n') : []));
  }, lines);
}

/**
 * @param {string} file - The path of the settings file, relative to the root folder of the project.
 * @returns {object} The functions that format, read and replace one server in the text of the file.
 */
export function createTomlFile(file) {
  return {
    file,
    formatServer,
    read(text, name) {
      const lines = splitLines(text);
      const tables = findTables(lines, file, name);

      return tables.length === 0 ? null : tables.map(([first, end]) => `${lines.slice(first, end).join('\n')}\n`).join('\n');
    },
    replace(text, name, content) {
      const lines = splitLines(text);
      const tables = findTables(lines, file, name);

      if (tables.length === 0) {
        return content === null ? text : addServer(text, content);
      }

      const result = replaceTables(lines, tables, content).join('\n').replace(/^\n+/, '');

      return result.trim() === '' ? null : result;
    },
  };
}
