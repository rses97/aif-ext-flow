// Creates a draft pull request or merge request for the selected work branch.
import { getWorkBranch, pushBranch } from './branches.mjs';
import { getHostProgram, runHost } from './host.mjs';
import { UserError } from './user-error.mjs';

const CREATE_ARGUMENTS = {
  github: ({ name, into, title, url }) => ['pr', 'create', '--draft', `--repo=${url}`, `--head=${name}`, `--base=${into}`, `--title=${title}`, '--body-file=-'],
  gitlab: ({ name, into, title, url }) => [
    'mr', 'create', '--draft', `--repo=${url}`, `--source-branch=${name}`, `--target-branch=${into}`, `--title=${title}`, '--description-file=-', '--yes',
  ],
};

/**
 * Pushes the selected work branch, and creates a draft for it. The repository is always "origin".
 * @param {{ project: string, settings: object, repository: object }} context
 * @param {{ into: string, text: string }} request - The target branch, and the text. Its first line is the title.
 * @returns {string} The result for the user.
 * @throws {UserError} When flow.yaml does not permit a draft, a branch is not correct, or the host refuses.
 */
export function createDraftRequest({ project, settings, repository }, { into, text }) {
  const { host } = settings;

  if (!settings.draft_request || !Object.hasOwn(CREATE_ARGUMENTS, host)) {
    throw new UserError('"git.draft_request" and "git.host" in flow.yaml do not permit a draft request. A person creates the request.');
  }

  const name = getWorkBranch(settings, repository);
  const [title, ...body] = text.trim().split('\n');

  if (!title) {
    throw new UserError('The standard input is empty. Its first line is the title, and the other lines are the description.');
  }

  if (into === name || !repository.findNewest(into)) {
    throw new UserError(`"${into}" is not a correct target. Give the base of the branch "${name}".`);
  }

  pushBranch({ settings, repository });
  const program = getHostProgram(host);
  const url = repository.getOriginUrl();
  const { isStarted, isComplete, output } = runHost(project, host, CREATE_ARGUMENTS[host]({ name, into, title, url }), body.join('\n').trim());

  if (!isStarted) {
    throw new UserError(`The branch is pushed, but the program "${program}" did not start. Install it, or ask a person to create the request.`);
  }

  if (!isComplete) {
    throw new UserError(`The branch is pushed, but "${program}" did not create the request.\n${output}`);
  }

  return output;
}
