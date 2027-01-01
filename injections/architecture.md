## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-architecture/SKILL.md` is stronger than these rules.

Each change reads `ARCHITECTURE.md` completely, so it contains only what each change needs:

- the overview and the decision, in a short form;
- the main folders, and not each file;
- the rules about dependencies, the key principles and the errors to prevent.

Put the other content into topics, in the folder `architecture/` next to the file `paths.architecture`. One file answers one
question, for example how the modules communicate, how the data is stored, how the program starts, code examples of one layer, or
the steps of a migration. Each topic starts with this header:

```markdown
---
when: you add a module, or change how two modules talk to each other
paths: ['src/modules/**']
---
```

- `when` is necessary. Write it in the words of the work. Use `paths` only when the location of the files is a sure sign.
- Write no list of the topics into `ARCHITECTURE.md`, `AGENTS.md` or `DESCRIPTION.md`. The rule script finds them from their headers.
- A small project possibly needs no topic. Do not create a file that has only a few lines.
- On a new run, read the topics that exist. Keep them, and change only what is different now. Delete a topic only after the user
  agrees.
- The checks of this skill for required parts also accept a part that is in a topic.
- At the end, if `.ai-factory/flow.yaml` exists, run `node .ai-factory/extensions/aif-ext-flow/scripts/rules.mjs --check`. If a file
  is too large, follow `.ai-factory/extensions/aif-ext-flow/guides/size-limits.md`.
