# Configuration

The file `.ai-factory/flow.yaml` contains the settings of the workflow. The project owns this file, and an update of the
extension does not change it. Commit it, so all developers and agents use the same settings.

- To change settings with questions, run `ai-factory flow init`. It keeps your comments.
- To examine the file, run `ai-factory flow`. An error names the line and the key, for example
  `.ai-factory/flow.yaml:2: "git.flw" is not a known key.`
- All keys are optional, unless the tables say "necessary". A key that is not in the file has its default value.
- `.ai-factory/config.yaml` is a different file. It contains the settings of ai-factory, for example the language and the
  folders for plans.

**Version 0.2.0 only records some settings.** The scripts that use them come in later versions. The column "Used" shows
this. A setting with "agents" is an instruction that an agent reads, and no script makes sure that the agent obeys it.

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
    checks:
      - { name: test, run: 'cd apps/web && npm test', proves: behaviour }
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
| `git.flow` | `staged`: production, integration and test branches. `simple`: one main branch and short branches. `own`: your names and your rule file. | `staged` | later |
| `git.branches` | The names of the branches for each role. In `staged`, each role needs a different name. In `simple`, only `production` has an effect. | | later |
| `git.branches.production` | The branch with the released work. | `main` | later |
| `git.branches.integration` | The branch with the accepted work. | `integration` | later |
| `git.branches.qa` | The disposable branch for tests. `null` means that the project does not have one. | `staging` | later |
| `git.rules` | The file with your branch rules. It is necessary when `git.flow` is `own`. | `null` | later |
| `git.branch_names` | `conventional` for Conventional Branch, or a regular expression that each new name must match. | `conventional` | later |
| `git.ticket_case` | `lower` changes a ticket key in a branch name to lowercase letters. `keep` does not change it. | `lower` | later |
| `git.tools` | The tools for commit messages, versions and the changelog. `packages`: commitlint, lefthook and release-it. `builtin`: a script with fewer functions. `own`: the project has its own tools. `none`: no tools. | `packages` | later |
| `git.host` | The server for merge requests and release pages: `github`, `gitlab` or `none`. | `none` | later |
| `git.push` | `true` permits an agent to push a work branch. | `false` | agents |
| `git.draft_request` | `true` permits an agent to create a draft merge request. It needs `git.push: true`. | `false` | agents |

`ai-factory flow init` reads the host and the main branch from the repository, so its first values can be different from
the default values.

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

A `style` check alone does not prove a task. The mode `auto` will not start in a project without a `behaviour` check.

## `areas`

An area is a part of one repository with its own checks, for example a frontend.

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `areas` | The areas, each with a name that you select. | empty | |
| `areas.<name>.paths` | The files of the area, as patterns relative to the root folder. One pattern or more is necessary. | | agents |
| `areas.<name>.skills` | The skills that the flow uses only for this area. | empty | later |
| `areas.<name>.checks` | The checks of the area, with the same keys as `checks`. They run in addition to the shared checks. The command starts in the root folder, thus it must contain `cd` if it needs a different folder. | empty | agents |

## `finish`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `finish` | Your own steps after the review and before the commit. If a command fails, there is no commit. | empty | later |
| `finish[].run` | A command. | | later |
| `finish[].instruction` | An instruction for the agent. | | later |

Each step contains `run` or `instruction`, but not both.

## `auto`

| Key | Description | Default | Used |
| --- | --- | --- | --- |
| `auto` | The limits of the mode without questions. `auto: off` forbids the mode in this project. | | later |
| `auto.fix_rounds` | The maximum number of fix rounds for each feature. | `3` | later |
| `auto.budget` | The maximum cost of one run in US dollars. `null` means no limit. | `null` | later |
