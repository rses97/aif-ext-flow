// The MCP servers of each agent. A server is one part of a settings file, and the rest of the file belongs to the project.
import { UserError } from './user-error.mjs';

const createNpxServer = (...args) => ({ command: 'npx', args: ['-y', ...args], env: [] });

// The versions are exact, so all developers get the same server. An update of the extension changes them.
export const SERVER_SETS = {
  docs: { context7: { url: 'https://mcp.context7.com/mcp', token: null } },
  browser: { playwright: createNpxServer('@playwright/mcp@0.0.88') },
  'browser-diagnostics': {
    'chrome-devtools': createNpxServer('chrome-devtools-mcp@1.17.0', '--no-usage-statistics', '--no-performance-crux'),
  },
};

// The settings files must not contain a secret, so each format gets a reference to a variable.
function toJson({ command, args, env, url, token }, reference, remoteType) {
  if (url) {
    return { ...remoteType, url, ...(token ? { headers: { Authorization: `Bearer ${reference(token)}` } } : {}) };
  }

  const variables = Object.fromEntries(env.map(name => [name, reference(name)]));

  return { command, ...(args.length > 0 ? { args } : {}), ...(env.length > 0 ? { env: variables } : {}) };
}

// Version 2 of opencode has the servers in "mcp.servers", but it also reads this form. Version 1 reads only this form.
function toOpencode(server) {
  const { command, args = [], env, ...remote } = toJson(server, name => `{env:${name}}`, { type: 'remote' });

  return command ? { type: 'local', command: [command, ...args], ...(env ? { environment: env } : {}) } : remote;
}

function toToml(name, { command, args, env, url, token }) {
  const list = values => `[${values.map(value => JSON.stringify(value)).join(', ')}]`;

  return [
    `[mcp_servers.${name}]`,
    ...(url ? [`url = ${JSON.stringify(url)}`] : [`command = ${JSON.stringify(command)}`]),
    ...(args?.length > 0 ? [`args = ${list(args)}`] : []),
    ...(env?.length > 0 ? [`env_vars = ${list(env)}`] : []),
    ...(token ? [`bearer_token_env_var = ${JSON.stringify(token)}`] : []),
    '',
  ].join('\n');
}

const formatJson = value => `${JSON.stringify(value, null, 2)}\n`;
const isGroup = value => typeof value === 'object' && value !== null && !Array.isArray(value);

function createJsonFile(file, key, format) {
  function parse(text) {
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

  return {
    file,
    print: (_name, server) => formatJson(format(server)),
    read(text, name) {
      const servers = parse(text)[key] ?? {};

      return Object.hasOwn(servers, name) ? formatJson(servers[name]) : null;
    },
    replace(text, name, content) {
      const settings = parse(text);

      settings[key] = { ...settings[key] };

      if (content === null) {
        delete settings[key][name];
      } else {
        settings[key][name] = JSON.parse(content);
      }

      if (Object.keys(settings[key]).length === 0) {
        delete settings[key];
      }

      if (Object.keys(settings).length === 0) {
        return null;
      }

      return `${JSON.stringify(settings, null, /^([ \t]+)"/m.exec(text ?? '')?.[1] ?? 2)}\n`;
    },
  };
}

function createTomlFile(file) {
  // Returns the tables of the server as [first line, line after the last one].
  function findTables(text, name) {
    const lines = (text ?? '').split(/\r?\n/);

    if (lines.some(line => /^\s*mcp_servers\s*[.=]/.test(line))) {
      throw new UserError(`${file} contains "mcp_servers" without a table. Write each server as a table, for example "[mcp_servers.name]", and run the command again.`);
    }

    const own = new RegExp(`^\\s*\\[\\s*mcp_servers\\s*\\.\\s*(?:${name}|"${name}"|'${name}')\\s*[.\\]]`);
    const isHeader = line => /^\s*\[\[?[^[\]]+\]\]?\s*(#.*)?$/.test(line);
    const tables = [];

    for (let first = 0; first < lines.length; first += 1) {
      if (!own.test(lines[first])) {
        continue;
      }

      let last = first + 1;

      while (last < lines.length && !isHeader(lines[last])) {
        last += 1;
      }

      const next = last;

      // The empty lines and the comments above the next table belong to that table.
      while (/^\s*(#.*)?$/.test(lines[last - 1])) {
        last -= 1;
      }

      tables.push([first, last]);
      first = next - 1;
    }

    return { lines, tables };
  }

  return {
    file,
    print: toToml,
    read(text, name) {
      const { lines, tables } = findTables(text, name);

      return tables.length === 0 ? null : tables.map(([first, last]) => `${lines.slice(first, last).join('\n')}\n`).join('\n');
    },
    replace(text, name, content) {
      const { lines, tables } = findTables(text, name);

      if (tables.length === 0) {
        if (content === null) {
          return text;
        }

        return text?.trim() ? `${lines.join('\n').trimEnd()}\n\n${content}` : content;
      }

      for (const [index, [first, last]] of [...tables.entries()].reverse()) {
        const isReplaced = index === 0 && content !== null;
        // The empty line above a deleted table came with it.
        const start = !isReplaced && first > 0 && lines[first - 1].trim() === '' ? first - 1 : first;

        lines.splice(start, last - start, ...(isReplaced ? content.trimEnd().split('\n') : []));
      }

      const result = lines.join('\n').replace(/^\n+/, '');

      return result.trim() === '' ? null : result;
    },
  };
}

const SETTINGS_FILES = {
  claude: createJsonFile('.mcp.json', 'mcpServers', server => toJson(server, name => `\${${name}}`, { type: 'http' })),
  opencode: createJsonFile('opencode.json', 'mcp', toOpencode),
  codex: createTomlFile('.codex/config.toml'),
  cursor: createJsonFile('.cursor/mcp.json', 'mcpServers', server => toJson(server, name => `\${env:${name}}`, {})),
};

export const findSettingsFile = file => Object.values(SETTINGS_FILES).find(settings => settings.file === file);

// Returns { settings, name, content } for each server of each agent. A server of the project replaces one with the same name.
export function listServers({ sets, servers }, agents) {
  const all = { ...Object.assign({}, ...sets.map(set => SERVER_SETS[set])), ...servers };

  return agents.filter(agent => Object.hasOwn(SETTINGS_FILES, agent)).flatMap(agent => {
    const settings = SETTINGS_FILES[agent];

    return Object.entries(all).map(([name, server]) => ({ settings, name, content: settings.print(name, server) }));
  });
}
