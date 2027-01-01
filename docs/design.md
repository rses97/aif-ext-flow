# Design

Status: draft for review, 2026-12-31. The work order is in [plan.md](plan.md).

## 1. Purpose

`aif-ext-flow` is one workflow for AI agents: request → plan → code → check → review → commit → release.
It does not depend on a language, a framework or a product. A project adds its own skills, rules and MCP
servers.

It is a private extension of the official [ai-factory](https://github.com/lee-to/ai-factory). It is not a
fork. The `a3ui` repository was only a source of ideas and has no link to this project.

**Core test.** A rule or a feature enters the core only when it is equally useful for a web app, a backend, a
mobile app and infrastructure code. All other content belongs to the project.

## 2. Parts

| Part | Owner | On update |
| --- | --- | --- |
| Upstream skills `aif-*` | ai-factory | replaced by `ai-factory update` |
| Skill `aif-flow`, scripts, templates | this extension | replaced |
| `skill-context/global-skill-context.md`, `build-skill-context.md` | this extension | replaced, after a diff |
| Marked blocks in `AGENTS.md`, `.gitignore` and `lefthook.yml` | this extension | only the block is replaced |
| `.ai-factory/tools/` | this extension | replaced, after a diff |
| The MCP servers from `flow.yaml`, in the settings files of the agents | this extension | only these servers are replaced |
| The hook for open work in `.claude/settings.json` | this extension | only the hook is replaced |
| `flow-state.json` | one computer, not in Git | never changed |
| `flow.yaml`, `rules/`, `areas/`, `skill-context/<skill>/` | the project | never changed |

- A file of the project is stronger than a file of the extension. Upstream already reads the layers in this
  order: skill, then build, then global.
- `aif-review` does not read the build layer, so the extension adds a pointer with an upstream injection.
- The extension changes 11 upstream skills with such an injection. `skill-context/<skill>/` is not possible for this, because it
  belongs to the project. Each injection says that a rule of the project is stronger. A rule that more than one skill needs
  is in the global file or the build file, and not in an injection.
- `/aif` is a necessary step of the setup, because the other skills read its files. The wizard cannot do it, because it needs an
  agent. `flow init` and `flow.mjs next` show a note when the files are not there. They do not refuse the work, because a
  project can describe itself in a different way.
- `.agents/skills/` is the one place for the skills of a project. Links give them to the agents that do not read this folder.
  Copies would become different from each other.
- If a user changed a file that the extension owns, the update shows the difference and asks. If the user keeps the
  file, it belongs to the project from then on. `.ai-factory/flow-files.json` records a hash of each part for this.
- The branch `dist` contains `files.json`, the list of its files. `flow update` deletes each other file in the folder of
  the extension, because ai-factory does not do this.
- Users install from npm, or from the branch `dist`. Both have the same files, from `build/dist-tree.mjs`. CI writes `dist` from
  `main` after the tests pass. It sends only the commit with the tag of a release to npm, and a person approves each version there.
  Thus access to GitHub alone is not sufficient to give a version to the users of npm. A tag on `main` contains the full
  repository, so users must not install from it.
- The name has the form `aif-ext-<name>`, as in the documentation of ai-factory. Names with only `aif-` belong to the upstream
  skills. The one exception is our skill `aif-flow`. ai-factory finds an installed extension by its name, so a new name is a
  breaking change.
- The extension lives in `.ai-factory/extensions/aif-ext-flow/` and is committed. Thus other developers and CI
  do not need access to npm or to the repository.
- The licence of the extension is MIT. `THIRD-PARTY.md` names the source and the licence of each part from another author.

## 3. Setup wizard

`ai-factory flow init` asks what to install. The quick path shows all defaults on one screen. The detailed path
asks one item at a time. `--defaults` asks nothing, for CI.

Each item says what it is, which files and packages it adds, their size, and what occurs without it. The wizard
shows all changes before it writes, and it does not overwrite an existing file without a question. The answers
go to `flow.yaml`, so other developers are not asked again. A second run changes single items.

Agents are not in `flow.yaml`, because `.ai-factory.json` already records them. The wizard changes them with
`ai-factory init`, and only when the selection is different, because that command installs all skills again.

Each agent always gets all upstream skills, and there is no question about them. The extension adds to ai-factory and must
not remove its functions. In ai-factory 2.25.0, the descriptions of the 22 skills that an agent can start have about 5,900
characters. The six skills that the flow calls have about 1,600. `flow init` and `flow update` add a skill that is not
there, because `ai-factory update` does not add a new skill without a selection by the user.

| Item | Options, the default first |
| --- | --- |
| Agents | Claude Code · opencode · Codex · Cursor (more than one is possible) |
| Git flow | `staged` · `simple` · own |
| Branch names | Conventional Branch · own pattern |
| Git tools | packages · built-in script · own commands · none |
| Host for merge requests | from the `origin` address: GitHub · GitLab · none |
| Checks | found commands · own · none yet |
| Areas | none · list of folders |
| MCP | none · `docs` · `browser` · `browser-diagnostics`. Own servers are in `flow.yaml` |
| Plans in git | no · yes |
| Limits for `auto` | 3 fix rounds, no budget · own |
| Push and draft merge request | not permitted · permitted |

Automatic search finds commands with the usual names in `package.json`, `composer.json`, `Makefile`, `justfile` and
`Taskfile.yml`. It knows no command of a language, because the core does not depend on one. For other projects the user types
them, or the agent proposes them in the first `/aif-flow` run.

## 4. Configuration

`.ai-factory/flow.yaml` is separate from the upstream `config.yaml`. [configuration.md](configuration.md)
describes each key. This is the shape:

```yaml
git:
  flow: staged # staged | simple | own
  branches: { production: main, integration: integration, qa: staging }
  branch_names: conventional # conventional | a regular expression
  ticket_case: lower # lower | keep
  tools: packages # packages | builtin | own | none
  hook_manager: auto # auto | extension | project
  host: github # github | gitlab | none
  push: false
  draft_request: false
plans:
  tracked: false
checks:
  - { name: test, run: 'make test', proves: behaviour }
  - { name: lint, run: 'make lint', proves: style }
areas:
  frontend:
    paths: ['apps/web/**']
    skills: []
    checks: []
skills: [] # { name, when, paths }
rules:
  max_lines: 200
  max_characters: 15000
  max_agents_file_characters: 6000
mcp:
  sets: [] # docs, browser, browser-diagnostics
  servers: {}
finish: []
auto:
  fix_rounds: 3
  budget: null
```

`auto: off` forbids the autonomous mode in the project. `budget` is in US dollars. `git.flow: own` also needs
`git.rules`, the path of the rule file.

`finish` is a list of the project's own steps after the review and before the last commit. A step is an instruction
for the agent, or a command. If a command fails, there is no last commit, and the work stays open. The tasks already have
their commits.

## 5. The flow

There is one entry, `/aif-flow`. The upstream skills also work alone. [how-it-works.md](how-it-works.md) describes the
steps for a user.

| Command | Result |
| --- | --- |
| `/aif-flow <request>` | normal mode, with questions |
| `/aif-flow auto <request>` | the whole task without questions |
| `/aif-flow epic <request>`, `single <request>` | the user decides the size |
| `/aif-flow next`, `auto next` | continue, or take the next feature |
| `/aif-flow release`, `hotfix` | release steps, only for a person |

**Size.** An epic is necessary when there are two or more results that can be checked and merged alone. A bug or
a small task always has one plan and one branch. In normal mode the agent proposes and the user confirms. If a
small task grows during the work, the agent stops and proposes an epic. A plan that is too large is also such a
signal.

**Epic rules.**

- Compare the sources (specification, API guide, prototype) and ask about contradictions before the plan.
- Cut vertical slices, not layers. A slice leaves the product in a working state.
- Plan each feature in its own run. Plan a dependent feature only after the previous one is merged.
- Before a feature starts, make sure that its plan still agrees with the merged code.

**Epic plan.** It contains only decisions, and not the progress. Thus a merge does not change a file in Git, and this also
works in `simple`, where nobody can make a commit in the main branch. The progress is in `flow-state.json`.

- The script compares trees to find a merge: when a merge of the feature into the base changes nothing, the base has the
  feature. This finds each type of merge, and a deleted branch is no problem.
- A plan is possibly old when a file that it names changed in the base after the plan was recorded. This is a warning, and
  the agent decides, because only it can compare the meaning.
- The numbers of the features are the sequence, so a dependency can only name a smaller number, and a circle is impossible.

**One writer.** One agent writes code, one feature at a time. Each plan task ends with a commit. Thus, when a
usage limit stops the run, at most one task is not complete.

**Review.** The reviewer starts with a clean context. The flow reads only the last `aif-gate-result` block of a
gate, not its prose.

**State.** `scripts/flow.mjs` records only facts that the plan and Git do not have: the request, the start commit, the plan
path, the gate results with their commit, and the number of complete `finish` steps. It calculates the next step from
these facts each time. Thus a stop cannot make the state incorrect, and the script refuses a step in an incorrect sequence.

- The record belongs to a branch, so two requests on two branches do not mix.
- A result is for one commit. A new commit after the review needs a new review. After a correction for the review, only
  the review runs again, because the checks run in each fix round and `verify` is expensive.
- After three failed results of one gate, the agent asks the user. `auto.fix_rounds` is only for the mode without questions.

**Guides.** `SKILL.md` is short. Each step has one file in `guides/flow/`, and the script prints its path. They are not in
the folder of the skill, because that path is different for each agent, and a context summary can lose it.

**Upstream skills.** The flow changes their behaviour only with text in the arguments, and a test makes sure that the
upstream files still contain the functions that the guides use:

- `HANDOFF_BRANCH_PREPARED: 1` and `HANDOFF_BRANCH_NAME` tell `aif-plan` to use the selected branch. It then names the plan
  after the branch, so the other skills find it. Without `HANDOFF_MODE`, its questions about the request stay possible.
- The plan has no commit groups, because `aif-implement` and `aif-commit` ask the user at each group. The agent makes the
  commit of a task itself. Only the last commit uses `aif-commit`.
- A bug also uses `aif-plan` and `aif-implement`, so all requests have the same steps. `aif-fix` only corrects blockers.

**Before a request.** `aif-explore` is not a step of the flow, because only the user can start it. The file
`injections/explore.md` adds three rules to it: one folder for each subject, an end with options and a recommendation, and
a proposal how to decide. They are an injection, because `skill-context/<skill>/` belongs to the project. The rules name the
skills `lplan` and `grilling`, so the extension contains copies of both, with their MIT licences. ai-factory replaces a skill
of the project that has the same name, and the documentation tells this to the user.

## 6. Autonomous mode

The mode is on only for the task that the user starts with `auto`.

It does not start in these conditions:

- there is no check that proves behaviour (tests, types or a build). Lint alone is not sufficient;
- there is no git repository, or the working tree is not clean;
- `auto: off` is set.

| Situation | Action |
| --- | --- |
| A choice that can be undone | take the recommended option and record decision, reason and cost of an error |
| A choice that cannot be undone, a missing secret or access, contradictory requirements | mark the task `blocked`, continue with independent tasks |
| Checks fail | fix, maximum 3 rounds for each feature |
| The same error two times in sequence | `blocked` |
| Two blocked features in sequence | stop the run |

- The script counts the corrections and compares the texts of the blockers. A person ends a blocked state with `unblock`.
- The final report starts with the assumptions and the blocked tasks.
- It never releases, and it never merges into a shared branch. Push and a draft request need permission.
- The state is in a local file, so `next` continues after a stop.
- The skill switches off only its own questions. Claude Code asks for tool permissions itself, thus the
  extension supplies a permission list and a start command. It never switches off all permission checks.

## 7. Areas in a monorepo

Shared rules are in `.ai-factory/rules/` and always apply. Rules of one part are in
`.ai-factory/areas/<area>/rules/`.

- A change in one area loads the shared rules and the rules of that area, and runs its checks.
- For a change in two areas, each plan task names its area. A feature is not cut into frontend and backend when
  they work only together.
- An area rule is stronger than a shared rule. A file outside all areas uses only the shared rules.
- The files are in the root because Codex, started in the root, does not find skills in nested folders.
- Limit: an agent sees the descriptions of all installed skills. An area decides which ones the flow calls.
  Outside Claude Code this is only an instruction.

## 8. Git flows

**`staged` (default).** The names are roles, and the project can change them.

- `production` receives only releases and hotfixes. `integration` receives accepted work. `qa` is a disposable
  branch for tests, never merges into `integration`, and is optional.
- `feature/`, `bugfix/` and `chore/` start from the fresh `integration`.
- `epic/` starts from `integration`, and its features start from the fresh epic. A feature enters the epic as one
  squash commit. In normal mode the agent asks first. In autonomous mode it does this locally.
- After a squash merge the branch is used up. A correction gets a new branch.

**`simple`.** Based on GitHub flow: `main` and short branches. An epic is only a plan. In normal mode each feature
has its own branch. In autonomous mode the epic has the branch `epic/`, as in `staged`, and a blocked feature stays in its own
branch. Thus both flows use the same code, and the user gets one branch.

**`own`.** The project supplies branch names and a rule file. The release commands do not work.

**Names** follow Conventional Branch 1.1.0 with lowercase ticket keys. Two documented additions exist: `epic/`
and `rc/`. `release/vX.Y.Z` is impossible while a branch `release` exists.

## 9. Release

`scripts/release.mjs` has the commands. [releasing.md](releasing.md) describes them for a user.

1. `release start` derives the version from Conventional Commits and cuts `rc/vX.Y.Z` from `integration`. For
   `simple` the branch is `chore/release-vX.Y.Z` from `main`.
2. `release cut` updates the version files and `CHANGELOG.md` and makes the release commit. It makes no tag.
3. A person merges the request into `production`.
4. `release finish` makes the tag on `production`, publishes the release page with `gh` or `glab`, and creates
   `integration` and `qa` again. It stops if `integration` has work that is not in the release. With `--keep`, it merges
   `production` forward and deletes nothing.

A hotfix starts from `production`. Its finish step merges forward into `integration` and `qa` and never
creates them again. If an `rc/` branch is open, the command gives a warning.

- No file records the state. The changelog in `production` says which release is merged, so `finish` also works after the
  host deleted the release branch. Each step first looks if it is complete.
- `finish` only shows its steps until a person adds `--yes`.
- One function selects the version for both Git tools, because two functions can disagree. release-it writes only the changelog.
- `fix` gives a patch, `feat` a minor, a breaking change a major. `Changelog: skip` hides a correction of
  unreleased work.
- The tag comes after the merge, so a squash merge cannot detach it.
- Before a release, the command lists commits that are not conventional, because the changelog drops them.
- Each push, tag and new creation of a shared branch needs the agreement of a person. Deployment is not included.

**Known weak point.** `qa` tests features together, but `integration` can receive only some of them. Thus test the
`rc/` branch before the release.

## 10. Git tools

- **Packages (default):** commitlint and lefthook, with exact versions. They are in `.ai-factory/tools/` with their own
  `package.json`, not in git. release-it and its plugin write the changelog. All packages together need about 80 MB.
- **Built-in script:** a message check with fewer functions and no packages. It also writes the changelog, without links.
- Both pass the same tests. `scripts/commits.mjs` is the entry for both, thus the hook and CI do not depend on the option.
- Each developer runs `scripts/tools.mjs install`. It runs `npm ci` without install scripts, because lefthook changes the
  hooks in its install script, also in a project with its own hook manager.
- If the packages are not installed, lefthook only prints a warning and the commit passes. Thus `branch.mjs start` reports
  this, also at the start of `/aif-flow`, and CI examples check the commits again.
- If the project has another hook manager, the wizard asks and does not replace it. lefthook renames an existing hook
  without a question, so `tools.mjs` looks for one before it starts lefthook.

**Branch script.** `scripts/branch.mjs` starts, refreshes and squashes branches. It reads the base from `origin` and starts
the new branch there, so an old local base has no effect. When it cannot know that the base is fresh, it refuses. It keeps
no state of its own, so each command gets the name of the epic.

## 11. MCP

The core has no server. `docs` is context7, `browser` is Playwright, `browser-diagnostics` is Chrome DevTools for
performance, memory, Lighthouse and the CSS cascade. A filesystem server is not offered, because Claude Code already
has file tools. GitHub and GitLab use `gh` and `glab`.

The two browser servers can do the same work, and each one opens its own browser. Thus, when a project selects both, the
block in `AGENTS.md` tells the agents which one to use. With one server this text is not there, because each session pays
for it.

The wizard writes the MCP files itself, because an extension manifest always installs its servers and cannot
describe an HTTP server.

- Each server is one owned part of a settings file, with a hash as for the other parts. The rest of the file belongs to
  the project.
- The settings files are in Git, so they contain only the names of variables, and not a secret.
- The packages have exact versions, and an update of the extension changes them.
- For opencode the servers are in `mcp.<name>`. Version 2 has a new form, `mcp.servers.<name>`, but it also reads the old
  one, and version 1 reads only the old one.

## 12. Agents

Claude Code has full support. opencode, Codex and Cursor get the same flow through `AGENTS.md` and skills, but
hooks and subagents are not guaranteed. [how-it-works.md](how-it-works.md#other-agents) shows what was tested. In Claude Code, a hook for the event `SessionStart` shows the open work after a
context summary. `PreCompact` is not necessary, because the state is always in the file. Facts that only the
conversation has go to `.ai-factory/notes/<branch>.md`. The agent writes them at once, so no event is necessary, and this
also works in the other agents. `CLAUDE.md` contains `@AGENTS.md`. No model name is fixed.

## 13. Rules and lessons

- Each rule topic is one Markdown file. `when` in its header says when to read it, and `paths` limits it to some files.
  A rule without a header applies to each change, so a missing or incorrect header cannot hide a rule.
- `scripts/rules.mjs` finds the topics, the skills and the checks for the changed files, and checks sizes and links. It
  is a script and not an `ai-factory` command, thus CI and other developers need only Node and Git.
- A rule without `paths` is always listed. The agent sees the condition and decides if it reads the file.
- `ARCHITECTURE.md` and the topics in the folder `architecture/` next to it have the same form, and the script lists them
  before the rules. The list of the topics comes only from the headers. A written index would be a second copy, and each
  merge could make it incorrect.
- Each file that an agent reads has a limit in characters. A limit in lines alone is not sufficient, because then the lines
  become longer. ai-factory has no limits, and its skills load complete files.
- `guides/size-limits.md` says what to do with a file that is too large: first remove, then divide by topic, and never
  increase the limit. A script cannot divide a text correctly, so it only finds the problem.
- A skill has the same two conditions as a rule, in `skills` of `flow.yaml`. Its own description says what it can do, and not
  when a project needs it. The list is in `flow.yaml` and not in the skill, because the skill can come from a different author.
- A subagent possibly has no tool that starts a skill, so the rule for all skills tells it to read the complete file.
- A lesson is a short record after a corrected error. It stays in its project. The lessons are the patch files of
  `aif-fix`, because the upstream skills already read them. A line in the lesson records the decision about a rule.
- The agent marks a lesson that looks general, and the user decides if it goes to this repository, without client data.

## 14. Verified by prototype

ai-factory 2.25.0, temporary projects, 2026-12-31. `package.json` fixes this version. The tests repeat the checks with
the mark (T).

- (T) An extension installs a skill, an injection, an MCP server and a command, and its update works. A command can ask
  questions in a terminal.
- `ai-factory` clones a private GitHub repository with the git credentials of the user. Without `GITHUB_TOKEN` it shows
  a warning about the GitHub API, and then it continues.
- The git packages work in a Go project without a root `package.json`, with a Python version file, and with a tag
  after a squash merge. `Changelog: skip` needs a JavaScript configuration file.

These limits have an effect on later phases:

- (T) An update keeps a file that the new version does not have. Thus `flow update` must delete it.
- An install copies each file of the installed branch into the project of the user. The branch `dist` is the solution.
- ai-factory changes `/aif-flow` to `$aif-flow` in the skill for Codex.
- release-it 21.3.0 needs Node 22.22.2 or later in version 22, 24.15.0 or later in version 24, or version 26. The
  extension itself needs only Node 22.

## 15. Not in version 1

Parallel writers, `ai-factory swarm` in the flow, an epic across two repositories, a web interface, reports and
estimates for a manager, deployment.

## 16. Risks

| Risk | Protection |
| --- | --- |
| Upstream depends mainly on one person | fixed version, install tests before each upgrade |
| Upstream has no LICENSE file, only `MIT` in `package.json` | do not copy its code into this repository |
| The autonomous mode is proven only on two small trial projects | the limits, the report, and a first use on a small request |
| `staged` is heavy for a small project | the wizard explains both flows |
| Instructions are not a hard limit for an agent | scripts and CI check what a machine can check |
