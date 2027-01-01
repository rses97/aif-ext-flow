// Compares file paths with the patterns of areas and rules. "path.matchesGlob" is not in each version of Node 22.

const escapeExpression = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "a/{b,c}" becomes "a/b" and "a/c".
function expandBraces(pattern) {
  const group = /\{([^{}]*,[^{}]*)\}/.exec(pattern);

  if (!group) {
    return [pattern];
  }

  const before = pattern.slice(0, group.index);
  const after = pattern.slice(group.index + group[0].length);

  return group[1].split(',').flatMap(part => expandBraces(before + part + after));
}

function toExpression(pattern) {
  const text = pattern.replace(/^(\.\/)+/, '').replace(/\/+$/, '');
  const source = text.split(/(\/\*\*$|\*\*\/|\*\*|\*|\?)/).map(part => {
    switch (part) {
      case '/**': return '(?:/.*)?';
      case '**/': return '(?:.*/)?';
      case '**': return '.*';
      case '*': return '[^/]*';
      case '?': return '[^/]';
      default: return escapeExpression(part);
    }
  }).join('');
  // The name of a folder also selects the files in it. "src/*" selects only the direct files.
  const isName = !/[*?]/.test(text.split('/').at(-1));

  return new RegExp(`^${source}${isName ? '(?:/.*)?' : ''}$`, 's');
}

/**
 * @param {string[]} patterns - Patterns with "*", "**", "?" and "{a,b}", or the names of folders.
 * @returns {(file: string) => boolean} True for a file that one of the patterns selects.
 */
export function createMatcher(patterns) {
  const expressions = patterns.flatMap(expandBraces).map(toExpression);

  return file => expressions.some(expression => expression.test(file));
}
