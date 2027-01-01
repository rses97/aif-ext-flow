# Rules for all skills

The aif-workflow extension owns this file, and an update replaces it. Write the rules of the project in
`.ai-factory/rules/`, in `.ai-factory/areas/<area>/rules/`, or in `.ai-factory/skill-context/<skill>/SKILL.md`. A rule of
the project is stronger than a rule in this file.

## Rules of the project

- The script `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs <path> ...` lists the rules, the skills and the
  checks for the paths. Use it before you plan, change or review code, also as a subagent.
- A rule of an area is stronger than a shared rule. If two rules of the same level contradict each other, ask the user.

## Checks

- Use the commands that the script lists for tests, types, build and style. Do not guess a command while the list has one
  for the same purpose.
- `behaviour` marks a check that shows that the code works. `style` marks a check of the format only. A style check alone
  does not prove that a task is complete.
- If the list is empty, find the commands in the project, and propose them to the user for `flow.yaml`.

## Lessons

- After you correct an error that a rule could prevent, follow
  `.ai-factory/extensions/aif-workflow/guides/lesson-to-rule.md`. Such an error comes from a failed check, a review or a
  correction by the user. A spelling error needs no lesson.

## Skills

- The skill set can be small. If a skill recommends a skill that is not installed, do that work directly, or tell the
  user that the skill is optional.
