# Upgrade ai-factory

This page is for the developers of the extension. It describes how to use a new version of ai-factory. The extension changes and
uses the upstream skills, so a new version can break it without an error message.

`package.json` contains one exact version. The tests, and each page with an install command, use the same version.

## 1. Read the changes

1. Find the newest version: `npm view ai-factory version`.
2. Read the release notes of each version between the old one and the new one.
3. Compare the skills that the flow uses. Start with an empty folder outside this repository:

   ```sh
   npm pack ai-factory@<old> ai-factory@<new>
   mkdir old new
   tar -xzf ai-factory-<old>.tgz -C old
   tar -xzf ai-factory-<new>.tgz -C new
   git diff --no-index --stat old/package/skills new/package/skills
   ```

   Read the complete difference of `aif-plan`, `aif-implement`, `aif-verify`, `aif-review`, `aif-commit` and `aif-fix`. Look
   for new questions, new commits, new files, and changes of the block `aif-gate-result`.

## 2. Install it and run the tests

```sh
git switch --create chore/ai-factory-<new>
npm install --save-dev --save-exact ai-factory@<new>
npm test
```

| Test that fails | What it means | What to do |
| --- | --- | --- |
| `upstream.test.mjs` | ai-factory itself changed: the install, the update, or a file format | correct the code that uses it. [design.md](design.md#14-verified-by-prototype) lists the facts |
| `minimum-skills.test.mjs` | a skill names a new optional skill | read this place. If it is only advice, add the name to the list in the test. If the skill does not work without it, add it to the minimum set |
| `flow-skill.test.mjs` | a guide uses a text or a function that does not exist now | correct the guide in `guides/flow/`, and then the test |
| `gate-result.test.mjs` | the result of a gate has a new form | correct `src/gate-result.mjs`. Do not accept a form that you did not examine |
| `install.test.mjs`, `init-*.test.mjs`, `update-*.test.mjs` | the files in a project are different | compare the files of a new project with the old ones |

Do not change a test only to make it pass. Each of these tests protects a function that the guides use.

## 3. Do one real request

The tests read the skills, but they start no agent. Thus do one small request with `/aif-flow` in a test project, up to `close`.
Make sure that:

- the plan has no commit groups, and each task is one commit;
- no skill asks a question that the guide already answers;
- the script accepts the results of `verify` and `review`.

If `aif-plan`, `aif-implement` or `aif-fix` changed their mode `HANDOFF_MODE`, also do one request with `/aif-flow auto`.

## 4. Release it

1. Change the version in `README.md`, `docs/getting-started.md` and `docs/design.md`. To find each place, run
   `git grep --fixed-strings "<old>"`.
2. If the users must do something, write it into the part "Update" of [getting-started.md](getting-started.md#update). They install
   the new ai-factory first, then run `ai-factory update` for the upstream skills, and `ai-factory flow update`.
3. Create a pull request. After the merge, release a new version of the extension.

To go back to the old version, revert the commit, and release again. A project that already has the new ai-factory must also install
the old one: `npm install --global ai-factory@<old>`.
