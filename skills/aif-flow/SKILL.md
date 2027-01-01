---
name: aif-flow
description: The complete way of one request, from the plan to the commits - branch, plan, code, check, review. Only the user starts it.
argument-hint: "<request> | single <request> | next"
disable-model-invocation: true
---

# aif-flow

You guide one request from the plan to the commits. Other skills do the work of each step. A script keeps the state, so
you always know the next step, also after a stop or a context summary.

`FLOW` below means `node .ai-factory/extensions/aif-workflow/scripts/flow.mjs`. Run it in the root folder of the project.

## 1. Read the argument

| First word | Action |
| --- | --- |
| `next` | Run `FLOW next`, and go to part 3. |
| `single` | The user decided the size. The rest is the request. Go to part 2. |
| `epic`, `auto`, `release`, `hotfix` | If the word is a command and not a part of the request, tell the user that this version does not have it. Stop. |
| no argument | Run `FLOW next`. If there is open work, show it, and ask if you continue. If not, ask for the request. |
| other text | This is the request. Go to part 2. |

## 2. Start

1. Run `FLOW next`. If the branch has open work, ask the user: continue it, or start the new request on a new branch.
2. Read only as much code as you need to decide the size.
   - **One plan:** the request has one result that a person can check and merge. A bug or a small task always has one plan.
   - **Epic:** the request has two or more results that can be checked and merged alone. This version cannot plan an epic.
     Propose the first result as this request, and list the other results for later.
3. Ask the user one question that contains your proposal for the size, the branch name and its base. Do not ask about a
   part that the request already decides, for example the size after `single`.
4. Create the branch: `node .ai-factory/extensions/aif-workflow/scripts/branch.mjs start <type>/<text>`. Use `bugfix/` for
   a bug, `feature/` for new behaviour, and `chore/` for other work. If the script refuses, do what its message says, or
   tell the user.
   If the user wants to use the selected work branch, do not create a new one.
5. Record the work. The standard input is the exact request of the user, without the word `single`:

   ```sh
   FLOW start <<'END_OF_REQUEST'
   <request>
   END_OF_REQUEST
   ```

## 3. Do the steps

The script prints the next step and the path of its guide. Read the guide, do the step, and record its result with the
command that the guide gives. Each of these commands prints the next step. Continue until the work is closed.

- Follow the output of the script, and not your memory. If you are not sure about the state, run `FLOW next`.
- Do not change `.ai-factory/flow-state.json` yourself, and do not record a result that you do not have.
- When you start a skill, add the text that the guide gives. The skills ask questions and propose next steps for a user
  who starts them alone. In this flow, the guide answers these questions, so do not ask the user again.
- Ask the user only when the guide says it, or when the request, the code and the rules do not answer a question that
  changes the result.
- Do not push and do not create a merge request, unless the last step permits it.
