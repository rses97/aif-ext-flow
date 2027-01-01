// The rules for commit messages. docs/git-flow.md of the extension repository describes them.
// An update of the extension replaces this file, unless you change it.
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'body-leading-blank': [2, 'always'],
    // A name with a capital letter or a long address is not an error.
    'subject-case': [0],
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
};
