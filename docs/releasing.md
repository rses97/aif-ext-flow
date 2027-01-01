# Releasing

A release gives the accepted work a version, a changelog, a tag and a page on the host. Only a person decides about a
release. The script `release.mjs` does the work, or `/aif-flow release` and `/aif-flow hotfix <text>` guide you through it.

```sh
release=".ai-factory/extensions/aif-ext-flow/scripts/release.mjs"
node $release status
```

`status` shows the last release, the open branches and the next command. The commands work in the flows `staged` and
`simple`, and need a remote with the name `origin`.

## Before the first release

Write the files with the version of your product into `.ai-factory/flow.yaml`:

```yaml
release:
  version_files: [package.json, package-lock.json]
```

Each file needs one line with the version, for example `version = "1.2.3"`, `"version": "1.2.3"` or
`__version__ = "1.2.3"`. A text file that contains only the version is also possible. Without a file, a release has only the
changelog and the tag.

The first release needs its version: `node $release start --version 1.0.0`. If your project already has releases, make sure
that the last one has a tag of the form `v1.2.3`.

## A release

| Step | Command | Who |
| --- | --- | --- |
| 1. Create the branch | `node $release start` | |
| 2. Test the branch, and correct errors in it | | you |
| 3. Write the version and the changelog | `node $release cut` | |
| 4. Push the branch, and create a merge request into the production branch | `git push --set-upstream origin <branch>` | you |
| 5. Merge it: with a merge commit, as one commit, or as new commits | | you |
| 6. Complete the release | `node $release finish`, then `finish --yes` | you agree to each step |

**`start`** reads the commits after the last tag and selects the version: a change that is not compatible gives a major
version, `feat` a minor one, and `fix`, `perf` and `revert` a patch. `--version` selects a different one. It also shows the
commits without a correct type, because the changelog does not contain them.

- In `staged`, the branch is `rc/v<version>`, from the newest integration branch. In `simple`, it is
  `chore/release-v<version>`, from the newest main branch.
- Test this branch, and not `qa`. `qa` can contain work that is not in the release.

**`cut`** writes the version files and `CHANGELOG.md`, and makes the commit `chore: release v<version>`. It makes no tag.
After a correction on the branch, run it again. If it fails, the branch stays as it was.

**`finish`** shows its steps first, and changes nothing. With `--yes`, it does them:

1. It creates the tag `v<version>` on the commit of the merge, and pushes it.
2. In `staged`, it creates the integration branch and `qa` again from the production branch. **This deletes the old content of
   `qa`.**
3. It deletes the merged release branch, on this computer and in `origin`.
4. It creates the release page with `gh` or `glab`, if `git.host` is not `none`.

If the integration branch has work that is not in the release, `finish` stops before the first step. Run it with `--keep`. Then
it merges the production branch into the integration branch and `qa`, and deletes nothing in them.

## A hotfix

| Step | Command |
| --- | --- |
| 1. Create the branch `hotfix/<text>` from the production branch | `node $release hotfix <text>` |
| 2. Correct the error, and make the commits. `/aif-flow hotfix <text>` does this with a plan and a review | |
| 3. Write the version and the changelog | `node $release cut` |
| 4. Push the branch. A person merges it into the production branch | |
| 5. Complete the hotfix | `node $release finish --hotfix`, then with `--yes` |

`finish --hotfix` merges the production branch into the integration branch and `qa`, and does not create them again.

If a release branch is open, `hotfix` shows a warning. After the hotfix, merge the production branch into the release branch,
and run `cut` there again. `cut` refuses a branch that does not contain the newest production branch.

## After a stop

Each command reads the facts from Git and `origin` again. Run the same command again, and it does only the missing steps.

| Problem | What to do |
| --- | --- |
| `start` says that a release is open | select its branch and run `cut`, or delete the branch |
| `start` says that a release has no tag | run `finish` |
| `finish` says that the tag exists on a different commit | find out who made the tag. Delete it only when nobody uses it |
| `finish` cannot create the release page | correct the access of `gh` or `glab`, and run `finish --yes` again |
| `finish` cannot merge into a shared branch | make the merge on a work branch, create a merge request, and run `finish` again |
| The host does not permit the push to a shared branch | give yourself the right, or ask a person who has it |
| The changelog has an error | correct it on the release branch after `cut`, before the merge |

## The changelog

- It contains `feat`, `fix`, `perf` and `revert`, and each change that is not compatible. Other types are for developers.
- A commit with the line `Changelog: skip` at its end is not in it. Use the line for a correction of work that users never
  had. The fix commits of `/aif-flow` have it.
- With `git.tools: packages`, release-it writes the section, with links to the commits. In each other case, a script of the
  extension writes it, without links.

The package release-it needs Node 22.22.2 or later in version 22, 24.15.0 or later in version 24, or version 26. An older
version 22 shows a warning during the install.

## Limits

- A deployment is not a part of these commands.
- The script does not wait for CI. Make sure that the checks passed before you merge and before `finish --yes`.
- In `simple`, other work can enter the main branch between `cut` and the merge. It is then in the release, but not in the
  changelog. `finish` shows such commits. To prevent this, let the host require a branch that is up to date.
