# Getting started

This page installs the workflow in one project, new or existing. You need Node 22 or later, Git, and read access to this
private repository.

## 1. Install

Run these commands in the root folder of the project:

```sh
npm install --global ai-factory@2.25.0
ai-factory init --agents claude --skills aif-plan,aif-implement,aif-verify,aif-review,aif-commit,aif-fix --config
ai-factory extension add "https://github.com/rses97/aif-workflow.git#dist"
```

- If the project already uses ai-factory, do not run `ai-factory init` again. A new run replaces your changes in the
  files of the upstream skills.
- For other agents, use a list, for example `--agents claude,codex`. The names are `claude`, `opencode`, `codex` and
  `cursor`. The wizard can also change this later.
- The warning "Failed to fetch extension manifest via GitHub API" is normal for a private repository.

## 2. Set up the project

```sh
ai-factory flow init
```

The wizard shows all values on one screen. It finds some of them in the project: the check commands, the main branch and
the host.

- Enter accepts all values.
- A number changes one item.
- `d` asks each item, one at a time.
- `q` stops, and no file changes.

Then the wizard shows each file that it will create or change, with the lines. It writes only after you agree. If you
stop before that, no file changes.

| Question | What it decides | Files |
| --- | --- | --- |
| Agents | The programs that get the skills. | the skill folders |
| Skills | The minimum for the flow, all, or your own list. | the skill folders |
| Git flow | The branches that work goes through. | only `flow.yaml` |
| Branch names | The rule for the name of a new branch. | only `flow.yaml` |
| Git tools | The tools for commit messages and versions. | only `flow.yaml` |
| Host | The server for merge requests. | only `flow.yaml` |
| Checks | The commands that prove the work. | only `flow.yaml` |
| Areas | Parts of one repository with their own rules and checks. | only `flow.yaml` |
| MCP servers | Additional tools for the agents. | the MCP settings file of each agent |
| Plans in Git | If the plans of the agents are in the history. | `.gitignore` |
| Limits for "auto" | The limits of the mode without questions. | only `flow.yaml` |
| Push | If an agent can push a work branch. | only `flow.yaml` |

An asterisk (`*`) marks an answer that this version only records. [Configuration](configuration.md) describes each
value.

The wizard finds commands only in `package.json` and `composer.json`. For other projects, type them in the question
"Checks", for example `make test`.

### Without questions

```sh
ai-factory flow init --defaults
```

This accepts all values and asks nothing, for example in CI. It never replaces a file that you changed.

## 3. Commit

Commit `.ai-factory.json`, `.ai-factory/`, `AGENTS.md`, `CLAUDE.md`, `.gitignore`, the skill folders of your agents, and
the MCP settings files, if you selected a server.
Then other developers and CI get the same setup, and they do not need access to this repository.

Make sure that your `.gitignore` does not exclude `.ai-factory/extensions/`.

## 4. Start to work

The entry `/aif-flow` is not available in this version. Use the upstream skills in this sequence:

1. `/aif-plan <request>`
2. `/aif-implement`
3. `/aif-verify`
4. `/aif-review`
5. `/aif-commit`

Codex uses `$` and not `/`, for example `$aif-plan`.

The agents read the rules of your project before they change code. [Customization](customization.md) describes how to
write rules, and how to add areas, skills and MCP servers.

## Which files belong to whom

| File | Owner | On update |
| --- | --- | --- |
| `.ai-factory/flow.yaml`, `rules/`, `areas/`, `skill-context/<skill>/` in `.ai-factory/` | the project | not changed |
| `global-skill-context.md` and `build-skill-context.md` in `.ai-factory/skill-context/` | the extension | replaced |
| The MCP servers from `mcp` in `flow.yaml`, in the settings file of each agent | the extension | only these servers are replaced |
| The block between the `aif-workflow` marks in `AGENTS.md` and `.gitignore` | the extension | only the block is replaced |
| `CLAUDE.md` | the project | not changed. Only `flow init` adds the line `@AGENTS.md`, if it is not there |
| `.ai-factory/flow-files.json` | the extension | replaced. It lets an update find your changes |

## Update

```sh
ai-factory flow update
```

The command installs the newest version, shows the changes in the files of the project, and asks.

- If you changed a file of the extension, the command shows the difference and asks about this file. If you keep your
  version, the file belongs to the project, and later updates do not change it. To get the version of the extension
  again, run `ai-factory flow init`.
- The command deletes a file that the new version does not have.
- `--defaults` asks nothing and keeps each file that you changed.
- `--no-download` uses the installed version. Run it after `ai-factory extension update`.

If you stop after the download, the extension is new but the files of the project are old. Run
`ai-factory flow update --no-download` to continue.

**From version 0.1.0:** that version does not have this command. Run `ai-factory extension update aif-workflow --force`,
and then `ai-factory flow init`.

## Remove

```sh
ai-factory extension remove aif-workflow
```

This deletes the extension, its skill, and its text in `aif-review`. Delete these parts yourself, if you do not need
them: the block in `AGENTS.md` and `.gitignore`, the MCP servers, `flow.yaml`, `flow-files.json`, and in
`skill-context/` the files `global-skill-context.md` and `build-skill-context.md`.

The block in `AGENTS.md` names a script of the extension. If you keep the block, agents get an error from this command.
