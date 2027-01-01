// The settings of release-it. It writes only the changelog, and "release.mjs" does all other steps of a release.
// An update of the extension replaces this file, unless you change it.
import { spawnSync } from 'node:child_process';

const hasOrigin = spawnSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).stdout.includes('://');
// A correction of work that is not released has this line, and users do not need it.
const commits = { ignore: /^Changelog: *skip *$/im };

export default {
  git: { commit: false, tag: false, push: false, requireCleanWorkingDir: false, requireUpstream: false, tagName: 'v${version}' },
  npm: false,
  github: { release: false },
  gitlab: { release: false },
  plugins: {
    '@release-it/conventional-changelog': {
      infile: 'CHANGELOG.md',
      preset: { name: 'conventionalcommits' },
      commitsOpts: commits,
      gitRawCommitsOpts: commits,
      context: { linkCompare: hasOrigin, linkReferences: hasOrigin },
    },
  },
};
