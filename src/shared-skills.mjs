// The skills of a project that are in one folder for all agents.
import { existsSync, lstatSync, readdirSync, readlinkSync } from 'node:fs';
import path from 'node:path';

/** The folder for the skills of the project. Each agent of the extension can read it directly or with a link. */
export const SHARED_SKILLS_FOLDER = '.agents/skills';

// opencode and Codex read the shared folder themselves, so a link would show them each skill two times.
const LINK_FOLDERS = { claude: '.claude/skills', cursor: '.cursor/skills' };

const listFolder = folder => (existsSync(folder) ? readdirSync(folder) : []);

/**
 * @param {string} folder - The full path of a folder with skills.
 * @returns {string[]} The names of the skills.
 */
export const listSkills = folder => listFolder(folder).filter(name => existsSync(path.join(folder, name, 'SKILL.md')));

function planLinks(project, folder) {
  return listSkills(path.join(project, SHARED_SKILLS_FOLDER))
    .filter(name => !lstatSync(path.join(project, folder, name), { throwIfNoEntry: false }))
    .map(name => ({ file: `${folder}/${name}`, link: path.posix.relative(folder, `${SHARED_SKILLS_FOLDER}/${name}`) }));
}

// The links of skills that the user deleted or renamed.
function planBrokenLinks(project, folder) {
  const shared = path.join(project, SHARED_SKILLS_FOLDER);

  return listFolder(path.join(project, folder)).filter(name => {
    const file = path.join(project, folder, name);

    return lstatSync(file).isSymbolicLink() && !existsSync(file) && path.dirname(path.resolve(path.dirname(file), readlinkSync(file))) === shared;
  }).map(name => ({ file: `${folder}/${name}`, before: '', after: null }));
}

/**
 * Plans the links that let each agent find the shared skills. A skill that the agent already has stays.
 * @param {string} project - The root folder of the project.
 * @param {string[]} agents - The names of the agents.
 * @returns {object[]} Changes for "writeChanges".
 */
export function planSkillLinks(project, agents) {
  return Object.entries(LINK_FOLDERS).filter(([agent]) => agents.includes(agent))
    .flatMap(([, folder]) => [...planLinks(project, folder), ...planBrokenLinks(project, folder)]);
}
