// The client modules are written for the browser: their imports are absolute URLs served by
// witcher/server.mjs ('/shared/...'). Node cannot resolve those, so every build copies them into
// .gen/ with the specifiers rewritten to real paths. Run this after editing witcher/client/*.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const C = path.join(REPO, 'witcher/client');
const GEN = path.join(HERE, '.gen');
fs.mkdirSync(GEN, { recursive: true });
const p = (...a) => path.join(...a);

const copy = (from, to) => fs.copyFileSync(p(C, from), p(GEN, to));
copy('toon.js', 'toon.mjs');

const relief = fs.readFileSync(p(C, 'relief.js'), 'utf8')
    .replace("from './relief-height.mjs'", `from '${p(C, 'relief-height.mjs')}'`)
    .replace("from './toon.js'", `from '${p(GEN, 'toon.mjs')}'`)
    .replace("from './terrain-data.mjs'", `from '${p(C, 'terrain-data.mjs')}'`)
    .replace("from '/shared/data/gen-data.mjs'", `from '${p(REPO, 'witcher/shared/data/gen-data.mjs')}'`);
fs.writeFileSync(p(GEN, 'relief.mjs'), relief);

const board = fs.readFileSync(p(C, 'board.js'), 'utf8')
    .replace("from './toon.js'", `from '${p(GEN, 'toon.mjs')}'`)
    .replace("from './relief.js'", `from '${p(GEN, 'relief.mjs')}'`)
    .replace("from '/shared/data/rules-data.mjs'", `from '${p(REPO, 'witcher/shared/data/rules-data.mjs')}'`)
    .replace("from '/shared/engine/util.mjs'", `from '${p(REPO, 'witcher/shared/engine/util.mjs')}'`);
fs.writeFileSync(p(GEN, 'board.mjs'), board);

console.log('prepared', GEN);
