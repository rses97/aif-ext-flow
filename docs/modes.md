# Modes

`aif-flow` has two modes. They do the same steps, with the same checks and the same review.

| | Normal mode | Mode `auto` |
| --- | --- | --- |
| Start | `/aif-flow <request>` | `/aif-flow auto <request>` |
| Questions | the agent asks about the size, the plan, a contradiction and a merge | none |
| A choice that you did not describe | you decide | the agent decides, and writes it into a report |
| A problem that only you can solve | the agent waits | the agent marks the task as blocked, and does the independent work |
| Good for | work with open questions, and code that you do not know well | a clear request in a project with good tests |

The mode is on only for the request that you start with `auto`. Write `auto single` or `auto epic` to decide the size yourself.

## Before the start

`auto` does not start when:

- `checks` in `flow.yaml` has no check with `proves: behaviour`. Lint alone does not show that the code works;
- a file is not in a commit, or the folder is no Git repository;
- `flow.yaml` contains `auto: off`;
- a different autonomous run is open.

Before a long run, read your request again. Describe what the agent must not change, and give each address and each access that the
work needs. The agent cannot ask for them later.

## What the agent decides

| Situation | Action |
| --- | --- |
| A choice that can be undone | it takes the option that it recommends, and records the decision, the reason, and what you must change if it is incorrect |
| A choice that cannot be undone, a missing access, a refused permission, or two requirements that contradict each other | it blocks the task, and continues with the other ones |
| `verify` or `review` is blocked | it corrects the code, a maximum of `auto.fix_rounds` times for each feature |
| A gate finds the same error again after a correction | the work is blocked |
| Two features in sequence are blocked | the run stops |

The script counts the corrections, compares the errors, and stops the run. It also refuses to continue when `flow.yaml` changed
after the start. It finds the same error only when a gate uses the
same words. The guide also tells the agent to block a repeated error that has different words.

It never makes a release, and never merges into a shared branch. It pushes a work branch only if `git.push` is `true`.

**Epics.** An epic has the branch `epic/<text>` in `staged` and also in `simple`, because nobody merges a feature during
the run. The agent merges each complete feature into it, as one commit. A blocked feature stays in its own branch. At the
end, you examine and merge one branch.

## The report

The run ends with a report. It starts with the decisions, because nobody examined them. Then it shows the blocked work, the
complete branches with their commits and the results of their gates, and a warning if a shared branch changed on this computer. To see it again:

```sh
node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs report
```

The report stays until the next run starts. To continue blocked work:

1. Solve the problem, for example supply the access or answer the question.
2. Select the branch: `git switch <branch>`.
3. Run `node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs unblock`.
4. Start `/aif-flow next`. The agent asks questions again. It completes the blocked tasks, and then the checks and the review.

## Start it in Claude Code

Claude Code asks for a permission before it changes files or runs commands. Without you, such a question stops the work.
This script starts Claude Code with a list of permissions:

```sh
auto=".ai-factory/extensions/aif-ext-flow/scripts/auto.mjs"
node $auto start "Add an export of the orders as CSV"
```

- It uses the permission mode `dontAsk`: Claude Code refuses each action that is not in the list, and asks nothing. It never
  switches off all permission checks.
- The list permits changes inside the project, the scripts of this extension, some local Git commands, and the commands from
  `checks`. `node $auto permissions` shows it.
- It forbids `git switch`, `git commit`, `git restore`, `git push`, `gh`, `glab`, a release, and a change of `flow.yaml`. The
  agent uses `branch.mjs` for this work. Its commands for a selection, a commit, a push and a draft request accept only a work
  branch, and the last two also need `git.push` and `git.draft_request`.
- It also forbids a change of the folders `.claude/`, `.agents/`, `.opencode/`, `.codex/` and `.cursor/`, of Git hooks and of MCP
  settings, because these files give permissions or start programs, also after the run. Thus a request that changes a skill is
  blocked. Do it in the normal mode. `package.json` stays open, because normal work changes it. It can also contain commands that
  start themselves, for example `postinstall` or `simple-git-hooks`, so examine its changes before you install or commit.
- It permits a check only with its exact text, without more arguments. It cannot contain a check with `*`, and `start` names such
  a check. Put its command into a script or a build file.
- `auto.budget` in `flow.yaml` stops the run at this cost in US dollars. Claude Code estimates the cost itself, and the real
  cost can be higher. Without a budget, only the limits of your account stop the run.
- The terminal shows only the final message.

If the agent needs more commands, for example to install packages, add them to `permissions.allow` in `.claude/settings.json`.

> **The list is not a sandbox.** A check runs the code of the project, and this code can do all that your user can do. Claude
> Code compares only the text of a command. `git merge` stays in the list, so a merge into a shared branch on this computer is
> possible. The list permits no push with Git, and the report shows a changed shared branch. For code that you do not trust,
> use a container or a virtual machine.

You can also start `/aif-flow auto <request>` in an open session. Then your usual permission mode applies.

**Other agents:** start `auto` in the agent, and use its own settings for permissions. The extension has no list for them.

## After a stop

A usage limit, the budget, or a closed terminal can stop a run at any time. Each complete task is a commit, so a maximum of one
task is not complete. Continue the run without questions:

```sh
node $auto next
```

Or write `/aif-flow auto next` in the agent. To stop the run completely, run `flow.mjs auto end --unfinished`. The branches and
the commits stay.

## Cost

Each feature needs its own plan, check and review, and often more than one agent. A small task with one plan has no cheap way:
for a change of some lines, a normal request without `aif-flow` costs less.
