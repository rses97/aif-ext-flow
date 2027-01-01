// Builds the files that the users get. The branch "dist" and the npm package have the same content.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isExtensionFile } from './extension-files.mjs';

const REPOSITORY_URL = 'git+https://github.com/rses97/aif-ext-flow.git';
const README_FILE = 'build/package-readme.md';

const formatJson = value => `${JSON.stringify(value, null, 2)}\n`;

// npm compares "repository" with the repository that publishes from CI, so the address must be exact.
function createPackageFile({ name, version, description }) {
  return formatJson({
    name,
    version,
    description,
    keywords: ['ai-factory', 'aif-ext', 'ai-agents', 'workflow', 'skills'],
    license: 'MIT',
    author: 'Rostyslav Ses',
    repository: { type: 'git', url: REPOSITORY_URL },
    engines: { node: '>=22' },
  });
}

/**
 * Creates the files from the current commit, and gives them to a function.
 * @template Result
 * @param {(dist: { git: (args: string[], input?: string) => string, tree: string, name: string, version: string, count: number }) => Result} use -
 * "git" uses a separate index with the files, so the working folder does not change.
 * @returns {Result}
 */
export function withDistTree(use) {
  const temp = mkdtempSync(path.join(tmpdir(), 'aif-ext-flow-publish-'));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(temp, 'index') };
  const git = (args, input) => execFileSync('git', args, { env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }).trim();

  try {
    const manifest = JSON.parse(git(['show', 'HEAD:extension.json']));
    const getName = entry => entry.slice(entry.indexOf('\t') + 1);
    const added = { 'package.json': createPackageFile(manifest), 'README.md': `${git(['show', `HEAD:${README_FILE}`])}\n` };
    const addFile = (file, text) => `100644 blob ${git(['hash-object', '-w', '--stdin'], text)}\t${file}`;
    const entries = [
      ...git(['ls-tree', '-r', '-z', '--full-tree', 'HEAD']).split('\0').filter(entry => entry && isExtensionFile(getName(entry))),
      ...Object.entries(added).map(([file, text]) => addFile(file, text)),
    ];

    // "ai-factory flow update" deletes each file of an older version that is not in this list.
    entries.push(addFile('files.json', formatJson(entries.map(getName))));
    git(['update-index', '-z', '--index-info'], entries.map(entry => `${entry}\0`).join(''));

    return use({ git, tree: git(['write-tree']), name: manifest.name, version: manifest.version, count: entries.length });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
