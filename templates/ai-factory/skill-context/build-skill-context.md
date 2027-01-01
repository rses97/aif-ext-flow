# Rules for plans and code

The aif-workflow extension owns this file, and an update replaces it. The skills for plan, implementation, check and fix
read it, and the review compares the change with it. A rule of the project is stronger than a rule in this file.

## Before the change

- Read the code that you will change, the code that calls it, and its tests. Do not state a behaviour that you did not
  see in the code, in the documentation or in a run.
- Look for an existing function, component or pattern before you write a new one.
- If the requirements contradict each other or the code, tell the user. Do not select one of them silently.

## Plan

- Each task names its files and the check that proves it.
- If the project has areas, each task names its area. Do not divide a feature by area when the parts work only together.
- A task leaves the project in a working state.

## Code

- Make the smallest change that completes the task. Report other problems that you see, but do not correct them.
- Use the names, the structure and the style of the code around the change.
- Do not add a dependency without the agreement of the user, unless the plan contains it.
- Think about empty input, missing values and errors of other systems. Do not hide an error.
- A comment tells the reason, and not what the code does.
- Do not write a secret or personal data into code, tests, logs or commits.

## Tests

- For a bug, first write a test that fails because of the bug. Then correct the code.
- A test examines the visible behaviour, and not the internal structure.
- Do not delete, skip or weaken a test or a check to get a good result. If a test is incorrect, tell the user why.

## End of a task

- Run the checks after the last change, and not before it.
- Report the real result: what passed, what failed, and what you did not run.
