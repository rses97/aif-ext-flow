## Rules of the aif-ext-flow extension for this skill

These rules are stronger than the other text of this skill. A rule of the project in
`.ai-factory/skill-context/aif-commit/SKILL.md` is stronger than these rules.
Settings that `aif-flow` gives are also stronger.

### Compare the change with the plan

Only these files are the plan of the branch: a file that the user names, or the plan with the name of the branch. A plan
without the name of the branch possibly belongs to different work.

If the branch has a plan, show the user before the commit which changed files the plan does not name, and which planned files
have no change. The user decides for each difference: write the reason into the plan, or remove the change. Without a
difference, do not ask.

### An error that was never released

If the type is `fix`, find the commit that made the error, for example with `git log -S "<text>"` or `git blame`. Then examine
if the last release contains it:

```sh
git merge-base --is-ancestor <commit> <last version tag>
```

- If the release does not contain it, keep the type `fix`, and add the line `Changelog: skip` at the end of the message, after an
  empty line. Users never saw this error. Tell the user which commit it comes from.
- If the release contains it, if you cannot find the commit, or if no version tag exists, do not add the line.
- On a branch `hotfix/`, never add it.
