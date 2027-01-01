# aif-ext-flow

One workflow for AI agents, from a request to a release: request, plan, code, check, review, commit, release. It is an
extension of [ai-factory](https://github.com/lee-to/ai-factory) and does not depend on a language, a framework or a product.

- The skill `aif-flow` guides a request from the plan to the commits, also for a large request with more than one branch.
- Rules, skills and checks have conditions, so an agent reads only what its change needs.
- Scripts keep the state, create the branches, examine the commit messages, and make the releases.

Claude Code is the main agent. The support for opencode, Codex and Cursor is experimental.

## Install

You need Node 22 or later, Git, and ai-factory 2.25.0. Do not install this package with `npm install`, because ai-factory copies it
into your project. Run these commands in the root folder of the project:

```sh
npm install --global ai-factory@2.25.0
ai-factory init --agents claude --config
ai-factory extension add aif-ext-flow
```

Then start `/aif` in your agent, so it describes the project for all other skills. At the end, run:

```sh
ai-factory flow init
```

If the project already uses ai-factory, do not run `ai-factory init` again, because it replaces your changes in the files of the
upstream skills.

Commit the changed files. To start the first request, type `/aif-flow <request>` in your agent.

## Update and remove

```sh
ai-factory flow update
ai-factory extension remove aif-ext-flow
```

An update shows all changes, and asks before it writes.

## Documentation

The [repository](https://github.com/rses97/aif-ext-flow) contains the full documentation and the source code.

## Licence

MIT. The package also contains parts of other authors with their own licences. `THIRD-PARTY.md` lists them.
