# Changelog

## 1.1.1 (2027-01-02)

### Bug Fixes

* link the full documentation from the page of the package (7e73a50)

## 1.1.0 (2027-01-01)

### Features

* install the extension from npm (7eb6b26)

## 1.0.0 (2027-01-01)

### ⚠ BREAKING CHANGES

* "ai-factory flow update" cannot install this version over "aif-workflow". Remove the old extension and add the new one, as "docs/getting-started.md" describes.

### Features

* rename the extension to "aif-ext-flow" (92d4a37)
* add size limits, architecture topics, shared skills and rules for upstream skills (bc2ee61)
* list the skills of a change with a condition (1fa18a5)
* tell the agents which browser server to use (f49934e)
* find checks in Makefile, justfile and Taskfile.yml (99461af)

### Bug Fixes

* protect the same files from a deletion in the mode auto, and an own folder for hooks (ea3b662)
* protect the settings, the hooks and the skills in the mode auto (04a273f)

## 0.9.0 (2027-01-01)

### Features

* end the research of "aif-explore" with a decision (ef40c26)
* install all upstream skills in each project (9588749)
* add "branch.mjs commit" and "branch.mjs request" for the mode auto (10284bc)
* add "branch.mjs select", which refuses a shared branch (5e59732)

### Bug Fixes

* remove the password from the address of "origin", and read the exact branch name (c63119b)
* show the real error of a program that ends before it reads its input (4ddffbe)
* write the key that opencode adds to its settings file (e08e65d)
