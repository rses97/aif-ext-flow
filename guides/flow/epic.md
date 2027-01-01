# Steps of an epic

`FLOW` below means `node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs`. The output of the script names the step and
the feature. One agent works on one feature at a time.

## continue

The work on this feature is not complete. Select its branch with `git switch <branch>`, run `FLOW next`, and follow the
output.

## start

1. If the script lists files that changed after the epic plan was written, read these changes. Then compare the feature
   with the code. If the feature is not correct now, correct the epic plan, and ask the user when the result or the
   sequence changes. Then record the plan again with `FLOW epic <file>`. Without a correction, a new record is not necessary.
2. A feature needs much context. If this session already completed a feature, propose a new session with `next`. The user
   can also continue here.
3. Run `FLOW feature`. For a different feature, add its number. In the flow `own`, add `--base <branch>` from the rule file.
4. If the script says that the epic is old, run `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs refresh <epic
   branch>`. Run the checks on the epic branch, and then do this step again.

Then the feature has the same steps as each other request, and it starts with its plan.

## merge

The feature is complete, and its commits go into the epic branch as one commit.

1. Ask the user: merge the feature into the epic now? Show the message of the commit. It describes the result of the
   feature and follows the rules for messages.
2. Run `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs squash <feature branch> --into <epic branch> --message
   "<message>"`.
3. If the script refuses because the epic has new commits, do what its message says, run the checks, and do step 2 again.
4. Run `FLOW next`.

A correction of a merged feature gets a new branch and is its own request: `branch.mjs start bugfix/<text> --epic <epic
branch>`.

## wait

No feature can start now. A person must merge the complete features in the output.

- Tell the user which branches to merge, and their target. If `push` is permitted, push each branch first, if this did not
  occur.
- After the merge, the user runs the skill `aif-flow` with `next`.
- If the script still shows this step after a merge, make sure that the target branch has the feature. Then run
  `FLOW merged <number>`. A conflict, or a later change of the same lines, can hide a merge.
- If a merge request has a conflict, select its branch, merge the newest target branch into it, and correct the conflict. Run
  all checks. If the correction changes behaviour, review the new commits with the skill `aif-review`.
- The user can start an independent feature before the merge: `FLOW feature <number>`. If it changes the same files, tell the
  user that a conflict is probable.

## close

All features are merged.

1. In the flow `staged`, select the epic branch, and run `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs refresh
   <epic branch>`. It does nothing when the epic has the newest work. In the flow `simple`, select the newest main branch.
2. Run all checks of the project, and not only the checks for some files.
3. Read the original request and the decisions in the epic plan. Compare each requirement with the code. If something is
   missing, tell the user, and propose a new feature in the epic plan or a separate request.
4. In the flow `staged`: if the output permits it, push the epic branch with `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs
   push`. If a draft merge request is also permitted, use `branch.mjs request --into <integration branch>` and not `push`, as in
   the step `close` of `finish.md`. Never push a shared branch.
5. Run `FLOW close --epic <file>`.
6. Tell the user the result of each feature, the checks that ran, what is missing or different, and the next action of a
   person. In the flow `staged`, this is the merge request from the epic branch into the integration branch.
