// The MCP servers of each agent. A server is one part of a settings file, and the rest of the file belongs to the project.
import { createJsonFile } from './json-settings.mjs';
import { createTomlFile } from './toml-settings.mjs';

const createNpxServer = (...args) => ({ command: 'npx', args: ['-y', ...args], env: [] });

/** The servers of each set. The versions are exact, so all developers get the same server. An update of the extension changes them. */
export const SERVER_SETS = {
  docs: { context7: { url: 'https://mcp.context7.com/mcp', token: null } },
  browser: { playwright: createNpxServer('@playwright/mcp@0.0.88') },
  'browser-diagnostics': {
    'chrome-devtools': createNpxServer('chrome-devtools-mcp@1.17.0', '--no-usage-statistics', '--no-performance-crux'),
  },
};

// The settings files must not contain a secret, so each format gets a reference to a variable.
function toJsonServer({ command, args, env, url, token }, reference, remoteType) {
  if (url) {
    return { ...remoteType, url, ...(token ? { headers: { Authorization: `Bearer ${reference(token)}` } } : {}) };
  }

  const variables = Object.fromEntries(env.map(name => [name, reference(name)]));

  return { command, ...(args.length > 0 ? { args } : {}), ...(env.length > 0 ? { env: variables } : {}) };
}

// Version 2 of opencode has the servers in "mcp.servers", but it also reads this form. Version 1 reads only this form.
function toOpencodeServer(server) {
  const { command, args = [], env, ...remote } = toJsonServer(server, name => `{env:${name}}`, { type: 'remote' });

  return command ? { type: 'local', command: [command, ...args], ...(env ? { environment: env } : {}) } : remote;
}

// opencode adds this key itself at its first start. Then the working tree is not clean, and no work can start.
const OPENCODE_KEYS = { $schema: 'https://opencode.ai/config.json' };

const SETTINGS_FILES = {
  claude: createJsonFile('.mcp.json', 'mcpServers', server => toJsonServer(server, name => `\${${name}}`, { type: 'http' })),
  opencode: createJsonFile('opencode.json', 'mcp', toOpencodeServer, OPENCODE_KEYS),
  codex: createTomlFile('.codex/config.toml'),
  cursor: createJsonFile('.cursor/mcp.json', 'mcpServers', server => toJsonServer(server, name => `\${env:${name}}`, {})),
};

/** The settings files with the MCP servers of all agents. */
export const MCP_FILES = Object.values(SETTINGS_FILES).map(({ file }) => file);

/**
 * @param {string} file - A path, relative to the root folder of the project.
 * @returns {object | undefined} The functions for this settings file.
 */
export const findSettingsFile = file => Object.values(SETTINGS_FILES).find(settings => settings.file === file);

/**
 * Lists each server of each agent. A server of the project replaces one with the same name.
 * @param {{ sets: string[], servers: object }} mcp - The group "mcp" of flow.yaml.
 * @param {string[]} agents - The agents of the project.
 * @returns {{ settings: object, name: string, content: string }[]}
 */
export function listServers({ sets, servers }, agents) {
  const all = { ...Object.assign({}, ...sets.map(set => SERVER_SETS[set])), ...servers };

  return agents.filter(agent => Object.hasOwn(SETTINGS_FILES, agent)).flatMap(agent => {
    const settings = SETTINGS_FILES[agent];

    return Object.entries(all).map(([name, server]) => ({ settings, name, content: settings.formatServer(name, server) }));
  });
}
