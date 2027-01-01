## Rules of the aif-workflow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-plan/SKILL.md` is stronger than these rules.
Settings that `aif-flow` gives are also stronger.

### A task is complete without the chat

The agent that does a task possibly sees only this task. Thus each task contains:

- the files, the result, and the check that proves the result. "Improve" is not a result;
- an existing example in the project to follow, for example a similar module, when there is one;
- the names of the rules and the skills that `rules.mjs` lists for its files, and the library that it must use;
- for a change of the structure: the exact problem and the technique, for example "move the calculation to the class that
  has the data", and not "clean up".

Put the tasks into the sequence of their dependencies. No task needs a part that a later task creates.

### Decisions that a plan must not hide

- **Names.** The code gets the names of the plan without a change. Compare each new name with the rules of the project, and
  make sure that it does not exist already.
- **Data.** When the plan contains a form of data and the code that reads it, compare both. A value that can be absent must be
  the same in both places.
- **A prototype or a design** shows the purpose. Its sample data, its exact values and its names are not requirements. Compare
  them with the real interface and the rules of the project.
- **A test** comes from the requirement. Write the expected result and its source before the code. "Add a test for the new
  code" is not sufficient, because such a test only repeats the code.
- **A new dependency:** name the package, its exact version, and why the project cannot do this with its present tools.
- **Own code or a library:** first ask the user which behaviour is necessary. Then compare the cost. A behaviour that you
  write down only as a rejected option is still a wish of the user.

Read a rule only when it decides something in the plan. Do not write a task that asks for a comment in the code. Do not select
the mode `ultra` yourself, because it costs much more.
