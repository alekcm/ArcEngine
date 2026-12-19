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
    await page.waitForFunction(() => window.__visualBoard?.sk?.mini?.root, null, { timeout: 60_000 });
    await page.evaluate((showGuide) => {
        const board = window.__visualBoard;
        const root = board.sk.mini.root;
        if (showGuide) {
            // Temporary outline of the printed circle measured from the original strip artwork.
            const guide = BABYLON.MeshBuilder.CreateTorus('dagon-spot-guide', { diameter: 0.54, thickness: 0.025, tessellation: 72 }, board.scene);
            guide.position.copyFrom(root.position);
            guide.position.y += 0.015;
            const material = new BABYLON.StandardMaterial('dagon-spot-guide-material', board.scene);
            material.emissiveColor = new BABYLON.Color3(1, 0.1, 0.1);
            material.disableLighting = true;
            guide.material = material;
        }
        board.cam.setTarget(root.position);
        board.cam.radius = 2.6;
        board.cam.beta = 1.05;
    }, process.env.SHOW_GUIDE !== '0');
    await page.waitForTimeout(1800);
    await page.screenshot({ path: output });
    if (errors.length) throw new Error(`Browser runtime errors:\n${errors.join('\n')}`);
    console.log(`Dagon board screenshot: ${output}`);
} finally {
    await browser.close();
}
