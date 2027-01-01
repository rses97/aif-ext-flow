## Rules of the aif-workflow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-archive/SKILL.md` is stronger than these rules.

### A complete plan takes its research with it

The skill moves the plan, but not the research that it came from. Look at the line `Source:` in the part `Research Context` of
the plan. If it names a folder `research/<topic>/` next to the file `paths.research`, and no other plan in `paths.plans` names
the same folder:

1. Ask the user if the subject is complete. A subject with open questions or a later phase is not complete.
2. If it is, move the folder to `research/<topic>/` in the folder `paths.archive`. If the file `paths.research` has a line for
   this subject, delete this line.

Never delete the folder. It is possibly the only record of why a decision was made.
