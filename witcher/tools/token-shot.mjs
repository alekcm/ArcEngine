#!/usr/bin/env node
// Token placement inspector: screenshots the LIVE 3D board with chosen markers injected through
// Board.syncMarkers (the exact call app.js makes), so decal/chip placement can be reviewed
// visually instead of guessed. Usage:
//   node witcher/tools/token-shot.mjs [preset ...]     (default: all presets below)
// Presets: haern (Alzur home + hunt token at loc 10), kaerMorhen (Ciri at loc 3),
//          stigga (Philippa home + hunt token at loc 17), vizima (quest chips, vulnerability chip
//          and a hunt token side by side), islands (the Skellige event chips).
//          Output: /tmp/token-shots/<preset>.png
// Needs a Chromium: PLAYWRIGHT_CORE_PATH / SPARTICUZ_PATH env or a deps dir with
// playwright-core + @sparticuz/chromium (default /tmp/visual/node_modules), game server on
// GAME_URL (default http://127.0.0.1:8095), and LD_LIBRARY_PATH libs dir (default /tmp/libs)
// when the Chromium binary needs system libs that are not installed.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const depsDir = process.env.TOKEN_SHOT_DEPS || '/tmp/visual/node_modules';
const load = (name, envName) => {
    try { return require(process.env[envName] || path.join(depsDir, name)); }
    catch { return require(name); }
};
const { chromium: pwChromium } = load('playwright-core', 'PLAYWRIGHT_CORE_PATH');
// @sparticuz/chromium is ESM-only in current versions: import it dynamically, fall back to require.
let spMod;
try {
    const entry = process.env.SPARTICUZ_PATH || require.resolve(path.join(depsDir, '@sparticuz/chromium/package.json'));
    spMod = entry.endsWith('.js') ? await import(entry) : await import(path.join(path.dirname(entry), 'build', 'index.js'));
} catch { spMod = load('@sparticuz/chromium', 'SPARTICUZ_PATH'); }
const sparticuz = spMod.default || spMod;
if (process.env.TOKEN_SHOT_LIBS) process.env.LD_LIBRARY_PATH = process.env.TOKEN_SHOT_LIBS + ':' + (process.env.LD_LIBRARY_PATH || '');
else if (fs.existsSync('/tmp/libs')) process.env.LD_LIBRARY_PATH = '/tmp/libs:' + (process.env.LD_LIBRARY_PATH || '');

const PRESETS = {
    haern: {
        loc: 10, radius: 3.4,
        markers: [
            { key: 'mage-home-1-10', loc: 10, color: '#a89a80', school: 'otar', mage: 'otar', mageHome: true },
            { key: 'h0-10', loc: 10, color: '#7a8a9a', school: 'wolf', hunt: true, mon: 'MON-07', i: 0 },
        ],
    },
    kaerMorhen: {
        loc: 3, radius: 3.4,
        markers: [
            { key: 'ciri-spec', loc: 3, color: '#d9dde6', ciriSpec: true },
            { key: 'mage-home-0-3', loc: 3, color: '#a89a80', school: 'alzur', mage: 'alzur', mageHome: true },
        ],
    },
    stigga: {
        loc: 17, radius: 3.4,
        markers: [
            { key: 'mage-home-0-17', loc: 17, color: '#a89a80', school: 'philippa', mage: 'philippa', mageHome: true },
            { key: 'h0-17', loc: 17, color: '#7a8a9a', school: 'cat', hunt: true, mon: 'MON-03', i: 0 },
        ],
    },
    // A stack of quest chips next to a vulnerability chip and a hunt token: one city, one frame.
    vizima: {
        loc: 7, radius: 3.4,
        markers: [
            { key: 'q0-7', loc: 7, color: '#4a6b3a', school: 'wolf', quest: true, i: 0 },
            { key: 'q1-7', loc: 7, color: '#4a6b3a', school: 'wolf', quest: true, i: 1 },
            { key: 'v-forest-7', loc: 7, color: '#8a2a22', terrain: 'forest', vuln: true },
            { key: 'h0-7', loc: 7, color: '#7a8a9a', school: 'wolf', hunt: true, mon: 'MON-07', i: 0 },
        ],
    },
    // The Skellige event islands are big printed chips, not flat squares on the table. A fresh
    // game has no islands discovered yet, so the preset places them the way the server view does.
    islands: { loc: 32, radius: 4.4, markers: [], islands: [31, 32, 33, 34, 35] },
};

const exe = await sparticuz.executablePath();
const browser = await pwChromium.launch({ executablePath: exe, headless: true, args: [...sparticuz.args, '--no-sandbox'], env: { ...process.env } });
const page = await browser.newPage({ viewport: { width: 1100, height: 750 } });
const errors = [];
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); });
const base = (process.env.GAME_URL || 'http://127.0.0.1:8095').replace(/\/$/, '');
await page.goto(`${base}/client/?visualCheck=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
const start = page.locator('#lStart');
if (await start.isVisible({ timeout: 8000 }).catch(() => false)) await start.click();
await page.waitForFunction(() => window.__visualBoard?.sk?.mini?.root, null, { timeout: 90000 });
// Markers take their height from the relief: inject only once it is built (in the real game
// resnap() lifts everything placed earlier when the relief completes).
await page.evaluate(() => { window.__visualBoard.relief.ready.then(() => { window.__reliefDone = true; }); });
await page.waitForFunction(() => window.__reliefDone === true, null, { timeout: 600000 });
await page.waitForTimeout(1200);

fs.mkdirSync('/tmp/token-shots', { recursive: true });
const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PRESETS);
for (const name of wanted) {
    const preset = PRESETS[name];
    if (!preset) { console.error('unknown preset', name); continue; }
    const texturesReady = () => {
        const b = window.__visualBoard;
        const texReady = (m) => !m?.material?.diffuseTexture || m.material.diffuseTexture.isReady();
        const faceReady = (m) => (m?.getChildMeshes?.() || []).every((c2) => texReady(c2));
        return Object.values(b.markers || {}).every((m) => texReady(m) && faceReady(m))
            && Object.values(b.mageSpecs || {}).every(texReady);
    };
    // Decal/token textures load asynchronously (seconds under software rendering); a shot taken
    // before they are ready shows blank decals. Wait until every marker texture is ready.
    await page.evaluate((markers) => window.__visualBoard.syncMarkers(markers), preset.markers);
    await page.waitForFunction(texturesReady, null, { timeout: 180000, polling: 500 });
    await page.evaluate(([l, r]) => window.__visualBoard.focus(l, r), [preset.loc, preset.radius]);
    await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20000 }).catch(() => {});
    if (preset.islands) {
        await page.evaluate(async (islands) => {
            const b = window.__visualBoard;
            await b.syncSkellige({ islands, ships: [], track: 0 });
        }, preset.islands);
        await page.waitForTimeout(1500);
    }
    // The live app re-syncs markers from server state and may dispose the injected ones;
    // re-inject right before the shot (existing meshes make this a cheap no-op).
    await page.evaluate((markers) => window.__visualBoard.syncMarkers(markers), preset.markers);
    await page.waitForFunction(texturesReady, null, { timeout: 180000, polling: 500 });
    await page.waitForTimeout(600);
    const present = await page.evaluate(() => Object.keys(window.__visualBoard.markers || {}));
    // Canvas-only shot: the DOM HUD (action panels etc.) must not cover the inspected plate.
    const dataUrl = await page.evaluate(() => {
        const b = window.__visualBoard;
        b.scene.render();   // synchronous render, then read the canvas in the same task
        return b.engine.getRenderingCanvas().toDataURL('image/png');
    });
    const out = `/tmp/token-shots/${name}.png`;
    fs.writeFileSync(out, Buffer.from(dataUrl.split(',')[1], 'base64'));
    console.log('shot', out, 'markers:', present.join(','));
}
console.log('errors:\n' + (errors.join('\n') || '(none)'));
await browser.close();
