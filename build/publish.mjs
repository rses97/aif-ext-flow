// Writes the extension files of the current commit to the branch "dist" of the remote "origin".
// Users install from that branch, so they do not get the tests and the documentation.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isExtensionFile } from './extension-files.mjs';

const DIST_BRANCH = 'dist';
const temp = mkdtempSync(path.join(tmpdir(), 'aif-ext-flow-publish-'));
// A separate index lets Git build the new tree without a change in the working folder.
const env = { ...process.env, GIT_INDEX_FILE: path.join(temp, 'index') };

function git(args, input) {
  return execFileSync('git', args, { env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'] }).trim();
}

function findPublishedCommit() {
  if (!git(['ls-remote', 'origin', `refs/heads/${DIST_BRANCH}`])) {
    return null;
  }

  git(['fetch', '--quiet', '--depth', '1', 'origin', `refs/heads/${DIST_BRANCH}`]);

  return git(['rev-parse', 'FETCH_HEAD']);
}

try {
  const entries = git(['ls-tree', '-r', '-z', '--full-tree', 'HEAD']).split('\0').filter(Boolean)
    .filter(entry => isExtensionFile(entry.slice(entry.indexOf('\t') + 1)));
  // "ai-factory flow update" deletes each file of an older version that is not in this list.
  const list = entries.map(entry => entry.slice(entry.indexOf('\t') + 1));
  const listHash = git(['hash-object', '-w', '--stdin'], `${JSON.stringify(list, null, 2)}\n`);

  entries.push(`100644 blob ${listHash}\tfiles.json`);
  git(['update-index', '-z', '--index-info'], entries.map(entry => `${entry}\0`).join(''));
  const tree = git(['write-tree']);

  const parent = findPublishedCommit();

  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) {
    console.log(`The branch "${DIST_BRANCH}" already has these files.`);
  } else {
    const { version } = JSON.parse(git(['show', 'HEAD:extension.json']));
    const message = `build: publish ${version} from ${git(['rev-parse', '--short', 'HEAD'])}`;
    const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message]);

    git(['push', '--quiet', 'origin', `${commit}:refs/heads/${DIST_BRANCH}`]);
    console.log(`Published ${version} to the branch "${DIST_BRANCH}" (${entries.length} files).`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
