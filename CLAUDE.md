# Rules for work in this repository

These rules are for the developers of the extension. This file and `.claude/` do not go to the branch `dist`.

## JavaScript

- Before you write, review or refactor JavaScript, load the skill `javascript-best-practices`.
- Before you refactor, or when you review the structure of code, also load the skill `refactoring-guru`. Name the code
  smell, and use the smallest correction. Do not add a design pattern that the code does not need.
- Both skills are in `.claude/skills/`. If you cannot load one, read its `SKILL.md` there.
- If a rule of a skill contradicts `docs/design.md`, show this to the user, and do not change the code.
- Do not change `third-party/`. The command `npm run third-party` writes it.

Keep refactoring and new behaviour in different commits, and run `npm test` before each commit.
