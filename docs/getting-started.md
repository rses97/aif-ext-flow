# Getting started

This page installs the workflow in one project, new or existing. You need Node 22 or later, Git and npm.

## 1. Install

Run these commands in the root folder of the project:

```sh
npm install --global ai-factory@2.25.0
ai-factory init --agents claude --config
ai-factory extension add aif-ext-flow
```

- `ai-factory init` installs all skills of ai-factory. The flow calls only some of them, and you can start each one alone.
- If the project already uses ai-factory, do not run `ai-factory init` again. A new run replaces your changes in the
  files of the upstream skills. If the project does not have all upstream skills, `ai-factory flow init` runs it, after you
  agree.
- Claude Code is the main agent, and the complete flow is tested with it. opencode, Codex and Cursor get the same skills,
  rules and servers, but support for them is experimental.
- For other agents, use a list, for example `--agents claude,codex`. The names are `claude`, `opencode`, `codex` and
  `cursor`. The wizard can also change this later.
- The extension adds the skills `aif-flow`, `lplan` and `grilling`. If the project has its own skill with one of these names,
  the install replaces it without a question. Rename your skill first.
- Do not install the extension with `npm install`. ai-factory copies it into `.ai-factory/extensions/`, and you commit it.

## 2. Let the agent examine the project

Start this skill in your agent, in the root folder of the project:

```text
/aif
```

Do not omit this step, also in a project that exists. The skill reads the code, or asks you about a new project. Then it writes
`DESCRIPTION.md`, `ARCHITECTURE.md` and `rules/base.md` into `.ai-factory/`, and `AGENTS.md`. All other skills read these
files. Without them, the agents do not know the technologies and the structure of the project.

- The extension adds rules to this skill: the files stay short, and details of the architecture go to topics in
  `.ai-factory/architecture/`. The MCP servers come from the next step.
- The skill can propose skills from the internet. Examine each one before you accept it. Put the accepted ones into
  [`skills`](customization.md#skills) of `flow.yaml` after the next step.
- To describe the architecture again later, start `/aif-architecture`.

If you run the next step first, this is no problem. It only tells you that the files are not there.

## 3. Set up the workflow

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
| Agents | The programs that get the skills. If you remove an agent, ai-factory keeps the skills that have a text of the extension. The wizard names the folder, and you delete it. | the skill folders |
| Git flow | The branches that work goes through. [Git flow](git-flow.md) describes them. | only `flow.yaml` |
| Branch names | The rule for the name of a new branch. | only `flow.yaml` |
| Git tools | The tools for commit messages. If the project has a hook manager, the wizard asks if it stays. | `.ai-factory/tools/` and `lefthook.yml` for `packages`, and only `flow.yaml` for the others |
| Host | The server for merge requests. | only `flow.yaml` |
| Checks | The commands that prove the work. | only `flow.yaml` |
| Areas | Parts of one repository with their own rules and checks. | only `flow.yaml` |
| MCP servers | Additional tools for the agents. | the MCP settings file of each agent |
| Plans in Git | If the plans of the agents are in the history. | `.gitignore` |
| Limits for "auto" | The limits of the mode without questions. | only `flow.yaml` |
| Push | If an agent can push a work branch. | only `flow.yaml` |

[Configuration](configuration.md) describes each value. The wizard also writes the files with the version of your product into
`release.version_files`, and asks nothing about them. Examine this list before the first release.

The wizard finds commands with the usual names, for example `test`, `typecheck`, `build` and `lint`, in `package.json`,
`composer.json`, `Makefile`, `justfile` and `Taskfile.yml`. It runs none of them, so examine the list. For other projects or
names, type the commands in the question "Checks".

### Without questions

```sh
ai-factory flow init --defaults
```

This accepts all values and asks nothing, for example in CI. It does not replace a file that you changed, with one exception:
if the project does not have all upstream skills, it installs all of them again, and replaces your changes in their files.

## 4. Install the Git tools

If you selected `packages` or `built-in script`, each developer runs this command one time on the computer:

```sh
node .ai-factory/extensions/aif-ext-flow/scripts/tools.mjs install
```

It installs the packages and the Git hook that examines the commit messages. [Git flow](git-flow.md#git-tools) describes
the tools, the CI examples, and a project with its own hook manager.

## 5. Commit

Commit these files in the main branch, for example with the message `chore: set up the workflow`:

- `.ai-factory.json`, `.ai-factory/`, `AGENTS.md`, `CLAUDE.md` and `.gitignore`;
- `lefthook.yml` and `.claude/settings.json`, if they exist;
- the skill folders of your agents, `.agents/skills/` if it exists, and the MCP settings files, if you selected a server.

Then other developers and CI get the same setup, and they do not need access to this repository.

Make sure that your `.gitignore` does not exclude `.ai-factory/extensions/`.

In the flow `staged`, the integration branch must exist, and it must contain this commit. If the branch does not exist, create it
now: `git branch integration main` and `git push origin integration`. If it exists, merge the commit into it.

## 6. Start to work

Type this in your agent:

```text
/aif-flow <request>
```

The agent proposes the size and the branch, writes a plan, and asks you to accept it. Then it makes one commit for each
task, and examines the result. `/aif-flow next` continues after a stop. [How it works](how-it-works.md) describes each step.

Codex uses `$` and not `/`, for example `$aif-flow`.

If you do not know yet what to build, or which option is best, start with `/aif-explore <topic>`.
[How it works](how-it-works.md#before-a-request) describes it.

The upstream skills also work alone, for example `/aif-review` or `/aif-fix <error>`. If you use `/aif-plan full` alone, it
can create a branch itself, from `git.base_branch` in `.ai-factory/config.yaml`. That is possibly not the base of your
flow. To prevent this, set `git.create_branches: false` in that file.

The agents read the rules of your project before they change code. [Customization](customization.md) describes how to
write rules, and how to add areas, skills and MCP servers.

## Which files belong to whom

| File | Owner | On update |
| --- | --- | --- |
| `.ai-factory/flow.yaml`, `DESCRIPTION.md`, `ARCHITECTURE.md`, `architecture/`, `rules/`, `areas/`, `skill-context/<skill>/` in `.ai-factory/` | the project | not changed |
| `.agents/skills/` | the project | not changed. The links to it are added and deleted |
| `.ai-factory/notes/` | this computer | not changed, and not in Git |
| `global-skill-context.md` and `build-skill-context.md` in `.ai-factory/skill-context/` | the extension | replaced |
| The MCP servers from `mcp` in `flow.yaml`, in the settings file of each agent | the extension | only these servers are replaced |
| `.ai-factory/tools/` | the extension | replaced |
| The hook for open work in `.claude/settings.json` | the extension | only the hook is replaced |
| `.ai-factory/flow-state.json` | this computer | not changed, and not in Git |
| The block between the `aif-ext-flow` marks in `AGENTS.md`, `.gitignore` and `lefthook.yml` | the extension | only the block is replaced |
| `CLAUDE.md` | the project | not changed. Only `flow init` adds the line `@AGENTS.md`, if it is not there |
| `.ai-factory/flow-files.json` | the extension | replaced. It lets an update find your changes |

## Update

```sh
ai-factory flow update
```

If the update changes the packages in `.ai-factory/tools/`, each developer must install the Git tools again. The command
shows this.

**From version 1.0.0:** the extension is now also on npm. An installation from the branch `dist` still gets updates. To change
to npm, run these commands one time, and commit the change of `.ai-factory.json`:

```sh
ai-factory extension add aif-ext-flow
ai-factory flow update
```

**From version 0.9.0 or older:** the extension had the name `aif-workflow`, and ai-factory cannot change the name of an installed
extension. `ai-factory flow update` stops with the text "Extension identity mismatch". It can leave the folder
`.ai-factory/skill-migrations/` with only the file `lock.json`. Delete this folder. Then do these steps one time, on a branch without
uncommitted changes. They were tested from version 0.9.0. Your settings and rules stay.

1. Remove the old extension:

   ```sh
   ai-factory extension remove aif-workflow
   ```

2. Write the new name into the marks of the blocks, and into the hook of Claude Code. Leave out a file that the project does not have.
   Do not change the other text of the blocks, because the next step then keeps the old text:

   ```sh
   perl -pi -e 's/aif-workflow:(start|end)/aif-ext-flow:$1/' AGENTS.md .gitignore lefthook.yml
   perl -pi -e 's/aif-workflow/aif-ext-flow/' .claude/settings.json .ai-factory/flow.yaml
   ```

3. Install the extension with its new name, and update the files of the project:

   ```sh
   ai-factory extension add aif-ext-flow
   ai-factory flow init
   ```

4. Find the other files with the old name, for example the CI file or the settings of your hook manager, and write the new name into
   them. This command does not show the extension itself, which must keep the old name in one file:

   ```sh
   git grep aif-workflow -- ':!.ai-factory/extensions'
   ```

   Git does not show your own hooks in `.git/hooks/`, so examine them too.
5. Examine the changes, and commit them.
6. With `git.tools: packages` or `builtin`, each developer gets the commit, and then runs this command one time. Before that, an old
   hook can accept each commit message without a warning:

   ```sh
   node .ai-factory/extensions/aif-ext-flow/scripts/tools.mjs install
   ```

The update also changes these things:

- If `.ai-factory/DESCRIPTION.md` or `.ai-factory/ARCHITECTURE.md` does not exist, start `/aif` one time.
- Run `node .ai-factory/extensions/aif-ext-flow/scripts/rules.mjs --check`. It now examines the size of each file that the agents
  read, and reports old files that are too large. [Customization](customization.md#size-limits) describes what to do. If CI runs
  this command, it can fail after the update. Correct the files, or increase the limit for now, in the same pull request.
- If you have the folder `.ai-factory/architecture/`, the rule script now lists its files. Each one needs a header with `when`.
- The update adds `/.ai-factory/notes/` to the block in `.gitignore`. If this folder exists and is in Git, move its files first.
- The extension now adds rules to 11 upstream skills, and not to two. Your rules in `skill-context/<skill>/` are still stronger.

**From version 0.8.0:** the update installs all upstream skills, and not only the ones that you selected. It replaces your
changes in the files of the upstream skills. Before the update, move these changes to
`.ai-factory/skill-context/<skill>/SKILL.md`. Commit the new skill folders. The update also adds the skills `lplan` and
`grilling`. If the project has its own skill with one of these names, rename it before the update.

**From version 0.7.0:** nothing changes until you start `/aif-flow auto`. [Modes](modes.md) describes its conditions.

**From version 0.6.0:** with `git.tools: packages`, the update adds release-it to `.ai-factory/tools/`. Before the first release,
write `release.version_files` into `flow.yaml`. [Releasing](releasing.md#before-the-first-release) describes this.

**From version 0.4.0:** the update adds a hook to `.claude/settings.json`, if you use Claude Code, and one line to the block in
`.gitignore`. Commit both changes before you start `/aif-flow`.

**From version 0.3.0:** that version only recorded the Git settings. Now `git.tools: packages` adds `.ai-factory/tools/`
and `lefthook.yml`. If you do not want them, set `git.tools: none` before the update.

The command installs the newest version, shows the changes in the files of the project, and asks.

- If you changed a file of the extension, the command shows the difference and asks about this file. If you keep your
  version, the file belongs to the project, and later updates do not change it. To get the version of the extension
  again, run `ai-factory flow init`.
- The command deletes a file that the new version does not have.
- If the installed ai-factory has an upstream skill that the project does not have, the command installs all upstream
  skills again. This replaces your changes in their files.
- `--defaults` asks nothing and keeps each other file that you changed.
- `--no-download` uses the installed version. Run it after `ai-factory extension update`.

If you stop after the download, the extension is new but the files of the project are old. Run
`ai-factory flow update --no-download` to continue.

## Remove

```sh
ai-factory extension remove aif-ext-flow
```

This deletes the extension, its skills `aif-flow`, `lplan` and `grilling`, and its text in the upstream skills. Delete these
parts yourself, if you do not need them: the block in `AGENTS.md`, `.gitignore` and `lefthook.yml`, the folder `.ai-factory/tools/`, the MCP servers, the hook in `.claude/settings.json`,
`flow.yaml`, `flow-files.json`, `flow-state.json`, and in
`skill-context/` the files `global-skill-context.md` and `build-skill-context.md`.

Before you remove the extension, set `git.tools: none` in `flow.yaml`, and run `ai-factory flow init`. Then run
`tools.mjs install` on each computer. This deletes the Git hook and the packages.

The block in `AGENTS.md` and the hook name scripts of the extension. If you keep them, agents get an error from these
commands.
