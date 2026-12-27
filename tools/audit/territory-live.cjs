// Read the real EU4 inspector in a running Chromium. Install playwright-core
// separately (NODE_PATH=/path/to/node_modules). No game rules are mocked.
// Usage: node tools/audit/territory-live.cjs URL OUTPUT_DIR [scenario IDs...]
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const scenarios = require('../../EU4/transcription/data/scenarios.json').scenarios;
const [url, dir, ...ids] = process.argv.slice(2);
async function main() {
    if (!url || !dir) throw Error('Usage: territory-live.cjs URL OUTPUT_DIR [IDs...]');
    fs.mkdirSync(dir, {recursive:true});
    const browser = await chromium.connectOverCDP(process.env.CDP || 'http://127.0.0.1:9224');
    const page = process.env.NEW_TAB ? await browser.contexts()[0].newPage() : browser.contexts()[0].pages()[0];
    await page.goto(url, {waitUntil:'domcontentloaded', timeout:90000});
    await page.waitForFunction(() => document.querySelector('#eu-loading')?.style.display === 'none', null, {timeout:120000});
    await page.evaluate(() => {
        EUWorld3D.engine.stopRenderLoop();
        window.auditReplies = {};
        for (const event of ['ack','rejected']) EUNet.on(event, r => { window.auditReplies[r.n] = r; });
    });
    async function send(cmd) {
        const n = await page.evaluate(cmd => { delete window.auditReplies[EUNet.n+1]; EUNet.send(cmd); return EUNet.n; }, cmd);
        const result = await (await page.waitForFunction(n => window.auditReplies[n], n)).jsonValue();
        if (result.message) throw Error(cmd.t + ': ' + result.message);
    }
    const runs = ids.length ? ids : scenarios.map(sc => sc.id);
    for (const run of runs) {
        const [id, setup] = run.split(':');
        const sc = scenarios.find(sc => sc.id === id);
        if (!sc) throw Error('Unknown scenario: ' + id);
        const pair = Number(setup && /^pair[123]$/.test(setup) ? setup.slice(-1) - 1 : 0);
        await page.evaluate(id => { EUNet.leave(); window.auditReplies={}; EUNet.create('Аудит', id); }, sc.id);
        await page.waitForFunction(id => EUNet.code && EUGame3D.view?.phase==='lobby' && EUGame3D.view.opts.scenario===id, sc.id);
        const humans = sc.realms.filter(r => !sc.requiredBots.includes(r));
        humans.sort((a,b) => Number(!!sc.setups?.[b]?.provinceChoice) - Number(!!sc.setups?.[a]?.provinceChoice));
        if (sc.dynamicNprs.length) {
            const dnprs = setup === 'poland' && sc.id === 'S1-04' ? ['portugal','venice','poland'] : undefined;
            await send({t:'setDnprs', on:true, dnprs});
        }
        await send({t:'seatRoster', humans:humans.map((realm,seat) => ({realm,seat})), level:'Normal'});
        if (await page.evaluate(() => !!EUGame3D.view.provinceChoice?.options?.length)) await send({t:'pickProvinces', index:pair});
        await send({t:'start'});
        await page.waitForFunction(id => EUGame3D.view?.phase==='play' && EUGame3D.view.opts.scenario===id, sc.id);
        const snapshot = await page.evaluate(() => {
            const g=EUGame3D, v=g.view, rows=v.sieges.provinces, cities={};
            const read=() => document.querySelector('#eu-info .province-owner')?.dataset.realmGo || null;
            for (const city of g.map.provinces) {
                g._showProvince(city.name, false);
                cities[city.name]={area:city.area, owner:read()};
            }
            for (const area of Object.values(g.map.areaByName).filter(a => a.territory)) {
                g._showArea(area.name, false);
                cities[area.name]={area:area.name, owner:read(), territory:true};
            }
            return {room:EUNet.code, scenario:v.opts.scenario, year:g.map.year, cities, rows,
                dnpr:v.scenarioLobby.dnprs, land:v.dnprLand,
                mats:Object.fromEntries(Object.values(v.mats).map(m => [m.id,{towns:m.towns, colonies:m.colonies, vassals:m.vassals, bot:!!m.bot}]))};
        });
        snapshot.pair = pair;
        fs.writeFileSync(path.join(dir, run.replace(':', '-')+'.json'), JSON.stringify(snapshot));
        console.log(run, snapshot.room, Object.keys(snapshot.cities).length);
    }
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
