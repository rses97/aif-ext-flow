# From a lesson to a rule

A lesson records one corrected error. A rule prevents the error in later work. Most lessons do not need a new rule.

## 1. Write the lesson

The lessons are in `.ai-factory/patches/`, or in the folder `paths.patches` of `.ai-factory/config.yaml`. The skill
`aif-fix` writes them itself. In other cases, write one file `YYYY-MM-DD-HH.mm.md`:

```markdown
# A short title

**Files:** the changed files

## Problem

What was incorrect, and how it was found.

## Root Cause

Why it occurred.

## Prevention

What prevents this kind of error.
```

Maximum 30 lines. Do not write secrets, personal data or names of clients.

## 2. Decide

Select the first answer that fits:

1. A test, a type or a check can find the error. Add it to the project. A rule is not necessary.
2. A rule that exists covers the error, but it was not read or not clear. Correct its `when`, its `paths` or its text.
3. The error can occur again in different code. Propose a new rule.
4. The error was a single case. A rule is not necessary.

Show the user the exact text and the file of a new or changed rule, and write it only after an agreement. If you cannot
ask, write only the lesson, and leave the decision open.

## 3. Write the rule

- A rule for one area goes to `.ai-factory/areas/<area>/rules/`. A rule for the full project goes to
  `.ai-factory/rules/`.
- Add it to the file of the same topic. Make a new file only for a new topic.
- Write what to do, and the reason in one sentence. Do not tell the story of the error.

```markdown
---
when: you change a form
paths: ['apps/web/**/forms/**']
---

# Forms

- Show the error next to its field. Users did not see the message at the top of the page.
```

`when` is the condition for the agent. Without it, the agent always reads the file. `paths` hides the rule from changes
in other files. Use it only when the location of the files is a sure sign, because an agent does not see a hidden rule.

Then run `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs --check`.

## 4. Record the decision

Add one line below the title of the lesson:

- `**Rule:** .ai-factory/rules/errors.md`, with the path of the rule, the test or the check;
- `**Rule:** none, single case`, with the reason.

Add the line `**General:** yes` when the lesson is equally useful for a web app, a backend, a mobile app and
infrastructure code. It must not depend on a language, a framework or a product. Tell the user about it. The user decides
if it goes to the repository of the extension. Do not send it yourself.

`rules.mjs --lessons` shows the lessons without a decision, and the general ones.
