## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-evolve/SKILL.md` is stronger than these rules.

### Where a rule goes

This skill normally writes each rule into `skill-context/`. Here, the content of the rule decides:

| The rule is about | Place |
| --- | --- |
| how code, a test or a name is written | `.ai-factory/rules/<topic>.md`, or `.ai-factory/areas/<area>/rules/<topic>.md` |
| how a part of the system works, and why | `architecture/<topic>.md` next to the file `paths.architecture` |
| how one skill works: its steps, its questions, its report | `.ai-factory/skill-context/<skill>/SKILL.md` |

Do not write into `global-skill-context.md` or `build-skill-context.md`, because the extension replaces these files.

### Which lessons

- Run `node .ai-factory/extensions/aif-ext-flow/scripts/rules.mjs --lessons`. Each lesson without a decision is open, and the
  position in `patch-cursor.json` does not change this. Record the decision in the lesson, as part 4 of
  `.ai-factory/extensions/aif-ext-flow/guides/lesson-to-rule.md` describes. Do not delete a lesson.
- Write a rule only in the branch that the lesson comes from, or after its work is merged. If the work is rejected, its rule must
  not stay.
- If a rule exists but the agent did not read it, correct its `when` or `paths`, and not its text.

### How to write it

- One rule is in one file. Search the rules, the architecture and `skill-context/` for its words first. If a similar rule
  exists, improve it there. A checklist of a skill that only names a rule is not a copy.
- Prefer a test, a type or a check. Write the rule only for what a machine cannot examine. If a check can replace an old rule,
  propose it to the user, and delete the rule after the check works.
- If a rule has an exception, list all cases and say that the list is complete. An example with "for instance" becomes wider with
  each use.
- Keep the source of each rule: the lesson or the decision of the user.
- A new or changed rule, and a file that you only divide or make shorter, are different commits.
- Do not rewrite rules while other agents work in the project.
- Examine the size of all files that agents read with `rules.mjs --check`. Follow
  `.ai-factory/extensions/aif-ext-flow/guides/size-limits.md` for a file that is too large, and change no file only to make it
  shorter.
