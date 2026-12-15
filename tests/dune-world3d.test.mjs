import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { loadScripts, ROOT } from './browser-scripts.mjs';

const world = loadScripts(['dune/world3d.js']).get('DuneWorld3D');

function read(file) { return fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'); }

test('Dune board coordinates map the existing percentage-based sites to Babylon world space', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(world.point(50, 50))), { x: 0, y: 0, z: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(world.point(0, 100, 0.2))), { x: -5, y: 0.2, z: 5 });
  assert.deepEqual(JSON.parse(JSON.stringify(world.point(100, 0))), { x: 5, y: 0, z: -5 });
});

test('the Dune entry loads the real scene, while the ArcEngine demo remains separate', () => {
  const index = read('index.html');
  assert.match(index, /<title>Dune/);
  assert.match(index, /libs\/babylon\.js/);
  assert.match(index, /dune\/world3d\.js/);
  assert.match(index, /dune\/model\.js/);
  assert.match(index, /dune\/game\.js/);
  assert.match(index, /id="dune3d"/);
  assert.match(index, /id="toggle3d"/);
  assert.doesNotMatch(index, /js\/main\.js/);
  assert.match(read('arcengine-demo.html'), /js\/main\.js/);
  assert.ok(fs.existsSync(`${ROOT}/assets/dune-board.png`));
});

test('the existing Dune UI feeds sites, armies, spice and homeworlds into the 3D scene', () => {
  const game = read('dune/game.js');
  assert.match(game, /DuneWorld3D\.init\(\)/);
  assert.match(game, /DuneWorld3D\.update\(/);
  assert.match(game, /DuneWorld3D\.syncMarkers\(\)/);
  assert.match(game, /DuneWorld3D\.rotate\(/);
  assert.match(game, /DuneWorld3D\.resetCamera\(\)/);
  assert.match(game, /data-map-x="\$\{site\.x\}" data-map-y="\$\{site\.y\}"/);
  assert.match(game, /data-homeworld="\$\{safeText\(field\.id\)\}" data-map-x="\$\{field\.x\}"/);
});
