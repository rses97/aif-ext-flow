# Release and hotfix

Only the user decides about a release. You run the commands, explain the output, and ask before each step that changes
`origin` or the host.

`RELEASE` below means `node .ai-factory/extensions/aif-ext-flow/scripts/release.mjs`. Run `RELEASE status` first. If a step
is open, continue with it, and do not start a new release.

## release

1. Run `RELEASE start`. Show the version, the changes, and the commits without a type. If the user wants a different version,
   delete the new branch, and run the command again with `--version`.
2. Run all checks of the project on this branch. The user must also test it. Put each correction into this branch as a
   `fix:` commit. If the error is also in the last release, the line `Changelog: skip` must not be in the message.
3. When the user says that the branch is correct, run `RELEASE cut`. Show the changelog. If a text is not clear for users,
   propose a better one, and change it in the release commit before the push.
4. Ask the user: push the branch, and create a merge request into the production branch? Do this only after the agreement.
   The user merges it. Do not merge it yourself.
5. After the merge, make sure that CI passed on the production branch. Run `RELEASE finish`, and show all its steps. Say which
   shared branches it creates again, and that this deletes the content of the test branch.
6. Ask for the agreement to these steps, and then run the same command with `--yes`.

If `finish` refuses because of newer work, explain `--keep` to the user, and ask.

## hotfix

1. Run `RELEASE hotfix <text>`. Tell the user about each warning.
2. Do part 2, step 5 and part 3 of the skill `aif-flow` on this branch: the request, the plan, the code and the review. The
   branch already exists. Do not push in the step `close`.
3. Run `RELEASE cut`. Then do steps 4 to 6 above, with `RELEASE finish --hotfix`.
4. If a release branch is open, tell the user to merge the production branch into it, and to run `RELEASE cut` there again.

Do not use `--yes` without the agreement of the user in this conversation. An agreement to a previous release does not count.
