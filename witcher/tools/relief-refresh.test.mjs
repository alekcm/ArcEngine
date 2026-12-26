// The relief of the game is the only relief: a sculpt a player keeps on the machine must never
// outvote an update, so every lobby entry wipes the local copies and reads the shipped sculpt again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { legacyReliefKeys, wipeLocalRelief } from '../client/relief-cache.mjs';

const CLIENT = new URL('../client/', import.meta.url);
const src = (f) => readFileSync(new URL(f, CLIENT), 'utf8');

test('only the relief keys are wiped, the rest of the browser store survives', () => {
    const keys = ['witcher.token', 'witcher.name', 'witcher.sculpt', 'witcher.relief-cache', 'old.terrain', 'witcher.mute'];
    assert.deepEqual(legacyReliefKeys(keys), ['witcher.sculpt', 'witcher.relief-cache', 'old.terrain']);
    assert.deepEqual(legacyReliefKeys(['witcher.token', 'witcher.tutorial-folded']), []);
});

test('the wipe drops storage keys and cache storages that carry a relief', async () => {
    const store = new Map([['witcher.sculpt', '1'], ['witcher.relief', '2'], ['witcher.token', '3']]);
    const deleted = [];
    const localStorage = { removeItem: (k) => store.delete(k) };
    for (const key of store.keys()) localStorage[key] = '1';   // Object.keys() sees the stored entries
    const win = {
        localStorage,
        caches: { keys: async () => ['relief-tiles', 'app-shell'], delete: async (n) => { deleted.push(n); return true; } },
    };
    const gone = await wipeLocalRelief(win);
    assert.deepEqual(gone, { keys: ['witcher.sculpt', 'witcher.relief'], caches: ['relief-tiles'] });
    assert.deepEqual([...store.keys()], ['witcher.token'], 'a player keeps the session, loses the sculpt');
    assert.deepEqual(deleted, ['relief-tiles']);
});

test('a browser that blocks storage does not break the lobby entry', async () => {
    const blocked = { get localStorage() { throw new Error('blocked'); }, get caches() { throw new Error('blocked'); } };
    assert.deepEqual(await wipeLocalRelief(blocked), { keys: [], caches: [] });
    assert.deepEqual(await wipeLocalRelief({}), { keys: [], caches: [] });
});

test('the shipped sculpt is read uncached, under a version stamp', () => {
    const relief = src('relief.js');
    const at = relief.indexOf('async loadDefaultSculpt(');
    assert.ok(at > 0, 'loadDefaultSculpt exists');
    const body = relief.slice(at, relief.indexOf('\n    }', at));
    assert.ok(body.includes('?v=${encodeURIComponent(version)}'), 'the stamp is part of the URL');
    assert.match(body, /cache: 'no-store'/, 'the file is never taken from the browser cache');
    assert.match(relief, /await this\.loadDefaultSculpt\(this\.o\.sculptVersion\);/, 'the page load uses the build stamp too');
});

test('every lobby entry wipes the local relief and reloads the sculpt shipped with the game', () => {
    const board = src('board.js');
    const at = board.indexOf('async refreshRelief()');
    assert.ok(at > 0, 'Board.refreshRelief exists');
    const body = board.slice(at, board.indexOf('\n    buildPin(', at));
    assert.match(body, /await wipeLocalRelief\(\)/, 'local copies are dropped');
    assert.match(body, /fetch\('\/relief\/version', \{ cache: 'no-store' \}\)/, 'the applied sculpt is compared with the shipped one');
    assert.match(body, /if \(!stamp \|\| stamp === this\.reliefStamp\) return false;/, 'an unchanged relief is not rebuilt');
    assert.match(body, /await relief\.loadDefaultSculpt\(stamp\)/, 'the shipped sculpt replaces whatever the player had');
    assert.match(body, /relief\.updateSculptMesh\(null\)/, 'the terrain is rebuilt from that sculpt');
    assert.match(body, /this\.resnap\(\)/, 'everything standing on the board follows the new terrain');
    assert.match(board, /url: stamped\('assets\/continent\.jpg'\),\n            sculptVersion: BUILD/, 'the painting and the sculpt are requested under the build stamp');
    assert.match(board, /new BABYLON\.Texture\(stamped\('assets\/continent\.jpg'\)/, 'the printed map of the board is versioned too');
    assert.match(src('app.js'), /if \(m\.phase === 'lobby'\) ensureBoard\(\)\.refreshRelief\(\)/, 'the lobby entry is the trigger');
});

test('a relief edited by hand on the host machine is announced, not silently overridden', () => {
    const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    assert.match(server, /function sculptNote\(\)/, 'the working copy is compared with the committed one');
    assert.match(server, /'git', \['show', 'HEAD:witcher\/client\/assets\/terrain-sculpt\.json'\]/, 'the comparison is against git, not a copy in the tree');
    assert.match(server, /const RELIEF_NOTE = sculptNote\(\);/, 'the note is computed once at startup');
    assert.equal(server.match(/relief: RELIEF_NOTE/g)?.length, 5, 'every welcome carries it');
    const app = src('app.js');
    assert.match(app, /if \(m\.relief && !reliefNoteShown\) \{ reliefNoteShown = true; toast\(m\.relief, 'info'\); \}/, 'the table is told once per page');
});

test('the server stamps the relief and never lets it be cached', async () => {
    const server = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    assert.match(server, /const RELIEF_INPUTS = new Set\(\['terrain-sculpt\.json', 'continent\.jpg'\]\);/);
    assert.match(server, /RELIEF_INPUTS\.has\(e\.name\)/, 'a new sculpt changes the build, so open tabs reload');
    assert.match(server, /if \(p === '\/relief\/version'\)/);

    const port = 8600 + Math.floor(Math.random() * 200);
    const child = spawn(process.execPath, [new URL('../server.mjs', import.meta.url).pathname, `--port=${port}`],
        { cwd: new URL('../', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    const live = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`server did not start: ${log}`)), 30000);
        child.stdout.on('data', (d) => {
            log += d;
            const m = /localhost:(\d+)\//.exec(log);
            if (m) { clearTimeout(timer); resolve(Number(m[1])); }
        });
        child.stderr.on('data', (d) => { log += d; });
        child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`server exited ${code}: ${log}`)); });
    });
    try {
        const at = await live;
        const res = await fetch(`http://127.0.0.1:${at}/relief/version`);
        assert.equal(res.status, 200);
        assert.equal(res.headers.get('cache-control'), 'no-store');
        const stamp = await res.json();
        const st = statSync(new URL('../client/assets/terrain-sculpt.json', import.meta.url));
        assert.equal(stamp.sculpt, `${Math.round(st.mtimeMs)}-${st.size}`, 'the stamp follows the shipped sculpt');
        assert.match(stamp.build, /^[0-9a-f]{10}$/);
        const sculpt = await fetch(`http://127.0.0.1:${at}/client/assets/terrain-sculpt.json?v=${stamp.build}`);
        assert.equal(sculpt.headers.get('cache-control'), 'no-store');
        assert.equal((await sculpt.json()).v, 1, 'the versioned URL still serves the sculpt');
    } finally {
        child.kill();
    }
});
