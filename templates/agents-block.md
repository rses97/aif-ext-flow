## Workflow

This project uses the aif-ext-flow extension. Its settings are in `.ai-factory/flow.yaml`.

- Before you plan, change or review code, run `node .ai-factory/extensions/aif-ext-flow/scripts/rules.mjs <path> ...` with
  the paths that you will change. Without a path, it uses the files that the branch changed. It lists the
  architecture, the rules, the skills and the checks for these files. Read each file completely and use each skill, unless
  its condition does not fit your change.
- If the change grows to other files, run the script again with their paths.
- Start each work branch with `node .ai-factory/extensions/aif-ext-flow/scripts/branch.mjs start <type>/<text>`, also when a
  skill tells you to create a branch with Git. Do not commit to a shared branch. If the script refuses, do what its
  message says, or tell the user. Do not go around it.
- A commit message has the form `type: text`, for example `fix: keep the order of the list`. Do not use `--no-verify`.
- Before you say that the work is complete, run the listed checks. Report each command that fails or that you did not run.
- Do not push and do not create a merge request, unless `flow.yaml` permits it or the user asks for it.
- The skill `aif-flow` guides a request from the plan to the commits. If you worked with it and do not know the next step,
  run `node .ai-factory/extensions/aif-ext-flow/scripts/flow.mjs next`.
