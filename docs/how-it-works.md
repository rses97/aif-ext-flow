# How it works

The skill `aif-flow` guides one request from the plan to the commits. You start it, and it uses the upstream skills for
the work of each step. A script keeps the state, so you can stop at any time and continue later.

## Commands

| Command | Result |
| --- | --- |
| `/aif-flow <request>` | starts a request. The agent proposes the size and the branch, and asks you one time |
| `/aif-flow single <request>` | the same, but you decided that it is one plan |
| `/aif-flow epic <request>` | the same, but you decided that it is an epic |
| `/aif-flow next` | continues the open work of the selected branch |
| `/aif-flow` | shows the open work |
| `/aif-flow auto <request>` | does the request without questions. [Modes](modes.md) describes the limits |
| `/aif-flow release`, `/aif-flow hotfix <request>` | guides you through a [release](releasing.md) |

Codex uses `$aif-flow`.

Only you can start the skill. An agent does not start it itself, because the flow is larger than a small question needs.

## Before a request

Use `/aif-explore <topic>` when you do not know yet what to build, or which option is best. Only you can start it. It reads
the code and the sources, and it changes no code. It ends with options, a recommendation and a draft of the acceptance
criteria.

If a decision is still open, the agent proposes one of these ways:

| Way | When |
| --- | --- |
| proposals, with the skill `lplan` | the code and common practice have the answer. You accept or correct each proposal |
| an interview, with the skill `grilling` | you have the answer, for example about the business or the priorities |
| save and stop | nobody has the answer now |

You can also start `/lplan` and `/grilling` alone.

The result is in `.ai-factory/research/<topic>/`, one folder for each subject. Then start `/aif-flow <request>` and name
this folder in the request. `aif-plan` copies the summary into the plan. The new branch takes the folder without a commit,
and the agent commits it there first. `/aif-flow auto` does not do this, so commit the folder before you start it.

## Steps

| Step | What the agent does | Skill | Your part |
| --- | --- | --- | --- |
| start | decides the size, creates the branch from the newest base, records the request | | you accept the size, the branch and the base |
| plan | writes small tasks. Each one names its files and its check | `aif-plan` | you accept the plan |
| implement | does one task, runs its check, marks the task, makes one commit | `aif-implement` | only if something contradicts the plan |
| verify | compares the code with the plan, and runs the checks | `aif-verify` | |
| review | a reader with a clean context examines all commits | `aif-review` | you select the suggestions that are worth a change |
| fix | corrects the blockers of `verify` or `review`, in one commit | `aif-fix` | you decide after three rounds without success |
| finish | does the steps of your project from `finish` in `flow.yaml` | | |
| commit | makes a commit of the files that `finish` changed | `aif-commit` | you accept the message |
| close | reports the result. Pushes only if `flow.yaml` permits it | | you push, or create the merge request |

A bug uses the same steps. Its first task contains a test that fails because of the bug, and the correction.

The size is an [epic](#epics) when the request has two or more results that you can check and merge alone, and each one is
large enough for its own plan. Each feature of an epic has its own plan, verify and review, so an epic costs more.

## The gates

`verify` and `review` are gates. Each one ends with a small block of data, and the script reads only this block, not the
text above it.

- A blocked result goes to the step `fix`, and then to the same gate again.
- The script records the commit that the gate examined. A new commit after the review needs a new review. Only the
  commit after `finish` does not need one.
- A gate does not accept files that are not in a commit, because its result must describe a commit.
- After a correction for the review, the checks run again, but `verify` does not.

The script cannot make sure that an agent really ran the skill. Thus the block must come from the report of the skill,
and the guides forbid an agent to write it.

## Your own steps

```yaml
finish:
  - instruction: Add a line to the user guide when the behaviour changes.
  - run: make docs
```

The script runs each `run` in the root folder of the project, in a shell. It shows each `instruction` to the agent and
waits until the agent reports that it is complete. If a command fails, the work does not continue, and there is no last
commit. The commits of the tasks already exist. After a stop, the script continues with the step that is not complete.

A change that these steps make does not go to the review.

## Epics

An epic is a plan that cuts a large request into features. Each feature is a result that you can see, check and merge
alone. It then has the same steps as each other request, with its own plan.

1. The agent compares your sources, for example the specification and the prototype, and asks you about contradictions.
2. It writes the epic plan `epic-<text>.md` in the folder of the plans: the features, their sequence and their
   dependencies. You accept it.
3. It does one feature at a time. The plan of a feature is written only when the feature starts, because the code is
   different then. A feature starts only after the merge of the features that it depends on. In `simple`, it also waits for a
   complete feature that changed the same files.
4. At the end, it compares your original request with the code, and runs all checks.

| | `staged` | `simple` |
| --- | --- | --- |
| Branch of the epic | `epic/<text>` | none, the epic is only a plan. In the mode `auto`, as in `staged` |
| A feature starts from | the epic branch | the main branch |
| Merge of a feature | the agent does it on your computer, as one commit, after your agreement | you do it, for example with a pull request |
| At the end | you merge the epic branch into the integration branch | nothing, all features are in the main branch |

**How the script finds a merge.** In `simple`, it reads the main branch in `origin`. It finds a merge commit, one commit for
the complete branch, and new commits. If a later change of the same lines hides the merge, the agent uses `merged <number>`.
A conflict during the
merge can also hide it. This search needs Git 2.38 or later.

**Old plans.** When a different feature or person changes a file that a plan names, the script shows this file. The agent
then compares the plan with the code before it continues.

**When a small task grows,** the agent stops and proposes an epic. The existing branch becomes its first feature.

## State and continuation

The file `.ai-factory/flow-state.json` contains the open work of this computer, one record for each branch: the request,
the start commit, the path of the plan, the results of the gates, and the number of complete `finish` steps. For an epic, it
contains the features that are complete or merged. Git ignores it.

The next step is not in the file. The script finds it from the plan, the commits and the results, so a stop cannot make
it incorrect. At most one task is not complete after a stop.

```sh
node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs next
```

| Command of `flow.mjs` | Result |
| --- | --- |
| `next` | shows the open work and the next step |
| `start` | records the request from the standard input |
| `plan <file>` | records the plan. It refuses a plan without tasks or with commit groups |
| `gate verify`, `gate review` | records the block `aif-gate-result` from the standard input |
| `finish`, `finish --done` | does the steps from `finish` |
| `close` | ends the complete work |
| `epic <file>` | records the plan of an epic, also after a change of the plan |
| `feature`, `feature <number>` | creates the branch of a feature, and records its work |
| `auto start`, `auto end` | starts and ends an autonomous run |
| `decision`, `block`, `unblock` | records a decision or a problem of an autonomous run, and deletes the problem |
| `remove <file>` | deletes one file of the project that is in a commit |
| `report` | shows the report of the last autonomous run |
| `merged <number>` | records a merge that the script did not find |
| `close --epic <file>` | ends the epic. The plan, the branches and the commits stay |
| `close --unfinished` | deletes the record of work that you do not want to continue. The branch and its commits stay |

- To work on a second request, start it. It gets its own branch and its own record. Commit or stash the open files first.
- The state is not on other computers. There, the branch has the commits, but not the results, and not the plan, unless
  `plans.tracked` is `true`.

## After a context summary

When a conversation becomes too long, the agent replaces it with a summary and can lose the details. Thus the agents write
facts that only the conversation has into `.ai-factory/notes/<branch>.md`, for example a rejected option and its reason. Git
ignores this file, and `flow.mjs next` names it.

- **Claude Code:** `flow init` adds a hook to `.claude/settings.json`. After a summary, it runs `flow.mjs next --hook`, and
  the agent gets the open work and the next step. Without open work, the hook shows nothing. If you delete the hook,
  `flow init` asks before it adds it again, and with `--defaults` it does not add it.
- **Other agents:** the block in `AGENTS.md` tells the agent to run `flow.mjs next` when it does not know the next step.

## Other agents

The flow is tested with Claude Code. The other agents read the same skills, guides and scripts, but these things are different:

| | Claude Code | opencode | Codex, Cursor |
| --- | --- | --- | --- |
| What was tested | complete requests, in `aif-flow` and in the mode `auto` | version 1.3.0 finds the skills, and reads the MCP settings. No request was tested | nothing. The files come from their documentation |
| Start | `/aif-flow` | select the skill, or write "Use the skill aif-flow: \<request>" | Codex: `$aif-flow` |
| Only the user starts the skill | yes | version 2 obeys this setting. Version 1 possibly ignores it, and then only the description of the skill says it | not known |
| Open work after a context summary | a hook shows it | the block in `AGENTS.md` | the block in `AGENTS.md` |
| Review by a reader with a clean context | a subagent | a subagent | if the agent can start a subagent. If not, a new session |
| Permission list for `auto` | `auto.mjs` | the settings of the agent | the settings of the agent |

## Limits

- A guide is an instruction. The script refuses a step in an incorrect sequence, but it cannot make an agent obey.
- The independent review needs an agent that can start subagents. If this is not possible, the agent proposes a new session.
- Without a check in `checks` of `flow.yaml`, the agent must find the commands itself.
