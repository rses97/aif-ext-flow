import { createInterface } from 'node:readline';
import { UserError } from './user-error.mjs';

// "readline/promises" loses lines when the input is a pipe, so this keeps them in a queue.
export function openTerminal({ input = process.stdin, output = process.stdout } = {}) {
  const lines = [];
  let waiting = null;
  let ended = false;
  const reader = createInterface({ input, output, terminal: Boolean(input.isTTY && output.isTTY) });

  const end = () => new UserError('The input ended before all questions had an answer. No file was changed.');

  reader.on('line', line => {
    if (waiting) {
      waiting.resolve(line);
    } else {
      lines.push(line);
    }

    waiting = null;
  });
  reader.on('close', () => {
    ended = true;
    waiting?.reject(end());
    waiting = null;
  });

  async function ask(question) {
    reader.setPrompt(question);

    if (!ended) {
      reader.prompt();
    }

    if (lines.length > 0) {
      return lines.shift().trim();
    }

    if (ended) {
      throw end();
    }

    return (await new Promise((resolve, reject) => {
      waiting = { resolve, reject };
    })).trim();
  }

  // Repeats the question until "read" accepts the answer. "read" returns { value } or { problem }.
  async function askUntilCorrect(question, read) {
    for (;;) {
      const result = await read(await ask(question));

      if (!result.problem) {
        return result.value;
      }

      output.write(`  ${result.problem}\n`);
    }
  }

  function printOptions(options, isSelected) {
    options.forEach((option, index) => {
      output.write(`  ${index + 1}. ${option.label}${isSelected(option.value) ? ' (default)' : ''}\n`);

      if (option.about) {
        output.write(`     ${option.about}\n`);
      }
    });
  }

  const readNumber = (answer, options) => (/^\d+$/.test(answer) ? options[Number(answer) - 1] : undefined);

  return {
    askUntilCorrect,
    print: text => output.write(`${text}\n`),
    close: () => reader.close(),

    async askYesNo(question, fallback) {
      return askUntilCorrect(`${question} ${fallback ? '[Y/n]' : '[y/N]'} `, answer => {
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
    },

    async choose(options, current) {
      printOptions(options, value => value === current);
      const fallback = options.findIndex(option => option.value === current) + 1;

      return askUntilCorrect(fallback ? `Number [${fallback}]: ` : 'Number: ', answer => {
        const option = readNumber(answer || String(fallback), options);

        return option ? { value: option.value } : { problem: `Type a number from 1 to ${options.length}.` };
      });
    },

    async chooseSeveral(options, current, { canBeNone = false } = {}) {
      printOptions(options, value => current.includes(value));
      const none = canBeNone ? ', "-" for none' : '';
      const fallback = current.length > 0 ? 'the default ones' : 'none';

      return askUntilCorrect(`Numbers with commas between them${none}, or Enter for ${fallback}: `, answer => {
        if (answer === '' && (current.length > 0 || canBeNone)) {
          return { value: current };
        }

        if (answer === '-' && canBeNone) {
          return { value: [] };
        }

        const selected = answer.split(',').map(part => readNumber(part.trim(), options));

        if (selected.includes(undefined)) {
          return { problem: `Type numbers from 1 to ${options.length}, for example "1,2".` };
        }

        return { value: options.filter(option => selected.includes(option)).map(option => option.value) };
      });
    },

    async askText(question, fallback, findProblem = () => null) {
      return askUntilCorrect(fallback ? `${question} [${fallback}]: ` : `${question}: `, answer => {
        const value = answer || fallback;
        const problem = value ? findProblem(value) : 'An answer is necessary.';

        return problem ? { problem } : { value };
      });
    },
  };
}
