# Plan an epic

Goal: a plan that cuts a large request into features. The user accepted it, and the script recorded it.

`FLOW` below means `node .ai-factory/extensions/aif-workflow/scripts/flow.mjs`. Look at `git.flow` and `plans.tracked` in
`.ai-factory/flow.yaml` first.

## 1. Compare the sources

Read each source that the request names, for example a specification, an API description, a prototype or a ticket. Read
the code that the epic changes, and the rules of the project.

- Write down each contradiction between two sources, and between a source and the code.
- Write down each question that changes the result and that no source answers.
- Ask the user all these questions together, and give your recommended answer to each one. Do not continue before the
  answers, and do not select a side yourself.

## 2. Cut the features

- A feature is a vertical slice: a person can see its result, check it and merge it alone. "All database tables" or "the
  complete frontend" is a layer, and not a feature.
- After each feature, the product works. A part that is not ready must not be visible for users.
- The first feature is the smallest one that goes through all parts. It shows early if the design is correct.
- A feature that changes two areas stays one feature, when the parts work only together.
- Use a dependency when a feature needs the code of a different one, or when both change the same lines. In a flow that is not
  `staged`, such features cause a conflict if they start before the merge. Other features are independent.
- If you get only one feature, this is not an epic. Return to part 2 of the skill.

Do not plan the tasks. Each feature gets its own plan when it starts, because the code is different then.

## 3. Write the file

In the flow `staged`, create the branch of the epic first, if it does not exist:
`node .ai-factory/extensions/aif-workflow/scripts/branch.mjs start epic/<text>`.

Write the file `epic-<text>.md` in the folder of the plans. The default folder is `.ai-factory/plans/`, and `paths.plans` in
`.ai-factory/config.yaml` can change it.

```markdown
# Epic: <name>

- Branch: `epic/<text>`

## Original request

<the exact request of the user>

## Sources

- <path or address>: <what it describes>

## Decisions

- <question>: <answer>, and who decided it

## Not included

- <what the user possibly expects, but what is not a part of the epic>

## Features

### Feature 1: <name>

- Branch: `feature/<text>`
- Depends on: none
- Files: `<path>`, `<folder>/`
- Result: <what a person can do after this feature>
- Check: <how a person or a test proves the result>

### Feature 2: <name>

- Branch: `feature/<text>`
- Depends on: 1
...
```

- In a flow that is not `staged`, the epic has no branch. Write `- Branch: none` above the features.
- The numbers are the sequence of the work. A feature can depend only on a smaller number.
- `Files` are the existing files and folders that the feature needs or changes. The script compares them with Git later, and
  warns when a different feature changed them.
- Each line that starts with `- Branch:`, `- Depends on:`, `- Result:` or `- Check:` is one line. More text can follow below.

## 4. Ask the user

Show the features, their sequence, and the decisions. Ask the user to accept the plan, and correct it until the user accepts.

## 5. Record the epic

```sh
FLOW epic <path of the file>
```

If `plans.tracked` is `true`, put the file into a commit: in the flow `staged` now, on the branch of the epic, and in a
different flow on the branch of the first feature, before its first task. Use the message `docs: add the plan of the epic`.

Then follow the next step from the output.
