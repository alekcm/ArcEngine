#!/usr/bin/env node
// Capture the live 3D board with Dagon centered, so placement/model-size changes are reviewable.
// Requires Playwright Core and a Chromium binary with WebGL/SwiftShader support.
// Run with GAME_URL, PLAYWRIGHT_CORE_PATH, CHROMIUM_PATH, SCREENSHOT, and SHOW_GUIDE=0|1 as needed.
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';

const require = createRequire(import.meta.url);
const playwrightPath = process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core';
const { chromium } = require(playwrightPath);
const executablePath = process.env.CHROMIUM_PATH;
if (!executablePath) throw new Error('Set CHROMIUM_PATH to a Chromium/Chrome executable.');
const baseUrl = (process.env.GAME_URL || 'http://127.0.0.1:8095/').replace(/\/$/, '');
const output = path.resolve(process.env.SCREENSHOT || 'dagon-visual-check.png');
const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const errors = [];
try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${baseUrl}/client/?visualCheck=1`, { waitUntil: 'networkidle', timeout: 60_000 });
    await page.locator('#lStart').waitFor({ timeout: 30_000 });
    await page.locator('#lStart').click();
    await page.waitForFunction(() => window.__visualBoard?.sk?.mini?.root && Object.values(window.__visualBoard.monsters).every(m => !m.loading && m.root), null, { timeout: 60_000 });
    const orientations = await page.evaluate(() => [
        ...Object.values(window.__visualBoard.monsters).map(m => m.root.rotation.y),
        ...(window.__visualBoard.legend?.root ? [window.__visualBoard.legend.root.rotation.y] : []),
        window.__visualBoard.sk.mini.root.rotation.y,
    ]);
    const expectedFacing = Math.PI * 1.85;
    if (!orientations.length || orientations.some(rotation => Math.abs(Math.atan2(Math.sin(rotation - expectedFacing), Math.cos(rotation - expectedFacing))) > 0.001)) {
        throw new Error(`Monsters are not all turned south: ${JSON.stringify(orientations)}`);
    }
    const panel = await page.locator('#monsters').evaluate(el => ({
        cards: [...el.querySelectorAll('.monster-panel')].length,
        cities: [...el.querySelectorAll('[data-focus-city], [data-focus-dagon]')].length,
        clipped: [...el.querySelectorAll('.monster-description')].filter(d => d.scrollHeight > d.clientHeight + 1).length,
    }));
    if (!panel.cards || panel.cities !== panel.cards || panel.clipped) {
        throw new Error(`Monster panel check failed: ${JSON.stringify(panel)}`);
    }
    const cityLink = page.locator('[data-focus-city]').first();
    const expectedCity = await cityLink.evaluate(el => window.__visualBoard.cityFocusTarget(Number(el.dataset.focusCity)).asArray());
    await cityLink.click();
    await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20_000 });
    const focusResult = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), viewerOpen: !document.querySelector('#viewer').classList.contains('hidden') }));
    if (focusResult.viewerOpen || focusResult.target.some((value, index) => Math.abs(value - expectedCity[index]) > 0.05)) {
        throw new Error(`City focus mismatch: actual=${JSON.stringify(focusResult.target)} expected=${JSON.stringify(expectedCity)} viewer=${focusResult.viewerOpen}`);
    }
    const dagonLink = page.locator('[data-focus-dagon]');
    const expectedDagon = await dagonLink.evaluate(el => window.__visualBoard.sk.mini.root.position.asArray());
    await dagonLink.click();
    await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20_000 });
    const afterDagon = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), viewerOpen: !document.querySelector('#viewer').classList.contains('hidden') }));
    if (afterDagon.viewerOpen || afterDagon.target.some((value, index) => Math.abs(value - expectedDagon[index]) > 0.05)) {
        throw new Error(`Dagon track focus mismatch: actual=${JSON.stringify(afterDagon.target)} expected=${JSON.stringify(expectedDagon)} viewer=${afterDagon.viewerOpen}`);
    }
    for (const card of await page.locator('#monsters .monster-panel').all()) {
        await card.locator('.mini').click();
        if (!await page.locator('#viewer').evaluate(el => el.classList.contains('monster-viewer'))) {
            throw new Error('Monster, Dagon and legendary details must share the same viewer layout.');
        }
        await page.locator('#vClose').click();
    }
    await page.evaluate((showGuide) => {
        const board = window.__visualBoard;
        const root = board.sk.mini.root;
        if (showGuide) {
            // Temporary outline of the printed circle measured from the original strip artwork.
            const guide = BABYLON.MeshBuilder.CreateTorus('dagon-spot-guide', { diameter: 0.68, thickness: 0.025, tessellation: 72 }, board.scene);
            guide.position.copyFrom(root.position);
            guide.position.y += 0.015;
            const material = new BABYLON.StandardMaterial('dagon-spot-guide-material', board.scene);
            material.emissiveColor = new BABYLON.Color3(1, 0.1, 0.1);
            material.disableLighting = true;
            guide.material = material;
        }
        if (board.focusObs) {
            board.scene.onBeforeRenderObservable.remove(board.focusObs);
            board.focusObs = null;
        }
        board.cam.target.copyFrom(root.position);
        board.cam.radius = 2.6;
        board.cam.beta = 1.05;
    }, process.env.SHOW_GUIDE !== '0');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: output, timeout: 90_000 });
    if (errors.length) throw new Error(`Browser runtime errors:\n${errors.join('\n')}`);
    console.log(`Visual checks passed: ${orientations.length} monsters face south, ${panel.cards} shared panels, ${panel.cities} city links, no clipped descriptions; city and current Dagon-track links move the camera independently; all card viewers are shared. Screenshot: ${output}`);
} finally {
    await browser.close();
}
