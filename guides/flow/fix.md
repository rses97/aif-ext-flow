# Step: fix

Goal: a commit that corrects all blockers of the gate.

1. Read the blockers in the output of the script, and the report of the gate if you still have it. If the script says that
   you must ask the user, ask before you change the code.
2. Examine each blocker in the code. If a blocker is incorrect, do not change the code for it. Show the user the reason,
   and ask. If the user agrees, run the gate again, and give it this decision together with its other settings.
3. If a task of the plan is missing or not complete, do it as in `implement.md` in this folder.
4. For an error in the code, start the skill `aif-fix` with this text:

   ```text
   --fix-now <the blockers, each with its file>

   Settings from aif-flow:
   - Write the test that shows the error first, if a test can show it.
   - Do not ask about more tests, and do not propose next steps.
   - Correct only these blockers. For a small correction, examine the code yourself, and start no subagents.
   ```

5. Run all checks that `rules.mjs --base <start commit>` lists. If it lists none, run the checks that the plan names.
6. Make one commit for the correction. Include the test, and the lesson if `aif-fix` wrote one. The error was never
   released, so add the line `Changelog: skip` at the end of the message, after an empty line:

   ```text
   fix: keep the order of the exported rows

   Changelog: skip
   ```

7. Run this command. It sends the new commit to the same gate again:

   ```sh
   node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs next
   ```
