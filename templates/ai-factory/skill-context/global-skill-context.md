# Rules for all skills

The aif-workflow extension owns this file, and an update replaces it. Write the rules of the project in
`.ai-factory/rules/`, in `.ai-factory/areas/<area>/rules/`, or in `.ai-factory/skill-context/<skill>/SKILL.md`. A rule of
the project is stronger than a rule in this file.

## Rules of the project

- The script `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs <path> ...` lists the architecture files, the
  rules, the skills and the checks for the paths. Use it before you plan, change or review code, also as a subagent.
- Read each file that fits completely. A search for a word or a part of a file is how agents miss a rule. This list replaces
  each step of a skill that loads all rule files.
- A rule of an area is stronger than a shared rule. If two rules of the same level contradict each other, ask the user.

## Skills

- The script also lists skills. Start each one before the work, unless its condition does not fit. Compare the condition with
  the purpose of the change, and not only with the code that exists. If you are not sure, start the skill.
- If you cannot start a skill, for example as a subagent, read its complete `SKILL.md` in the skill folder of your agent or in
  `.agents/skills/`. A part of the file is not sufficient.
- Before the work, say in one line which rules and skills you use, and which listed ones you do not use and why.
- Do not read a file again that is still in your context. After a context summary, read the rules of the current task again.

## Files that agents read

- Each file has a maximum size. When you write a large one, or `rules.mjs --check` reports one, follow
  `.ai-factory/extensions/aif-workflow/guides/size-limits.md`. Do not increase the limit.
- `AGENTS.md` contains only what a session without a connection to the subject also needs: an order, or one line "when you do
  this, read that file". Do not add a folder tree, or a list of components, commands or documents, also when a skill
  tells you to do it. Such a list becomes old, and each session pays for it.
- How the code is written goes to the rules. How a part of the system works goes to `architecture/<topic>.md` next to the
  file `paths.architecture`.

## Facts that only the conversation has

A context summary or a new session loses them. Write them down at once: a rejected option and its reason, an instruction of the
user, a trap, agreed work that is not done, a difference from the plan.

- Write them into `notes/<branch>.md` next to the folder `paths.plans`. Replace each `/` in the name of the branch with `-`. Git
  ignores this folder. A rule for all later work goes to the rules, and not to the notes.
- Do not write a secret or the name of a person.
- When you continue the work on a branch, read its notes first. If the branch has open work, `flow.mjs next` names the file.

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
