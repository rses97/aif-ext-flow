# Step: plan

Goal: a plan that the user accepted, with small tasks. Each task is one commit.

## 1. Write the plan

If `git status` shows files in the research folder that are not in a commit, and they belong to this request, commit them
first, for example with the message `docs: save the research about <topic>`. The folder is `.ai-factory/research/`, or
`research/` next to the file `paths.research` of `.ai-factory/config.yaml`. If they do not belong to it, ask the user.

Start the skill `aif-plan` with this text. Replace the parts in `<>`:

```text
full <request>

--- Settings from aif-flow. They are not a part of the request ---
HANDOFF_BRANCH_PREPARED: 1
HANDOFF_BRANCH_NAME: <branch>
These two values apply with and without HANDOFF_MODE. The branch exists. Make sure that it is selected, and do not create or
select a branch.
Answers to your questions about preferences: write tests: yes. Logging: standard. Docs: no. Commit strategy: incremental.
Development methodology: implementation-first. A task describes its test and its code together. Roadmap: no link.
Do not write the section "Commit Plan" and do not write commit tasks. Each task is one commit, so a test and the code
that it tests are one task.
After you save the plan, do not propose next steps.
```

- For a feature of an epic, `<request>` is the text below `Request:` in the output of the script.
- If the request of the user has a different answer, for example "without tests", use the answer of the user.
- If `rules.mjs` lists no checks, find the commands in the project. Use them in the plan, and propose them to the user for
  `checks` in `flow.yaml` when you show the plan. Do not change `flow.yaml` without an agreement.
- If the project has no test tool, tell this to the user, and let the plan name a different check for each task.
- For a small request, a plan with one task is correct, and a search with subagents is not necessary.
- For a bug, the first task is a test that fails because of the bug, together with the correction. Do not start `aif-fix`.

## 2. Examine the plan

- Each task leaves the project in a working state, names its files, and names the check that proves it.
- A test is in the same task as the code that it tests. A commit with a failing test is not a working state.
- The requirements of the request are all in the plan, and the plan has nothing else.
- If the plan shows two or more results that can be merged alone, or has more than about 75,000 characters, the request
  is too large. Propose an epic to the user. If the user accepts, follow `epic-from-task.md` in the folder of this guide.

Correct the plan file directly.

## 3. Ask the user

Show the tasks, the decisions that you made, and the open questions. Ask the user to accept the plan. Do not write code
before the user accepts. If the user already accepted a plan without a look at it, for example in the request, do not ask.

## 4. Record the plan

```sh
node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs plan <path of the plan>
```
