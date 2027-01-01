// The questions of "ai-factory flow init". Each item can show its value and ask for a new one.
import { statSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { listAvailableSkills, minimumSkills, supportedAgents } from './ai-factory.mjs';
import { findChecks, findTaskFiles, provesOf, runIn } from './checks.mjs';
import { findHookManager } from './hooks.mjs';
import { schema, pathProblem } from './schema.mjs';

const gitKeys = schema.keys.git.keys;
const listNames = names => (names.length > 0 ? names.join(', ') : 'none');
const listChecks = checks => (checks.length > 0 ? checks.map(check => `${check.name}: "${check.run}"`).join(', ') : 'none yet');

const flowOptions = [
  { value: 'staged', label: 'staged', about: 'A production branch, an integration branch and a test branch. For a product with planned releases.' },
  { value: 'simple', label: 'simple', about: 'One main branch and short branches. For a small project, or a project that releases often.' },
  { value: 'own', label: 'own', about: 'Your branch names and your rule file. The release commands do not work.' },
];

const toolOptions = [
  { value: 'packages', label: 'packages', about: 'commitlint and lefthook in .ai-factory/tools/, about 45 MB, not in Git. Each developer installs them with one command.' },
  { value: 'builtin', label: 'built-in script', about: 'A check of the messages with fewer rules. No packages. Each developer installs the Git hook with one command.' },
  { value: 'own', label: 'own commands', about: 'The project has its own tools. The extension adds nothing.' },
  { value: 'none', label: 'none', about: 'No tools. Nothing examines a commit message.' },
];

const hostOptions = [
  { value: 'github', label: 'GitHub', about: 'Uses the program "gh".' },
  { value: 'gitlab', label: 'GitLab', about: 'Uses the program "glab".' },
  { value: 'none', label: 'none', about: 'You create merge requests and release pages yourself.' },
];

const serverOptions = [
  { value: 'docs', label: 'docs', about: 'Current documentation of libraries, from the service context7. It gets the questions of the agent. No packages.' },
  { value: 'browser', label: 'browser', about: 'Playwright. The agent opens pages, clicks and makes screenshots. Each computer downloads a package at the first start, and needs a browser.' },
  { value: 'browser-diagnostics', label: 'browser-diagnostics', about: 'Chrome DevTools: performance, memory, network and styles. Each computer downloads a package at the first start, and needs Chrome and Node 22.12 or later.' },
];

const hasTools = git => ['packages', 'builtin'].includes(git.tools);

function findOtherManager(project, git) {
  if (git.hook_manager === 'extension') {
    return null;
  }

  return findHookManager(project) ?? (git.hook_manager === 'project' ? 'its own' : null);
}

const labelOf = (options, value) => options.find(option => option.value === value)?.label ?? value;

function folderProblem(project, folder) {
  if (folder === '.') {
    return 'An area is a part of the project, so it cannot be the root folder.';
  }

  if (pathProblem(folder)) {
    return `"${folder}" ${pathProblem(folder)}.`;
  }

  const isFolder = statSync(path.join(project, folder), { throwIfNoEntry: false })?.isDirectory();

  return isFolder ? null : `The folder "${folder}" does not exist.`;
}

// Goes through the given checks one at a time, and then asks for new ones.
async function editChecks(terminal, checks, folder) {
  const result = [];
  const nameProblem = name => (result.some(check => check.name === name) ? `The name "${name}" is already in the list.` : null);

  for (const check of checks) {
    const run = await terminal.askText(`${check.name}: Enter keeps the command, "-" removes it, or type a new one`, check.run);

    if (run !== '-') {
      result.push({ ...check, run });
    }
  }

  for (;;) {
    const run = await terminal.askUntilCorrect('One more command, or Enter to stop: ', answer => ({ value: answer }));

    if (!run) {
      return result;
    }

    const name = await terminal.askText('A short name for it, for example "test"', null, nameProblem);
    const proves = await terminal.askYesNo('Does it show that the code works (tests, types or a build)?', provesOf(name) === 'behaviour');

    result.push({ name, run: runIn(folder, run), proves: proves ? 'behaviour' : 'style' });
  }
}

async function askChecks(terminal, project, current, folder = '.') {
  const found = findChecks(project, folder);
  const place = folder === '.' ? '' : ` in ${folder}`;

  terminal.print(`  Found commands${place}: ${listChecks(found)}`);
  const files = findTaskFiles(project, folder);

  if (files.length > 0) {
    terminal.print(`  ${files.join(', ')} can have more commands, but the wizard cannot read them.`);
  }

  const options = [
    ...(current.length > 0 ? [{ value: 'current', label: `current commands: ${listChecks(current)}` }] : []),
    ...(found.length > 0 && !isDeepStrictEqual(found, current) ? [{ value: 'found', label: 'found commands' }] : []),
    { value: 'own', label: 'correct the list, or type own commands' },
    { value: 'none', label: 'none yet', about: 'The agent proposes commands later. The mode "auto" does not start without a check of behaviour.' },
  ];
  const answer = await terminal.choose(options, options[0].value);

  if (answer === 'current') {
    return current;
  }

  if (answer === 'found') {
    return found;
  }

  if (answer === 'none') {
    return [];
  }

  return editChecks(terminal, current.length > 0 ? current : found, folder);
}

function nameArea(folder, used) {
  const parts = folder.split('/');
  const short = parts.at(-1);

  return used.has(short) ? parts.join('-') : short;
}

async function askBranches(terminal, git) {
  const { production, integration, qa } = gitKeys.branches.keys;

  const problemOf = (rule, used = []) => value => {
    if (used.includes(value)) {
      return `The branch "${value}" already has a different role.`;
    }

    const problem = rule.problem(value);

    return problem && `The name ${problem}.`;
  };

  const { branches } = git;

  branches.production = await terminal.askText('Branch with the released work', branches.production, problemOf(production));

  if (git.flow === 'simple') {
    return;
  }

  branches.integration = await terminal.askText('Branch with the accepted work', branches.integration, problemOf(integration, [branches.production]));
  const answer = await terminal.askText('Branch for tests, or "-" for none', branches.qa ?? '-', value => (
    value === '-' ? null : problemOf(qa, [branches.production, branches.integration])(value)
  ));

  branches.qa = answer === '-' ? null : answer;
}

// "later: true" marks an answer that this version only records.
export const items = [
  {
    title: 'Agents',
    about: 'The programs that get the skills. ai-factory copies the skills into one folder for each agent. An agent that you do not select gets no skills.',
    show: ({ agents }) => listNames(agents.map(id => labelOf(supportedAgents, id))),
    async ask(terminal, state) {
      // The project can already use an agent that this extension does not test.
      const others = state.agents.filter(id => !supportedAgents.some(agent => agent.value === id));
      const options = [...supportedAgents, ...others.map(id => ({ value: id, label: `${id} (not tested with this extension)` }))];

      state.agents = await terminal.chooseSeveral(options, state.agents);
    },
  },
  {
    title: 'Skills',
    about: `The instructions for the agents, from ai-factory. The flow needs ${minimumSkills.length} of them. An agent reads the description of each installed skill, so a small set uses less context.`,
    show: ({ skills }) => {
      const optional = skills.filter(skill => !minimumSkills.includes(skill));

      return optional.length === 0 ? `minimum for the flow (${skills.length})` : `minimum for the flow and ${optional.length} more`;
    },
    async ask(terminal, state) {
      const available = listAvailableSkills();
      const own = [...new Set([...minimumSkills, ...state.skills])];
      const same = (a, b) => a.length === b.length;
      const current = same(own, minimumSkills) ? 'minimum' : same(own, available) ? 'all' : 'own';
      const answer = await terminal.choose([
        { value: 'minimum', label: 'minimum for the flow', about: minimumSkills.join(', ') },
        { value: 'all', label: `all (${available.length})`, about: 'Adds skills for documentation, CI, security, roadmaps and more.' },
        { value: 'own', label: 'own list', about: 'The minimum, and the skills that you name.' },
      ], current);

      if (answer === 'minimum') {
        state.skills = [...minimumSkills];
      }

      if (answer === 'all') {
        state.skills = available;
      }

      if (answer !== 'own') {
        return;
      }

      const optional = available.filter(skill => !minimumSkills.includes(skill));

      terminal.print(`  Optional skills: ${optional.join(', ')}`);
      const selected = own.filter(skill => !minimumSkills.includes(skill)).join(',');
      const read = text => text.split(',').map(name => name.trim()).filter(Boolean);
      const text = await terminal.askText('Skills with commas between them', selected, value => {
        const unknown = read(value).filter(name => !available.includes(name));

        return unknown.length > 0 ? `Unknown skills: ${unknown.join(', ')}.` : null;
      });

      state.skills = [...new Set([...minimumSkills, ...read(text)])];
    },
  },
  {
    title: 'Git flow',
    about: 'The branches that work goes through. It adds no files.',
    show: ({ config: { git } }) => {
      const { production, integration, qa } = git.branches;

      return `${git.flow} (${(git.flow === 'simple' ? [production] : [production, integration, qa]).filter(Boolean).join(', ')})`;
    },
    async ask(terminal, { project, config: { git } }) {
      git.flow = await terminal.choose(flowOptions, git.flow);
      await askBranches(terminal, git);
      git.rules = git.flow !== 'own' ? null : await terminal.askText('File with your branch rules', git.rules, value => {
        if (pathProblem(value)) {
          return `The value ${pathProblem(value)}.`;
        }

        return statSync(path.join(project, value), { throwIfNoEntry: false })?.isFile() ? null : `The file "${value}" does not exist.`;
      });
    },
  },
  {
    title: 'Branch names',
    about: 'The rule for the name of a new branch. Conventional Branch gives names such as "feature/abc-12-export". It adds no files.',
    show: ({ config: { git } }) => (git.branch_names === 'conventional' ? 'Conventional Branch' : git.branch_names),
    async ask(terminal, { config: { git } }) {
      const own = git.branch_names === 'conventional' ? null : git.branch_names;
      const answer = await terminal.choose([
        { value: 'conventional', label: 'Conventional Branch' },
        { value: 'own', label: 'own pattern', about: 'A regular expression that each new name must match.' },
      ], own ? 'own' : 'conventional');

      git.branch_names = answer === 'conventional' ? answer : await terminal.askText('Regular expression', own, value => {
        const problem = gitKeys.branch_names.problem(value);

        return problem && `The value ${problem}.`;
      });
    },
  },
  {
    title: 'Git tools',
    about: 'Tools that examine each commit message. In a later version they also make the version and the changelog.',
    show({ project, config: { git } }) {
      const manager = hasTools(git) && findOtherManager(project, git);

      return `${labelOf(toolOptions, git.tools)}${manager ? `. The project keeps its hook manager: ${manager}` : ''}`;
    },
    async ask(terminal, { project, config: { git } }) {
      git.tools = await terminal.choose(toolOptions, git.tools);
      const manager = findHookManager(project);

      if (!hasTools(git) || (!manager && git.hook_manager !== 'project')) {
        return;
      }

      terminal.print(manager ? `  The project already uses ${manager} for Git hooks.` : '  In flow.yaml, the project has its own hook manager.');
      const keep = await terminal.askYesNo('Keep it? Then you add one command to its hook "commit-msg" yourself.', git.hook_manager !== 'extension');

      git.hook_manager = keep ? 'project' : 'extension';
    },
  },
  {
    title: 'Host',
    later: true,
    about: 'The server for merge requests and release pages. It adds no files.',
    show: ({ config: { git } }) => labelOf(hostOptions, git.host),
    async ask(terminal, { config: { git } }) {
      git.host = await terminal.choose(hostOptions, git.host);
    },
  },
  {
    title: 'Checks',
    about: 'The commands that prove the work. The agents run them before they say that a task is complete. Without them, an agent must guess.',
    show: ({ config }) => listChecks(config.checks),
    async ask(terminal, { project, config }) {
      config.checks = await askChecks(terminal, project, config.checks);
    },
  },
  {
    title: 'Areas',
    about: 'Parts of one repository with their own rules and checks, for example a frontend and a backend. The rules of an area are in .ai-factory/areas/<area>/rules/. Without areas, all rules and checks apply to all files.',
    show: ({ config }) => listNames(Object.entries(config.areas).map(([name, area]) => `${name} (${area.paths.join(', ')})`)),
    async ask(terminal, { project, config }) {
      const current = Object.entries(config.areas);
      const answer = await terminal.choose([
        ...(current.length > 0 ? [{ value: 'current', label: 'current areas' }] : []),
        { value: 'none', label: 'none' },
        { value: 'folders', label: 'list of folders' },
      ], current.length > 0 ? 'current' : 'none');

      if (answer === 'current') {
        return;
      }

      const read = text => [...new Set(text.split(',').map(part => part.trim().replaceAll('\\', '/').replace(/^\.\/|\/+$/g, '')).filter(Boolean))];
      const text = answer === 'none' ? '' : await terminal.askText('Folders with commas between them, for example "apps/web, apps/api"', null, value => (
        read(value).map(folder => folderProblem(project, folder)).find(Boolean) ?? (read(value).length > 0 ? null : 'Type one folder or more.')
      ));
      const areas = {};

      for (const folder of read(text)) {
        const paths = [`${folder}/**`];
        // An area that exists keeps its name, its skills and its checks.
        const [name, area] = current.find(([, { paths: [first] }]) => first === paths[0]) ?? [nameArea(folder, new Set(Object.keys(areas))), null];

        areas[name] = { paths, skills: area?.skills ?? [], checks: await askChecks(terminal, project, area?.checks ?? [], folder) };
      }

      config.areas = areas;
    },
  },
  {
    title: 'MCP servers',
    about: 'Additional tools for the agents. The wizard writes them into the settings file of each agent. Each server uses context, so select only the necessary ones. Without them, the agents use their own tools. Write your own servers in "mcp.servers" of flow.yaml.',
    show: ({ config: { mcp } }) => listNames([...mcp.sets, ...Object.keys(mcp.servers).map(name => `${name} (own)`)]),
    async ask(terminal, { config: { mcp } }) {
      mcp.sets = await terminal.chooseSeveral(serverOptions, mcp.sets, { canBeNone: true });
    },
  },
  {
    title: 'Plans in Git',
    about: 'If the plans are not in Git, the wizard adds them to .gitignore. If they are in Git, other developers see them, and each task adds files to the history.',
    show: ({ config }) => (config.plans.tracked ? 'yes' : 'no'),
    async ask(terminal, { config }) {
      config.plans.tracked = await terminal.askYesNo('Keep the plans in Git?', config.plans.tracked);
    },
  },
  {
    title: 'Limits for "auto"',
    later: true,
    about: 'The limits of the mode without questions. It adds no files.',
    show: ({ config: { auto } }) => (auto === 'off' ? 'the mode is not permitted' : `${auto.fix_rounds} fix rounds, ${auto.budget ? `${auto.budget} US dollars` : 'no budget'}`),
    async ask(terminal, { config }) {
      const { auto } = config;

      if (!await terminal.askYesNo('Permit the mode "auto" in this project?', auto !== 'off')) {
        config.auto = 'off';

        return;
      }

      const old = auto === 'off' ? { fix_rounds: 3, budget: null } : auto;
      const rounds = await terminal.askText('Maximum number of fix rounds for each feature', String(old.fix_rounds), value => (/^[1-9]\d*$/.test(value) ? null : 'Type a whole number that is more than 0.'));
      const budget = await terminal.askText('Maximum cost of one run in US dollars, or "-" for no limit', String(old.budget ?? '-'), value => (value === '-' || Number(value) > 0 && Number.isFinite(Number(value)) ? null : 'Type a number that is more than 0, or "-".'));

      config.auto = { fix_rounds: Number(rounds), budget: budget === '-' ? null : Number(budget) };
    },
  },
  {
    title: 'Push',
    about: 'The permission to push a work branch, and to create a draft merge request. Without it, a person does this. It adds no files.',
    show: ({ config: { git } }) => (git.push ? `permitted, draft merge request ${git.draft_request ? 'permitted' : 'not permitted'}` : 'not permitted'),
    async ask(terminal, { config: { git } }) {
      git.push = await terminal.askYesNo('Permit the agent to push a work branch?', git.push);
      git.draft_request = git.push && await terminal.askYesNo('Permit the agent to create a draft merge request?', git.draft_request);
    },
  },
];

async function askItem(terminal, item, state) {
  terminal.print(`\n${item.title}\n  ${item.about}`);
  await item.ask(terminal, state);
}

// Changes "state". Returns false when the user stops.
export async function runWizard(terminal, state) {
  for (;;) {
    terminal.print('');
    items.forEach((item, index) => terminal.print(`${String(index + 1).padStart(3)}. ${item.title}${item.later ? '*' : ''}: ${item.show(state)}`));
    terminal.print('\n  * This version only records the answer. A later version uses it.');
    const answer = await terminal.askUntilCorrect('\nEnter accepts all values. A number changes one item, "d" asks each item, "q" stops: ', text => {
      if (['', 'd', 'q'].includes(text.toLowerCase())) {
        return { value: text.toLowerCase() };
      }

      const item = /^\d+$/.test(text) && items[Number(text) - 1];

      return item ? { value: item } : { problem: `Type Enter, a number from 1 to ${items.length}, "d" or "q".` };
    });

    if (answer === '') {
      return true;
    }

    if (answer === 'q') {
      return false;
    }

    for (const item of answer === 'd' ? items : [answer]) {
      await askItem(terminal, item, state);
    }
  }
}
