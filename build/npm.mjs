// Publishes the extension files of the current commit as a package on npm. The commit must have the tag of its version, and
// it must be in "main".
// "--stage" sends the version to npm for approval, and the users do not get it before that. It needs npm 11.15.0.
// "--dry-run" shows the content of the package, needs no tag, and publishes nothing.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { withDistTree } from './dist-tree.mjs';

const { values: { 'dry-run': isDryRun, stage: isStaged } } = parseArgs({
  options: { 'dry-run': { type: 'boolean', default: false }, stage: { type: 'boolean', default: false } },
});
const command = isStaged ? ['stage', 'publish'] : ['publish'];

// On Windows, npm is a command file, and Node starts it only with a shell.
const npm = (args, options) => spawnSync('npm', args, { encoding: 'utf8', shell: process.platform === 'win32', ...options });

// npm answers with the error E404 before the first version of a package.
function isPublished(name, version) {
  const { status, stdout, stderr } = npm(['view', `${name}@${version}`, 'version']);

  if (status !== 0 && !stderr.includes('E404')) {
    throw new Error(`"npm view" failed.\n${stderr}`);
  }

  return status === 0 && stdout.trim() !== '';
}

function assertReleased(git, version) {
  const tag = `v${version}`;

  if (!git(['tag', '--points-at', 'HEAD']).split('\n').includes(tag)) {
    throw new Error(`The current commit does not have the tag ${tag}. Complete the release first, and select the tag.`);
  }

  // A tag alone is not sufficient, because it can be on a commit that nobody examined.
  git(['fetch', '--quiet', 'origin', 'refs/heads/main']);

  if (git(['rev-list', '--count', 'FETCH_HEAD..HEAD']) !== '0') {
    throw new Error('The current commit is not in the branch "main" of "origin", so it is not a release.');
  }
}

function publish({ git, name, version }) {
  if (!isDryRun) {
    assertReleased(git, version);
  }

  // npm never accepts the same version two times, so a second run must not fail.
  if (!isDryRun && isPublished(name, version)) {
    console.log(`npm already has ${name} ${version}.`);

    return;
  }

  const folder = mkdtempSync(path.join(tmpdir(), 'aif-ext-flow-npm-'));

  try {
    git(['checkout-index', '--all', `--prefix=${folder}/`]);
    const { status } = npm([...command, folder, '--access', 'public', ...(isDryRun ? ['--dry-run'] : [])], { stdio: 'inherit' });

    if (status !== 0) {
      throw new Error(`"npm ${command.join(' ')}" failed.`);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }

  if (isDryRun) {
    console.log('This was a trial. Nothing was published.');
  } else if (isStaged) {
    console.log(`${name} ${version} waits for approval on npm. Open "Staged Packages" on npmjs.com, and approve it.`);
  } else {
    console.log(`Published ${name} ${version} on npm.`);
  }
}

try {
  withDistTree(publish);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
