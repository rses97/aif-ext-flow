// The open epics on this computer: records their plans, starts their features, and finds the merged ones.
import { AutoMode } from './auto-mode.mjs';
import { correctTicketCase, listBaseBranches } from './branch-names.mjs';
import { startBranch } from './branches.mjs';
import { readEpicPlan } from './epic-plan.mjs';
import { findEpicStep } from './epic-steps.mjs';
import { FlowRun } from './flow-run.mjs';
import { assertStateIgnored, readEpics, readRuns, saveEpic, saveRun } from './flow-state.mjs';
import { isWorkBlocked } from './flow-steps.mjs';
import { findChangedPlanFiles } from './plan-age.mjs';
import { readTasks } from './plan-file.mjs';
import { Repository } from './repository.mjs';
import { getResearchFolder } from './upstream-paths.mjs';
import { UserError } from './user-error.mjs';

const formatRequest = (file, { text }) => `${text.replace(/^### /, '')}

This is one feature of the epic ${file}. That file has the sources and the decisions. Do only this feature.`;

/** Reads and changes the open epics of one project. */
export class EpicWork {
  #project;
  #config;
  #repository;
  #auto;
  #epics;

  /**
   * @param {string} project - The root folder of the project.
   * @param {object} config - The values of flow.yaml.
   * @param {object} [options]
   * @param {boolean} [options.offline] - Use the last known state of "origin".
   */
  constructor(project, config, { offline = false } = {}) {
    this.#project = project;
    this.#config = config;
    this.#repository = new Repository(project, { offline });
    this.#auto = new AutoMode(project, config);
    this.#epics = readEpics(project);
  }

  /** @returns {string[]} The plans of the open epics. */
  listFiles() {
    return [...this.#epics.keys()];
  }

  /**
   * Finds the epic that a command is about.
   * @param {string} [wanted] - The path of the plan. The default is the epic of the selected branch, or the only one.
   * @returns {string | null} The path of the plan, or null when no epic is open, or the selection is not clear.
   * @throws {UserError} When the wanted epic is not open.
   */
  findFile(wanted) {
    const files = this.listFiles();

    if (wanted) {
      if (!files.includes(wanted)) {
        throw new UserError(`The epic "${wanted}" is not open. Record its plan with "flow.mjs epic ${wanted}".`);
      }

      return wanted;
    }

    return files.length > 1 ? files.find(file => this.#belongsToSelectedBranch(file)) ?? null : files[0] ?? null;
  }

  /**
   * Records the plan of an epic, also after a change of the plan. Open work on the branch of a feature becomes a part of
   * the epic.
   * @param {string} file - The path of the plan, relative to the root folder.
   * @returns {string[]} The branches with work that is now a part of the epic.
   * @throws {UserError} When the flow cannot use the plan.
   */
  record(file) {
    assertStateIgnored(this.#project);
    const plan = this.#readPlan(file);
    const base = this.#findBase(plan);

    if (plan.branch && !base) {
      throw new UserError(`The epic branch "${plan.branch}" does not exist. Run "branch.mjs start ${plan.branch}" first.`);
    }

    const features = this.#epics.get(file)?.features ?? {};

    this.#save(file, { planBase: base, features });

    if (this.#auto.isOpen) {
      this.#auto.setEpic({ file, branch: plan.branch });
    }

    const runs = readRuns(this.#project);
    const joined = plan.features.filter(({ branch, number }) => runs.has(branch) && !runs.get(branch).epic && !features[number] && this.#repository.findLocalCommit(branch));

    for (const feature of joined) {
      saveRun(this.#project, feature.branch, { ...runs.get(feature.branch), request: formatRequest(file, feature), epic: { file, feature: feature.number, branch: plan.branch } });
    }

    return joined.map(({ branch }) => branch);
  }

  /**
   * Creates the branch of a feature, selects it, and records the start of its work.
   * @param {string} file - The path of the epic plan.
   * @param {object} [options]
   * @param {number} [options.number] - The feature. The default is the next one.
   * @param {string} [options.base] - The base. It is necessary only in the flow "own".
   * @returns {string} The result for the user.
   * @throws {UserError} When the feature cannot start now.
   */
  startFeature(file, { number, base } = {}) {
    const { plan, features, step } = this.describe(file);
    const feature = number === undefined ? step.features[0] : features.find(other => other.number === number);

    if (!feature) {
      throw new UserError(number === undefined ? 'All features of the epic are merged.' : `The epic plan has no feature ${number}.`);
    }

    this.#assertCanStart(feature, features, step);

    const context = { settings: this.#config.git, repository: this.#repository };
    const result = startBranch(context, feature.branch, { epic: plan.branch ?? undefined, base, openFiles: [file, getResearchFolder(this.#project)] });

    new FlowRun(this.#project, this.#config).start(formatRequest(file, feature), { file, feature: feature.number, branch: plan.branch });

    return result;
  }

  /**
   * Records a merge that Git does not show.
   * @param {string} file - The path of the epic plan.
   * @param {number} number - The feature.
   * @throws {UserError} When the feature does not exist, or its work is not complete.
   */
  setMerged(file, number) {
    const feature = this.describe(file).features.find(other => other.number === number);

    if (!feature) {
      throw new UserError(`The epic plan has no feature ${number}.`);
    }

    if (['open', 'blocked'].includes(feature.status)) {
      throw new UserError(`The work on feature ${number} is not complete. Select its branch "${feature.branch}", and run "flow.mjs next".`);
    }

    this.#saveMerged(file, number);
  }

  /**
   * Deletes the record of an epic. The plan, the branches and the commits stay.
   * @param {string} file - The path of the epic plan.
   * @param {object} options
   * @param {boolean} [options.unfinished] - Also when some features are not merged.
   * @throws {UserError} When some features are not merged.
   */
  close(file, { unfinished = false }) {
    if (!unfinished && this.describe(file).step.name !== 'close') {
      throw new UserError('Some features of the epic are not merged. To stop the epic, and only when the user wants this, add "--unfinished".');
    }

    this.#save(file, null);
  }

  /**
   * Finds the state of each feature, and records the new merges.
   * @param {string} file - The path of the epic plan.
   * @returns {{ file: string, plan: object, features: object[], step: object, changedFiles: string[] }} "changedFiles" are
   * the files of the next feature that changed after the plan was recorded.
   * @throws {UserError} When the flow cannot use the plan.
   */
  describe(file) {
    const plan = this.#readPlan(file);
    const base = this.#findBase(plan);

    this.#findMerges(file, plan, base);

    const runs = readRuns(this.#project);
    const features = this.#addOverlaps(file, base, plan.features.map(feature => ({ ...feature, status: this.#getStatus(file, feature, runs) })));
    const step = findEpicStep(features, { hasBranch: plan.branch !== null, isAuto: this.#auto.isOpen, isStopped: this.#auto.isStopped });
    const { planBase } = this.#epics.get(file);
    const changedFiles = step.name === 'start' && planBase && base ? findChangedPlanFiles(this.#project, step.features[0].text, { from: planBase, to: base }) : [];

    return { file, plan, features, step, changedFiles };
  }

  #save(file, epic) {
    saveEpic(this.#project, file, epic);
    this.#epics = readEpics(this.#project);
  }

  #saveMerged(file, number) {
    const epic = this.#epics.get(file);
    const commit = epic.features[number]?.commit ?? null;

    this.#save(file, { ...epic, features: { ...epic.features, [number]: { commit, isMerged: true } } });
  }

  #readPlan(file) {
    const plan = readEpicPlan(this.#project, file, this.#config.git);

    return { ...plan, features: plan.features.map(feature => ({ ...feature, branch: correctTicketCase(feature.branch, this.#config.git) })) };
  }

  // The agent merges into an epic branch on this computer. Other branches get the merges in "origin".
  #findBase({ branch }) {
    const { git: settings } = this.#config;

    if (settings.flow === 'own') {
      return null;
    }

    const name = branch ?? listBaseBranches(settings)[0];

    return (branch && this.#repository.findLocalCommit(branch)) || (this.#repository.findNewest(name)?.commit ?? null);
  }

  #belongsToSelectedBranch(file) {
    const selected = this.#repository.findCurrentBranch();
    const { branch, features } = this.#readPlan(file);

    return branch === selected || features.some(feature => feature.branch === selected);
  }

  #findMerges(file, plan, base) {
    if (!base) {
      return;
    }

    for (const { number, branch } of plan.features) {
      const { commit, isMerged = false } = this.#epics.get(file).features[number] ?? {};

      if (commit && !isMerged && this.#listTips(branch, commit).some(tip => this.#repository.hasChangesOf(base, tip))) {
        this.#saveMerged(file, number);
      }
    }
  }

  // A reviewer can add commits to the branch before the merge.
  #listTips(branch, commit) {
    const tips = this.#repository.listKnownCommits(branch).filter(tip => this.#repository.hasCommit(tip, commit));

    return [...new Set([commit, ...tips])];
  }

  #getStatus(file, { number, branch }, runs) {
    const record = this.#epics.get(file).features[number];

    if (record?.isMerged) {
      return 'merged';
    }

    if (runs.get(branch)?.epic?.file === file && this.#repository.findLocalCommit(branch)) {
      return this.#isBlocked(branch, runs) ? 'blocked' : 'open';
    }

    return record ? 'delivered' : 'new';
  }

  #isBlocked(branch, runs) {
    const run = runs.get(branch);

    return this.#auto.includes(branch) && isWorkBlocked(run, run.plan ? readTasks(this.#project, run.plan) : []);
  }

  // The plan names the files of a feature that did not start, and Git knows the files of a complete one.
  #addOverlaps(file, base, features) {
    const delivered = base ? features.filter(feature => feature.status === 'delivered') : [];
    const hasSameFiles = (feature, { number }) => {
      const { commit } = this.#epics.get(file).features[number];
      const start = commit && this.#repository.findCommonCommit(base, commit);

      return Boolean(start) && findChangedPlanFiles(this.#project, feature.text, { from: start, to: commit }).length > 0;
    };

    return features.map(feature => ({
      ...feature, overlaps: feature.status === 'new' ? delivered.filter(other => hasSameFiles(feature, other)).map(({ number }) => number) : [],
    }));
  }

  #assertCanStart(feature, features, step) {
    if (['continue', 'merge'].includes(step.name)) {
      throw new UserError(`First complete feature ${step.features[0].number}. Run "flow.mjs next" to see its next step.`);
    }

    if (step.name === 'stop' && this.#auto.isStopped) {
      throw new UserError('Too many features in sequence are blocked, so the run must stop. Run "flow.mjs next".');
    }

    if (feature.status === 'blocked') {
      throw new UserError(`Feature ${feature.number} is blocked. Only the user can solve the problem.`);
    }

    if (feature.status !== 'new') {
      throw new UserError(`The work on feature ${feature.number} is already complete${feature.status === 'merged' ? '' : ', but it is not merged'}.`);
    }

    const missing = feature.dependsOn.filter(number => features[number - 1].status !== 'merged');

    if (missing.length > 0) {
      throw new UserError(`Feature ${feature.number} depends on work that is not merged: feature ${missing.join(', ')}.`);
    }
  }
}
