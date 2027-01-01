// The work of one branch in "aif-flow": records the facts, and refuses a step when the previous one is not complete.
import { spawnSync } from 'node:child_process';
import { AutoMode } from './auto-mode.mjs';
import { findNameProblem, isReleaseWork, listBaseBranches, listSharedBranches } from './branch-names.mjs';
import { readText } from './changes.mjs';
import { findNextStep, getTaskNumber, listPossibleTasks } from './flow-steps.mjs';
import { assertStateIgnored, readEpics, readRuns, saveEpic, saveRun } from './flow-state.mjs';
import { GATES, parseGateResult } from './gate-result.mjs';
import { findChangedPlanFiles } from './plan-age.mjs';
import { assertPlan, readTasks } from './plan-file.mjs';
import { Repository } from './repository.mjs';
import { UserError } from './user-error.mjs';
import { getNotesFolder, getResearchFolder } from './upstream-paths.mjs';

const BRANCH_SCRIPT = 'branch.mjs start <type>/<text>';

/** The open work of the selected branch. */
export class FlowRun {
  #project;
  #config;
  #repository;
  #branch;
  #run;
  #auto;

  /**
   * @param {string} project - The root folder of the project.
   * @param {object} config - The values of flow.yaml.
   */
  constructor(project, config) {
    this.#project = project;
    this.#config = config;
    this.#repository = new Repository(project);
    this.#branch = this.#repository.findCurrentBranch();
    this.#run = readRuns(project).get(this.#branch) ?? null;
    this.#auto = new AutoMode(project, config);
  }

  /** @returns {boolean} True when the selected branch has open work. */
  get isOpen() {
    return this.#run !== null;
  }

  /** @returns {string | null} The file with the notes about the selected branch, or null when it does not exist. */
  findNotes() {
    const file = `${getNotesFolder(this.#project)}/${this.#branch?.replaceAll('/', '-')}.md`;

    return this.#branch && readText(this.#project, file) !== null ? file : null;
  }

  /** @returns {string[]} The other branches on this computer with open work. */
  listOtherBranches() {
    return [...readRuns(this.#project).keys()].filter(name => name !== this.#branch && this.#repository.findLocalCommit(name));
  }

  /**
   * Records the start of the work on the selected branch.
   * @param {string} request - The text of the user.
   * @param {{ file: string, feature: number, branch: string | null }} [epic] - The epic that the work is a part of.
   * @throws {UserError} When the branch or the working tree is not correct.
   */
  start(request, epic) {
    if (this.#run) {
      throw new UserError(`The branch "${this.#branch}" already has open work. Run "flow.mjs next" to continue, or "flow.mjs close --unfinished" to stop it.`);
    }

    if (request.trim() === '') {
      throw new UserError('The request is empty. Give the text of the user on the standard input.');
    }

    this.#assertWorkBranch();
    assertStateIgnored(this.#project);
    this.#repository.assertReady([getResearchFolder(this.#project), ...(epic ? [epic.file] : [])]);
    const start = this.#repository.getCurrentCommit();

    this.#save({ request: request.trim(), start, plan: null, gates: {}, finished: 0, ...(epic && { epic }) });

    if (this.#auto.isOpen) {
      this.#auto.addWork({ branch: this.#branch, start });
    }
  }

  /**
   * Records the plan. A new plan makes the results of the gates invalid.
   * @param {string} file - The path of the plan, relative to the root folder.
   * @throws {UserError} When the flow cannot use the plan.
   */
  setPlan(file) {
    this.#assertOpen();
    assertPlan(this.#project, file);
    this.#save({ ...this.#run, plan: file, planBase: this.#findBase(), gates: {}, finished: 0 });
  }

  /**
   * Records the result of a gate for the newest commit.
   * @param {string} gate - One of "GATES".
   * @param {string} report - The text with the block "aif-gate-result".
   * @throws {UserError} When the gate cannot run now, or the report has no correct result.
   */
  setGateResult(gate, report) {
    this.#assertOpen();
    this.#assertGateIsPossible(gate);
    const { status, blockers } = parseGateResult(report, gate);
    const commit = this.#repository.getCurrentCommit();
    const previous = this.#run.gates[gate];
    // A second result for the same commit is not a new round.
    const isNewRound = status === 'fail' && previous?.commit !== commit;
    const rounds = status === 'fail' ? (previous?.rounds ?? 0) + (isNewRound ? 1 : 0) : 0;

    this.#save({ ...this.#run, gates: { ...this.#run.gates, [gate]: { status, commit, blockers, rounds } }, finished: 0 });

    if (isNewRound && this.#isAuto) {
      this.#countFailure(gate, blockers, previous);
    }
  }

  /**
   * Records why the agent cannot continue without the user.
   * @param {string} reason
   * @param {number | null} task - The number of the task, or null for the complete work.
   * @throws {UserError} When the run is not autonomous, the task is not open, or a file is not in a commit.
   */
  block(reason, task) {
    this.#assertOpen();

    if (!this.#isAuto) {
      throw new UserError('The user can answer now, so ask the user. Only an autonomous run records a blocked task.');
    }

    if (reason.trim() === '') {
      throw new UserError('The reason is empty. Give it on the standard input: what is missing, and what the user must decide or do.');
    }

    if (task !== null && !listPossibleTasks(this.#run, this.#readTasks()).some(item => getTaskNumber(item) === task)) {
      throw new UserError(`The plan has no open task ${task}.`);
    }

    if (this.#repository.listOpenFiles().length > 0) {
      throw new UserError('Some files are not in a commit, and the next work must start from a clean state. Do not delete them. Make a commit on this branch first, for example "chore: save the incomplete work".');
    }

    this.#addBlocked({ task, reason: reason.replace(/\s+/g, ' ').trim() });
  }

  /**
   * Deletes the recorded reasons, because the user solved the problem.
   * @throws {UserError} When nothing is blocked.
   */
  unblock() {
    this.#assertOpen();

    if (!this.#run.blocked?.length) {
      throw new UserError('Nothing on this branch is blocked.');
    }

    this.#save({ ...this.#run, blocked: [], failures: 0 });
  }

  /**
   * Does the steps from "finish" in flow.yaml, up to the first one that is an instruction.
   * @param {object} options
   * @param {boolean} options.isDone - The agent did the instruction that comes next.
   * @param {(text: string) => void} options.print - Shows one text.
   * @returns {string | null} The instruction that the agent must do now, or null when all steps are complete.
   * @throws {UserError} When the review is not complete, or a command fails.
   */
  finish({ isDone, print }) {
    this.#assertOpen();
    const steps = this.#config.finish;

    if (steps.length === 0) {
      throw new UserError('"finish" in flow.yaml has no steps. Run "flow.mjs next".');
    }

    if (this.#run.finished < steps.length && this.findStep().name !== 'finish') {
      throw new UserError('The steps in "finish" come after the review. Run "flow.mjs next" to see the step that comes now.');
    }

    if (isDone) {
      this.#completeInstruction(steps);
    }

    while (this.#run.finished < steps.length) {
      const { run: command, instruction } = steps[this.#run.finished];

      if (instruction) {
        return instruction;
      }

      print(`Run: ${command}`);
      this.#runCommand(command);
      this.#countFinished();
    }

    return null;
  }

  /**
   * Deletes the record. The branch, the commits and the plan stay.
   * @param {object} options
   * @param {boolean} [options.unfinished] - Also when the work is not complete.
   * @throws {UserError} When the work is not complete.
   */
  close({ unfinished = false }) {
    this.#assertOpen();

    if (!unfinished && this.findStep().name !== 'close') {
      throw new UserError('The work is not complete. Run "flow.mjs next" to see the next step. To stop the work, and only when the user wants this, add "--unfinished".');
    }

    if (!unfinished && this.#run.epic) {
      this.#deliverFeature(this.#run.epic);
    }

    if (!unfinished && this.#isAuto) {
      const gates = Object.fromEntries(Object.entries(this.#run.gates).map(([gate, { status }]) => [gate, status]));

      this.#auto.setComplete(this.#branch, { commit: this.#repository.getCurrentCommit(), gates });
    }

    saveRun(this.#project, this.#branch, null);
    this.#run = null;
  }

  /**
   * @returns {{ name: string, gate?: string, reason?: string }} The next step.
   * @throws {UserError} When the plan does not exist.
   */
  findStep() {
    return findNextStep(this.#run, {
      tasks: this.#readTasks(),
      commit: this.#repository.getCurrentCommit(),
      isClean: this.#repository.listOpenFiles().length === 0,
      finishCount: this.#config.finish.length,
      isAuto: this.#isAuto,
    });
  }

  /** @returns {object} The facts for a report about the work. */
  describe() {
    const tasks = this.#readTasks();
    const [nextTask] = this.#isAuto ? listPossibleTasks(this.#run, tasks) : tasks.filter(task => !task.isComplete);

    return {
      ...this.#run, branch: this.#branch, isAuto: this.#isAuto, tasks, nextTask, openFiles: this.#repository.listOpenFiles(), changedFiles: this.#findChangedFiles(), step: this.findStep(),
    };
  }

  get #isAuto() {
    return this.#auto.includes(this.#branch);
  }

  #addBlocked(item) {
    this.#save({ ...this.#run, blocked: [...(this.#run.blocked ?? []), item] });
  }

  // Without the user, more corrections cost money and seldom help.
  #countFailure(gate, blockers, previous) {
    const { fix_rounds: maximum } = this.#config.auto;
    const failures = (this.#run.failures ?? 0) + 1;
    const isSame = blocker => previous?.blockers?.some(({ file, summary }) => file === blocker.file && summary === blocker.summary);
    const repeated = blockers.find(isSame);

    this.#save({ ...this.#run, failures });

    if (repeated) {
      this.#addBlocked({ task: null, reason: `The gate "${gate}" found the same error again after a correction: ${repeated.summary}` });
    } else if (failures > maximum) {
      this.#addBlocked({ task: null, reason: `The gates are still blocked after ${maximum} corrections. This is the limit "auto.fix_rounds".` });
    }
  }

  // Only the last known state, because this must also work without a network.
  #findBase() {
    const { git: settings } = this.#config;

    if (this.#run.epic?.branch) {
      return this.#repository.findLocalCommit(this.#run.epic.branch);
    }

    return settings.flow === 'own' ? null : this.#repository.listKnownCommits(this.#getBaseName(settings))[0] ?? null;
  }

  // A hotfix starts from the released work.
  #getBaseName(settings) {
    return isReleaseWork(this.#branch) ? settings.branches.production : listBaseBranches(settings)[0];
  }

  // A change is important only before the code of the plan is complete.
  #findChangedFiles() {
    const { plan, planBase } = this.#run;
    const base = planBase && this.#readTasks().some(task => !task.isComplete) ? this.#findBase() : null;

    return base ? findChangedPlanFiles(this.#project, readText(this.#project, plan), { from: planBase, to: base }) : [];
  }

  #deliverFeature({ file, feature }) {
    const epic = readEpics(this.#project).get(file);

    // The user possibly stopped the epic, and this feature continued alone.
    if (epic) {
      const record = { commit: this.#repository.getCurrentCommit(), isMerged: false };

      saveEpic(this.#project, file, { ...epic, features: { ...epic.features, [feature]: record } });
    }
  }

  #readTasks() {
    return this.#run.plan ? readTasks(this.#project, this.#run.plan) : [];
  }

  #save(run) {
    saveRun(this.#project, this.#branch, run);
    this.#run = run;
  }

  #countFinished() {
    this.#save({ ...this.#run, finished: this.#run.finished + 1 });
  }

  #completeInstruction(steps) {
    if (!steps[this.#run.finished]?.instruction) {
      throw new UserError('No instruction is open, so "--done" has no effect. Run "flow.mjs finish" without it.');
    }

    this.#countFinished();
  }

  #runCommand(command) {
    const { status, error } = spawnSync(command, { cwd: this.#project, shell: true, stdio: ['ignore', 'inherit', 'inherit'] });

    if (error) {
      throw error;
    }

    if (status !== 0) {
      throw new UserError(`The command "${command}" from "finish" in flow.yaml failed, so the work is not complete and the last commit is not permitted.`);
    }
  }

  #assertOpen() {
    if (!this.#run) {
      throw new UserError(`The branch "${this.#branch ?? 'HEAD'}" has no open work. Start it with "flow.mjs start", or select the correct branch.`);
    }
  }

  #assertWorkBranch() {
    const settings = this.#config.git;

    if (!this.#branch) {
      throw new UserError(`No branch is selected. Run "${BRANCH_SCRIPT}" first.`);
    }

    if (listSharedBranches(settings).includes(this.#branch)) {
      throw new UserError(`"${this.#branch}" is a shared branch. Run "${BRANCH_SCRIPT}" first.`);
    }

    const problem = findNameProblem(this.#branch, settings);

    if (problem) {
      throw new UserError(problem);
    }
  }

  #assertGateIsPossible(gate) {
    const openTask = this.#readTasks().find(task => !task.isComplete);

    if (!this.#run.plan || openTask) {
      throw new UserError(openTask ? `The plan has an open task: ${openTask.text}` : 'The work has no plan. Record it with "flow.mjs plan <file>".');
    }

    const earlier = GATES.slice(0, GATES.indexOf(gate)).find(name => !['pass', 'warn'].includes(this.#run.gates[name]?.status));

    if (earlier) {
      throw new UserError(`The gate "${earlier}" must pass before "${gate}".`);
    }

    if (this.#repository.listOpenFiles().length > 0) {
      throw new UserError('Some files are not in a commit, so the result does not describe a commit. Make the commit, and run the gate again.');
    }
  }
}
