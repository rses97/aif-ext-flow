# Git flow

This page describes the branches, the commit messages and the Git tools. The settings are in the group
[`git`](configuration.md#git) of `.ai-factory/flow.yaml`.

The agents use the scripts on this page, and you can run them too. They need Node and Git, but not ai-factory. The
examples use this short form:

```sh
flow=.ai-factory/extensions/aif-workflow/scripts
node $flow/branch.mjs start feature/export-orders
```

## Select a flow

| Flow | For | Shared branches |
| --- | --- | --- |
| `staged` | a product with planned releases | `production`, `integration`, and `qa` if you want it |
| `simple` | a small project, or a project that releases often | one main branch |
| `own` | a project with different rules | your rule file describes them |

The names `production`, `integration` and `qa` are roles. `git.branches` gives each role the name of a real branch. The
scripts do not create a shared branch. If `integration` does not exist, a person must create it and push it.

### `staged`

```text
production   ──────────────────────────────── releases and hotfixes only, see releasing.md
integration  ──┬────────────────┬──────────── accepted work
feature/a      └── commits ── merge request
epic/orders    ──┬──────────────┬──────────── an epic, from integration
feature/b        └── commits ── one commit
```

- A work branch starts from the newest `integration`, and goes back to it with a merge request.
- `qa` is a disposable branch for tests. Never merge it into a different branch.
- An epic has its own branch. Its features start from the epic, and each feature goes back as one commit.
- After a merge the branch is used up. A correction gets a new branch.

### `simple`

- A work branch starts from the newest main branch, and goes back to it with a merge request.
- An epic is only a plan. Each feature has its own branch from the main branch. In the mode [`auto`](modes.md), the epic has
  the branch `epic/<text>`, because nobody merges the features during the run.

### `own`

- Write your rules in the file `git.rules`. `start` needs `--base`, because the script does not know your base.
- The epic commands and the release commands do not work.

## Start a branch

```sh
node $flow/branch.mjs start feature/ABC-12-export-orders
```

This gets the newest base from `origin`, creates `feature/abc-12-export-orders` from it, and selects the new branch. Your
local copy of the base does not change. The new branch has no upstream branch, so a push by accident cannot go to the
base.

The script refuses these states, and then it changes no branch:

| State | What to do |
| --- | --- |
| The working tree is not clean. A new file also counts | commit, stash or ignore the files |
| The name is incorrect | use a correct [name](#branch-names) |
| The branch exists, on this computer or in `origin` | use a new name |
| Git cannot read `origin`, so the base is possibly old | correct the connection, or add `--offline` to use the last known state |
| The local base has commits that `origin` does not have | move the work to its own branch, or push it |
| The epic does not contain the newest `integration` | run `refresh` |

- If the local base is only older than `origin`, there is no problem, because the script uses `origin`.
- Without a remote with the name `origin`, the script uses the local base.
- `start` does not accept `hotfix/`, `release/` and `rc/`. [Releasing](releasing.md) describes the commands for them.
- If the Git tools are not installed, `start` creates the branch and shows a message.

## Branch names

With `git.branch_names: conventional`, a name follows
[Conventional Branch 1.1.0](https://conventionalbranch.org/): a type, `/`, and a text.

- The types for work are `feature` or `feat`, `bugfix` or `fix`, and `chore`. The names of agents are also types: `ai`,
  `claude`, `codex`, `copilot` and `cursor`.
- The types for a release are `hotfix` and `release`. This workflow adds `epic` and `rc`.
- The text contains lowercase letters and digits, with single `-` or `.` between them.
- A ticket key at the start of the text gets lowercase letters. With `git.ticket_case: keep` it does not change, for
  example `feature/ABC-12-export`.

A regular expression in `git.branch_names` replaces all these rules, and the script does not change a ticket key then. In
the flow `staged`, the expression must also permit your `epic/` names.

`node $flow/branch.mjs check` examines the name of the current branch. Give a name to examine a different one.

`node $flow/branch.mjs push` pushes the selected work branch, if `git.push` is `true`. It refuses a shared branch, `hotfix/`,
`release/` and `rc/`.

These commands are for agents in the mode `auto`. They also refuse each branch that is not a work branch:

| Command | Result |
| --- | --- |
| `select <branch>` | selects a branch on this computer |
| `unstage <file>` | removes a file from the next commit. The file itself does not change |
| `commit` | makes a commit of the staged files. The standard input is the message. Hooks always run |
| `request --into <base>` | pushes the branch, and creates a draft request in the repository of `origin` with `gh` or `glab`. It needs `git.draft_request: true` and `git.host`. The standard input is the title, an empty line and the description |

## Work on an epic

`/aif-flow` uses these commands itself, and [How it works](how-it-works.md#epics) describes an epic. Use them yourself only
when you work without it.

These commands work only in the flow `staged`.

```sh
node $flow/branch.mjs start epic/orders
node $flow/branch.mjs start feature/order-list --epic epic/orders
# work, commit, run the checks
node $flow/branch.mjs squash feature/order-list --into epic/orders --message "feat: add the order list"
```

**Refresh.** When `integration` has new work, a feature cannot start from the epic until you refresh the epic:

```sh
node $flow/branch.mjs refresh epic/orders
```

This merges the newest `integration` into the epic, and then selects your branch again. If both change the same lines, the
script stops the merge, and the branches stay as they were. It names the files and the commands to correct them.

**Squash.** The script puts the feature into the epic as one commit. It does not push and does not delete the feature
branch. Before the commit it makes sure of these conditions:

- The feature contains the newest commit of the epic. Thus the epic gets exactly the files that your checks examined. If
  this is not so, merge the epic into the feature, and run the checks again.
- The feature on your computer is not older than its copy in `origin`.
- The message is correct. If a Git hook refuses the commit, the epic stays as it was.

The script does not run the checks of the project.

## Commit messages

A message follows [Conventional Commits](https://www.conventionalcommits.org/):

```text
fix(export): keep the order of the columns

The export used the order of the database.
```

- The types are `build`, `chore`, `ci`, `docs`, `feat`, `fix`, `perf`, `refactor`, `revert`, `style` and `test`.
- The first line has a maximum of 100 characters, and no full stop at its end.
- The second line is empty.
- `!` before the colon, or a line `BREAKING CHANGE: <text>` at the end, marks a change that is not compatible.
- Messages that Git or a host writes are also correct, for example `Merge branch ...` and `Revert "..."`. `fixup!` and
  `squash!` are correct too.

`node $flow/commits.mjs --message "fix: keep the order"` examines a text, and `--from main` examines each commit after
`main`.

## Git tools

| `git.tools` | What examines a message | Size on each computer |
| --- | --- | --- |
| `packages` | commitlint, with lefthook for the Git hook. release-it writes the changelog | about 80 MB in `.ai-factory/tools/node_modules/` |
| `builtin` | a script of the extension, with only the rules above. It also writes the changelog | none |
| `own`, `none` | nothing from the extension. Its script writes the changelog, if you use the release commands | none |

With `packages`, you can add rules in `.ai-factory/tools/commitlint.config.mjs`. The file then belongs to the project, and
an update does not change it. You can also add your own hooks to `lefthook.yml`, outside the marked block. The packages
support Node 22.12 or later.

### Install on each computer

Git does not copy hooks with a repository. Thus each developer runs this command one time, and again after a change of
the packages:

```sh
node $flow/tools.mjs install
```

- `tools.mjs status` shows what is not installed, and ends with exit code 1. `ai-factory flow` shows it too.
- With `packages`, a second working tree of `git worktree` needs its own install. Until then, the hook refuses each commit
  there and names this command.
- If the packages are deleted after the install, lefthook shows only a warning and the commit passes. A developer can also
  use `--no-verify`, or not install the hook. Thus examine the messages again [in CI](#ci).
- After a change of `git.tools`, run `ai-factory flow init`, and then the command above. It deletes the old hook and the
  old packages.

### A project with its own hook manager

The extension never replaces a hook manager. It looks for lefthook, husky, pre-commit, simple-git-hooks, overcommit,
captainhook, the Git setting `core.hooksPath`, and a `commit-msg` hook that somebody wrote by hand. If it finds one, the
wizard asks in the question "Git tools".

`git.hook_manager` contains the decision:

| Value | Meaning |
| --- | --- |
| `auto` | If the files of the project show a different manager, the project manages the hooks. If not, the extension does this |
| `project` | The project manages the hooks. Add one command to your hook `commit-msg` |
| `extension` | The extension manages the hook |

This is the command for your hook. `"$1"` is the file with the message, and some managers have a different name for it, for
example `{1}` in lefthook:

```sh
node .ai-factory/extensions/aif-workflow/scripts/commits.mjs --file "$1"
```

`tools.mjs status` reports an error until it finds this command in a known place. If the project is in a subfolder of the
repository, use `project` and start the command in the folder of the project.

## CI

CI is the only check that a developer cannot go around. These examples examine the commits, the title and the branch name
of a merge request. The title is important if your host uses it as the message of a squash commit. In the flow `staged`,
let the job run for merge requests to `integration` and to `production`.

With `git.tools: builtin`, delete the line `npm ci`.

GitHub, `.github/workflows/commits.yml`:

```yaml
name: Commits
on:
  pull_request:
    types: [opened, edited, reopened, synchronize]
permissions:
  contents: read
jobs:
  commits:
    runs-on: ubuntu-latest
    env:
      BASE: ${{ github.event.pull_request.base.sha }}
      BRANCH: ${{ github.head_ref }}
      TITLE: ${{ github.event.pull_request.title }}
      SCRIPTS: .ai-factory/extensions/aif-workflow/scripts
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0
      - uses: actions/setup-node@v7
        with:
          node-version: 24
      - run: npm ci --prefix .ai-factory/tools --ignore-scripts
      - run: node $SCRIPTS/commits.mjs --from "$BASE"
      - run: node $SCRIPTS/commits.mjs --message "$TITLE"
      - run: node $SCRIPTS/branch.mjs check "$BRANCH"
```

GitLab, in `.gitlab-ci.yml`:

```yaml
commits:
  image: node:24
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
  variables:
    GIT_DEPTH: 0
    SCRIPTS: .ai-factory/extensions/aif-workflow/scripts
  script:
    - npm ci --prefix .ai-factory/tools --ignore-scripts
    - node $SCRIPTS/commits.mjs --from "$CI_MERGE_REQUEST_DIFF_BASE_SHA"
    - node $SCRIPTS/commits.mjs --message "$CI_MERGE_REQUEST_TITLE"
    - node $SCRIPTS/branch.mjs check "$CI_MERGE_REQUEST_SOURCE_BRANCH_NAME"
```

- Do not write the title or the branch name directly into a command, because another person selects this text. The
  examples use variables in quotation marks.
- GitLab adds `Draft: ` to the title of a draft, so the job fails until the draft is ready.
- The branches of a bot, for example for dependency updates, possibly have a different name. Exclude them in the
  condition of the job.
- The examples did not run on these hosts. The tests examine only their YAML format, and run the scripts on a computer.
