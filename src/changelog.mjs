// Writes CHANGELOG.md, with release-it or with the code in this file, and reads it after the merge.
import { spawnSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readText } from './changes.mjs';
import { readLog, SECTIONS } from './commit-log.mjs';
import { INSTALL_COMMAND, TOOLS_FOLDER } from './tools.mjs';
import { UserError } from './user-error.mjs';
import { toTag } from './versions.mjs';

/** The path of the changelog, relative to the root folder of the project. */
export const CHANGELOG_FILE = 'CHANGELOG.md';

const TITLE = '# Changelog';
// The form of this extension, and also of release-it and similar tools: "## 1.2.3 (date)", "## [1.2.3](address) (date)".
const HEADING_PATTERN = /^#{1,3} \[?v?(\d+\.\d+\.\d+)\b.*$/gm;

function splitSections(text) {
  const matches = [...(text ?? '').matchAll(HEADING_PATTERN)];

  return matches.map((match, index) => ({ version: match[1], start: match.index, end: matches[index + 1]?.index ?? text.length }));
}

/**
 * @param {string | null} text - The content of the changelog.
 * @returns {string | null} The newest version in it.
 */
export const findNewestVersion = text => splitSections(text)[0]?.version ?? null;

/**
 * @param {string} text - The content of the changelog.
 * @param {string} version
 * @returns {string} The text about one version, without its heading.
 */
export function readNotes(text, version) {
  const section = splitSections(text).find(other => other.version === version);

  return section ? text.slice(section.start, section.end).replace(/^.*\n?/, '').trim() : '';
}

// A release commit can be made again after a correction, and then the old section must go.
function removeSection(text, version) {
  const section = splitSections(text).find(other => other.version === version);

  return section ? text.slice(0, section.start) + text.slice(section.end) : text;
}

const formatScope = scope => (scope ? `**${scope}:** ` : '');

function formatSection(title, lines) {
  return lines.length > 0 ? [`### ${title}`, '', ...lines, ''] : [];
}

function formatRelease(version, entries) {
  const date = new Date();
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(part => String(part).padStart(2, '0')).join('-');

  return [
    `## ${version} (${day})`, '',
    ...formatSection('⚠ BREAKING CHANGES', entries.filter(({ breaking }) => breaking).map(({ scope, breaking }) => `* ${formatScope(scope)}${breaking}`)),
    ...Object.entries(SECTIONS).flatMap(([type, title]) => (
      formatSection(title, entries.filter(entry => entry.type === type).map(({ hash, scope, text }) => `* ${formatScope(scope)}${text} (${hash.slice(0, 7)})`))
    )),
  ].join('\n').trim();
}

function writeBuiltin(project, { version, lastVersion }) {
  const text = readText(project, CHANGELOG_FILE) ?? '';
  const { entries } = readLog(project, lastVersion && toTag(lastVersion), 'HEAD');
  const older = text.replace(TITLE, '').trim();

  writeFileSync(path.join(project, CHANGELOG_FILE), `${[TITLE, formatRelease(version, entries), older].filter(Boolean).join('\n\n')}\n`);
}

function writeWithPackages(project, { version }) {
  const cli = path.join(project, TOOLS_FOLDER, 'node_modules/release-it/bin/release-it.js');
  const config = path.join(project, TOOLS_FOLDER, 'release-it.config.mjs');

  if (!existsSync(cli)) {
    throw new UserError(`The Git tools are not installed. Run "${INSTALL_COMMAND}".`);
  }

  const result = spawnSync(process.execPath, ['--no-warnings', cli, version, '--ci', '--config', config], { cwd: project, encoding: 'utf8' });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new UserError(`release-it failed. It needs a connection to "origin" and a new version of Node, and this is ${process.version}.\n${(result.stderr + result.stdout).trim()}`);
  }
}

/**
 * Adds the section of a version at the top of the changelog.
 * @param {string} project - The root folder of the project.
 * @param {{ tools: string }} settings - The group "git" of flow.yaml.
 * @param {{ version: string, lastVersion: string | null }} release - The new version, and the last one that has a tag.
 * @throws {UserError} When the packages are not installed, or release-it fails.
 */
export function writeChangelog(project, { tools }, release) {
  const text = readText(project, CHANGELOG_FILE);

  if (text !== null) {
    writeFileSync(path.join(project, CHANGELOG_FILE), removeSection(text, release.version));
  }

  if (tools === 'packages') {
    writeWithPackages(project, release);
  } else {
    writeBuiltin(project, release);
  }
}
