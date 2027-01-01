## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-explore/SKILL.md` is stronger than these rules.

### Each subject has its own folder

- In each mode, save to `research/<topic>/` next to the file `paths.research`, in the format of
  `references/ULTRA-RESEARCH-FORMAT.md`: `INDEX.md` and `RESEARCH.md`. Do not add a new subject to the file
  `paths.research`, because each start reads that complete file.
- The regular mode still asks before it saves. Do not propose to save the answer to a quick question.
- One subject is one folder, for all its sessions. If a later session changes a decision, update the Active Summary, and
  name the old decision.
- Write C4, ADR and dependency files only when the user asks for them.

### The end contains a decision

If the user wants a solution and not only facts, end with these parts:

1. Two or three real options. For each one: what it gives, what it costs, and when it fails.
2. One recommendation, and the fact that decides it.
3. A draft of the acceptance criteria. Write them below `Success signals:` in the Active Summary.
4. The facts that are still unknown, and how to find them.

### Propose a way to decide

When you have the facts and a decision is still open, propose these three ways. Recommend one of them. The person or the
source that has the answer decides which one:

- **Proposals**, with the skill `lplan`: the code and common practice have the answer. You propose, and the user corrects.
- **An interview**, with the skill `grilling`: the user has the answer, for example about the business, the priorities or
  the user experience.
- **Save and stop:** nobody has the answer now.

Do not start an interview before you have the facts, because the user cannot answer yet. If no decision is open, do not
propose a way. Write each decision below `Decisions:` in the Active Summary.

This skill never writes code. If the user answers `implement` to a list of proposals from `lplan`, accept all proposals,
save, and propose to start `/aif-flow` with the request.
