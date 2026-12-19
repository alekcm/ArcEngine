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
    const pointerControls = await page.evaluate(() => {
        const cam = window.__visualBoard.cam;
        return {
            panningButton: cam._panningMouseButton,
            useCtrlForPanning: cam._useCtrlForPanning,
            actions: cam.movement.input.inputMap.filter(action => action.source === 'pointer').map(({ button, interaction, modifiers }) => ({ button, interaction, ctrl: !!(modifiers && modifiers.ctrl) })),
        };
    });
    if (pointerControls.panningButton !== 0 || pointerControls.useCtrlForPanning ||
        !pointerControls.actions.some(action => action.button === 0 && action.interaction === 'pan' && !action.ctrl) ||
        !pointerControls.actions.some(action => action.button === 2 && action.interaction === 'rotate')) {
        throw new Error(`Camera mouse controls must pan with left and rotate with right: ${JSON.stringify(pointerControls)}`);
    }
    const cameraBeforeDrag = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), alpha: window.__visualBoard.cam.alpha, beta: window.__visualBoard.cam.beta }));
    await page.mouse.move(760, 470);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(800, 470, { steps: 6 });
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(250);
    const cameraAfterLeft = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), alpha: window.__visualBoard.cam.alpha, beta: window.__visualBoard.cam.beta }));
    const leftMovedTarget = cameraAfterLeft.target.some((value, index) => Math.abs(value - cameraBeforeDrag.target[index]) > 0.01);
    const leftRotated = Math.abs(cameraAfterLeft.alpha - cameraBeforeDrag.alpha) > 0.01 || Math.abs(cameraAfterLeft.beta - cameraBeforeDrag.beta) > 0.01;
    if (!leftMovedTarget || leftRotated) throw new Error(`Left-drag must pan only: ${JSON.stringify({ cameraBeforeDrag, cameraAfterLeft })}`);
    await page.mouse.move(760, 470);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(800, 500, { steps: 6 });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(250);
    const cameraAfterRight = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), alpha: window.__visualBoard.cam.alpha, beta: window.__visualBoard.cam.beta }));
    const rightRotated = Math.abs(cameraAfterRight.alpha - cameraAfterLeft.alpha) > 0.01 || Math.abs(cameraAfterRight.beta - cameraAfterLeft.beta) > 0.01;
    const rightPanned = cameraAfterRight.target.some((value, index) => Math.abs(value - cameraAfterLeft.target[index]) > 0.01);
    if (!rightRotated || rightPanned) throw new Error(`Right-drag must rotate only: ${JSON.stringify({ cameraAfterLeft, cameraAfterRight })}`);
    const dagonBase = await page.evaluate(() => window.__visualBoard.sk.mini.root.position.asArray());
    if (dagonBase[0] < -7.89) throw new Error(`Dagon base hangs beyond the tabletop edge: x=${dagonBase[0]}`);
    const monsterCityDistances = await page.evaluate(() => Object.values(window.__visualBoard.monsters)
        .filter(monster => Number(monster.loc) <= 21)
        .map(monster => {
            const city = window.__visualBoard.cityFocusTarget(monster.loc);
            return Math.hypot(city.x - monster.root.position.x, city.z - monster.root.position.z);
        }));
    if (!monsterCityDistances.length || monsterCityDistances.some(distance => distance > 1.2)) {
        throw new Error(`Monster figures are too far from their cities: ${JSON.stringify(monsterCityDistances)}`);
    }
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
    const traceTokenLink = page.locator('[data-focus-trace-token]').first();
    if (!(await traceTokenLink.count())) throw new Error('No clickable location is shown for the next tracking token.');
    if (await traceTokenLink.count()) {
        const expectedToken = await traceTokenLink.evaluate(el => window.__visualBoard.cityFocusTarget(Number(el.dataset.focusTraceToken)).asArray());
        await traceTokenLink.click();
        await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20_000 });
        const actualToken = await page.evaluate(() => window.__visualBoard.cam.target.asArray());
        if (actualToken.some((value, index) => Math.abs(value - expectedToken[index]) > 0.05)) {
            throw new Error(`Tracking-token location focus mismatch: actual=${JSON.stringify(actualToken)} expected=${JSON.stringify(expectedToken)}`);
        }
    }
    const mageTextLayout = await page.evaluate(async () => {
        await document.fonts.ready;
        const { MAGE_EXTRA } = await import('/shared/data/mage-extra-data.mjs');
        const { actionCard } = await import('./cards.js');
        const host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
        host.innerHTML = MAGE_EXTRA.map(card => actionCard(card.id, { cls: 'huge' })).join('');
        document.body.append(host);
        const items = [...host.querySelectorAll('.extra-text')].map(text => ({ clipped: text.scrollHeight > text.clientHeight + 1 }));
        const frame = host.querySelector('.frame');
        const frameFilter = frame ? getComputedStyle(frame).filter : 'missing';
        host.remove();
        return { items, frameFilter };
    });
    if (mageTextLayout.items.length !== 24 || mageTextLayout.items.some(card => card.clipped) || mageTextLayout.frameFilter !== 'none') {
        throw new Error(`Mage card text must fit without scrolling and use the unfiltered grey frame: ${JSON.stringify(mageTextLayout)}`);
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
    console.log(`Visual checks passed: left-drag pans and right-drag rotates; Dagon base stays on the tabletop; ${orientations.length} monsters face south and sit by their cities; ${panel.cards} panels, ${panel.cities} city links, clickable trace-token location, no clipped descriptions; all ${mageTextLayout.items.length} mage-card texts fit and use the unfiltered grey frame; city and Dagon camera links and shared card viewers work. Screenshot: ${output}`);
} finally {
    await browser.close();
}
