// The keys of ".ai-factory/flow.yaml". docs/configuration.md describes each of them, and a test compares both.

const choice = (values, fallback) => ({ type: 'choice', values, fallback });
const flag = fallback => ({ type: 'flag', fallback });
const list = of => ({ type: 'list', of, fallback: [] });

/**
 * The rule for a group of known keys.
 * @param {object} keys - One rule for each key.
 * @param {object} [options] - "canBeOff: true" also accepts the value "off".
 * @returns {object}
 */
export const group = (keys, options = {}) => ({ type: 'group', keys, ...options });
/**
 * The rule for a text that is not empty.
 * @param {object} [options] - "fallback", "nullable", and "problem", a function that returns the problem of a value.
 * @returns {object}
 */
export const text = (options = {}) => ({ type: 'text', ...options });

/**
 * @param {string} value - The name of a branch.
 * @returns {string | null} The problem as the end of a sentence, or null.
 */
export function findBranchProblem(value) {
  const incorrect = /[\s~^:?*[\\]|\.\.|@\{|\/\/|^[-/.]|[/.]$|\.lock$/.test(value);

  return incorrect ? 'must be a correct Git branch name' : null;
}

function findPatternProblem(value) {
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

/**
 * @param {string} value - A path in the project.
 * @returns {string | null} The problem as the end of a sentence, or null.
 */
export function findPathProblem(value) {
  const outside = /^([/\\]|[A-Za-z]:)/.test(value) || value.split(/[/\\]/).includes('..');

  return outside ? 'must be a path inside the project, relative to its root folder' : null;
}

function findPathPatternProblem(value) {
  return value.startsWith('!') ? 'must not start with "!", because a pattern can only add files' : findPathProblem(value);
}

/** The rule for a list of path patterns. */
export const PATTERNS_RULE = list(text({ problem: findPathPatternProblem }));

// The name is also the name of a folder in ".ai-factory/areas/".
function findAreaNameProblem(name) {
  return /^\.{0,2}$|[/\\]/.test(name) ? 'must be a name without "/" and "\\"' : null;
}

// Each agent has a different format, so a name must be correct in all of them.
function findServerNameProblem(name) {
  if (['servers', 'timeout'].includes(name)) {
    return 'has a different meaning in opencode, so use a different name';
  }

  return /^[A-Za-z][\w-]*$/.test(name) ? null : 'must start with a letter, and contain only letters, digits, "_" and "-"';
}

const VARIABLE_RULE = {
  problem: value => (/^[A-Za-z_]\w*$/.test(value) ? null : 'must be the name of an environment variable, and not its value'),
};

function findUrlProblem(value) {
  const url = URL.canParse(value) ? new URL(value) : null;

  if (!['http:', 'https:'].includes(url?.protocol)) {
    return 'must be an address that starts with "https://" or "http://"';
  }

  return url.username || url.password ? 'must not contain a password. Use "token"' : null;
}

const CHECKS_RULE = list(group({
  name: text(),
  run: text(),
  proves: choice(['behaviour', 'style']),
}));

/** The rule for flow.yaml. */
export const SCHEMA = group({
  git: group({
    flow: choice(['staged', 'simple', 'own'], 'staged'),
    branches: group({
      production: text({ fallback: 'main', problem: findBranchProblem }),
      integration: text({ fallback: 'integration', problem: findBranchProblem }),
      qa: text({ fallback: 'staging', problem: findBranchProblem, nullable: true }),
    }),
    rules: text({ fallback: null, problem: findPathProblem, nullable: true }),
    branch_names: text({ fallback: 'conventional', problem: findPatternProblem }),
    ticket_case: choice(['lower', 'keep'], 'lower'),
    tools: choice(['packages', 'builtin', 'own', 'none'], 'packages'),
    hook_manager: choice(['auto', 'extension', 'project'], 'auto'),
    host: choice(['github', 'gitlab', 'none'], 'none'),
    push: flag(false),
    draft_request: flag(false),
  }),
  plans: group({ tracked: flag(false) }),
  checks: CHECKS_RULE,
  areas: {
    type: 'map',
    keyProblem: findAreaNameProblem,
    of: group({ paths: { ...PATTERNS_RULE, required: true }, skills: list(text()), checks: CHECKS_RULE }),
    fallback: {},
  },
  skills: list(group({ name: text(), when: text({ fallback: null }), paths: PATTERNS_RULE })),
  rules: group({
    max_lines: { type: 'number', whole: true, fallback: 200 },
    max_characters: { type: 'number', whole: true, fallback: 15_000 },
    max_agents_file_characters: { type: 'number', whole: true, fallback: 6000 },
  }),
  mcp: group({
    sets: list(choice(['docs', 'browser', 'browser-diagnostics'])),
    servers: {
      type: 'map',
      keyProblem: findServerNameProblem,
      of: group({
        command: text({ fallback: null }),
        args: list(text()),
        env: list(text(VARIABLE_RULE)),
        url: text({ fallback: null, problem: findUrlProblem }),
        token: text({ fallback: null, ...VARIABLE_RULE }),
      }),
      fallback: {},
    },
  }),
  finish: list(group({
    run: text({ fallback: null }),
    instruction: text({ fallback: null }),
  })),
  release: group({ version_files: list(text({ problem: findPathProblem })) }),
  auto: group({
    fix_rounds: { type: 'number', whole: true, fallback: 3 },
    budget: { type: 'number', nullable: true, fallback: null },
  }, { canBeOff: true }),
});

const isBothOrNone = (first, second) => Boolean(first) === Boolean(second);

// The functions below return the problems as [key path, text].

function findGitConflicts({ git }) {
  const names = [git.branches.production, git.branches.integration, git.branches.qa].filter(Boolean);
  const hasSameNames = git.flow === 'staged' && new Set(names).size < names.length;

  return [
    ...(git.flow === 'own' && !git.rules ? [[['git', 'rules'], 'is necessary when "git.flow" is "own"']] : []),
    ...(git.draft_request && !git.push ? [[['git', 'draft_request'], 'needs "git.push: true"']] : []),
    ...(hasSameNames ? [[['git', 'branches'], 'must contain a different name for each role']] : []),
  ];
}

function findRepeatedNames(keys, items) {
  const names = items.map(item => item.name);

  return names.flatMap((name, index) => (
    names.indexOf(name) === index ? [] : [[[...keys, index, 'name'], `repeats the name "${name}"`]]
  ));
}

function findNameConflicts({ checks, areas, skills }) {
  return [
    ...findRepeatedNames(['checks'], checks),
    ...Object.entries(areas).flatMap(([name, area]) => findRepeatedNames(['areas', name, 'checks'], area.checks)),
    ...findRepeatedNames(['skills'], skills),
  ];
}

function findServerProblem({ command, args, env, url, token }) {
  if (isBothOrNone(command, url)) {
    return 'must contain "command" or "url", but not both';
  }

  if (url && (args.length > 0 || env.length > 0)) {
    return 'can contain "args" and "env" only with "command"';
  }

  return command && token ? 'can contain "token" only with "url"' : null;
}

function findServerConflicts({ mcp }) {
  return Object.entries(mcp.servers).flatMap(([name, server]) => {
    const problem = findServerProblem(server);

    return problem ? [[['mcp', 'servers', name], problem]] : [];
  });
}

function findFinishConflicts({ finish }) {
  return finish.flatMap((step, index) => (
    isBothOrNone(step.run, step.instruction) ? [[['finish', index], 'must contain "run" or "instruction", but not both']] : []
  ));
}

/**
 * Finds values that are correct alone, but not possible together.
 * @param {object} config - The values of flow.yaml.
 * @returns {[Array<string | number>, string][]} The path of the key and the problem, for each conflict.
 */
export function findConflicts(config) {
  return [findGitConflicts, findNameConflicts, findServerConflicts, findFinishConflicts].flatMap(find => find(config));
}
