// A small npm registry in the memory of a separate process. It accepts "npm publish", and gives the packages to "npm pack".
// It also accepts "npm stage publish". As on npm, the staged version is not public.
// The first line of its output is its address.
import { createServer } from 'node:http';

const packages = new Map();
const tarballs = new Map();
const STAGE_PATH = '/-/stage/package/';

async function readBody(request) {
  const parts = [];

  for await (const part of request) {
    parts.push(part);
  }

  return JSON.parse(Buffer.concat(parts).toString());
}

function addVersions(name, { versions, 'dist-tags': tags, _attachments: files }) {
  const known = packages.get(name) ?? { name, versions: {}, 'dist-tags': {} };

  packages.set(name, { ...known, versions: { ...known.versions, ...versions }, 'dist-tags': { ...known['dist-tags'], ...tags } });

  for (const [file, { data }] of Object.entries(files)) {
    tarballs.set(`/${name}/-/${file}`, Buffer.from(data, 'base64'));
  }
}

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const name = decodeURIComponent(pathname.slice(1));
  const answer = (status, body) => response.writeHead(status, { 'cache-control': 'no-store' }).end(body);

  if (request.method === 'POST' && pathname.startsWith(STAGE_PATH)) {
    const { versions } = await readBody(request);

    answer(201, JSON.stringify({ stageId: `staged-${Object.keys(versions).join()}` }));
  } else if (request.method === 'PUT') {
    addVersions(name, await readBody(request));
    answer(201, '{}');
  } else if (tarballs.has(pathname)) {
    answer(200, tarballs.get(pathname));
  } else if (packages.has(name)) {
    answer(200, JSON.stringify(packages.get(name)));
  } else {
    answer(404, '{"error":"not found"}');
  }
});

server.listen(0, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}/`));
