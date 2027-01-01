// The user can move the folders of ai-factory in ".ai-factory/config.yaml".
import path from 'node:path';
import { isMap, parseDocument } from '../third-party/yaml.mjs';
import { readText } from './changes.mjs';

const DEFAULT_PATHS = {
  description: '.ai-factory/DESCRIPTION.md',
  architecture: '.ai-factory/ARCHITECTURE.md',
  plans: '.ai-factory/plans/',
  plan: '.ai-factory/PLAN.md',
  fix_plan: '.ai-factory/FIX_PLAN.md',
  patches: '.ai-factory/patches/',
  research: '.ai-factory/RESEARCH.md',
  rules: '.ai-factory/rules/',
  rules_file: '.ai-factory/RULES.md',
};

/**
 * @param {string} project - The root folder of the project.
 * @returns {object} The path of each folder and file in "DEFAULT_PATHS", relative to the root folder.
 */
export function readUpstreamPaths(project) {
  const document = parseDocument(readText(project, '.ai-factory/config.yaml') ?? '');
  const own = document.errors.length === 0 && isMap(document.contents) ? document.toJS().paths : null;

  return Object.fromEntries(Object.entries(DEFAULT_PATHS).map(([key, value]) => [key, String(own?.[key] ?? value).replace(/^\.\//, '')]));
}

/**
 * @param {string} project - The root folder of the project.
 * @returns {string} The folder with one file of notes for each branch, relative to the root folder.
 */
export function getNotesFolder(project) {
  return path.posix.join(path.posix.dirname(readUpstreamPaths(project).plans.replace(/\/$/, '')), 'notes');
}

/**
 * @param {string} architecture - The path of the file about the architecture, from "readUpstreamPaths".
 * @returns {string} The folder with one file for each topic of the architecture, relative to the root folder.
 */
export const getArchitectureFolder = architecture => path.posix.join(path.posix.dirname(architecture), 'architecture');

/**
 * @param {string} project - The root folder of the project.
 * @returns {string} The folder in which "aif-explore" saves one folder for each subject, relative to the root folder.
 */
export function getResearchFolder(project) {
  return path.posix.join(path.posix.dirname(readUpstreamPaths(project).research), 'research');
}
