# Step: implement

Goal: all tasks of the plan are complete, and each one is a commit.

If the script says that files are not in a commit, a stop possibly interrupted the last task. Compare the changes with the
plan. Complete the task and make its commit. Do not stash or delete the changes. If no other task is open, do not start the
skill. Go to the end of this guide.

If the script says that the plan is possibly old, read the changes in the files that it lists. Correct the open tasks of the
plan, if they do not agree with the code. Then run `flow.mjs plan <path of the plan>`, also without a correction.

If a task is open, start the skill `aif-implement` with this text. Replace the parts in `<>`:

```text
@<path of the plan>

Settings from aif-flow:
- After each task: run its check, mark its checkbox in the plan, and then make one commit for the task.
- Do not ask about commits, commit checkpoints, documentation or the next step. Do not start other skills.
- Do not stash changes, do not delete the plan, and do not merge a branch or a worktree.
- After the last task, return to the guide of aif-flow.
```

Do these steps for each task:

1. Do the task. Run its check, and continue only when it passes.
2. Mark the checkbox in the plan: `- [x]`.
3. Look at `git status`. Add the files of this task by name, and make the commit. Git does not see the plan, unless the
   project keeps its plans in Git. In that case, add the plan also.
   - The message has the form `type: text` and describes the result for a reader who does not know the plan.
   - If a hook refuses the message, correct the message. Do not use `--no-verify`.
4. Continue with the next task. Do not ask the user between tasks.

Stop and ask the user when:

- the request or the plan contradicts the code;
- the work grows to files or results that the plan does not contain. If it is now two or more results that can be merged
  alone, propose an epic. If the user accepts, follow `epic-from-task.md` in the folder of this guide;
- the same check fails again after three different corrections.

If the plan changes, correct the plan file first. Do not change a complete task.

After the last task, run all checks that `rules.mjs --base <start commit>` lists. If it lists none, run the checks that the
plan names. Then run:

```sh
node .ai-factory/extensions/aif-workflow/scripts/flow.mjs next
```
