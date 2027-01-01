// Asks the user questions in the terminal.
import { createInterface } from 'node:readline';
import { UserError } from './user-error.mjs';

const findOption = (answer, options) => (/^\d+$/.test(answer) ? options[Number(answer) - 1] : undefined);

/** A terminal with a user. "readline/promises" loses lines when the input is a pipe, so this class keeps them in a queue. */
class Terminal {
  isInteractive = true;
  #lines = [];
  #waiting = null;
  #hasEnded = false;
  #output = process.stdout;
  #reader = createInterface({
    input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY && process.stdout.isTTY),
  });

  constructor() {
    this.#reader.on('line', line => this.#addLine(line));
    this.#reader.on('close', () => this.#stop());
  }

  print(text) {
    this.#output.write(`${text}\n`);
  }

  close() {
    this.#reader.close();
  }

  /**
   * Repeats the question until the answer is correct.
   * @param {string} question
   * @param {(answer: string) => { value: any } | { problem: string }} read - Returns the value of an answer, or its problem.
   * @returns {Promise<any>} The value.
   */
  async askUntilCorrect(question, read) {
    for (;;) {
      const result = read(await this.#ask(question));

      if (!result.problem) {
        return result.value;
      }

      this.print(`  ${result.problem}`);
    }
  }

  /** @returns {Promise<boolean>} The answer, or "fallback" for an empty line. */
  async askYesNo(question, fallback) {
    return this.askUntilCorrect(`${question} ${fallback ? '[Y/n]' : '[y/N]'} `, answer => {
      if (answer === '') {
        return { value: fallback };
      }

      if (/^y(es)?$/i.test(answer)) {
        return { value: true };
      }

      if (/^no?$/i.test(answer)) {
        return { value: false };
      }

      return { problem: 'Type y or n.' };
    });
  }

  /** @returns {Promise<any>} The value of one option. */
  async choose(options, current) {
    this.#printOptions(options, value => value === current);
    const fallback = options.findIndex(option => option.value === current) + 1;

    return this.askUntilCorrect(fallback ? `Number [${fallback}]: ` : 'Number: ', answer => {
      const option = findOption(answer || String(fallback), options);

      return option ? { value: option.value } : { problem: `Type a number from 1 to ${options.length}.` };
    });
  }

  /** @returns {Promise<any[]>} The values of the selected options, in the sequence of the options. */
  async chooseSeveral(options, current, { canBeNone = false } = {}) {
    this.#printOptions(options, value => current.includes(value));
    const none = canBeNone ? ', "-" for none' : '';
    const fallback = current.length > 0 ? 'the default ones' : 'none';

    return this.askUntilCorrect(`Numbers with commas between them${none}, or Enter for ${fallback}: `, answer => {
      if (answer === '' && (current.length > 0 || canBeNone)) {
        return { value: current };
      }

      if (answer === '-' && canBeNone) {
        return { value: [] };
      }

      const selected = answer.split(',').map(part => findOption(part.trim(), options));

      if (selected.includes(undefined)) {
        return { problem: `Type numbers from 1 to ${options.length}, for example "1,2".` };
      }

      return { value: options.filter(option => selected.includes(option)).map(option => option.value) };
    });
  }

  /** @returns {Promise<string>} The text, or "fallback" for an empty line. */
  async askText(question, fallback, findProblem = () => null) {
    return this.askUntilCorrect(fallback ? `${question} [${fallback}]: ` : `${question}: `, answer => {
      const value = answer || fallback;
      const problem = value ? findProblem(value) : 'An answer is necessary.';

      return problem ? { problem } : { value };
    });
  }

  #addLine(line) {
    if (this.#waiting) {
      this.#waiting.resolve(line);
    } else {
      this.#lines.push(line);
    }

    this.#waiting = null;
  }

  #stop() {
    this.#hasEnded = true;
    this.#waiting?.reject(this.#createEndError());
    this.#waiting = null;
  }

  #createEndError() {
    return new UserError('The input ended before all questions had an answer. No file was changed.');
  }

  async #ask(question) {
    this.#reader.setPrompt(question);

    if (!this.#hasEnded) {
      this.#reader.prompt();
    }

    if (this.#lines.length > 0) {
      return this.#lines.shift().trim();
    }

    if (this.#hasEnded) {
      throw this.#createEndError();
    }

    const line = await new Promise((resolve, reject) => {
      this.#waiting = { resolve, reject };
    });

    return line.trim();
  }

  #printOptions(options, isSelected) {
    for (const [index, { label, value, about }] of options.entries()) {
      this.print(`  ${index + 1}. ${label}${isSelected(value) ? ' (default)' : ''}`);

      if (about) {
        this.print(`     ${about}`);
      }
    }
  }
}

// Shows the texts and asks nothing, so each question gets its default answer.
const SILENT_TERMINAL = {
  isInteractive: false,
  print: text => console.log(text),
  askYesNo: async (_question, fallback) => fallback,
  close: () => {},
};

/**
 * @param {{ defaults: boolean }} options - "defaults: true" asks the user nothing.
 * @returns {object} The terminal. Call "close" at the end, or the process does not stop.
 */
export function openTerminal({ defaults }) {
  return defaults ? SILENT_TERMINAL : new Terminal();
}
