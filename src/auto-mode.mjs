// The record of one autonomous run: its request, its branches, and the decisions that the agent made without the user.
// It stays after the end of the run, so the report is not lost when nobody saw the output.
import { listSharedBranches } from './branch-names.mjs';
import { hashText, readText } from './changes.mjs';
import { CONFIG_FILE } from './config.mjs';
import { assertStateIgnored, readAuto, readRuns, saveAuto } from './flow-state.mjs';
import { isWorkBlocked } from './flow-steps.mjs';
import { readTasks } from './plan-file.mjs';
import { Repository } from './repository.mjs';
import { UserError } from './user-error.mjs';

// After this number, the next feature probably has the same problem.
const MAX_BLOCKED_IN_SEQUENCE = 2;
const DECISION_PATTERN = /^\s*Decision: *(\S[\s\S]*?)\n\s*Reason: *(\S[\s\S]*?)\n\s*If incorrect: *(\S[\s\S]*?)\s*$/;

const toLine = text => text.replace(/\s+/g, ' ').trim();

/** Reads and changes the record of the autonomous run on this computer. */
export class AutoMode {
  #project;
  #config;
  #repository;
  #record;

  /**
   * @param {string} project - The root folder of the project.
   * @param {object} config - The values of flow.yaml.
   */
  constructor(project, config) {
    this.#project = project;
    this.#config = config;
    this.#repository = new Repository(project);
    this.#record = readAuto(project);
  }

  /** @returns {boolean} True when an autonomous run is open, and flow.yaml permits it. */
  get isOpen() {
    return this.#config.auto !== 'off' && this.#record?.isOpen === true;
  }

  /** @returns {boolean} True when the last features are blocked, so the run must stop. */
  get isStopped() {
    const last = this.isOpen ? this.#record.works.slice(-MAX_BLOCKED_IN_SEQUENCE) : [];

    return last.length === MAX_BLOCKED_IN_SEQUENCE && last.every(({ branch }) => this.#isBlocked(branch));
  }

  /** @returns {string | null} The plan of the epic that the run does. */
  get epicFile() {
    return this.#record?.epic?.file ?? null;
  }

  /**
   * @param {string} branch
   * @returns {boolean} True when the agent works on this branch without the user now.
   */
  includes(branch) {
    return this.isOpen && this.#record.works.some(work => work.branch === branch);
  }

  /**
   * Starts a run.
   * @param {string} request - The text of the user.
   * @throws {UserError} When a start condition is missing.
   */
  start(request) {
    const { auto, checks, areas } = this.#config;

    if (auto === 'off') {
      throw new UserError('"auto: off" in flow.yaml forbids the mode without questions in this project.');
    }

    if (this.isOpen) {
      throw new UserError('An autonomous run is already open. Run "flow.mjs next" to continue, or "flow.mjs auto end --unfinished" to stop it.');
    }

    if (request.trim() === '') {
      throw new UserError('The request is empty. Give the text of the user on the standard input.');
    }

    if (![...checks, ...Object.values(areas).flatMap(area => area.checks)].some(({ proves }) => proves === 'behaviour')) {
      throw new UserError('"checks" in flow.yaml has no check that proves the behaviour, for example tests, types or a build. Without one, nobody knows if the work is correct. Add it, and start again.');
    }

    assertStateIgnored(this.#project);
    this.#repository.assertReady();
    this.#save({ isOpen: true, request: request.trim(), settings: this.#hashSettings(), shared: this.#readSharedBranches(), works: [], epic: null, decisions: [], problem: null });
  }

  /**
   * The agent must not change its own limits and checks. A permission list cannot prevent this completely.
   * @throws {UserError} When flow.yaml changed after the start of the open run.
   */
  assertSameSettings() {
    if (this.#record?.isOpen && this.#record.settings !== this.#hashSettings()) {
      throw new UserError(`${CONFIG_FILE} changed after the start of the autonomous run. Restore it. If the user changed it, the user must end this run with "flow.mjs auto end --unfinished", and start a new one.`);
    }
  }

  /**
   * @param {{ branch: string, start: string }} work - New work that is a part of the run.
   */
  addWork({ branch, start }) {
    this.#save({ ...this.#record, works: [...this.#record.works.filter(work => work.branch !== branch), { branch, start, commit: null }] });
  }

  /**
   * @param {string} branch
   * @param {object} result
   * @param {string} result.commit - The last commit of the complete work.
   * @param {Record<string, string>} result.gates - The status of each gate.
   */
  setComplete(branch, { commit, gates }) {
    this.#save({ ...this.#record, works: this.#record.works.map(work => (work.branch === branch ? { ...work, commit, gates } : work)) });
  }

  /** @param {{ file: string, branch: string | null }} epic - The epic that the run does. */
  setEpic({ file, branch }) {
    this.#save({ ...this.#record, epic: { file, branch } });
  }

  /**
   * Records a decision that the user did not make.
   * @param {string} text - Three parts: "Decision:", "Reason:" and "If incorrect:".
   * @throws {UserError} When no run is open, or a part is missing.
   */
  addDecision(text) {
    this.#assertOpen();
    const [, decision, reason, risk] = DECISION_PATTERN.exec(text) ?? [];

    if (!decision) {
      throw new UserError('The standard input must have three parts, and each one starts on a new line: "Decision: ...", "Reason: ..." and "If incorrect: ...".');
    }

    const record = { branch: this.#repository.findCurrentBranch(), decision: toLine(decision), reason: toLine(reason), risk: toLine(risk) };

    this.#save({ ...this.#record, decisions: [...this.#record.decisions, record] });
  }

  /**
   * Records a problem that stops the run before it has a branch.
   * @param {string} reason
   */
  setProblem(reason) {
    this.#assertOpen();
    this.#save({ ...this.#record, problem: toLine(reason) });
  }

  /**
   * Ends the run. Its record stays for the report.
   * @param {object} options
   * @param {boolean} options.hasNextStep - The agent can do more work.
   * @param {boolean} [options.unfinished] - The user wants to stop the run.
   * @throws {UserError} When no run is open, or the work is not complete.
   */
  end({ hasNextStep, unfinished = false }) {
    this.#assertOpen();

    if (hasNextStep && !unfinished && !this.#record.problem) {
      throw new UserError('The run is not complete. Run "flow.mjs next" to see the next step. If you cannot continue, record the reason with "flow.mjs block".');
    }

    this.#save({ ...this.#record, isOpen: false });
  }

  /**
   * @returns {object | null} The facts for the report, or null when this computer has no run. "works" has the reasons
   * and the last commit of the blocked work, and "moved" the shared branches that are different now.
   */
  describe() {
    if (!this.#record) {
      return null;
    }

    const runs = readRuns(this.#project);
    const works = this.#record.works.map(work => ({
      ...work, blocked: runs.get(work.branch)?.blocked ?? [], tip: this.#repository.findLocalCommit(work.branch),
    }));
    const current = this.#readSharedBranches();
    const moved = Object.entries(this.#record.shared).filter(([name, commit]) => current[name] !== commit).map(([name]) => name);

    return { ...this.#record, works, moved };
  }

  #save(record) {
    saveAuto(this.#project, record);
    this.#record = record;
  }

  #assertOpen() {
    if (!this.isOpen) {
      throw new UserError('No autonomous run is open. This command works only in the mode without questions.');
    }
  }

  #isBlocked(branch) {
    const run = readRuns(this.#project).get(branch);

    return Boolean(run) && isWorkBlocked(run, run.plan ? readTasks(this.#project, run.plan) : []);
  }

  #hashSettings() {
    return hashText(readText(this.#project, CONFIG_FILE));
  }

  #readSharedBranches() {
    return Object.fromEntries(listSharedBranches(this.#config.git).map(name => [name, this.#repository.findLocalCommit(name)]));
  }
}
