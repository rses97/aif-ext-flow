# Rules for all skills

The aif-workflow extension owns this file, and an update replaces it. Write the rules of the project in
`.ai-factory/skill-context/<skill>/SKILL.md`. A rule of the project is stronger than a rule in this file.

- The file `.ai-factory/flow.yaml` contains the check commands of the project. Use these commands for tests, types,
  build and style. Do not guess a command while the list has one for the same purpose.
- `proves: behaviour` marks a check that shows that the code works. `proves: style` marks a check of the format only.
  A style check alone does not prove that a task is complete.
- If the list is empty, find the commands in the project, and propose them to the user for `flow.yaml`.
- The skill set can be small. If a skill recommends a skill that is not installed, do that work directly, or tell the
  user that the skill is optional.
