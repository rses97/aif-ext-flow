## Workflow

This project uses the aif-workflow extension.

- Read `.ai-factory/flow.yaml` before you plan, change code, or commit. It contains the checks, the areas of the
  repository, the branches and the permissions.
- Before you say that the work is complete, run the commands in `checks`. If a changed file is in the `paths` of an
  area, also run the `checks` of that area. Report each command that fails or that you did not run.
- Do not push and do not create a merge request, unless `flow.yaml` permits it or the user asks for it.
