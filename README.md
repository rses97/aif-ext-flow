# aif-ext-flow

One workflow for AI agents: request → plan → code → check → review → commit → release. It is a private
extension of [ai-factory](https://github.com/lee-to/ai-factory) and does not depend on a language, a framework or a
product.

**Status: version 1.0.0.** Complete requests were tested only with Claude Code. [docs/plan.md](docs/plan.md) shows what is not
tested. The extension installs, updates and uninstalls, and a wizard sets up a project. The
agents get the rules, the skills and the checks for the files that they change. Scripts create
correct branches and examine commit messages. The skill `aif-flow` guides one request from the plan to the commits. A large
request becomes an epic with several features. Release commands write the version, the changelog, the tag and the release
page. The mode `auto` does a request without questions, and ends with a report.
The design is in [docs/design.md](docs/design.md) and the work order is in [docs/plan.md](docs/plan.md).

| Page | Content |
| --- | --- |
| [Getting started](docs/getting-started.md) | install, set up, update and remove |
| [How it works](docs/how-it-works.md) | the skill `aif-flow`: its steps, the gates, and how to continue after a stop |
| [Modes](docs/modes.md) | the normal mode, and the mode `auto` without questions |
| [Customization](docs/customization.md) | rules, areas, skills, lessons, MCP servers and hooks |
| [Git flow](docs/git-flow.md) | branches, epics, commit messages, Git tools and CI |
| [Releasing](docs/releasing.md) | releases and hotfixes, and what to do after a stop |
| [Upgrade ai-factory](docs/upgrading-ai-factory.md) | for the developers of the extension: how to use a new version of ai-factory |
| [Configuration](docs/configuration.md) | each key of `.ai-factory/flow.yaml` |

## Requirements

- Node 22 or later, and Git.
- ai-factory 2.25.0. The tests use only this version, and other versions are not tested.

## Install

Run these commands in the root folder of your project:

```sh
npm install --global ai-factory@2.25.0
ai-factory init --agents claude --config
ai-factory extension add aif-ext-flow
```

Then start `/aif` in your agent. It describes the project for all other skills, so do not omit it. At the end, run:

```sh
ai-factory flow init
```

If the project already uses ai-factory, do not run `ai-factory init` again. The last command installs the upstream skills
that the project does not have, and shows all changes before it writes. [Getting started](docs/getting-started.md) describes each step.

### From this repository

The branch `dist` has the same files as the package on npm, and it also has the changes that are not released yet. You need read
access to this private repository, for example from `gh auth login`:

```sh
ai-factory extension add "https://github.com/rses97/aif-ext-flow.git#dist"
```

Without `#dist`, ai-factory copies the full repository into your project, with the documentation and the tests. Later updates use
the same source. To change the source, run `extension add` with the other one, and then `ai-factory flow update`.

Without the variable `GITHUB_TOKEN`, an install and an update from `dist` show the warning "Failed to fetch extension manifest via
GitHub API" with status 404. The API does not show a private repository without a token. ai-factory then clones the
repository with the credentials of Git, and the command continues.

## Update

```sh
ai-factory flow update
```

This installs the newest version, and then updates the files of the extension in the project. It asks before it
replaces a file that you changed, and it never changes `flow.yaml` or your rules. If the project does not have all upstream
skills, the update installs all of them again, and this replaces your changes in their files.

## Remove

```sh
ai-factory extension remove aif-ext-flow
```

This deletes the extension and its skills `aif-flow`, `lplan` and `grilling`. The upstream skills, the files of your project, and the files that `flow
init` wrote stay.

## Development

```sh
npm ci
npm test
```

| Path | Content |
| --- | --- |
| `extension.json` | the manifest that ai-factory reads |
| `commands/` | the `ai-factory flow` command |
| `scripts/` | the scripts that the agents run in a project. They need only Node and Git |
| `src/` | the code of the command and the scripts |
| `guides/` | instructions that an agent reads only when it needs them |
| `injections/` | the text that the extension adds to an upstream skill |
| `templates/` | the texts that the extension writes into a project |
| `third-party/` | the YAML parser in one file, with its licence |
| `skills/` | the skills of the extension. `lplan` and `grilling` come from other authors, with their licences. Do not change their text |
| `build/` | the scripts that write the branch `dist`, the npm package and the YAML parser, and the readme of the package |
| `LICENSE`, `THIRD-PARTY.md` | the licence of the extension, and the list of the parts from other authors |
| `CLAUDE.md` | the rules for agents that work in this repository |
| `.claude/skills/` | the skills that `CLAUDE.md` names. They are for the developers, and the users of the extension do not get them |
| `tests/*.test.mjs` | the tests |
| `tests/projects/` | four test projects: TypeScript, Python, empty, and a monorepo |
| `tests/support/` | functions and lists that the tests use |

- `install.test.mjs` installs, updates and removes the extension in each test project for four agents.
- `init-*.test.mjs`, `wizard.test.mjs` and `update-*.test.mjs` run the commands in temporary projects.
- `rules.test.mjs` tests the search for rules in the monorepo, and `mcp.test.mjs` the settings files of the agents.
- `branch-*.test.mjs` test the branch script in each flow, with a local remote.
- `git-tools-*.test.mjs` run the same tests for both values of `git.tools`. The packages come from the npm registry.
- `hooks.test.mjs` and `init-tools.test.mjs` test the Git hook, and a project with its own hook manager.
- `flow-script.test.mjs` tests the state and the sequence of the steps, and `gate-result.test.mjs` the result of a gate.
- `epic.test.mjs` tests an epic with three features in the flows `staged` and `simple`.
- `release-builtin.test.mjs` and `release-packages.test.mjs` run the same releases and hotfixes with both tools, and
  `release-steps.test.mjs` tests the recovery after a stop. The remote is local, and the host is a small program.
- `auto.test.mjs` tests the limits, the blocked work and the report of an autonomous run. A small program replaces Claude Code.
- `flow-skill.test.mjs` fails when an upstream skill loses a function that the guides or the files in `injections/` use.
- `shared-skills.test.mjs` tests the links to the skills in `.agents/skills/`.
- `agent-hook.test.mjs` tests the hook in the settings of Claude Code.
- `config.test.mjs` tests the reader and the writer of `flow.yaml`.
- `documentation.test.mjs` fails when a key or a question has no description.
- `npm.test.mjs` publishes the package to a small local registry, installs and updates it, and examines the licences.
- `publish.test.mjs` makes sure that `dist` contains only the files of the extension.
- `upstream.test.mjs` shows that ai-factory has the functions that the design needs.
- `core.test.mjs` finds names of frameworks, languages, trackers and companies in the core. The list is in
  `tests/support/neutral-names.mjs`. The test examines each file that goes to `dist`.

To release a new version, use the release commands of the extension in this repository. `.ai-factory/flow.yaml` has their settings:

```sh
node scripts/release.mjs start
node scripts/release.mjs cut
git push --set-upstream origin <branch>   # then create a pull request, and merge it after CI passed
node scripts/release.mjs finish           # shows the steps. "--yes" does them
```

Run `finish` only after CI published `dist` for the merged commit. [Releasing](docs/releasing.md) describes each step.

After each push to `main`, CI runs the tests and then `build/publish.mjs`, which updates `dist`. Do not change `dist` by
hand. A new file or folder goes to `dist` automatically, unless `build/extension-files.mjs` excludes it.

### npm

CI publishes the package when a release creates the tag `v<version>`, if the variable `NPM_PUBLISH` of the repository is `true`.
npm accepts each version only one time, and a deletion has strict limits. `npm deprecate` marks an incorrect version.

Before that, do these steps one time:

1. Select the tag of the release: `git switch --detach v<version>`. Log in with `npm login`, and run `node build/npm.mjs`.
   `node build/npm.mjs --dry-run` shows the content first, and publishes nothing.
2. In the settings of the package on npm, add a trusted publisher: GitHub Actions, the repository `rses97/aif-ext-flow`, and the
   workflow `test.yml`, and the environment `npm`. Then CI needs no token.
3. In the settings of the repository on GitHub, create the environment `npm`. Permit only tags `v*`, and add yourself as a
   necessary reviewer. Also add a rule that limits who can create tags `v*`. GitHub offers some of these rules for a private
   repository only in a paid plan. Without them, each person with write access can publish.
4. Set the variable: `gh variable set NPM_PUBLISH --body true`.

The package is public, also when this repository is private. Do not write private names or addresses into a file of the extension.

Rules for a new file in `dist`:

- A part of a different author needs its licence text, and a line in `THIRD-PARTY.md`. Do not copy a part without a licence.
- The name `.gitignore` is not possible, because npm removes it. Name a template `gitignore`.
- A module must have the extension `.mjs`. ai-factory imports it directly, and the project of the user can use CommonJS.
- Do not use the folder names `build`, `dist`, `lib` or `vendor`. Many projects ignore them in Git, but they must
  commit the extension.

`src/mcp.mjs` contains the exact versions of the MCP servers, and `templates/tools/package.json` the versions of the Git
tools. Examine them before each release. After a change of a Git tool, run `npm install --package-lock-only` in
`templates/tools/`.

After a change of the `yaml` version in `package.json`, run `npm run third-party`.

## Licence

MIT. `THIRD-PARTY.md` lists the parts of other authors, with their licences.
