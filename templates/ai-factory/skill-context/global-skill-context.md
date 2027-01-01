# Rules for all skills

The aif-workflow extension owns this file, and an update replaces it. Write the rules of the project in
`.ai-factory/rules/`, in `.ai-factory/areas/<area>/rules/`, or in `.ai-factory/skill-context/<skill>/SKILL.md`. A rule of
the project is stronger than a rule in this file.

## Rules of the project

- The script `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs <path> ...` lists the rules, the skills and the
  checks for the paths. Use it before you plan, change or review code, also as a subagent.
- A rule of an area is stronger than a shared rule. If two rules of the same level contradict each other, ask the user.

## Skills

- The script also lists skills. Start each one before the work, unless its condition does not fit. Compare the condition with
  the purpose of the change, and not only with the code that exists. If you are not sure, start the skill.
- If you cannot start a skill, for example as a subagent, read its complete `SKILL.md` in the skill folder of your agent or in
  `.agents/skills/`. A part of the file is not sufficient.
- Before the work, say in one line which rules and skills you use, and which listed ones you do not use and why.
- Do not read a file again that is still in your context. After a context summary, read the rules of the current task again.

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
