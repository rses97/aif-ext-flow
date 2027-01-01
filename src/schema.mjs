// The keys of ".ai-factory/flow.yaml". docs/configuration.md describes each of them, and a test compares both.

const choice = (values, fallback) => ({ type: 'choice', values, fallback });
const flag = fallback => ({ type: 'flag', fallback });
const list = of => ({ type: 'list', of, fallback: [] });

export const group = (keys, options = {}) => ({ type: 'group', keys, ...options });
export const text = (options = {}) => ({ type: 'text', ...options });

export function branchProblem(value) {
  const incorrect = /[\s~^:?*[\\]|\.\.|@\{|\/\/|^[-/.]|[/.]$|\.lock$/.test(value);

  return incorrect ? 'must be a correct Git branch name' : null;
}

function patternProblem(value) {
  if (value === 'conventional') {
    return null;
  }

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

function patternsProblem(value) {
  return value.startsWith('!') ? 'must not start with "!", because a pattern can only add files' : pathProblem(value);
}

export const patterns = list(text({ problem: patternsProblem }));

// The name is also the name of a folder in ".ai-factory/areas/".
function areaNameProblem(name) {
  return /^\.{0,2}$|[/\\]/.test(name) ? 'must be a name without "/" and "\\"' : null;
}

// Each agent has a different format, so a name must be correct in all of them.
function serverNameProblem(name) {
  if (['servers', 'timeout'].includes(name)) {
    return 'has a different meaning in opencode, so use a different name';
  }

  return /^[A-Za-z][\w-]*$/.test(name) ? null : 'must start with a letter, and contain only letters, digits, "_" and "-"';
}

const variable = {
  problem: value => (/^[A-Za-z_]\w*$/.test(value) ? null : 'must be the name of an environment variable, and not its value'),
};

function urlProblem(value) {
  const url = URL.canParse(value) ? new URL(value) : null;

  if (!['http:', 'https:'].includes(url?.protocol)) {
    return 'must be an address that starts with "https://" or "http://"';
  }

  return url.username || url.password ? 'must not contain a password. Use "token"' : null;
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
    hook_manager: choice(['auto', 'extension', 'project'], 'auto'),
    host: choice(['github', 'gitlab', 'none'], 'none'),
    push: flag(false),
    draft_request: flag(false),
  }),
  plans: group({ tracked: flag(false) }),
  checks,
  areas: {
    type: 'map',
    keyProblem: areaNameProblem,
    of: group({ paths: { ...patterns, required: true }, skills: list(text()), checks }),
    fallback: {},
  },
  rules: group({ max_lines: { type: 'number', whole: true, fallback: 200 } }),
  mcp: group({
    sets: list(choice(['docs', 'browser', 'browser-diagnostics'])),
    servers: {
      type: 'map',
      keyProblem: serverNameProblem,
      of: group({
        command: text({ fallback: null }),
        args: list(text()),
        env: list(text(variable)),
        url: text({ fallback: null, problem: urlProblem }),
        token: text({ fallback: null, ...variable }),
      }),
      fallback: {},
    },
  }),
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
export function findConflicts({ git, checks: shared, areas, mcp, finish }) {
  const problems = [];

  if (git.flow === 'own' && !git.rules) {
    problems.push([['git', 'rules'], 'is necessary when "git.flow" is "own"']);
  }

  if (git.draft_request && !git.push) {
    problems.push([['git', 'draft_request'], 'needs "git.push: true"']);
  }

  if (git.flow === 'staged') {
    const { production, integration, qa } = git.branches;
    const names = [production, integration, qa].filter(Boolean);

    if (new Set(names).size < names.length) {
      problems.push([['git', 'branches'], 'must contain a different name for each role']);
    }
  }

  const lists = [[['checks'], shared], ...Object.entries(areas).map(([name, area]) => [['areas', name, 'checks'], area.checks])];

  for (const [path, items] of lists) {
    const names = items.map(item => item.name);

    names.forEach((name, index) => {
      if (names.indexOf(name) !== index) {
        problems.push([[...path, index, 'name'], `repeats the name "${name}"`]);
      }
    });
  }

  for (const [name, { command, args, env, url, token }] of Object.entries(mcp.servers)) {
    const place = ['mcp', 'servers', name];

    if (Boolean(command) === Boolean(url)) {
      problems.push([place, 'must contain "command" or "url", but not both']);
    } else if (url && (args.length > 0 || env.length > 0)) {
      problems.push([place, 'can contain "args" and "env" only with "command"']);
    } else if (command && token) {
      problems.push([place, 'can contain "token" only with "url"']);
    }
  }

  finish.forEach((step, index) => {
    if (Boolean(step.run) === Boolean(step.instruction)) {
      problems.push([['finish', index], 'must contain "run" or "instruction", but not both']);
    }
  });

  return problems;
}
