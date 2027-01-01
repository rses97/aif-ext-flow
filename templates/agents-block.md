## Workflow

This project uses the aif-workflow extension. Its settings are in `.ai-factory/flow.yaml`.

- Before you plan, change or review code, run `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs <path> ...` with
  the paths that you will change. Without a path, it uses the files that the branch changed. It lists the rules, the
  skills and the checks for these files. Read each rule, unless its condition does not fit your change.
- If the change grows to other files, run the script again with their paths.
- Before you say that the work is complete, run the listed checks. Report each command that fails or that you did not run.
- Do not push and do not create a merge request, unless `flow.yaml` permits it or the user asks for it.
