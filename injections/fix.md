## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-fix/SKILL.md` is stronger than these rules.
Settings that `aif-flow` gives are also stronger.

### Find the cause first

- Decide which kind of error it is. An error in the code gets a correction of the code, and not a `catch` that hides it. A
  failure from outside, for example the network or incorrect input, gets a message or a second way.
- Look for the name of the feature in the code and in the list of packages. If it is not there, the feature never existed, and
  there is no error to find.
- Look for the file in the research folder and in the lessons. A decision that is not done yet often describes the error.
- Correct the first error in a chain. One error in a shared calculation can stop parts that have no problem.
- If the same problem occurs in two different implementations, the cause is below both of them.
- A symptom of an old error is not proof that the old error is back. Compare the cause that the old lesson names.
- If the editor shows an error, run the check of the project. An editor can show the state of a different branch.

### Measure before you claim

A wrong diagnosis costs more than a measurement. Before you say that two calls behave differently, or that a library cannot do
something, run it, or read the installed version of the library.

- If a measurement finds nothing, first examine the measurement. Use it on a case that must give a result.
- Remove one part at a time to prove that a part is necessary. If you remove a group, you know only that the group is.
- If the user has different evidence, or proposes a solution that you rejected before, investigate again. Do not defend the
  first answer from memory.

### Correct it

- Do not make a type, a boundary or a check weaker to remove its message. The message shows that the code is in the wrong
  place or has the wrong form.
- Keep the original error when you throw a new one.
- When you replace own code with a library function, test also the limit cases that the old code did not have.
- Propose a larger change of the structure separately, with its exact problem and technique.
- Before you delete something because "it is not used" or "it is not permitted", prove this in the code and the settings.
- If you remove a structure, search the rules and the documentation for text about it, and correct this text in the same change.
- Add a new lesson file to Git immediately. A hook can delete a file that Git does not know.
