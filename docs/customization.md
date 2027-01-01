# Customization

This page describes what a project adds to the workflow. All these files belong to the project, and an update of the
extension does not change them.

| You want to | Do this |
| --- | --- |
| give the agents a rule | write a file in `.ai-factory/rules/` |
| limit a rule to one part of the repository | add an [area](#areas) |
| change the behaviour of one skill | write `.ai-factory/skill-context/<skill>/SKILL.md` |
| add knowledge about a tool or a library | add a [skill](#skills), and say when to use it |
| connect a service | add an [MCP server](#mcp-servers) |
| enforce something without an agent | add a [check](configuration.md#checks), a hook or a CI step |

## Rules

A rule file is a Markdown file about one topic. An optional header says when an agent must read it:

```markdown
---
when: you add or change an error message
paths: ['src/**', 'docs/errors.md']
---

# Error messages

- Tell the user what to do next. A message without this creates support requests.
```

| Key | Description | Without the key |
| --- | --- | --- |
| `when` | The condition. The agent sees it in the list, and decides if it reads the file. | the agent always reads the file |
| `paths` | The files that the rule applies to, with the [patterns of an area](configuration.md#areas). The list shows the rule only when one of these files changes. | the rule applies to all files |

Use `paths` only when the location of the files is a sure sign, because an agent does not see a hidden rule.

The rules have this order, and a later rule is stronger:

1. the rules of the extension in `global-skill-context.md` and `build-skill-context.md`
2. `.ai-factory/RULES.md`
3. `.ai-factory/rules/`, also in subfolders
4. `.ai-factory/areas/<area>/rules/`

The skills of ai-factory also read `RULES.md` and `rules/base.md` themselves. If you change `paths.rules` or
`paths.rules_file` in `.ai-factory/config.yaml`, the script uses the new places.

### The rule script

The agents run this script before they plan, change or review code. You can run it too. It needs Node and Git, but not
ai-factory.

```sh
node .ai-factory/extensions/aif-workflow/scripts/rules.mjs apps/web/src/form.js
```

| Arguments | Result |
| --- | --- |
| `<path> ...` | the rules, the skills and the checks for these files or folders. A file does not need to exist |
| none | the same for the files that the branch changed, with the changes that have no commit |
| `--base <branch>` | the same, compared with this branch |
| `--map` | all rules, and the skills from `flow.yaml` |
| `--check` | the problems: too many lines, an incorrect header, a broken link, a pattern without files, a skill that is not installed, an area that is not in `flow.yaml` |
| `--lessons` | the lessons without a decision, and the general ones |

Without `--base`, the script compares with `git.branches.integration`, or with `production` in the flow `simple`. It uses
the copy of the remote branch first, and does not download it. If the integration branch does not exist, it uses
`production`. If this branch also does not exist, it finds only the changes without a commit.

`--check` ends with exit code 1 when it finds a problem. Run it in CI, so a rule does not become invisible. This is only
a list for the agent: no script can make sure that an agent obeys a rule. If a machine can check something, use a check.

## Areas

An area is a part of one repository, for example a frontend and a backend in a monorepo. The question "Areas" of
`ai-factory flow init` creates them, or you write them in `flow.yaml`:

```yaml
areas:
  web:
    paths: ['apps/web/**']
    skills: [web-forms]
    checks:
      - { name: test, run: 'cd apps/web && npm test', proves: behaviour }
```

Then put the rules of the area into `.ai-factory/areas/web/rules/`.

- A change in one area gets the shared rules, and the rules, the skills and the checks of this area.
- A change in two areas gets the parts of both.
- A file outside all areas gets only the shared parts.

## Skills

| Goal | Place |
| --- | --- |
| Change one upstream skill, for example the format of a commit message | `.ai-factory/skill-context/<skill>/SKILL.md` |
| Add your own skill | the skill folder of each agent, for example `.claude/skills/<name>/SKILL.md` |
| Say when the agents use a skill | its name and its condition in `skills` of `flow.yaml` |
| Use a skill only for one area | its name in `areas.<name>.skills` |

The description of a skill tells an agent what the skill can do. It does not tell the agent when your project needs it, and a
subagent possibly cannot start a skill. Thus write each important skill into `flow.yaml`:

```yaml
skills:
  - { name: api-design, when: you add or change an endpoint, paths: ['services/**'] }
  - { name: refactoring, when: you change the structure of existing code }
```

`rules.mjs` shows the skills that fit the change, together with the rules and the checks. Write the condition in the words of
the work, for example "you add a form", because the agent reads it before the code exists.

- Do not change the files of an upstream skill. ai-factory replaces them.
- The extension adds its own rules to `aif-explore` and `aif-review`. Your rule in `skill-context/aif-explore/SKILL.md` or
  `skill-context/aif-review/SKILL.md` is stronger.
- When `skill-context/aif-implement/SKILL.md` or `skill-context/aif-fix/SKILL.md` exists, this skill does not read the
  last lessons by default.
- An agent sees the description of each installed skill. The lists in `flow.yaml` tell the agent which ones to use, but they
  do not hide the others.

## From a lesson to a rule

A lesson is a short record after a corrected error. The skill `aif-fix` writes it to `.ai-factory/patches/`. The agents
also write one after an error that a check, a review or a person found.

1. The agent decides if a test, a better rule, a new rule or nothing is necessary.
2. It shows you the text of the rule, and writes it only after you agree.
3. It adds the line `**Rule:**` with the result to the lesson.

`rules.mjs --lessons` shows the lessons without a decision. To continue with them, tell the agent: "Go through the open
lessons". The agent marks a lesson with `**General:** yes` when it is useful for each kind of project. You decide if it
goes to the repository of the extension. Before that, remove the names and the data of clients.

## MCP servers

The question "MCP servers" of `ai-factory flow init` offers three sets. The default is none, because each server uses
context.

| Set | Server | Notes |
| --- | --- | --- |
| `docs` | context7, documentation of libraries | A remote service. It gets the questions of the agent. The number of free calls without an account is limited |
| `browser` | Playwright: open pages, click, make screenshots | Needs a browser. `npx` downloads the package at the first start |
| `browser-diagnostics` | Chrome DevTools: performance, memory, network, styles | Needs Chrome and Node 22.12 or later. The usage statistics and the requests for field data are off |

`browser` is sufficient for most projects. Add `browser-diagnostics` only when you examine performance, memory or the CSS
cascade. If you select both, `AGENTS.md` gets a rule: the agents use `playwright` for all work with a page, and
`chrome-devtools` only for the diagnostics. Without this rule, an agent can do one task in two different browsers.

Write your own servers in `flow.yaml`, and run `ai-factory flow init`:

```yaml
mcp:
  sets: [docs]
  servers:
    tracker: { url: 'https://mcp.example.com/mcp', token: TRACKER_TOKEN }
    database: { command: npx, args: ['-y', 'some-server@1.2.3'], env: [DATABASE_URL] }
```

`token` and `env` contain names of environment variables. The settings files are in Git, so they contain only a reference
to the variable. Each developer sets the value on the computer.

| Agent | File | Notes |
| --- | --- | --- |
| Claude Code | `.mcp.json` | Each user must approve a new server one time |
| opencode | `opencode.json` | The file must not contain comments |
| Codex | `.codex/config.toml` | Codex reads it only in a project that the user trusts |
| Cursor | `.cursor/mcp.json` | A user reported that Cursor does not replace some variables with a name that ends in `_TOKEN` or `_KEY` |

- The extension changes only the servers from `flow.yaml`. All other servers and settings in these files stay. The first
  change can give a JSON file a different format, for example for a list in one line.
- If the file already has a different server with the same name, the wizard asks. With `--defaults` your version stays.
- The formats are tested with Claude Code 2.1.358 and opencode 1.3.0. The formats for Codex and Cursor come from their
  documentation, and no test started these programs.

## Hooks

A hook is a command that an agent runs itself at an event, for example after a change of a file. Use it when a rule must
always work, because an agent can forget an instruction.

- The extension writes one hook for Claude Code. After a context summary, it shows the
  [open work](how-it-works.md#after-a-context-summary). The Git hook for commit messages is a different thing, and
  [Git flow](git-flow.md#git-tools) describes it.
- Your hooks belong in the settings of the agent, for example `.claude/settings.json`. An update does not change them.
- Each agent has different hooks. For a rule that all agents must obey, use a check and CI.
- A hook runs on the computer of each developer, so examine it as you examine other code.
