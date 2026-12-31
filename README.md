# aif-workflow

One workflow for AI agents: request → plan → code → check → review → commit → release. It is a private
extension of [ai-factory](https://github.com/lee-to/ai-factory) and does not depend on a language, a framework or a
product.

**Status: 0.1.0, phase 1 of 9.** The extension installs, updates and uninstalls. The skill `aif-flow` has no steps
yet, and the command `ai-factory flow` shows only the version. The design is in [docs/design.md](docs/design.md) and
the work order is in [docs/plan.md](docs/plan.md).

## Requirements

- Node 22 or later, and Git.
- ai-factory 2.25.0. The tests use only this version, and other versions are not tested.
- Read access to this private repository. Git must have credentials for it, for example from `gh auth login`.

## Install

Run these commands in the root folder of your project:

```sh
npm install --global ai-factory@2.25.0
ai-factory init
ai-factory extension add "https://github.com/rses97/aif-workflow.git#dist"
ai-factory flow
```

The last command shows the installed version.

The branch `dist` contains only the files of the extension. Without `#dist`, ai-factory copies the full repository into
your project, with the documentation and the tests. Later updates use the same branch.

Without the variable `GITHUB_TOKEN`, an install and an update show the warning "Failed to fetch extension manifest via
GitHub API" with status 404. The API does not show a private repository without a token. ai-factory then clones the
repository with the credentials of Git, and the command continues.

Commit `.ai-factory.json`, `.ai-factory/extensions/` and the skill folders of your agents. Thus other developers and
CI do not need access to this repository.

## Update

```sh
ai-factory extension update aif-workflow
```

- ai-factory installs the new files only when the version in `extension.json` is higher. To install the same version
  again, add `--force`.
- An update replaces the files of the extension, but it keeps a file that the new version does not have.

## Remove

```sh
ai-factory extension remove aif-workflow
```

This deletes the extension and its skills. The upstream skills and the files of your project stay.

## Development

```sh
npm ci
npm test
```

| Path | Content |
| --- | --- |
| `extension.json` | the manifest that ai-factory reads |
| `commands/` | the `ai-factory flow` command |
| `skills/` | the skills of the extension |
| `build/` | the script that writes the branch `dist` |
| `tests/*.test.mjs` | the tests |
| `tests/projects/` | four test projects: TypeScript, Python, empty, and a monorepo |
| `tests/support/` | functions and lists that the tests use |

- `install.test.mjs` installs, updates and removes the extension in each test project for four agents.
- `publish.test.mjs` makes sure that `dist` contains only the files of the extension.
- `upstream.test.mjs` shows that ai-factory has the functions that the design needs.
- `core.test.mjs` finds names of frameworks, languages, trackers and companies in the core. The list is in
  `tests/support/neutral-names.mjs`. The test examines each file that goes to `dist`.

After each push to `main`, CI runs the tests and then `build/publish.mjs`, which updates `dist`. Do not change `dist` by
hand. A new file or folder goes to `dist` automatically, unless `build/extension-files.mjs` excludes it.

Command modules must have the extension `.mjs`. ai-factory imports them directly, and the project of the user can use
CommonJS.
