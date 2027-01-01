// Writes the extension files of the current commit to the branch "dist" of the remote "origin".
// Users can install from that branch, and they do not get the tests and the documentation.
import { withDistTree } from './dist-tree.mjs';

const DIST_BRANCH = 'dist';

function findPublishedCommit(git) {
  if (!git(['ls-remote', 'origin', `refs/heads/${DIST_BRANCH}`])) {
    return null;
  }

  git(['fetch', '--quiet', '--depth', '1', 'origin', `refs/heads/${DIST_BRANCH}`]);

  return git(['rev-parse', 'FETCH_HEAD']);
}

withDistTree(({ git, tree, version, count }) => {
  const parent = findPublishedCommit(git);

  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) {
    console.log(`The branch "${DIST_BRANCH}" already has these files.`);

    return;
  }

  const message = `build: publish ${version} from ${git(['rev-parse', '--short', 'HEAD'])}`;
  const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message]);

  git(['push', '--quiet', 'origin', `${commit}:refs/heads/${DIST_BRANCH}`]);
  console.log(`Published ${version} to the branch "${DIST_BRANCH}" (${count} files).`);
});
