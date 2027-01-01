# Step: verify

Goal: a result that shows if the code does all that the plan says.

If you can start a subagent, start one with a clean context for this step, so the check does not depend on your memory of
the work. Use a subagent that can run commands and start skills. If you cannot, do the step yourself.

Give this text to the subagent, or to the skill. Replace the parts in `<>`:

```text
Use the skill "aif-verify" for the plan <path of the plan>.

Settings from aif-flow:
- The change is all commits after <start commit>, up to HEAD. Use this range, and not the base branch of config.yaml.
- The checkboxes in the plan show the progress. An empty task list of the agent is not a problem.
- This command lists the checks: node .ai-factory/extensions/aif-ext-flow/scripts/rules.mjs --base <start commit>
  Run them, and no other ones. If it lists none, run the checks that the plan names.
- Do not change a file of the project. A file that a check creates and Git ignores is no problem. Do not ask questions, and do not start other skills.
- End with the complete report and its block "aif-gate-result".
```

Then give the last `aif-gate-result` block of the report to the script, without a change:

````sh
node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs gate verify <<'END_OF_RESULT'
```aif-gate-result
<the block from the report>
```
END_OF_RESULT
````

- Do not write or correct the block yourself. If the script refuses it, run the skill again.
- The script sends a blocked result to the step `fix`.
- The status `warn` is not a problem for the flow. Tell the user about a warning only when it has an effect on the result.
  A missing optional file, for example `ROADMAP.md`, has none.
