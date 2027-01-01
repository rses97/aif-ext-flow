// Writes the YAML parser into one file, because a project does not install packages for the extension.
// Run "npm run third-party" after a change of the version in package.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));

/**
 * @returns {Promise<string>} The YAML parser as one module, with its licence.
 */
export async function bundleYaml() {
  const { version } = JSON.parse(readFileSync(`${root}node_modules/yaml/package.json`, 'utf8'));
  const licence = readFileSync(`${root}node_modules/yaml/LICENSE`, 'utf8').trim();
  const result = await build({
    stdin: {
      contents: "export { isAlias, isMap, isScalar, isSeq, LineCounter, parseDocument, Document } from './node_modules/yaml/browser/index.js';",
      resolveDir: root,
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false,
    absWorkingDir: root,
    banner: { js: `/*\nyaml ${version}, https://github.com/eemeli/yaml\n\n${licence}\n*/` },
  });

  return result.outputFiles[0].text;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(`${root}third-party/yaml.mjs`, await bundleYaml());
}
