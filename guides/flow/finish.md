# Steps: finish, commit and close

`FLOW` below means `node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs`.

## finish

The project has its own steps in `finish` of `flow.yaml`. Run `FLOW finish`.

- The script runs the commands itself. If it prints an instruction, do it, and then run `FLOW finish --done`. Repeat this
  until the script prints a different next step.
- Do not make a commit between these steps.
- If a command fails, find the reason. If the code is incorrect, correct it, run the checks, and make a commit. Then run
  `FLOW next`, because the review must examine the correction. If the reason is a different one, tell the user.
- If these steps changed code or settings, run the checks again. A change of a text does not need them.

## commit

Some files are not in a commit. Look at them first. If a file does not belong to the work, ask the user.

Add the files by name, and start the skill `aif-commit` with this text:

```text
Settings from aif-flow: commit only the staged files. Do not push and do not ask about a push. Do not propose next steps.
```

The skill shows the message to the user before it makes the commit. This is the only commit that the user confirms, because
the review did not examine it. Then run `FLOW next`.

## close

1. If the script says that push is permitted, push the branch:
   `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs push`. Never push a shared branch.
   If a draft merge request is also permitted, use `branch.mjs request --into <base of the branch>` and not `push`. The
   standard input is the title, an empty line and the description. The command pushes the branch and creates the draft.
2. Run `FLOW close`. For a feature of an epic, the output shows the next step of the epic.
   First tell the user the result of the feature, as below.
3. Tell the user:
   - the result, and how the user can see it;
   - the commits and the branch, and each commit that the review did not examine;
   - which checks ran, and the result of the review;
   - the warnings, the decisions that you made, and the work that stays open;
   - the next action of a person, for example push or a merge request, if you did not do it.
