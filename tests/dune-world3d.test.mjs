import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { loadScripts, ROOT } from './browser-scripts.mjs';

const table = loadScripts(['dune/table3d.js']).get('DuneTable3D');

function read(file) { return fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'); }

test('Dune board coordinates map the percentage-based sites to the 3D table space', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(table.point(50, 50))), { x: 0, y: 0, z: 0 });
  assert.deepEqual(JSON.parse(JSON.stringify(table.point(0, 100, 0.2))), { x: -20, y: 0.2, z: 20 });
  assert.deepEqual(JSON.parse(JSON.stringify(table.point(100, 0))), { x: 20, y: 0, z: -20 });
});

test('the Dune entry is a fullscreen 3D table with the EU-style HUD, demo stays separate', () => {
  const index = read('index.html');
  assert.match(index, /<title>Dune/);
  assert.match(index, /libs\/babylon\.js/);
  assert.match(index, /dune\/table\.css/);
  assert.match(index, /dune\/hud\.js/);
  assert.match(index, /dune\/table3d\.js/);
  assert.match(index, /dune\/model\.js/);
  assert.match(index, /dune\/game\.js/);
  assert.match(index, /<canvas id="world3d"/);
  assert.doesNotMatch(index, /js\/main\.js/);
  assert.doesNotMatch(index, /dune\/game\.css|dune\/world3d\.js/);
  assert.match(read('arcengine-demo.html'), /js\/main\.js/);
  // The board art is referenced as a literal so the asset scanner keeps it.
  assert.match(read('dune/table3d.js'), /'assets\/dune-board\.png'/);
  assert.ok(fs.existsSync(`${ROOT}/assets/dune-board.png`));
  // The HUD module carries the whole overlay markup; the page itself has none.
  const hud = read('dune/hud.js');
  assert.match(hud, /hud\.id = 'dune-hud'/);
  assert.match(hud, /id="phaseActionPanel"/);
  assert.match(hud, /id="homeworldList"/);
  assert.match(hud, /id="lobbyOverlay"/);
});

test('the Dune game code feeds the homeworlds and armies into the 3D table and its HUD', () => {
  const game = read('dune/game.js');
  assert.match(game, /DuneTable3D\.update\(/);
  assert.match(game, /DuneTable3D\.onSelect\(/);
  assert.match(game, /DuneTable3D\.resetCamera\(\)/);
  assert.match(game, /DuneHud\.setRealm\(/);
  assert.match(game, /DuneHud\.showInfo\(/);
  assert.match(game, /data-homeworld="\$\{safeText\(world\.id\)\}"/);
  assert.doesNotMatch(game, /DuneWorld3D/);
  const sites = [...game.match(/const SITES = \[([\s\S]*?)\n  \];/)[1].matchAll(/id: '([^']+)'[^}]*x: ([\d.]+), y: ([\d.]+)/g)];
  assert.equal(sites.length, 43);
});
