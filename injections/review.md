## Rules of the project for this review

Do these steps before you analyze the change:

1. Read `.ai-factory/skill-context/build-skill-context.md`, if it exists. This skill does not load it itself.
2. Run `node .ai-factory/extensions/aif-workflow/scripts/rules.mjs <path> ...` with the changed files of this review. Read
   each listed rule, unless its condition does not fit the change. For a pull request, read the text of these files from
   the source that `references/PR-SOURCE.md` describes.

If the change breaks one of these rules, that is a finding. Name the rule and its file. Select the severity by the
effect of the error, and report only lines that the change contains.
