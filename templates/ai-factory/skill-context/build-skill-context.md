# Rules for plans and code

The aif-ext-flow extension owns this file, and an update replaces it. The skills for plan, implementation, check and fix
read it, and the review compares the change with it. A rule of the project is stronger than a rule in this file.

## Before the change

- Read the code that you will change, the code that calls it, and its tests. Do not state a behaviour that you did not
  see in the code, in the documentation or in a run.
- Look for an existing function, component or pattern before you write a new one.
- If the requirements contradict each other or the code, tell the user. Do not select one of them silently.
- Before you propose a name, a layout or a mechanism, show how this project already does the same thing. If it does not, show
  how known products do it. If none of them uses your solution, this is a sign against it.
- For a fact about a library, the installed version is the first source. Its documentation for the same version is the
  second, and your memory is the last. If a check is not possible, say so.

## Subagents

- A subagent starts without your knowledge and returns only a summary. Give it work that reads much and returns little, for
  example a search in many files. Give it the paths and one question.
- Keep the decisions, and code with many connections, in the main conversation. Start several agents that write code only when
  the user asks for it, and only for tasks without common files.

## Plan

- Each task names its files and the check that proves it.
- If the project has areas, each task names its area. Do not divide a feature by area when the parts work only together.
- A task leaves the project in a working state.

## Code

- Make the smallest change that completes the task. Report other problems that you see, but do not correct them.
- Use the names, the structure and the style of the code around the change.
- Do not add a dependency without the agreement of the user, unless the plan contains it.
- "This is necessary" and "this is not necessary" are claims. Remove the part, run the check, and then say it. This also applies
  to a reason in the plan.
- Do not make a type, a boundary or a check weaker, and do not hide a warning, to remove an error. Correct the cause.
- If a comment or an earlier correction promises a behaviour, make sure that each reader of this state still gets it.
- Do not show a fixed value as if it were real data. Leave the element out until the data exists.
- A temporary exception names the condition that ends it.
- Think about empty input, missing values and errors of other systems. Do not hide an error.
- Write a comment only when somebody could make an incorrect change without it, and a name, a type or a test cannot prevent this.
  It tells the reason, and not what the code does.
- Do not write a secret or personal data into code, tests, logs or commits.

## Tests

- For a bug, first write a test that fails because of the bug. Then correct the code.
- A test examines the visible behaviour, and not the internal structure.
- Do not delete, skip or weaken a test or a check to get a good result. If a test is incorrect, tell the user why.

## Corrections

- A correction by the user or a reviewer shows a kind of error, and not one place. Search the full change for the same error.
- If the user doubts a result, investigate again. Do not defend it from memory.
- After you change a name or a behaviour, search the code, the tests, the documentation and the rules for the old one. Limit the
  search with paths, because the name of an excluded folder can also exist in the code. Report each place that you leave.

## End of a task

- Run `rules.mjs` again without a path. It uses the files that really changed. Read the listed rules that you did not read, and
  compare the change with them.
- Look at the complete change one time. A hook or an editor can change a file after you wrote it.
- Run the checks after the last change, and not before it.
- Report the real result: what passed, what failed, and what you did not run.
