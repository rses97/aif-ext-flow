// The keys of ".ai-factory/flow.yaml". docs/configuration.md describes each of them, and a test compares both.

const choice = (values, fallback) => ({ type: 'choice', values, fallback });
const flag = fallback => ({ type: 'flag', fallback });
const list = of => ({ type: 'list', of, fallback: [] });
const group = (keys, options = {}) => ({ type: 'group', keys, ...options });
const text = (options = {}) => ({ type: 'text', ...options });

function branchProblem(value) {
  const incorrect = /[\s~^:?*[\\]|\.\.|@\{|\/\/|^[-/.]|[/.]$|\.lock$/.test(value);
  return incorrect ? 'must be a correct Git branch name' : null;
}

function patternProblem(value) {
  if (value === 'conventional') return null;
  try {
    new RegExp(value);
    return null;
  } catch {
    return 'must be "conventional" or a correct regular expression';
  }
}

export function pathProblem(value) {
  const outside = /^([/\\]|[A-Za-z]:)/.test(value) || value.split(/[/\\]/).includes('..');
  return outside ? 'must be a path inside the project, relative to its root folder' : null;
}

const checks = list(group({
  name: text(),
  run: text(),
  proves: choice(['behaviour', 'style']),
}));

export const schema = group({
  git: group({
    flow: choice(['staged', 'simple', 'own'], 'staged'),
    branches: group({
      production: text({ fallback: 'main', problem: branchProblem }),
      integration: text({ fallback: 'integration', problem: branchProblem }),
      qa: text({ fallback: 'staging', problem: branchProblem, nullable: true }),
    }),
    rules: text({ fallback: null, problem: pathProblem, nullable: true }),
    branch_names: text({ fallback: 'conventional', problem: patternProblem }),
    ticket_case: choice(['lower', 'keep'], 'lower'),
    tools: choice(['packages', 'builtin', 'own', 'none'], 'packages'),
    host: choice(['github', 'gitlab', 'none'], 'none'),
    push: flag(false),
    draft_request: flag(false),
  }),
  plans: group({ tracked: flag(false) }),
  checks,
  areas: {
    type: 'map',
    of: group({ paths: { ...list(text({ problem: pathProblem })), required: true }, skills: list(text()), checks }),
    fallback: {},
  },
  finish: list(group({
    run: text({ fallback: null }),
    instruction: text({ fallback: null }),
  })),
  auto: group({
    fix_rounds: { type: 'number', whole: true, fallback: 3 },
    budget: { type: 'number', nullable: true, fallback: null },
  }, { canBeOff: true }),
});

// Returns a problem for each pair of values that is not possible, as [key path, text].
export function findConflicts({ git, checks: shared, areas, finish }) {
  const problems = [];
  if (git.flow === 'own' && !git.rules) problems.push([['git', 'rules'], 'is necessary when "git.flow" is "own"']);
  if (git.draft_request && !git.push) problems.push([['git', 'draft_request'], 'needs "git.push: true"']);
  if (git.flow === 'staged') {
    const { production, integration, qa } = git.branches;
    const names = [production, integration, qa].filter(Boolean);
    if (new Set(names).size < names.length) problems.push([['git', 'branches'], 'must contain a different name for each role']);
  }
  const lists = [[['checks'], shared], ...Object.entries(areas).map(([name, area]) => [['areas', name, 'checks'], area.checks])];
  for (const [path, items] of lists) {
    const names = items.map(item => item.name);
    names.forEach((name, index) => {
      if (names.indexOf(name) !== index) problems.push([[...path, index, 'name'], `repeats the name "${name}"`]);
    });
  }
  finish.forEach((step, index) => {
    if (Boolean(step.run) === Boolean(step.instruction)) {
      problems.push([['finish', index], 'must contain "run" or "instruction", but not both']);
    }
  });
  return problems;
}
