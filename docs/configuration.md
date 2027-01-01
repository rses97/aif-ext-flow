# Configuration

The file `.ai-factory/flow.yaml` contains the settings of the workflow. The project owns this file, and an update of the
extension does not change it. Commit it, so all developers and agents use the same settings.

- To change settings with questions, run `ai-factory flow init`. It keeps your comments.
- To examine the file, run `ai-factory flow`. An error names the line and the key, for example
  `.ai-factory/flow.yaml:2: "git.flw" is not a known key.`
- All keys are optional, unless the tables say "necessary". A key that is not in the file has its default value.
- `.ai-factory/config.yaml` is a different file. It contains the settings of ai-factory, for example the language and the
  folders for plans.

The column "Used" shows who uses a setting:

- "yes": a command or a script uses the setting.
- "agents": an agent reads the setting as an instruction, and no script makes sure that the agent obeys it.

## Example

```yaml
git:
  flow: staged
  branches: { production: main, integration: integration, qa: staging }
  host: github
checks:
  - { name: test, run: 'make test', proves: behaviour }
  - { name: lint, run: 'make lint', proves: style }
areas:
  frontend:
    paths: ['apps/web/**']
    skills: [web-forms]
    checks:
      - { name: test, run: 'cd apps/web && npm test', proves: behaviour }
skills:
  - { name: diagrams, when: a page explains a flow or a structure, paths: ['docs/**'] }
rules:
  max_lines: 150
mcp:
  sets: [docs]
  servers:
    tracker: { url: 'https://mcp.example.com/mcp', token: TRACKER_TOKEN }
finish:
  - instruction: Add a line to the user guide when the behaviour changes.
  - run: make docs
auto:
  fix_rounds: 3
  budget: 10
```

## `git`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `git` | The branches, the tools and the permissions. | | |
| `git.flow` | `staged`: production, integration and test branches. `simple`: one main branch and short branches. `own`: your names and your rule file. [Git flow](git-flow.md) describes them. | `staged` | yes |
| `git.branches` | The names of the branches for each role. In `staged`, each role needs a different name. In `simple`, only `production` has an effect. | | yes |
| `git.branches.production` | The branch with the released work. | `main` | yes |
| `git.branches.integration` | The branch with the accepted work. | `integration` | yes |
| `git.branches.qa` | The disposable branch for tests. `null` means that the project does not have one. | `staging` | yes |
| `git.rules` | The file with your branch rules. It is necessary when `git.flow` is `own`. | `null` | agents |
| `git.branch_names` | `conventional` for Conventional Branch, or a regular expression that each new name must match. | `conventional` | yes |
| `git.ticket_case` | `lower` changes a ticket key in a branch name to lowercase letters. `keep` does not change it. | `lower` | yes |
| `git.tools` | The tools for commit messages. `packages`: commitlint and lefthook. `builtin`: a script with fewer rules. `own`: the project has its own tools. `none`: no tools. | `packages` | yes |
| `git.hook_manager` | Who manages the Git hooks. `auto`: the project, if its files show a different hook manager, and if not, the extension. `extension`: the extension. `project`: the project, and you add one command to your hook. | `auto` | yes |
| `git.host` | The server for merge requests and release pages: `github`, `gitlab` or `none`. | `none` | agents |
| `git.push` | `true` permits an agent to push a work branch. | `false` | agents |
| `git.draft_request` | `true` permits an agent to create a draft merge request. It needs `git.push: true`. | `false` | agents |

`ai-factory flow init` reads the host and the main branch from the repository, so its first values can be different from
the default values. If this computer already has a Git hook or the setting `core.hooksPath`, it writes
`hook_manager: project`.

After a change of `git.tools` or `git.hook_manager` by hand, run `ai-factory flow init`, and then the
[install command](git-flow.md#install-on-each-computer) on each computer.

## `plans`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `plans` | The settings for the plans of the agents. | | |
| `plans.tracked` | `false` adds the plan files to `.gitignore`. `true` keeps them in Git. | `false` | yes |

After a change by hand, run `ai-factory flow init` or `ai-factory flow update`. The command then changes `.gitignore`. If
Git already contains a plan file, `.gitignore` has no effect on it, and you must run `git rm --cached` yourself.

## `checks`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `checks` | The commands that prove the work. They apply to the full repository. | empty | agents |
| `checks[].name` | A short name. It is necessary, and a list cannot contain a name two times. | | agents |
| `checks[].run` | The command. It starts in the root folder of the project. It is necessary. | | agents |
| `checks[].proves` | `behaviour` for a check that shows that the code works: tests, types or a build. `style` for a check of the format. It is necessary. | | agents |

A `style` check alone does not prove a task. The mode `auto` does not start in a project without a `behaviour` check.

## `areas`

An area is a part of one repository with its own rules, skills and checks, for example a frontend.
[Customization](customization.md) describes the rules of an area.

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `areas` | The areas, each with a name that you select. The name is also the folder of its rules, so it cannot contain `/`. | empty | |
| `areas.<name>.paths` | The files of the area, as patterns relative to the root folder. One pattern or more is necessary. | | agents |
| `areas.<name>.skills` | The skills that the flow uses only for this area. | empty | agents |
| `areas.<name>.checks` | The checks of the area, with the same keys as `checks`. They run in addition to the shared checks. The command starts in the root folder, thus it must contain `cd` if it needs a different folder. | empty | agents |

In a pattern, `*` is a part of one name, `**` is any number of folders, `?` is one character, and `{a,b}` is a choice. The
name of a folder selects all files in it. A pattern cannot exclude files. One file can be in more than one area.

## `skills`

The skills that an agent uses for the full repository. [Customization](customization.md#skills) describes where to put a skill.

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `skills` | The list of the skills. A list cannot contain a name two times. | empty | agents |
| `skills[].name` | The name of the skill. It is necessary. | | agents |
| `skills[].when` | The condition. The agent sees it in the list, and decides if it starts the skill. Without it, the agent always uses the skill. | `null` | agents |
| `skills[].paths` | The files that the skill applies to, with the patterns of an area. The list shows the skill only when one of these files changes. Without it, the skill applies to all files. | empty | agents |

When an area also contains the skill, the condition has no effect in this area.

## `rules`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `rules` | The settings for the rule files. | | |
| `rules.max_lines` | The maximum number of lines in one rule file. | `200` | yes |
| `rules.max_characters` | The maximum number of characters in each file that the agents read: a rule, `ARCHITECTURE.md` and its topics, `DESCRIPTION.md`, and a file in `skill-context/`. The spaces that align a table do not count. | `15000` | yes |
| `rules.max_agents_file_characters` | The maximum number of characters in `AGENTS.md`. Each session and each subagent reads this file, so its limit is smaller. | `6000` | yes |

`rules.mjs --check` reports a larger file. [Customization](customization.md#size-limits) describes what to do then.

## `mcp`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `mcp` | The MCP servers that the extension writes into the settings files of the agents. | | |
| `mcp.sets` | A list of `docs`, `browser` and `browser-diagnostics`. | empty | yes |
| `mcp.servers` | Your own servers, each with a name. A server with the name of a server from a set replaces it. | empty | yes |
| `mcp.servers.<name>.command` | The program of a local server. A server needs `command` or `url`. | `null` | yes |
| `mcp.servers.<name>.args` | The arguments of the program. Do not write a secret here. | empty | yes |
| `mcp.servers.<name>.env` | The names of the environment variables that the program gets. Do not write their values. | empty | yes |
| `mcp.servers.<name>.url` | The address of a remote server. | `null` | yes |
| `mcp.servers.<name>.token` | The name of the environment variable with the access token of a remote server. | `null` | yes |

After a change by hand, run `ai-factory flow init`, or `ai-factory flow update --no-download`.
[Customization](customization.md) describes the sets and the files.

## `finish`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `finish` | Your own steps after the review and before the last commit. If a command fails, there is no last commit. [How it works](how-it-works.md#your-own-steps) describes them. | empty | yes |
| `finish[].run` | A command. It starts in the root folder of the project. | | yes |
| `finish[].instruction` | An instruction for the agent. | | agents |

Each step contains `run` or `instruction`, but not both.

## `release`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `release` | The settings of the release commands. | | yes |
| `release.version_files` | The files that get the version in a release, relative to the root folder. [Releasing](releasing.md#before-the-first-release) describes the form of their lines. | empty | yes |

## `auto`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `auto` | The limits of the mode without questions. `auto: off` forbids the mode in this project. [Modes](modes.md) describes it. | | yes |
| `auto.fix_rounds` | The maximum number of corrections after a blocked gate, for each feature. | `3` | yes |
| `auto.budget` | The maximum cost of one run in US dollars. `null` means no limit. Only the start script for Claude Code uses it. | `null` | yes |
