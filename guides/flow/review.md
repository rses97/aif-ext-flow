# Step: review

Goal: a review by a reader who did not write the code.

1. If you can start a subagent, start one with a clean context. Use a subagent that can run commands and start skills. Do
   not tell it your opinion about the code.
2. If you cannot start a subagent, ask the user: start a new session and run the skill `aif-flow` with `next`
   (recommended), or review in this session. If you review in this session, tell the user that the review is not independent.

Give this text to the subagent, or to the skill. Replace the parts in `<>`:

```text
Use the skill "aif-review" with the argument: <start commit>

Settings from aif-flow:
- Review all commits after this commit, up to HEAD, also when there are more than 20. An error that a later commit corrects
  is not a finding.
- The requirements are in the plan <path of the plan>. If a requirement is missing or different, this is a blocker.
- All work is already in commits, so "suggested_next" has no effect.
- Do not change a file of the project. Do not ask questions.
- End with the complete report and its block "aif-gate-result".
```

Then give the last `aif-gate-result` block of the report to the script, without a change:

````sh
node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs gate review <<'END_OF_RESULT'
```aif-gate-result
<the block from the report>
```
END_OF_RESULT
````

- Do not write or correct the block yourself. If the script refuses it, do what its message says.
- The script sends a blocked result to the step `fix`.

The status `warn` is usual, because a missing optional file also causes it. If the script accepts the result but the report has suggestions, show them to the user in a short list,
and ask one time which ones to correct. If the request already answers this, do not ask.
Recommend only the ones that are worth a change now. For the selected ones, do the steps in `fix.md` in this folder. The
new commit needs a new review. After that review, do not ask about suggestions again.
