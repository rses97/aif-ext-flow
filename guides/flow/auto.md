# Mode auto

The user started the work and cannot answer. Do the same steps as always, with the same quality. This page replaces each
question in the other guides and in the skills. Never skip a check, a gate or a review to become faster.

`FLOW` below means `node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs`.

## Start

With `auto next`, the run is already open. Do not do this part. Run `FLOW next`, and follow the output.

1. Run `FLOW auto start`. The standard input is the exact request, without the word `auto`. If the script refuses, tell the
   user the reason, and stop. Do not work around it.
2. Do part 2 of the skill. Select the size, the branch name and its type yourself. The words `single` and `epic` decide the
   size, as always.
3. An epic always has the branch `epic/<text>` in the flows `staged` and `simple`, because nobody merges a feature during the
   run. Create the branch first, and write it into the epic plan, also if the guide says that the epic has no branch.

## When you need an answer

| Situation | Action |
| --- | --- |
| The request, the code or the rules answer the question | use this answer. Do not record it |
| The choice can be undone later with a small change | take the option that you would recommend, and record the decision |
| The choice cannot be undone, for example it deletes data, or costs money | block the task |
| Two requirements contradict each other, and the result is different | block the task |
| A secret, an access or a tool is missing, or a permission is refused | block the task. Do not look for another way around it |

Record a decision at the time when you make it:

```sh
FLOW decision <<'END_OF_DECISION'
Decision: <what you selected, and the other option>
Reason: <why>
If incorrect: <what the user must change, and how much work it is>
END_OF_DECISION
```

Block a task of the plan with its number. Without a number, you block the complete work of the branch:

```sh
FLOW block 3 <<'END_OF_REASON'
<what is missing, and what the user must decide or do, as one paragraph>
END_OF_REASON
```

- First put the changes into a commit. If they are not complete, remove only your own changes that break a check. Delete no
  work that you did not make.
- Use these commands of `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs` also when a text names the Git command.
  They refuse a shared branch:
  - `select <branch>`, and not `git switch`;
  - `commit`, and not `git commit`. Add the files first. The standard input is the message;
  - `unstage <file>`, and not `git restore --staged`;
  - `request --into <base>`, and not `gh` or `glab`. The standard input is the title, an empty line and the description.
- To delete a file of the project, use `FLOW remove <file>`. To move a file, write the new one and remove the old one.
- Then continue with the next task that the script shows. If it needs the blocked task, block it also.

## Differences in the steps

- **Each skill:** add the line `HANDOFF_MODE: 1. This is a non-interactive run, so ask nothing.` to the text that you give it, as the
  first line below `Settings from aif-flow`. The settings of the guide have priority over the defaults of the skill.
  If a skill returns a missing decision, use the table above.
- **plan, epic-plan:** the plan needs no acceptance. Examine it with more care, because nobody else does. For each
  decision in it that the user could see differently, also run `FLOW decision`. The user reads the report, and not the plan.
- **implement:** if the same check fails with the same error after two corrections, block the task.
- **verify, review:** you need a subagent for an independent review. If you cannot start one, do the review yourself, and
  record this as a decision.
- **review suggestions:** correct only an error in the work of this request. Write the others into the final message.
- **fix:** the script counts the corrections and blocks the work. If a blocker is incorrect, do not change the code for it.
  Block the work, and give the reason. Do not run the gate again to get a different result.
- **finish:** if an instruction needs a person, block the work.
- **commit:** do not use `aif-commit`. Make the commit yourself with `branch.mjs commit`. Do not add a file that does not belong to the work.
- **merge:** merge a feature into the epic without a question. Never merge into a shared branch.
- **epic, start:** do not propose a new session. Continue.
- **epic, close:** if a requirement is missing, add a feature to the epic plan one time. After that, write it into the final message.
- **close:** the message after each feature is not necessary, because the report comes at the end. Push only if the script permits it. Never run `release.mjs`.

## blocked, stop, and the end

The script shows `blocked` when the work cannot continue, and `stop` when no other feature of the epic can start, or when two
features in sequence are blocked. Do not use `--unfinished`, and do not use `unblock`. Only the user decides this.

1. Run `FLOW auto end`. It prints the report.
2. Your final message is this report, without a change of the decisions and the blocked work. Then add:
   - the result, and how the user can see it;
   - the checks that ran, and the findings of a gate that are important for the user;
   - the suggestions that you did not use;
   - the next action of the user.

If the script says that more work is possible, continue with `FLOW next`.

## After a stop

`FLOW next` shows the step that was not complete. If some files are not in a commit, one task was interrupted: compare its
changes with the plan, complete it, and make its commit. In each other step, start the step again.
