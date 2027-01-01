## Rules of the aif-workflow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif/SKILL.md` is stronger than these rules.

- **AGENTS.md.** Keep the text between the `aif-workflow` marks without a change. Write only a short description of the project, and
  one line for each important file with the condition when to read it. Do not write a folder tree, a list of components or a list
  of documents, also when the template of this skill contains them. The limit is 6,000 characters for the complete file.
- **MCP servers.** Do not write them into the settings files. The extension owns the servers of its sets, and `flow.yaml` lists
  them. Tell the user which servers help this project and why. `ai-factory flow init` adds them.
- **Skills.** After you install a skill, propose a line for `skills` in `.ai-factory/flow.yaml`: its name, and `when` in the words of
  the work. Without this line, an agent can forget the skill. If the file does not exist yet, show the lines in your last message.
- **Checks.** Find the commands for tests, types, a build and style in the files of the project. If `flow.yaml` exists and its list
  `checks` is empty, propose them. A command that shows that the code works gets `proves: behaviour`.
- **Rules.** `rules/base.md` contains only what each change needs. Put a rule for one kind of change into its own file in
  `.ai-factory/rules/`, with a header `when`.
- Write into `flow.yaml` only after the user agrees.
- **Next step.** If `flow.yaml` does not exist, the next step is `ai-factory flow init` in a terminal. If it exists, the next step
  is `aif-flow` with a request. Name it first in your last message.
