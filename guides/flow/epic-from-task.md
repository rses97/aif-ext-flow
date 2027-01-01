# Change a small task into an epic

Use this guide when the user accepted that open work becomes an epic. The open work already has a branch, and possibly
commits. It becomes the first feature.

`FLOW` below means `node .ai-factory/extensions/aif-workflow/scripts/flow.mjs`.

1. Complete the current task, and make its commit. All files must be in a commit.
2. Follow `epic-plan.md` in the folder of this guide, up to the record of the epic. Feature 1 is the result that the open
   work can reach soon, and its branch is the existing branch. The original request is the complete text of the user.
3. The script says that the open work is now a part of the epic. Select the branch of feature 1.
4. Remove the tasks of the other features from the plan of this branch. Record the plan again with `FLOW plan <file>`.
5. Follow the next step from the output.
