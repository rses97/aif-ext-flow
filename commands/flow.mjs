import { readFileSync } from 'node:fs';

const manifest = JSON.parse(readFileSync(new URL('../extension.json', import.meta.url), 'utf8'));

// ai-factory calls this function with its own command line program.
export function register(program) {
  program
    .command('flow')
    .description('Set up and manage the aif-workflow extension')
    .allowExcessArguments(false)
    .action(() => {
      console.log(`${manifest.name} ${manifest.version}`);
      console.log('This version has no flow subcommands.');
    });
}
