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
    await page.goto(`${baseUrl}/client/?visualCheck=1`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    // The visual-check route creates a ready game directly in recent builds. Older builds land
    // in the lobby; support both rather than hanging while waiting for a start button that isn't there.
    const start = page.locator('#lStart');
    if (await start.isVisible({ timeout: 8_000 }).catch(() => false)) await start.click();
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
    // Let Babylon's configured pan inertia decay before judging the separate right-drag gesture.
    await page.waitForTimeout(900);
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
    const dagonSize = await page.evaluate(() => {
        const root = window.__visualBoard.sk.mini.root;
        const bounds = root.getHierarchyBoundingVectors(true);
        return { position: root.position.asArray(), height: bounds.max.y - bounds.min.y, width: bounds.max.x - bounds.min.x };
    });
    const dagonBase = dagonSize.position;
    if (dagonBase[0] < -7.89) throw new Error(`Dagon base hangs beyond the tabletop edge: x=${dagonBase[0]}`);
    if (dagonSize.height < 1.1 || dagonSize.height > 1.3 || dagonSize.width > 1.05) {
        throw new Error(`Dagon miniature does not match the reference scale: ${JSON.stringify(dagonSize)}`);
    }
    const monsterPlaquePlacement = await page.evaluate(async () => {
        const board = window.__visualBoard;
        const { figureSpot, pinWorld } = await import('./board.js');
        const { MONSTER } = await import('/shared/engine/util.mjs');
        return Object.values(board.monsters).filter(monster => Number(monster.loc) <= 21).map(monster => {
            const expected = figureSpot(monster.loc, MONSTER[monster.mon].level);
            const badge = pinWorld(monster.loc);
            return {
                id: monster.mon,
                drift: Math.hypot(expected.x - monster.root.position.x, expected.z - monster.root.position.z),
                plaqueGap: Math.hypot(expected.x - badge.x, expected.z - badge.z),
            };
        });
    });
    if (!monsterPlaquePlacement.length || monsterPlaquePlacement.some(item => item.drift > 0.03 || item.plaqueGap < 1.1)) {
        throw new Error(`Monster bases must touch the outside edge of their city-name plaques: ${JSON.stringify(monsterPlaquePlacement)}`);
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
    if (focusResult.viewerOpen || focusResult.target.some((value, index) => Math.abs(value - expectedCity[index]) > 0.07)) {
        throw new Error(`City focus mismatch: actual=${JSON.stringify(focusResult.target)} expected=${JSON.stringify(expectedCity)} viewer=${focusResult.viewerOpen}`);
    }
    const dagonLink = page.locator('[data-focus-dagon]');
    const expectedDagon = await dagonLink.evaluate(el => window.__visualBoard.sk.mini.root.position.asArray());
    await dagonLink.click();
    await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20_000 });
    const afterDagon = await page.evaluate(() => ({ target: window.__visualBoard.cam.target.asArray(), viewerOpen: !document.querySelector('#viewer').classList.contains('hidden') }));
    if (afterDagon.viewerOpen || afterDagon.target.some((value, index) => Math.abs(value - expectedDagon[index]) > 0.07)) {
        throw new Error(`Dagon track focus mismatch: actual=${JSON.stringify(afterDagon.target)} expected=${JSON.stringify(expectedDagon)} viewer=${afterDagon.viewerOpen}`);
    }
    // At track 4, Dagon must stand in the large printed location circle, not remain on the
    // last small track marker. Force that presentation state and check the world-space anchor.
    const finalDagonSpot = await page.evaluate(async () => {
        const board = window.__visualBoard;
        const { dagonSpot } = await import('./board.js');
        const target = board.ground(dagonSpot(4));
        board.sk.mini.root.position = target;
        return { actual: board.sk.mini.root.position.asArray(), expected: target.asArray() };
    });
    const finalDagonExpected = [((2232 - 2050) / 3375 - 0.5) * 16, finalDagonSpot.expected[1], (0.5 - (430 - 270) / 2777) * (16 * 2777 / 3375)];
    if (Math.abs(finalDagonSpot.actual[0] - finalDagonExpected[0]) > 0.07 || Math.abs(finalDagonSpot.actual[2] - finalDagonExpected[2]) > 0.07) {
        throw new Error(`Dagon must be centered in the printed location circle at track 4: ${JSON.stringify({ finalDagonSpot, finalDagonExpected })}`);
    }
    const traceTokenLink = page.locator('[data-focus-trace-token]').first();
    if (!(await traceTokenLink.count())) throw new Error('No clickable location is shown for the next tracking token.');
    if (await traceTokenLink.count()) {
        const expectedToken = await traceTokenLink.evaluate(el => window.__visualBoard.cityFocusTarget(Number(el.dataset.focusTraceToken)).asArray());
        await traceTokenLink.click();
        await page.waitForFunction(() => window.__visualBoard.focusObs === null, null, { timeout: 20_000 });
        const actualToken = await page.evaluate(() => window.__visualBoard.cam.target.asArray());
        if (actualToken.some((value, index) => Math.abs(value - expectedToken[index]) > 0.07)) {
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
    const legendArtCheck = await page.evaluate(async () => {
        const { LEGEND } = await import('/shared/data/legend-data.mjs');
        const art = await (await fetch('/art-index.json')).json();
        const results = await Promise.all(Object.keys(LEGEND).map(async id => {
            const src = art[id] ? `/client/art/${encodeURIComponent(art[id])}` : null;
            if (!src) return { id, mapped: false, decoded: false };
            const image = new Image(); image.src = src;
            try { await image.decode(); return { id, mapped: true, decoded: true }; }
            catch { return { id, mapped: true, decoded: false }; }
        }));
        return results;
    });
    if (!legendArtCheck.length || legendArtCheck.some(x => !x.mapped || !x.decoded)) {
        throw new Error(`Legendary monster illustration is missing or cannot be decoded: ${JSON.stringify(legendArtCheck)}`);
    }
    const diceLineMarkup = await page.evaluate(async () => {
        const { monsterDetails } = await import('./cards.js');
        return monsterDetails('MON-09');
    });
    if (!diceLineMarkup.includes('<br>- 1–2:') || !diceLineMarkup.includes('<br>- 3–5:') || !diceLineMarkup.includes('<br>- 6:')) {
        throw new Error('Every die range/result must render as a separate line in monster trophy details.');
    }
    const trophyOwnership = await page.evaluate(async () => {
        const { monsterDetails } = await import('./cards.js');
        const box = document.createElement('div');
        box.innerHTML = monsterDetails('DAGON', {
            owner: { seat: 0, school: 'wolf' }, exp: [],
            players: [
                { seat: 0, name: 'Текущий игрок', trophies: [{ kind: 'monster', id: 'MON-01' }] },
                { seat: 1, name: 'Соперник', trophies: [{ kind: 'monster', id: 'MON-02' }] },
            ],
        });
        const mine = box.querySelector('[data-monster-id="MON-01"]');
        const other = box.querySelector('[data-monster-id="MON-02"]');
        return { mine: mine?.classList.contains('mine') && mine.textContent.includes('У вас'),
            other: other?.classList.contains('taken') && other.textContent.includes('Взято: Соперник') };
    });
    if (!trophyOwnership.mine || !trophyOwnership.other) {
        throw new Error(`Dagon trophy ownership markers are incorrect: ${JSON.stringify(trophyOwnership)}`);
    }
    for (const card of await page.locator('#monsters .monster-panel').all()) {
        const kind = await card.getAttribute('data-monster-card');
        await card.locator('.mini').click();
        if (!await page.locator('#viewer').evaluate(el => el.classList.contains('monster-viewer'))) {
            throw new Error('Monster, Dagon and legendary details must share the same viewer layout.');
        }
        if (kind === 'dagon') {
            const details = await page.locator('.monster-details').evaluate(el => ({
                heading: el.querySelector('.md-heading').innerText,
                sections: [...el.querySelectorAll('.md-vulns > h3')].map(h => h.textContent),
                trophies: el.querySelectorAll('.md-dagon-trophies li').length,
                fakeVulnText: el.innerText.includes('У богов этого мира'),
            }));
            if (!details.heading.includes('15 Здоровья') || !details.sections.includes('Уязвимости') || details.trophies < 28 || details.trophies > 30 || details.fakeVulnText) {
                throw new Error(`Dagon detail card check failed: ${JSON.stringify(details)}`);
            }
        }
        if (kind === 'legend') {
            const referenceStyle = await page.locator('.legend-details').evaluate(el => {
                const get = selector => getComputedStyle(el.querySelector(selector));
                return {
                    sections: [...el.querySelectorAll('.md-vulns > h3')].map(h => h.textContent),
                    abilityColor: get('.md-passive p').color,
                    trophyColor: get('.md-trophy p').color,
                    abilityHeading: get('.md-passive > b').fontSize,
                    trophyHeading: get('.md-trophy > b').fontSize,
                    attackHeading: get('.md-rules > h3').fontSize,
                };
            });
            if (!referenceStyle.sections.includes('Уязвимости') || !referenceStyle.sections.includes('Броня и перемещение') ||
                referenceStyle.abilityColor !== 'rgb(228, 204, 138)' || referenceStyle.trophyColor !== 'rgb(238, 228, 211)' ||
                referenceStyle.abilityHeading !== referenceStyle.trophyHeading || referenceStyle.trophyHeading !== referenceStyle.attackHeading) {
                throw new Error(`Legendary reference typography/color is inconsistent: ${JSON.stringify(referenceStyle)}`);
            }
        }
        await page.locator('#vClose').click();
    }
    const altFixture = await page.evaluate(() => {
        const card = document.createElement('div');
        card.className = 'card action'; card.title = 'native tooltip must be removed';
        card.style.cssText = 'position:fixed;left:120px;top:120px;width:100px;height:140px;z-index:9999;background:#604;border:1px solid white';
        document.body.append(card);
        return { x: 170, y: 190 };
    });
    await page.mouse.move(altFixture.x, altFixture.y);
    await page.keyboard.down('Alt');
    await page.waitForTimeout(120);
    const altZoomWorked = await page.evaluate(() => [...document.querySelectorAll('.altzoom')].some(el => el.style.getPropertyValue('--zt')));
    const cardTooltipRemoved = await page.evaluate(() => document.querySelector('.card.action[title]') === null);
    await page.keyboard.up('Alt');
    await page.evaluate(() => document.querySelectorAll('.card.action').forEach(el => { if (el.style.zIndex === '9999') el.remove(); }));
    if (!altZoomWorked || !cardTooltipRemoved) throw new Error(`Alt-hover and native card-tooltip checks failed: zoom=${altZoomWorked}, titleRemoved=${cardTooltipRemoved}`);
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
    console.log(`Visual checks passed: Dagon scale/position; left-drag pans and right-drag rotates; ${orientations.length} monsters face south and sit by their cities; ${panel.cards} panels and clickable locations; trophy ranges break onto lines; all ${legendArtCheck.length} legendary scans are mapped and decodable; Dagon's 30 trophy entries and detail headings; native card tooltips suppressed, Alt-hover works; ${mageTextLayout.items.length} mage-card texts fit; viewer links work. Screenshot: ${output}`);
} finally {
    await browser.close();
}
