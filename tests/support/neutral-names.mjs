// The core must be equally useful for each kind of project, so it must not contain these names.
// Not in the list, because the design needs them:
// - Git tools and hosts: GitHub, GitLab, commitlint, lefthook, release-it;
// - agents: Claude Code, opencode, Codex, Cursor;
// - Node, because the scripts of the core run on it.
const names = {
  framework: [
    'Angular', 'ASP.NET', 'Astro', 'Django', 'Drupal', 'Ember.js', 'Express.js', 'FastAPI', 'Flask', 'Flutter',
    'jQuery', 'Laravel', 'NestJS', 'Next.js', 'Nuxt', 'React', 'React Native', 'Ruby on Rails', 'Spring Boot',
    'Svelte', 'Symfony', 'Tailwind', 'Vue', 'Vuetify', 'WordPress',
  ],
  language: [
    'C++', 'C#', 'Clojure', 'Elixir', 'Erlang', 'Golang', 'Haskell', 'Java', 'JavaScript', 'Kotlin', 'Lua',
    'Objective-C', 'Perl', 'PHP', 'Python', 'Ruby', 'Rust', 'Scala', 'Swift', 'TypeScript',
  ],
  tracker: ['Asana', 'Bugzilla', 'ClickUp', 'Jira', 'Linear', 'Redmine', 'Trello', 'YouTrack'],
  company: ['a3ui', 'Amazon', 'Atlassian', 'Facebook', 'Google', 'JetBrains', 'Microsoft', 'Vercel'],
};

// These names are also common English words. Only the spelling with a capital letter is a name.
const commonWords = new Set(['Angular', 'Flask', 'Flutter', 'Linear', 'React', 'Ruby', 'Rust', 'Swift']);

const patterns = Object.entries(names).flatMap(([kind, list]) => list.map(name => {
  const text = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  return { kind, name, pattern: new RegExp(`(?<![A-Za-z0-9])${text}(?![A-Za-z0-9])`, commonWords.has(name) ? '' : 'i') };
}));

export function findNames(text) {
  return patterns.filter(({ pattern }) => pattern.test(text)).map(({ kind, name }) => `${kind} "${name}"`);
}
