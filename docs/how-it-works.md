# How it works

The skill `aif-flow` guides one request from the plan to the commits. You start it, and it uses the upstream skills for
the work of each step. A script keeps the state, so you can stop at any time and continue later.

## Commands

| Command | Result |
| --- | --- |
| `/aif-flow <request>` | starts a request. The agent proposes the size and the branch, and asks you one time |
| `/aif-flow single <request>` | the same, but you decided that it is one plan |
| `/aif-flow next` | continues the open work of the selected branch |
| `/aif-flow` | shows the open work |

The words `epic`, `auto`, `release` and `hotfix` come in a later version. Codex uses `$aif-flow`.

Only you can start the skill. An agent does not start it itself, because the flow is larger than a small question needs.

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

The size is an **epic** when the request has two or more results that you can check and merge alone. This version cannot
plan an epic. The agent proposes to start with the first result.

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

## State and continuation

The file `.ai-factory/flow-state.json` contains the open work of this computer, one record for each branch: the request,
the start commit, the path of the plan, the results of the gates, and the number of complete `finish` steps. Git ignores
it.

The next step is not in the file. The script finds it from the plan, the commits and the results, so a stop cannot make
it incorrect. At most one task is not complete after a stop.

```sh
node .ai-factory/extensions/aif-workflow/scripts/flow.mjs next
```

| Command of `flow.mjs` | Result |
| --- | --- |
| `next` | shows the open work and the next step |
| `start` | records the request from the standard input |
| `plan <file>` | records the plan. It refuses a plan without tasks or with commit groups |
| `gate verify`, `gate review` | records the block `aif-gate-result` from the standard input |
| `finish`, `finish --done` | does the steps from `finish` |
| `close` | ends the complete work |
| `close --unfinished` | deletes the record of work that you do not want to continue. The branch and its commits stay |

- To work on a second request, start it. It gets its own branch and its own record. Commit or stash the open files first.
- The state is not on other computers. There, the branch has the commits, but not the results, and not the plan, unless
  `plans.tracked` is `true`.

## After a context summary

When a conversation becomes too long, the agent replaces it with a summary and can lose the details.

- **Claude Code:** `flow init` adds a hook to `.claude/settings.json`. After a summary, it runs `flow.mjs next --hook`, and
  the agent gets the open work and the next step. Without open work, the hook shows nothing. If you delete the hook,
  `flow init` asks before it adds it again, and with `--defaults` it does not add it.
- **Other agents:** the block in `AGENTS.md` tells the agent to run `flow.mjs next` when it does not know the next step.

## Limits

- A guide is an instruction. The script refuses a step in an incorrect sequence, but it cannot make an agent obey.
- The independent review needs an agent that can start subagents. If this is not possible, the agent proposes a new session.
- Without a check in `checks` of `flow.yaml`, the agent must find the commands itself.
