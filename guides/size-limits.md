# Size limits, and how to divide a file

An agent pays for each file again with each request, and a long list of rules hides the task. Thus each file that an agent
reads has a maximum size. The values are in `rules` of `.ai-factory/flow.yaml`, and this command examines them:

```sh
node .ai-factory/extensions/aif-workflow/scripts/rules.mjs --check
```

Do not change a file that is below its limit only to make it shorter. Each new wording can change the meaning.

## A file is too large

Do these steps in this sequence, and stop when the file fits:

1. Delete a rule that a different file also contains. Keep it in one place.
2. Combine narrow rules about the same subject into one rule.
3. Find a rule that a test, a type or a check can examine. Propose the check to the user. Delete the rule only after the
   check works.
4. Divide the file, or move a part of it, as the tables below show.

Do not increase the limit to get space. Only the user decides this.

## Files that you divide

| File | Where the text goes | How an agent finds it |
| --- | --- | --- |
| `.ai-factory/rules/<topic>.md`, `.ai-factory/architecture/<topic>.md` | a narrower topic next to it | `when` and `paths` in its header |
| `.ai-factory/areas/<area>/rules/<topic>.md` | a narrower topic next to it | `when` and `paths` in its header |
| `.ai-factory/skill-context/<skill>/SKILL.md` | `references/<topic>.md` in the same folder, for a part that only some runs need | a table "Read it when" in `SKILL.md` |
| a page of the documentation | `<page>/<topic>.md` next to the page | a link with its purpose on the page, or in the index of the documentation |

`rules.mjs --map` shows all topics with their conditions. The script makes this list from the headers, so do not write a
second list into a file.

## Files that stay complete

Each run that opens one of these files needs all of it. Thus move a part out, and do not divide the file.

| File | Where the text goes |
| --- | --- |
| `AGENTS.md` | the file that the text belongs to. Keep one line: when to read it |
| `.ai-factory/DESCRIPTION.md` | a page of the documentation |
| `.ai-factory/ARCHITECTURE.md` | `.ai-factory/architecture/<topic>.md` |
| `.ai-factory/RULES.md`, `.ai-factory/rules/base.md` | `.ai-factory/rules/<topic>.md`, for a rule that not every change needs |

If `paths` in `.ai-factory/config.yaml` gives a file a different place, use that place. The folder `architecture/` is always
next to the file `paths.architecture`.

## How to divide

- One file answers one question. Two files that a change always needs together stay one file.
- Each new file gets a condition. Write it in the words of the work: "you add or change a table", and not "tables".

  ```markdown
  ---
  when: you add a service, or change how two services talk to each other
  paths: ['services/**']
  ---
  ```

- Use `paths` only when the location of the files is a sure sign, because an agent does not see a hidden file.
- Use one level. A topic has no folder with more topics below it.
- Move the text, and do not write it again. Keep the headings, so the links stay correct. Then search for links and names of
  the old place, and correct them.
- Put a move and a change of a rule into two commits. In one commit, nobody can see that a rule was lost.
- At the end, compare the old text with the new files. Each rule must exist one time. Then run `rules.mjs --check`.
