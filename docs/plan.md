# Implementation plan

Status: draft for review, 2026-12-31. The decisions and their reasons are in [design.md](design.md).

## How we work

- The phases go in sequence. After each phase the work stops, and the user sees the result.
- Each phase includes its tests and its documentation page.
- The code is plain JavaScript modules for Node. Tests use the test runner of Node.
- A phase is done only when all tests pass in all test projects.
- From version 0.9.0, the release commands of this extension release it. `README.md` describes the steps. Run `finish` only
  after CI passed on `main` and published `dist`.

## Phase 1. Repository and test base

Goal: an empty extension that installs and updates in every test project.

- [x] 1.1 Create the private repository, `README.md`, `.gitignore` and the folder layout.
- [x] 1.2 Add `extension.json` with the command `flow` and an empty skill `aif-flow`.
- [x] 1.3 Add four test projects: TypeScript, Python, empty, and a monorepo with frontend and backend.
- [x] 1.4 Add an install test: init, add the extension, update it, remove it.
- [x] 1.5 Add a test that fails when the core contains a name of a framework, language, tracker or company. The git
  tools and the examples in the documentation are exceptions.
- [x] 1.6 Run the prototype checks again with ai-factory 2.25.0 and fix the version.
- [x] 1.7 Add CI for the tests.
- [x] 1.8 Publish only the extension files to the branch `dist`. CI does this after each push to `main`.

Done when: the install test passes in the four projects, and an install from the private repository works.

## Phase 2. Configuration and wizard

Goal: a user understands and selects what is installed.

- [x] 2.1 Define `flow.yaml`: reader, defaults, and errors that name the incorrect key. The scripts must read YAML
  without an install, so include a parser, and make sure that its licence permits this.
- [x] 2.2 Build `ai-factory flow init`: quick path, detailed path, `--defaults`, second run.
- [x] 2.3 Show all changes before the write. Record which files the extension owns.
- [x] 2.4 Build `ai-factory flow update`: replace own files, show a difference for changed ones, keep project files.
- [x] 2.5 Write the marked block in `AGENTS.md` and the `@AGENTS.md` line in `CLAUDE.md`. Keep existing text.
- [x] 2.6 Find check commands with `ai-factory commands`, and let the user correct them.
- [x] 2.7 Find the minimum skill set, and prove that the flow works without the other skills. The set has six skills,
  and a test shows that they do not read a file of another skill. A live run in the Python project went from the plan
  to the commit on 2026-12-31. It did not use `aif-fix`. Step 9.6 replaced this set with all skills.
- [x] 2.8 Write `docs/getting-started.md` and `docs/configuration.md`. A test fails when a key has no description.

Done when: init works in a new and in an existing project, and an update does not change a project file.

## Phase 3. Rules, areas and MCP

Goal: an agent reads only the rules that fit the change.

- [x] 3.1 Write the topic script: map, search by changed files, size and link check. The base branch, groups and
  limits come from the configuration. The groups are the areas.
- [x] 3.2 Add areas: shared rules, area rules, skills and checks for each area.
- [x] 3.3 Complete the global layer from phase 2, and write the build layer, with rules that pass the core test. Add
  the pointer to `aif-review`.
- [x] 3.4 Add the way from a lesson to a rule, with a mark for a general lesson. The lessons are the patch files of
  `aif-fix`.
- [x] 3.5 Add the MCP sets for Claude Code, opencode, Codex and Cursor, the key `mcp` in `flow.yaml`, and the question
  in the wizard. Claude Code and opencode read the files. Codex and Cursor were not installed for a test.
- [x] 3.6 Write `docs/customization.md`: skills, rules, areas, MCP, hooks.

Done when: in the monorepo, a frontend change does not list a backend rule, and a shared rule is always listed.

## Phase 4. Git flows and git tools

Goal: safe branches and correct commit messages in any project.

- [x] 4.1 Write the branch commands for `staged` and `simple`: clean tree, fresh base, free name, correct name.
- [x] 4.2 Add epic branches: start, refresh from the base, squash of a feature.
- [x] 4.3 Add the `packages` option in `.ai-factory/tools/`, with commitlint and lefthook. release-it moved to phase 7,
  because no command uses it before the release.
- [x] 4.4 Add the `builtin` option, and run the same tests for both. It examines messages. The version and the changelog
  moved to phase 7.
- [x] 4.5 Find an existing hook manager and ask. Detect packages that are not installed.
- [x] 4.6 Add CI examples for commit messages on GitHub and GitLab.
- [x] 4.7 Write `docs/git-flow.md` with both flows.

Done when: the tests cover each refusal (dirty tree, old base, existing branch, incorrect name) in both flows.

## Phase 5. Normal mode, one plan

Goal: `/aif-flow <request>` goes from the request to the commit.

- [x] 5.1 Write the skill `aif-flow`: a short main file, and one file for each step. The files for the steps are in
  `guides/flow/`, because this path is the same for each agent.
- [x] 5.2 Add the size decision with one question to the user. An epic is only a proposal to start with the first result,
  until phase 6.
- [x] 5.3 Connect plan, implement, verify, review and commit. `aif-plan` uses the branch of `branch.mjs` through
  `HANDOFF_BRANCH_PREPARED`. A test fails when an upstream skill loses a function that the guides use.
- [x] 5.4 Read the last `aif-gate-result` block, and send a blocked result to a fix round. `flow.mjs gate` does this.
- [x] 5.5 Add `finish` steps, a commit for each plan task, and the state file for `next`. The script calculates the next step
  from the plan, the commits and the gate results.
- [x] 5.6 Add hooks for Claude Code that keep the state after a context summary. One hook is sufficient, because the state
  is always in the file.
- [x] 5.7 Write `docs/how-it-works.md`.

Done when: a small feature and a bug pass the whole flow in the TypeScript and Python projects, and `next` continues
after a forced stop.

Live runs on 2027-01-01: a feature in the TypeScript project and a bug in the Python project went from the request to
`close`. The TypeScript run was stopped by force between a complete task and its commit, and a new agent continued with
`next`. The defects that the runs found in the guides are corrected, but the corrected guides did not run again.

These parts have only tests of the script, and no live run:

- the step `fix`, because no gate was blocked;
- the hook after a real context summary;
- the start with `/aif-flow` in Claude Code itself. The agents of the live runs read the skill as a file.

## Phase 6. Epic

Goal: a large request becomes features that are planned and delivered in sequence.

- [x] 6.1 Compare the sources, and ask about contradictions.
- [x] 6.2 Cut vertical slices, and write the epic plan with the order and the dependencies.
- [x] 6.3 Plan each feature in its own run, and a dependent one only after the merge.
- [x] 6.4 Find an old plan by the files that changed after it was written.
- [x] 6.5 Change a small task into an epic during the work.

Done when: an epic with three features passes in the monorepo, in `staged` and in `simple`.

Live runs on 2027-01-01 in the monorepo, with a contradiction between two sources:

- `staged`: an epic with three features went to `close`.
- `simple`: the agent cut the same request into two features, and a person merged each one as one commit. The second merge had
  a conflict, because both features changed the same files. The script now lets such a feature wait. The tests repeat this
  case and an epic with three features, but the corrected guides did not run again with an agent.
- The change of a small task into an epic has only tests of the script.

## Phase 7. Release and hotfix

Goal: a person releases with a few commands, in any language.

- [x] 7.0 Add the version and the changelog to both Git tools: release-it in `.ai-factory/tools/`, and the built-in script.
  Run the same tests for both.
- [x] 7.1 `release start`, `cut` and `finish` for both flows.
- [x] 7.2 Tag after the merge, for merge commit, squash and rebase.
- [x] 7.3 Publish the release page with `gh` and `glab`. A second run is safe.
- [x] 7.4 `hotfix start` and `finish`, with a warning for an open `rc/` branch.
- [x] 7.5 Recovery after a stop at each step.
- [x] 7.6 Write `docs/releasing.md`.

Done when: release and hotfix pass with a local test remote, and `finish` refuses to delete work that is not released.

The tests run a release with each type of merge, and a hotfix, for both tools. `gh` and `glab` are test programs, so the real
hosts are not tested. Phase 9 uses the commands on GitHub.

## Phase 8. Autonomous mode

Goal: `/aif-flow auto` completes a task without questions, or stops with a clear reason.

- [x] 8.1 Add the start conditions, the limits and the assumption log.
- [x] 8.2 Add `blocked` tasks, and continue with independent work.
- [x] 8.3 Prove the no-questions mode of the upstream skills. It was read in the source, but it was not run.
- [x] 8.4 Add the permission list and the start command for Claude Code.
- [x] 8.5 Test a stop by a usage limit, and the next run.
- [x] 8.6 Trial run: one small task and one epic in a test project. Record cost, assumptions and errors.
- [x] 8.7 Write `docs/modes.md`.

Done when: both trial runs end as complete or `blocked`, with no question, no push and no change in a shared branch.

Result of the trial runs, with agents of one Claude Code session:

- **Small task** (Python, `staged`): complete in one commit, with verify and review. Two assumptions: an unknown discount code is an
  error, and the total is not rounded. No error of a script. One agent with about 132,000 tokens, and two subagents.
- **Epic** (monorepo, `simple`, three features): two features are merged into the epic branch. The third one needs an exchange
  rate service without an address and a key. The agent did its independent tasks, and blocked the last one. Six assumptions.
  The agent was stopped without a warning during the second feature, and a new agent without memory continued with
  `auto next`. This replaces a usage limit, because a real limit cannot be caused on purpose. The second agent used about
  149,000 tokens, and two subagents. The cost of the first one is not known, because it was stopped.
- The upstream skills asked nothing with the line `HANDOFF_MODE: 1`.
- No branch in `origin` and no shared branch changed.
- After the trials, the report got the results of the gates and the commits of the blocked work, and the guides got corrections.
  The corrected guides did not run again.
- Not tested: the start script with the real Claude Code. The tests use a small program with this name. Item 9.1 contains it.

## Phase 9. Version 1.0.0

- [x] 9.1 Run the parts that were possible without the user:
  - The step `fix`, in the mode `auto` with a hidden error in the code: `verify` found it, and the correction has a test, a
    lesson and a new `verify` and `review`. One agent with about 101,000 tokens, and three subagents.
  - opencode 1.3.0 finds the seven skills, and reads the MCP settings. It added a key to `opencode.json` at its first start, so the
    working tree was not clean. The extension now writes this key itself.
  - `how-it-works.md` shows the differences between the agents.
- [x] 9.2 Read all documentation as a new user, and install from the start with only these pages. The install from `dist`, the
  setup, the Git tools, the first branch, the update and the uninstall were correct. One error: the page created the
  integration branch before the commit of the setup.
- [x] 9.3 Write the upgrade procedure for a new ai-factory version: `upgrading-ai-factory.md`. No newer version existed, so nobody
  used the procedure yet.
- [x] 9.5 Test the parts that start Claude Code 2.1.358 as its own process. Both tests ran in test projects on 2027-01-01:
  - The hook after a context summary: after `/compact`, a session with open work got the branch, the request and the next step,
    and the agent named them correctly.
  - `auto.mjs start` with a small request and a budget of 5 US dollars: complete in one commit, with verify and review, without a
    question and without a push. The permission list accepted the commands that get their text from a heredoc. It refused one joined
    command that had the path of the script in a shell variable, and the agent repeated it with the complete path.
  - Not tested: an epic with `auto.mjs start`, and a check that needs packages.
- [x] 9.6 Install all upstream skills in each project, without a question, and add the missing ones in `flow init` and
  `flow update`. The user decided this on 2027-01-01, because a smaller set removes functions of ai-factory.
- [x] 9.7 Add rules to `aif-explore`, and the skills `lplan` and `grilling` that these rules use. A live run
  with Claude Code went from an open question to an accepted list of proposals, and wrote no code. A new session then started
  `/aif-flow` with the research that was not in a commit: the step `plan` made the commit first, and the plan contains the
  decisions. Not tested: an interview with `grilling` in this run, and the steps after the plan.
- [x] 9.9 Add the general parts of the `.ai-factory` folder of a private project. The user decided this on 2027-01-01:
  - `/aif` is a necessary step of the setup.
  - Topics for the architecture, and size limits with a guide how to divide a file.
  - Conditions for skills in `flow.yaml`, and one folder `.agents/skills/` for all agents.
  - Rules for 11 upstream skills, and notes about a branch.
  - Left out: rules about one framework or product, the reports about time, and the scripts that need a parser of one language.
  - A live run of `/aif` in the test monorepo with Claude Code, and then `flow init`: `AGENTS.md` had 638 characters and no folder
    tree, the rules had conditions, and `rules.mjs --check` found no problem. The run wrote no MCP servers, and proposed two checks.
  - Not tested with an agent: the rules for the other ten upstream skills.
- [x] 9.4 Release 1.0.0 with the release commands of this workflow, after 9.5. Version 0.9.0 is the first release with these
  commands, and it also tests `gh` with the real GitHub.
  - Trial of the move from 0.9.0 to the new name `aif-ext-flow`, with `packages` and `builtin`, also for a second developer: the
    settings and rules stayed, and the Git hook refused an incorrect message after `tools.mjs install`.
  - Not tested: the release page with `glab`, `branch.mjs request` with the real `gh` and `glab`, and the protected files of the
    mode `auto` with the real Claude Code.
- [x] 9.10 Prepare the publication on npm, with the licence MIT. The user decided this on 2027-01-01. The copies of `lplan` and
  `grilling` have the same text as two commits of their authors with the licence MIT.
- [x] 9.11 Publish the first version on npm. Version 1.1.0 is public since 2027-01-01, and a test project installed it.
- [x] 9.12 Let CI send each release to npm for approval. The user decided on 2027-01-02 that a person approves each version.
  CI sent version 1.1.1, and a person approved it. Then a test project updated from 1.1.0 to 1.1.1 with the real npm.
- [ ] 9.8 Do these tests after 1.0.0. The user decided on 2027-01-01 that the release does not wait for them:
  - In opencode: do one complete request.
  - In Codex and Cursor: do one complete request, and examine if they read their MCP settings.

## Documentation set

`README.md`, `docs/getting-started.md`, `docs/how-it-works.md`, `docs/modes.md`, `docs/git-flow.md`,
`docs/releasing.md`, `docs/customization.md`, `docs/configuration.md`. English only.
