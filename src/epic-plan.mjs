// Reads the plan of an epic. It contains decisions only, and not the progress. Thus a complete feature does not change a
// file of the project.
import { findNameProblem, isEpic } from './branch-names.mjs';
import { readText } from './changes.mjs';
import { findPathProblem } from './schema.mjs';
import { UserError } from './user-error.mjs';

const FEATURE_PATTERN = /^### Feature (\d+): *(.*)$/gm;
const NECESSARY_FIELDS = ['Branch', 'Depends on', 'Result', 'Check'];
const MINIMUM_FEATURES = 2;

/**
 * @typedef {object} Feature
 * @property {number} number
 * @property {string} title
 * @property {string} text - The complete part of the plan about this feature.
 * @property {string} branch
 * @property {number[]} dependsOn - The numbers of the features that must be merged before this one starts.
 */

// A value is one line, for example "- Branch: `feature/list`".
function findField(text, name) {
  const match = new RegExp(`^- ${name}: *(.*)$`, 'm').exec(text);

  return match ? match[1].replaceAll('`', '').trim() : '';
}

function readDependencies({ number, text }) {
  const value = findField(text, 'Depends on');

  if (/^none\.?$/i.test(value)) {
    return [];
  }

  if (!/^(feature )?\d+(, *(feature )?\d+)*$/i.test(value)) {
    throw new UserError(`Feature ${number}: "Depends on" must be "none" or the numbers of other features, for example "1, 2".`);
  }

  return value.match(/\d+/g).map(Number);
}

function parseFeature(match, text) {
  const feature = { number: Number(match[1]), title: match[2].trim(), text: text.trim() };
  const missing = [...(feature.title ? [] : ['a title']), ...NECESSARY_FIELDS.filter(name => !findField(text, name)).map(name => `the line "- ${name}: ..."`)];

  if (missing.length > 0) {
    throw new UserError(`Feature ${feature.number} does not have ${missing.join(', ')}.`);
  }

  return { ...feature, branch: findField(text, 'Branch'), dependsOn: readDependencies(feature) };
}

// The numbers are the order of the work. Thus two features cannot wait for each other.
function assertFeature(feature, index, features, settings) {
  const { number, branch, dependsOn } = feature;

  if (number !== index + 1) {
    throw new UserError(`The features must have the numbers 1, 2, 3 in this sequence, but number ${index + 1} is "${number}".`);
  }

  if (dependsOn.some(other => other < 1 || other >= number)) {
    throw new UserError(`Feature ${number} can only depend on a feature with a smaller number. Change the sequence of the features.`);
  }

  const problem = isEpic(branch) ? `"${branch}" is the name of an epic branch.` : findNameProblem(branch, settings);

  if (problem) {
    throw new UserError(`Feature ${number}: ${problem}`);
  }

  if (features.findIndex(other => other.branch === branch) !== index) {
    throw new UserError(`Two features have the branch "${branch}".`);
  }
}

// In the flow "simple", only an autonomous run uses a branch for the epic, because nobody merges the features during the run.
function readEpicBranch(header, { flow }) {
  const branch = findField(header, 'Branch');

  if (flow === 'staged' && !isEpic(branch)) {
    throw new UserError('The plan does not name the branch of the epic. Add a line above the features, for example "- Branch: epic/orders".');
  }

  if (flow === 'own' && isEpic(branch)) {
    throw new UserError(`In the flow "${flow}", an epic is only a plan and has no branch. Write "- Branch: none" above the features.`);
  }

  return isEpic(branch) ? branch : null;
}

/**
 * @param {string} project - The root folder of the project.
 * @param {string} file - The path of the plan, relative to the root folder.
 * @param {object} settings - The group "git" of flow.yaml.
 * @returns {{ branch: string | null, features: Feature[] }} "branch" is null when the epic has no branch.
 * @throws {UserError} When the file does not exist, or the flow cannot use it.
 */
export function readEpicPlan(project, file, settings) {
  const problem = findPathProblem(file);

  if (problem) {
    throw new UserError(`The path "${file}" ${problem}.`);
  }

  const text = readText(project, file);

  if (text === null) {
    throw new UserError(`The epic plan "${file}" does not exist. Restore it, or record a different one with "flow.mjs epic <file>".`);
  }

  const matches = [...text.matchAll(FEATURE_PATTERN)];

  if (matches.length < MINIMUM_FEATURES) {
    throw new UserError(`The epic plan "${file}" must have ${MINIMUM_FEATURES} features or more, and each one starts with a line such as "### Feature 1: Order list". One feature is not an epic.`);
  }

  try {
    const features = matches.map((match, index) => parseFeature(match, text.slice(match.index, matches[index + 1]?.index)));

    features.forEach((feature, index) => assertFeature(feature, index, features, settings));

    return { branch: readEpicBranch(text.slice(0, matches[0].index), settings), features };
  } catch (error) {
    throw error instanceof UserError ? new UserError(`The epic plan "${file}" is incorrect. ${error.message}`, { cause: error }) : error;
  }
}
