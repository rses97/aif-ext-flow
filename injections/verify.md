## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-verify/SKILL.md` is stronger than these rules.
Settings that `aif-flow` gives are also stronger.

- **A broken rule is a failure,** and not a warning, when the change contains the code. Name the file, the line and the rule.
  List an old problem in code that the change does not touch separately. It does not block the result.
- **Compare the change with the plan in both directions.** List each changed file that the plan does not name, and each
  planned file without a change. Each one needs a reason in the plan or in a commit.
- **A test counts only when it fails without the change.** A test file that exists is not proof. If you are not sure, and the
  settings permit it, change the code for a moment, look at the result, and restore the code.
- **If a task names a technique,** make sure that the change uses this technique. A new name for a variable does not move a
  responsibility.
- **If a task contains a search as its check,** examine the purpose of the search. Code that only makes the search empty is a
  failure.
- **Library calls:** compare them with the installed version, and not with your memory.
- **After a merge or a rebase,** a check of types is not sufficient. Run the tests, and compare the shared files with the other
  branch. Look for files that now exist two times, with the old and the new name.
