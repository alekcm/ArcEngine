// Real Chromium + socket-server regression. Run the server separately, then:
// NODE_PATH=.arena/browser/node_modules node tools/eu-content-browser.mjs
// Optional EU_BROWSER_URL, CHROMIUM_PATH and EU_BROWSER_OUT; no browser/runtime
// dependencies are required in the game. EU_BROWSER_CASE=sea-conversion, exploration-die, horde-forecast, round-walk, round-retreat, rebel-dice, peace-stability, printing-press, election, gold, trade, allied, peace, peace-sequence, peace-aftermath, peace-claims, peace-exchange, peace-succession, peace-alliance, event-alliance, relations, diplomatic-trades or relation-losses
// runs only that saved-decision regression. This checks UI wiring, not every
// printed alternative of every card.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { contentTable, beginEvent, answer, finishChoices, success, plain } from '../tests/eu-content-support.mjs';
const require = createRequire(import.meta.url);
const { chromium: pw } = require('playwright');
const chromium = process.env.CHROMIUM_PATH ? null : require('@sparticuz/chromium').default;
const output = process.env.EU_BROWSER_OUT || '.arena/content-audit/browser'; fs.mkdirSync(output, { recursive: true });
const url = process.env.EU_BROWSER_URL || 'http://127.0.0.1:8090/';
const browser = await pw.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || await chromium.executablePath(), args: [...(chromium?.args || []), '--enable-webgl'] });
const errors = [], notes = [], pages = [];
function note(stage, result) { notes.push({ stage, result }); console.log(stage, JSON.stringify(result)); }
async function open(viewport = { width: 1440, height: 960 }) {
    const p = await browser.newPage({ viewport }); pages.push(p); p.setDefaultTimeout(60000);
    p.on('pageerror', e => errors.push(e.stack));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
    await p.goto(url, { waitUntil: 'load', timeout: 120000 });
    await p.waitForFunction(() => document.querySelector('#eu-loading')?.style.display === 'none', null, { timeout: 120000 });
    await p.evaluate(() => { window.rejections = []; window.confirmations = []; EUNet.on('rejected', r => rejections.push(r)); EUNet.on('ack', a => confirmations.push(a)); });
    return p;
}
async function pause(p) { await p.evaluate(() => EUWorld3D.engine.stopRenderLoop()); }
async function intent(p, f) {
    const before = await p.evaluate(() => ({ n: EUNet.n, rejected: rejections.length })); await f();
    await p.waitForFunction(b => confirmations.some(a => a.n > b.n) || rejections.length > b.rejected, before);
    assert.equal(await p.evaluate(() => rejections.length), before.rejected, JSON.stringify(await p.evaluate(() => rejections)));
}
// Keep fixture guests lightweight until a case actually needs their UI. They
// use real room connections; a later browser returns with that seat's token.
const fixtureGuests = new Map();
async function readyGuest(code, seat, {name = 'Fixture guest', beforePick} = {}) {
    const endpoint = new URL('/eu', url); endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(endpoint);
    return new Promise((resolve, reject) => {
        let token, picked = false;
        const timer = setTimeout(() => { ws.close(); reject(Error('restore guest timed out')); }, 30000);
        ws.onopen = () => ws.send(JSON.stringify({t:'join',code,name}));
        ws.onmessage = async ({data}) => {
            const m = JSON.parse(data);
            if (m.t === 'joined') token = m.token;
            if (m.t === 'joined' && m.seat != null && !picked) {
                picked = true;
                try { if (beforePick) await beforePick(); }
                catch (error) { clearTimeout(timer); ws.close(); reject(error); return; }
                ws.send(JSON.stringify({t:'intent',n:1,cmd:{t:'chooseResumeSeat',seat}}));
            }
            if (m.t === 'ack' && m.n === 1) ws.send(JSON.stringify({t:'intent',n:2,cmd:{t:'setReady',ready:true}}));
            if (m.t === 'ack' && m.n === 2) { clearTimeout(timer); resolve({ws, get token(){return token;}}); }
            if (m.t === 'error' || m.t === 'rejected') { clearTimeout(timer); ws.close(); reject(Error(m.message)); }
        };
    });
}
async function nextGuest(code, viewport) {
    const guest = fixtureGuests.get(code)?.shift(); assert.ok(guest, 'missing saved guest in ' + code);
    const page = await open(viewport);
    await page.evaluate(({code,token}) => EUNet.raw({t:'join',code,token}), {code,token:guest.token});
    await page.waitForFunction(() => EUGame3D.view?.phase === 'play');
    guest.ws.close(); return page;
}
async function uploadSave(p, P) {
    const chooser = p.waitForEvent('filechooser');
    await p.locator('[data-load-game]').click();
    await (await chooser).setFiles({name:'campaign.json', mimeType:'application/json', buffer:Buffer.from(P.State.toSave(P.s))});
    await p.waitForFunction(() => EUGame3D.view?.resume);
}
async function load(p, P) {
    await uploadSave(p, P);
    const code = await p.evaluate(() => EUNet.code), guests = [];
    fixtureGuests.set(code, guests);
    for (const [i, s] of P.s.seats.filter(s => !P.s.mats?.[s.seat]?.bot && !P.s.bots?.[s.seat]).entries()) {
        if (i) guests.push(await readyGuest(code, s.seat));
        else {
            await p.locator(`[data-resume-seat="${s.seat}"]`).click();
            await p.locator('[data-resume-ready]').click();
        }
    }
    await p.waitForFunction(() => EUGame3D.view?.phase === 'play');
}
function dipFixture() {
    const P = contentTable(['castile', 'france']), m = P.s.mats[0];
    m.alliances = ['venice']; m.marriages = ['venice']; P.s.mats[1].influence = [];
    m.influence = [{ area: 'VENETIA', value: 5 }, { area: 'LOMBARDY', value: 2 }, { area: 'DALMATIA', value: 2 }, { area: 'AEGEAN ARCHIPELAGO', value: 3 }];
    P.s.mats[1].towns.push({ name: 'Creta', area: 'AEGEAN ARCHIPELAGO', size: 'small', unrest: false });
    P.s.hands[0].push({ id: 'DIP-07-1', instance: 'browser-dip07', paid: true });
    P.s.decks.DIP.draw = P.s.decks.DIP.draw.filter(id => id !== 'DIP-07-1');
    return P;
}
try {
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'missions-milestones') {
        const P = contentTable(['muscovy']);
        P.s.mats[0].missions = P.R.missionPool(P.s,'muscovy').slice(0,2).map(m=>({id:m.id,scored:false}));
        P.get('dealMilestones')(P.s,1);
        const page = await open(); await pause(page);
        const loadButton = page.getByRole('button',{name:'Загрузить сохранение'});
        const bounds = await loadButton.boundingBox();
        assert.ok(bounds && bounds.y>=0 && bounds.y+bounds.height<=page.viewportSize().height);
        await page.screenshot({path:path.join(output,'lobby-load.png')});
        await load(page,P);
        const nav = page.locator('#eu-realm-tools');
        assert.equal(await nav.locator('[data-realm-open="milestones"]').count(),0);
        await nav.getByRole('button',{name:'Вехи эпохи и миссии'}).click();
        const win = page.locator('[data-missions-window]'), left = win.locator('[data-realm-card="milestones"]'), right = win.locator('.objectives-missions');
        assert.equal(await win.getByRole('heading',{level:2}).innerText(),'Вехи эпохи и миссии');
        const missions = right.locator('.content-mission');
        assert.equal(await missions.count(),2);
        assert.ok(await missions.evaluateAll(cards => cards.every(card => ['Top','Right','Bottom','Left'].every(side => parseFloat(getComputedStyle(card)['border'+side+'Width']) > 0))));
        assert.equal(await left.locator('article').count(),P.s.milestones.length);
        const l=await left.boundingBox(), r=await right.boundingBox(); assert.ok(r.x>=l.x+l.width-1);
        assert.ok(Math.abs(l.width-r.width)<=1, 'missions and milestones have equal widths');
        await page.locator('#eu-card-dialog').screenshot({path:path.join(output,'missions-milestones.png')});
        await page.setViewportSize({width:420,height:800});
        assert.ok((await right.boundingBox()).y>(await left.boundingBox()).y);
        assert.ok(await win.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await page.close(); note('MISSIONS-MILESTONES',{desktop:'columns',mobile:'stacked'});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'religion-borders') {
        const page = await open(); await load(page,contentTable(['france'])); await pause(page);
        for (const layer of ['religion','political']) {
            await page.locator(`#eu-view-tools [data-layer=${layer}]`).click();
            const state = await page.evaluate(() => {
                const mesh = name => EUWorld3D.scene.getMeshByName(name);
                return [mesh('sharedSlotEdges').isEnabled(),mesh('borderMountainsShared').isEnabled(),
                    mesh('areaBorders').isEnabled(),mesh('area:KAZAN').isPickable];
            });
            assert.deepEqual(state,[layer !== 'religion',layer !== 'religion',true,true]);
        }
        await page.close(); note('RELIGION-BORDERS',{layerSwitch:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-help') {
        const P=contentTable(['england','france']); P.s.turn.phase='peace'; P.s.turn.step='D';
        P.s.wars=[{id:'help',attacker:'england',defender:'denmark',npr:true}];
        const target=P.get('EUSiege').province(P.s,'København');
        P.s.mats[0].occupied=[{name:target.name,area:target.area,owner:target.owner,npr:target.npr,size:target.size}];
        const page=await open(); await load(page,P); await pause(page); await page.locator('[data-tab=events]').click();
        const panel=page.locator('[data-peace-realm=denmark]'), annex=panel.locator('[data-peace-term=annexation]');
        assert.equal(await panel.locator('[data-peace-negotiate],[data-peace-term=humiliation]').count(),0);
        await annex.scrollIntoViewIfNeeded(); await annex.hover({force:true});
        const tip=page.locator('.eu-disabled-tip'); await tip.waitFor();
        assert.match(await tip.innerText(),/Присоедините провинции.*Как получить:.*Осталось занять: [1-9]/s);
        await page.screenshot({path:path.join(output,'peace-term-help.png')}); await page.close(); note('PEACE-HELP',{namedStage:true,nprOnly:true,disabledHover:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'suppress-unrest') {
        const P=contentTable(['france','austria']), m=P.s.mats[0];
        for (const name of ['Paris','Champagne']) m.towns.find(t=>t.name===name).unrest=true;
        m.monarch.mil=2; Object.assign(P.s.turn,{age:2,round:1});
        const page=await open(); await load(page,P);
        await page.reload(); await page.waitForFunction(()=>EUGame3D.view?.phase==='play');
        await page.evaluate(() => { window.confirmations=[]; window.rejections=[]; EUNet.on('ack',a=>confirmations.push(a)); EUNet.on('rejected',r=>rejections.push(r)); });
        assert.equal(await page.locator('[data-turn-year]').innerText(),'1517'); await pause(page);
        await page.locator('[data-search]').fill('Paris'); await page.locator('[data-search-results] [data-province-go=Paris]').click();
        const button=page.locator('[data-info-act=suppressUnrest]'); await button.waitFor();
        await page.screenshot({path:path.join(output,'suppress-inspector.png')}); await button.click();
        const form=page.locator('[data-suppression]'); assert.ok(await form.locator('[value=Paris]').isChecked());
        await form.locator('[value=Champagne]').check();
        await intent(page,()=>form.locator('[type=submit]').click());
        assert.deepEqual(await page.evaluate(()=>{const v=EUGame3D.view;return [v.mats[0].monarch.mil,v.mats[0].towns.filter(t=>t.unrest).length,v.turn.seat];}),[0,0,1]);
        assert.equal(await page.locator('.province-tags [data-help-term=unrest]').count(),0);
        await page.close(); note('SUPPRESS',{rightPanel:true,paid:2,cleared:2});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'logistics-march') {
        const P=contentTable(['france','austria']), mat=P.s.mats[0]; mat.monarch.mil=1;
        mat.armies=[{where:'SEINE',units:[{type:'infantry',count:2}]}];
        mat.towns.find(t=>t.name==='Paris').unrest=true;
        P.s.hands[0]=[{id:'MIL-03-1',instance:'master',paid:true}];
        success(P.run({t:'playCard',instance:'master',reward:'activate'}));
        const page=await open(); await load(page,P); await pause(page);
        await page.locator('[data-search]').fill('Paris'); await page.locator('[data-search-results] [data-province-go=Paris]').click();
        await page.locator('.province-tags [data-help-term=unrest]').click();
        assert.match(await page.locator('#eu-codex-tip').innerText(),/Подавить беспорядки/);
        await page.locator('#eu-codex-tip [data-tip-close]').click();
        const guide=page.locator('#eu-guide-banner'); await guide.locator('[data-act=move]').click();
        const point=await page.evaluate(()=>{
            const w=EUWorld3D, ring=w._moveMarks.find(m=>m.metadata?.kind==='area' && m.metadata.name==='LOIRE');
            w.jumpTo(ring.position.x,ring.position.z,800,.18);
            const p=w.project(ring.position.x+37,ring.position.z,ring.position.y), r=w.engine.getRenderingCanvas().getBoundingClientRect();
            return {x:r.left+p.x,y:r.top+p.y};
        });
        await intent(page,()=>page.mouse.click(point.x,point.y));
        assert.match(await guide.innerText(),/осталось перемещений: 1/);
        await intent(page,()=>guide.locator('[data-act=finishArmyMoves]').click());
        assert.equal(await page.evaluate(()=>EUGame3D.view.turn.seat),1);
        await page.close(); note('LOGISTICS',{zeroMilMarch:true,finish:true,unrestTip:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'war-unrest') {
        const P=contentTable(['muscovy','france'],'S2-01'), m=P.s.mats[0];
        P.s.turn.age=2; P.s.turn.round=2; P.s.turn.phase='peace'; P.s.turn.step='H';
        m.towns=['Moskva','Rzhev','Vladimir','Kasimov'].map(name=>({name,area:P.get('EUGeography').province(name,P.s).area,size:'small',unrest:false}));
        P.s.wars=[{id:'unrest-war',attacker:m.id,defender:'france'}];
        const [chosen,done]=P.R.missionPool(P.s,m.id); m.missions=[{id:chosen.id,scored:false}]; m.missionsDone=[done.id];
        success(P.get('beginPhaseProcedure')(P.s,'H'));
        const page=await open(); await load(page,P); await pause(page);
        const panel=page.locator('#eu-decision [data-unrest-step]');
        assert.match(await panel.innerText(),/Франция.*два разных своих города/);
        assert.equal(await page.locator('[data-turn-year]').innerText(),'1542');
        await panel.screenshot({path:path.join(output,'war-unrest.png')});
        await page.evaluate(()=>EUHud.openMissionsWindow());
        const tree=page.locator('#eu-card-dialog [data-replacement-tree]'); await tree.locator('summary').click();
        assert.equal(await tree.locator('.is-chosen').count(),1); assert.equal(await tree.locator('.is-done').count(),1);
        assert.ok(await tree.locator('.is-unavailable').count()>0);
        await page.close(); note('WAR-UNREST',{warNamed:true,calendar:true,missionStates:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-board') {
        const P=contentTable(['france','england']), [a,b]=Object.values(P.s.mats);
        for (const [m,count] of [[a,8],[b,2]]) { m.armies=[]; m.units=[]; P.get('addUnits')(m,m===a?'SEINE':'EAST ANGLIA','infantry',count,false); }
        P.s.wars=[{id:'board-war',attacker:a.id,defender:b.id}]; P.s.turn.phase='peace'; P.s.turn.step='D';
        const town=b.towns.find(t=>t.size==='small' && !t.capital);
        town.occupiedBy={realm:a.id,seat:0,size:town.size}; (a.occupied ||= []).push({name:town.name,owner:b.id,area:town.area,size:town.size});
        success(P.run({t:'peace',realm:b.id,term:'board',configure:true}));
        const page=await open(); await load(page,P); await pause(page);
        const plan=page.locator('#eu-decision [data-board-planner]');
        assert.match(await plan.innerText(),/Станет вашей провинцией/);
        await plan.screenshot({path:path.join(output,'peace-board.png')});
        await intent(page,()=>plan.locator('[data-board-pick=done]').click());
        assert.ok(await page.evaluate(name=>EUGame3D.view.mats[0].towns.some(t=>t.name===name),town.name));
        await page.evaluate(()=>EUGame3D._showRealm('portugal',true));
        assert.match(await page.locator('#eu-info .realm-capital-line').innerText(),/Столичная область по карте: Португалия/);
        await page.evaluate(()=>EUGame3D._showRealm('denmark',true));
        assert.equal(await page.locator('#eu-info .realm-capital-line [data-map-id]').getAttribute('data-map-id'),'København');
        await page.close(); note('PEACE-BOARD',{ownerChecked:true,capitalChecked:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'battle-dice') {
        const P=contentTable(['muscovy','france']);
        for (const m of Object.values(P.s.mats)) { m.armies=[]; m.units=[]; P.get('addUnits')(m,'VOLGA','infantry',5,false); }
        P.s.wars.push({id:'war-'+(++P.s.warSeq),attacker:'muscovy',defender:'france'});
        P.s.mats[0].monarch.mil=5; P.s.hands[0]=[{id:'MIL-10-1',instance:'tactics',paid:true}];
        P.get('startBattle')(P.s,'VOLGA',0,'KAZAN'); success(P.run({t:'fight'}));
        while(P.s.contentEvent.question.task.step.stage!=='actions') success(answer(P,'no'));
        success(answer(P,'tactics'));
        const page=await open(); await load(page,P); await pause(page);
        const panel=page.locator('#eu-decision .battle-dice-choice');
        assert.match(await panel.innerText(),/Превосходная тактика/);
        const submit=panel.locator('[type=submit]'); assert.ok(await submit.isDisabled());
        for (let i=0;i<3;i++) await panel.locator('fieldset').nth(i).getByText(i===2?'Кавалерия':'Пехота',{exact:true}).click();
        assert.match(await panel.locator('output').innerText(),/3 из 3/);
        await panel.screenshot({path:path.join(output,'battle-dice.png')});
        await intent(page,()=>submit.click()); await page.close(); note('BATTLE-DICE',{confirmed:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'reform-recruit') {
        const P=contentTable(['muscovy','france']); P.s.mats[0].manpowerAvailable=3; P.s.mats[0].ducats=20;
        beginEvent(P,'105-2','A'); success(answer(P,'no')); success(answer(P,'yes'));
        const page=await open(); await load(page,P); await pause(page);
        const panel=page.locator('#eu-decision .content-event'), form=panel.locator('.recruit-choice');
        await form.locator('[data-action-field=type] select').selectOption('infantry');
        await form.locator('[data-action-field=where] select').selectOption('MOSCOW & RYAZAN');
        await form.locator('[data-action-add]').click(); assert.equal(await form.locator('[data-action-row]').count(),2);
        await form.locator('[data-action-remove]').last().click();
        await form.locator('details summary').click(); assert.ok(await form.locator('select[multiple]').isVisible());
        await form.locator('details summary').click();
        await panel.screenshot({path:path.join(output,'reform-recruit.png')});
        await page.setViewportSize({width:390,height:760});
        assert.ok(await panel.evaluate(el=>el.scrollWidth <= el.clientWidth));
        await intent(page,()=>form.locator('button[type=submit]').click());
        await page.close(); note('REFORM-RECRUIT',{submitted:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'resume-lobby') {
        const P = contentTable(['france','england','castile','austria','poland','ottomans','muscovy'], 'S2-01');
        P.s.opts.variants = ['seven-muscovy']; P.s.opts.maxSeats = P.s.seats.length; P.s.turn.round = 3;
        for (const s of P.s.seats.slice(2)) P.s.mats[s.seat].bot = true;
        P.s.seats[0].name = 'Анна'; P.s.seats[1].name = 'Борис';
        const host = await open(); await host.locator('[data-lobby-name]').fill('Мария'); await uploadSave(host, P);
        const lobby = host.locator('[data-resume-lobby]');
        assert.equal(await lobby.locator('h2').innerText(), 'Большая кампания');
        assert.match(await lobby.innerText(), /Державы: 7/);
        assert.equal(await host.locator('.resume-roster li').count(), 1);
        assert.equal(await host.locator('[data-resume-seat] .realm-shield').count(), 2);
        assert.equal(await host.locator('[data-resume-ready]').isEnabled(), false);
        await host.locator('[data-resume-seat="1"]').click(); await host.locator('[data-resume-ready]').click();
        await host.waitForFunction(() => EUGame3D.view.phase === 'lobby' && EUGame3D.view.seats[0].ready);
        const code = new URL(await host.locator('[data-invite-url]').inputValue()).searchParams.get('room');
        const guest = await readyGuest(code, 0, { name: 'Алексей', beforePick: async () => {
            const roster = host.locator('.resume-roster');
            await roster.locator('li').filter({hasText:'Алексей'}).waitFor();
            assert.match(await roster.innerText(), /На связи: 2 из 2/);
            assert.match(await roster.locator('li').filter({hasText:'Алексей'}).innerText(), /Место не выбрано/);
            assert.match(await roster.locator('li').filter({hasText:'Мария'}).innerText(), /Англия/);
            assert.equal(await host.locator('[data-resume-seat="0"]').isEnabled(), true);
            await host.locator('#eu-lobby .lobby-panel').screenshot({path:path.join(output,'resume-lobby.png')});
        } });
        await host.waitForFunction(() => EUGame3D.view.phase === 'play' && EUGame3D.player === 'england' && EUGame3D.view.turn.round === 3);
        guest.ws.close(); await host.close();
        note('RESUME-LOBBY', {uploadBeforeRoom:true, waitedForGuest:true, reversedSeats:true, restoredRound:3});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'blocked-outcome') {
        const P = contentTable(['england','france']); P.s.mats[1].bot = true;
        P.s.mats[0].monarch.dip = 1;
        P.s.eventDisplay = [{id:'157B', faceUp:true, ducats:0}];
        P.s.tradeDeck = {draw:["T05-1","T02-3","T13-2"], discard:[], setAside:[]};
        const page = await open({width:1024,height:768}); await pause(page); await load(page,P);
        if (!await page.locator('#eu-tab-events').isVisible()) await page.locator('#eu-drawer-toggle').click();
        await page.locator('#eu-tab-events').click();
        assert.equal(await page.locator('#eu-events .content-trade').count(),0);
        await page.locator('[data-event-open="157B"]').click();
        const dialog = page.locator('#eu-card-dialog'), button = dialog.locator('[data-event-outcome=B]');
        assert.equal(await button.isDisabled(),true);
        assert.equal(await dialog.locator('[data-event-outcome=A]').isEnabled(),true);
        const blocked = dialog.locator('.event-blocked'), tip = dialog.locator('.eu-disabled-tip');
        assert.equal(await tip.isVisible(),false);
        await blocked.hover(); await tip.waitFor();
        assert.match(await tip.innerText(),/Дипломатическая власть: требуется 2\. У вас: 1/);
        await dialog.screenshot({path:path.join(output,'blocked-outcome.png')});
        await dialog.locator('.dialog-close').click();
        await page.evaluate(()=>EUI18n.set('en'));
        await page.locator('[data-event-open="157B"]').click();
        await blocked.hover(); await tip.waitFor();
        assert.equal(await tip.innerText(),'Diplomatic Power required: 2. You have 1.');
        assert.equal(await button.isDisabled(),true);
        await dialog.locator('.dialog-close').click();
        await intent(page, () => page.locator('[data-act=trade]:visible').first().click());
        await page.locator('#eu-trade-table [data-trade-card]').first().waitFor();
        assert.equal(await page.locator('#eu-events .content-trade').count(), 0);
        await page.close(); note('BLOCKED-OUTCOME',{onlyOnHover:true,noTradeInEvents:true,dockStartsTrade:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'reformation-notice') {
        const P=contentTable(['poland','austria']); P.s.turn.age=2;
        beginEvent(P,'207-1','B',1); finishChoices(P);
        beginEvent(P,'23A-1'); finishChoices(P);
        const page=await open(); await load(page,P); await pause(page);
        await page.evaluate(()=>{
            const v=EUGame3D.view,h=EUGame3D.hud;
            for (const r of v.log.filter(r=>r.kind==='event')) h.pushBotFeed(h.formatLogEntry(r,v.seats,v));
        });
        const feed=page.locator('#eu-bot-feed'); assert.equal(await feed.locator('article').count(),2);
        assert.match(await feed.innerText(),/Протестантизм/); assert.doesNotMatch(await feed.innerText(),/Текст события|Последующий эффект/);
        await feed.screenshot({path:path.join(output,'reformation-notice.png')});
        await feed.locator('.event-toast-log').first().click(); assert.ok(await page.locator('#eu-log').isVisible());
        await page.close(); note('REFORMATION-NOTICE',{twoShortRows:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'comet-notice') {
        const P = contentTable(['muscovy','france'],'S2-01'); P.s.turn.age = 2;
        beginEvent(P,'21A-1','A'); finishChoices(P,q=>q.choices.find(c=>c.id==='yes')?.id);
        const page = await open(); await load(page,P); await pause(page);
        await page.evaluate(()=>{
            const view=EUGame3D.view, hud=EUGame3D.hud;
            hud.pushBotFeed(hud.formatLogEntry(view.log.findLast(r=>r.kind==='event'),view.seats,view));
        });
        const receipt=page.locator('#eu-bot-feed .bot-feed-item').filter({has:page.locator('[data-activity-event="21A-1"]')}).last();
        await receipt.hover(); assert.ok(!((await receipt.innerText()).includes(' / ')));
        assert.match(await receipt.innerText(), /Заменено карт: 3/);
        assert.equal(await receipt.locator('details,.activity-event-answers').count(),0);
        await receipt.screenshot({path:path.join(output,'comet-notice.png')});
        await receipt.locator('.event-toast-log').click(); assert.ok(await page.locator('#eu-log').isVisible());
        await page.close(); note('COMET-NOTICE',{short:true,journal:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'played-events') {
        const P = contentTable(['england','france']); P.s.mats[1].bot = true;
        P.s.eventDisplay = ['104-1','103-1'].map(id=>({id,faceUp:true,ducats:id==='104-1'?4:0}));
        // Older saves journalled a bot's completed event twice. The card is
        // still inspectable once, alongside distinct cards played afterwards.
        const old = {id:'107-1',realm:'france',choices:[{realm:'france',option:'B'}],ducats:2,position:2};
        P.s.roundEventHistory = [old, {...old}];
        const page = await open(); await load(page,P); await pause(page);
        const events = page.locator('[data-event-cards]');
        if (!await page.locator('#eu-tab-events').isVisible()) await page.locator('#eu-drawer-toggle').click();
        await page.locator('#eu-tab-events').click();
        const face = button => button.evaluate(el => {
            const art = el.querySelector('.event-art');
            return { image: getComputedStyle(art).backgroundImage, height: art.offsetHeight,
                coat: art.querySelector('.event-coat').innerHTML, number: art.querySelector('i').textContent,
                coins: art.querySelector('.event-ducats').textContent, kicker: el.querySelector('.event-caption small').textContent,
                title: el.querySelector('.event-caption strong').textContent, heightOfCard: el.offsetHeight };
        });
        assert.equal(await events.locator('[data-activity-event="107-1"]').count(),1);
        assert.equal(await page.locator('#eu-tab-events [data-event-count]').innerText(),'2');
        const live = events.locator('[data-event-open="104-1"]'), before = await face(live);
        const waiting = page.locator('[data-events-waiting]');
        assert.equal(await page.locator("#eu-events > [data-event-cards] + [data-events-waiting]:last-child").count(), 1);
        assert.deepEqual(await waiting.getByRole('img').evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['Англия','Франция']);
        await live.click();
        await intent(page,()=>page.locator('[data-event-pick="104-1"][data-event-outcome="A"]').click());
        const history = events.locator('.event-played').filter({has:page.locator('[data-activity-event="104-1"]')});
        await history.waitFor({timeout:8000});
        assert.equal(await events.locator('[data-event-open="103-1"]').count(),1);
        assert.equal(await page.locator('#eu-tab-events [data-event-count]').innerText(),'1');
        assert.match(await history.locator('.event-picker-badge').innerText(), /Выбрала держава:\s*Англия/);
        assert.equal(await history.locator('.event-picker-badge .realm-shield').count(), 1);
        assert.deepEqual(await waiting.getByRole('img').evaluateAll(els => els.map(el => el.getAttribute('aria-label'))), ['Франция']);
        assert.deepEqual(await face(history.locator('button')), before);
        assert.match(await history.evaluate(el => getComputedStyle(el).filter), /brightness\(0\./);
        await page.locator('#eu-events').screenshot({path:path.join(output,'played-events-list.png')});
        await history.locator('button').click();
        const dialog = page.locator('#eu-card-dialog');
        assert.equal(await dialog.locator('.event-selected').count(),1);
        assert.match(await dialog.locator('.event-selected').innerText(),/^A .*Англия/s);
        assert.equal(await dialog.locator('[data-event-pick]').count(),0);
        await dialog.screenshot({path:path.join(output,'played-event-option.png')});
        await page.close(); note('PLAYED-EVENT', {belowLiveRow:true, pickedBy:'england', option:'A', readOnly:true});
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'sea-conversion') {
        const N=contentTable(['ottomans']), m=N.s.mats[0];
        N.s.wars=[{id:'w',attacker:'ottomans',defender:'venice'}];
        m.armies=[{where:'CENTRAL MEDITERRANEAN',units:[{type:'lightShip',count:2}]}];
        const sea=await open(); await load(sea,N); await pause(sea);
        await sea.locator('[data-search]').fill('ADRIATIC'); await sea.locator('[data-sea-go="ADRIATIC SEA"]').click();
        const target=sea.locator('[data-info-act=sailTo][data-to="ADRIATIC SEA"]').first(), fleet=sea.locator('[data-order-forecast]');
        await target.click(); await fleet.waitFor(); assert.match(await fleet.innerText(),/Лёгкие корабли × 5/);
        assert.match(await fleet.innerText(),/2 кор/); await fleet.screenshot({path:path.join(output,'naval-before.png')});
        await fleet.locator('[data-dialog-close]').click(); assert.equal(await sea.evaluate(()=>confirmations.filter(a=>a.cmd==='naval').length),0);
        await target.click(); await intent(sea,()=>fleet.locator('[data-confirm-order]').click());
        const battle=sea.locator('[data-battle-summary]').first(); await battle.waitFor();
        assert.match(await battle.innerText(),/Атака: 2/); assert.match(await battle.innerText(),/Оборона: 5/);
        await battle.screenshot({path:path.join(output,'naval-sides.png')}); await sea.close();
        for (const seed of [37,9]) {
            const L=contentTable(['lithuania']),mat=L.s.mats[0]; L.s.seed=seed; mat.religion='protestant';mat.ducats=15;
            mat.towns=[{name:'Vilnius',area:'LITHUANIA',size:'large'}];
            if (seed===37) {
                mat.towns.unshift({name:'Kaunas',area:'LITHUANIA',size:'small',unrest:true});
                mat.towns.push({name:'Zemaitija',area:'LITHUANIA',size:'small',rebel:true});
            }
            const page=await open();await load(page,L); await pause(page);
            await page.locator('[data-search]').fill('Vilnius');await page.locator('[data-search-results] [data-province-go=Vilnius]').click();
            const order=page.locator('[data-info-act=convert][data-area=LITHUANIA]'), preview=page.locator('[data-order-forecast]');
            await order.click(); await preview.waitFor(); assert.equal(await preview.locator('.eu-tok-adm:visible').innerText(),'1');
            assert.equal(await preview.locator('.eu-tok-ducat:visible').innerText(),'3');
            const forecast=preview.locator('[data-conversion-unrest]');
            assert.match(await forecast.locator('p:first-child').innerText(),/^При обращении/);
            assert.equal(await forecast.locator('p:first-child + h3').innerText(),'Этим городом станет: Вильнюс');
            if(seed===37) {
                assert.doesNotMatch(await preview.innerText(),/Каунас|Жемайтия|Kaunas|Zemaitija/i);
                assert.equal(await forecast.locator('[data-conversion-dice]').innerText(),'Кубики повстанцев: 2.');
                await preview.screenshot({path:path.join(output,'conversion-before.png')});
            }
            await preview.locator('[data-dialog-close]').click(); assert.equal(await page.evaluate(()=>confirmations.filter(a=>a.cmd==='convertArea').length),0);
            await order.click(); await intent(page,()=>preview.locator('[data-confirm-order]').click());
            if (seed===9) {
                const active=page.locator('#eu-decision .rebel-step'); await active.waitFor(); assert.match(await active.innerText(),/После обращения/);
                await intent(page,()=>active.locator('[data-content-pick=mil]').click());
            }
            const report=page.locator('#eu-rebel-report');await report.waitFor(); assert.match(await report.innerText(),/Вильнюс/);
            assert.match(await report.innerText(),seed===37?/−2/:/−1/);
            assert.equal(await report.locator('[data-rebel-face]').count(),seed===37?2:1);
            if(seed===37) await report.screenshot({path:path.join(output,'conversion-result.png')});
            await report.locator('[data-rebel-report-close]').click();
            if (!(await page.locator('#eu-tab-log').isVisible())) await page.locator('#eu-drawer-toggle').click();
            await page.locator('#eu-tab-log').click(); await page.locator('[data-log] [data-rebel-face]').first().waitFor(); await page.close();
        }
        note('SEA-CONVERSION',{naval:[2,5],cancelledBoth:true,automatic:true,manualChoice:true,journal:true});
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'exploration-die') {
        for (const seed of [7,2]) {
            const P=contentTable(['muscovy']); P.s.seed=seed; P.s.mats[0].colonists=2;
            const page=await open(); await load(page,P); await pause(page); page.setDefaultTimeout(8000);
            await intent(page,()=>page.locator('#eu-actions [data-act=explore]').click());
            const result=page.locator('#eu-bot-feed [data-activity-item]').filter({has:page.locator('[data-exploration-face]')});
            await result.waitFor(); assert.match(await result.innerText(),seed===7?/Открыта территория: Урал/:/Нет подходящей территории/);
            assert.equal(await result.locator('[data-exploration-face]').getAttribute('data-exploration-face'),seed===7?'1':'2');
            if (seed===2) assert.match(await result.innerText(),/Опасность/);
            await result.screenshot({path:path.join(output,`explore-${seed}.png`),animations:'disabled'});
            note('EXPLORE-HUD',{seed,feed:await page.locator('#eu-bot-feed').innerText(),toast:await page.locator('#eu-toast').innerText()});
            if (seed===7) {
                const hit = await page.evaluate(() => {
                    const w = EUWorld3D, t = w._atlas.territories.find(t => t.name === 'URAL');
                    w.jumpTo(t.x, t.z, 3200, .3); w._applyOverviewCityScale(); w.scene.render();
                    const face = w.scene.getMeshByName('claim:URAL:muscovy');
                    const pos = face.getAbsolutePosition(), p = w.project(pos.x,pos.z,pos.y);
                    return { centered: Math.hypot(pos.x-t.x,pos.z-t.z)<1, picked: w.scene.pick(p.x,p.y)?.pickedMesh?.metadata?.claim?.realm };
                });
                assert.deepEqual(hit, {centered:true, picked:'muscovy'});
                await page.screenshot({path:path.join(output,'ural-claim.png')});
                await page.locator('[data-search]').fill('Урал');
                await page.locator('[data-search-results] [data-area-go=URAL]').click();
                await page.locator('[data-info-act=colonize][data-area=URAL]').first().click();
                await page.locator('#eu-card-dialog').screenshot({path:path.join(output,'settlement-payment.png')});
                await intent(page,()=>page.locator('[data-colonize-area=URAL][data-colonize-count="2"]').click());
                assert.ok(await page.evaluate(()=>EUGame3D.view.mats[0].colonies.some(c=>c.area==='URAL')));
                const town=await page.evaluate(()=>{
                    const w=EUWorld3D, t=w._atlas.territories.find(t=>t.name==='URAL');
                    w.jumpTo(t.x,t.z,300,.94); w._applyOverviewCityScale(); w.scene.render(); w._updateLabels(); w.scene.render();
                    const city=w._distantOverviewCities.URAL, label=EUBoardLabels.labels.find(l=>l.settlement && l.area==='URAL');
                    return {centered:city.root.position.x===t.x && city.root.position.z===t.z, owner:label.owner,
                        plaque:EUBoardLabels.pickLabels.some(l=>l.meta.name==='URAL' && l.meta.kind==='area'),
                        shown:city.root.isEnabled(), emptyPad:w._colonialMarkers.get('territory:URAL').station.isEnabled(), claim:!!w.scene.getMeshByName('claim:URAL:muscovy')};
                });
                assert.deepEqual(town,{centered:true,owner:'muscovy',plaque:true,shown:true,emptyPad:false,claim:false});
                await page.screenshot({path:path.join(output,'ural-colony.png')});
            }
            await result.locator('[data-activity-dismiss]').click();
            if (!(await page.locator('#eu-tab-log').isVisible())) await page.locator('#eu-drawer-toggle').click();
            await page.locator('#eu-tab-log').click();
            const archive=page.locator('[data-log] li').filter({has:page.locator('[data-exploration-face]')}); await archive.waitFor();
            assert.match(await archive.innerText(),seed===7?/Урал/:/Без открытия/i);
            await page.close();
        }
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'horde-forecast') {
        const P=contentTable(['muscovy']), page=await open(); P.s.mats[0].monarch.dip = 0; P.s.mats[0].claims = ['SARATOV']; await load(page,P); await pause(page);
        page.setDefaultTimeout(45000);
        const trade = page.locator('#eu-actions [data-act=trade]'), hint = page.locator('.eu-disabled-tip');
        assert.equal(await trade.isDisabled(), true); await trade.hover(); await hint.waitFor();
        assert.match(await hint.innerText(), /Дипломатическая власть: требуется 1\. У вас: 0/);
        await page.locator('[data-search]').fill('Саратов');
        await page.locator('[data-search-results] [data-province-go=Saratov]').click();
        const defence = page.locator('.city-defence');
        assert.match(await defence.innerText(), /При войне с державой «Большая Орда»/);
        assert.match(await defence.innerText(), /Пехота: 10/);
        await defence.locator('summary').click();
        const sources = await defence.locator('details p').first().innerText();
        assert.match(sources, /Саратов: /);
        assert.equal([...sources.matchAll(/: (\d+)/g)].reduce((sum,m) => sum + Number(m[1]),0),10);
        await page.locator('#eu-info').screenshot({path:path.join(output,'saratov-defence.png')});
        const warAction = page.locator('#eu-info .info-war-action').first();
        const main = warAction.locator('[data-confirm-war="great-horde"]'), cb = warAction.locator('[data-cb-reference]');
        const [m, c, cost] = await Promise.all([main.boundingBox(),cb.boundingBox(),main.locator('em').boundingBox()]);
        assert.ok(c.x >= cost.x + cost.width && c.x + c.width <= m.x + m.width && c.y >= m.y && c.y + c.height <= m.y + m.height);
        await warAction.locator('..').screenshot({path:path.join(output,'war-action-cb.png')});
        await cb.click(); await page.locator('#eu-reference-card[open] [data-reference-close]').first().click();
        assert.equal(await page.locator('#eu-card-dialog[open]').count(),0);
        await main.click();
        const warDialog = page.locator('#eu-card-dialog'), book = page.locator('#eu-reference-card');
        await warDialog.locator('[data-cb-reference]').click();
        assert.equal(await book.locator('[data-cb-target]').inputValue(),'great-horde');
        assert.match(await book.locator('[data-cb="claim"].cb-match').innerText(),/Подходит/);
        assert.equal(await book.locator('[data-cb=claim] details').getAttribute('open'),'');
        const other = book.locator('[data-cb=deusVult]');
        assert.equal(await other.locator('p').isVisible(),false);
        await other.locator('summary').click(); assert.equal(await other.locator('p').isVisible(),true);
        await other.locator('summary').click();
        assert.equal(await book.locator('tbody tr').count(),8);
        await book.screenshot({path:path.join(output,'cb-reference.png')});
        const succession = book.locator('[data-cb=succession]');
        await succession.locator('summary').click();
        await succession.locator('[data-term=disputedSuccession]').click();
        const tip = book.locator('#eu-codex-tip');
        assert.match(await tip.locator('.codex-summary').innerText(), /перевёрнутый жетон династического брака/);
        await book.screenshot({path:path.join(output,'cb-succession.png')});
        await tip.locator('[data-tip-close]').click();
        assert.equal(await book.locator('tbody [data-term=disputedSuccession]').count(),1);
        await book.locator('[data-cb-peace-go]').click();
        assert.equal(await book.locator('[data-cb-peace]').evaluate(el=>el===document.activeElement),true);
        await book.locator('[data-cb-target]').selectOption('france');
        assert.equal(await book.locator('[data-cb=claim].cb-match').count(),0);
        assert.equal(await page.evaluate(()=>confirmations.some(a=>a.cmd==='warOnNpr')),false);
        await book.locator('[data-reference-close]').click();
        const war=page.locator('[data-war-forecast]'); await war.waitFor();
        assert.match(await war.innerText(),/Саратов: пехота × 10/);
        await page.locator('#eu-card-dialog').screenshot({path:path.join(output,'horde-before-war.png')});
        await intent(page,()=>page.locator('[data-realm-cmd=warOnNpr][data-realm="great-horde"]').click());
        await page.locator('#eu-actions [data-act=catalog]').click(); await page.locator('[data-catalog-act=act][data-target=move]').click();
        const point=await page.evaluate(()=>{
            const w=EUWorld3D,ring=w._moveMarks.find(m=>m.metadata?.kind==='area' && m.metadata.name==='SARATOV');
            w.jumpTo(ring.position.x,ring.position.z,800,.18);
            const xy=w.project(ring.position.x+37,ring.position.z,ring.position.y), r=w.engine.getRenderingCanvas().getBoundingClientRect();
            return {x:r.left+xy.x,y:r.top+xy.y};
        });
        const clickMap=()=>page.mouse.click(point.x,point.y);
        const panel=page.locator('[data-march-forecast]'); await clickMap(); await panel.waitFor();
        assert.match(await panel.innerText(),/Пехота × 10/);
        await panel.screenshot({path:path.join(output,'horde-before-march.png')});
        await panel.locator('[data-dialog-close]').click();
        assert.equal(await page.evaluate(()=>confirmations.filter(a=>a.cmd==='move').length),0);
        await clickMap(); await intent(page,()=>panel.locator('[data-confirm-march]').click());
        const battle=page.locator('[data-battle-summary]').first(); await battle.waitFor(); assert.match(await battle.innerText(),/Оборона: 10/);
        note('HORDE-FORECAST',{cancelled:true, forecast:10, defenders:10}); await page.close();
    }
    if (!process.env.EU_BROWSER_CASE || ['round-walk','round-retreat'].includes(process.env.EU_BROWSER_CASE)) {
        // One save at Draw. From here to next Draw every order is a pointer click.
        const retreat = process.env.EU_BROWSER_CASE === 'round-retreat';
        const P = contentTable(['sweden']), s = P.s, m = s.mats[0];
        s.turn.first = 0; s.turn.phase = 'draw'; m.stability = 2; m.autoIncome = false;
        m.monarch.mil = 9; m.towns[0].unrest = true; m.ducats = 40; m.alliances = [];
        m.armies = [{where:'SVEALAND', units:[{type:'infantry',count:7},{type:'cavalry',count:3}]}];
        m.units = m.armies[0].units.map(u=>({...u,where:'SVEALAND'}));
        if (!retreat) m.general = {name:'Банер',where:'SVEALAND',dice:'3 cavalry'};
        s.wars = [{id:'war',attacker:'sweden',defender:'norway',npr:true}];
        s.eventDisplay = [{id:'159B',faceUp:true,ducats:0}]; s.eventDeck = {age:1,draw:[],discard:[]};
        P.get('beginCardDraw')(s,false);
        const page = await open(); await load(page,P); await pause(page); page.setDefaultTimeout(5500);
        const click = async (sel, ack = true) => {const el = page.locator(sel).first(); if (ack) await intent(page,()=>el.click()); else await el.click();};
        const view = () => page.evaluate(()=>({turn:EUGame3D.view.turn, event:EUGame3D.view.eventResolution?.id, battle:EUGame3D.view.battles.find(b=>b.open)?.round}));
        const shot = (el,name) => el.screenshot({path:path.join(output,name+'.png'),timeout:20000});
        await shot(page.locator('#eu-actions'),'round-draw');
        for (const deck of ['ADM','DIP','MIL']) await click(`[data-draw-deck=${deck}]`);
        await click('#eu-hand [data-card-keep=true]');
        for(let i=0;i<2;i++) await click('#eu-hand [data-card-keep=false]');
        if(await page.locator('[data-finish-missions]').isVisible()) await click('[data-finish-missions]');
        assert.equal((await view()).turn.phase,'action'); note('ROUND-DRAW',{cards:3,kept:1});
        await click('[data-act=catalog]',false); await click('[data-catalog-act=act][data-target=move]',false);
        const point = await page.evaluate(()=>{
            const w=EUWorld3D,p=EUMap.provinceByName.Akershus;
            w.jumpTo(p.x,p.z,800,.18);
            const ring=w._moveMarks.find(x=>x.metadata?.kind==='area' && x.metadata.name==='ØSTLANDET');
            const xy=w.project(ring.position.x+37,ring.position.z,ring.position.y), rect=w.engine.getRenderingCanvas().getBoundingClientRect();
            return {x:rect.left+xy.x,y:rect.top+xy.y};
        });
        await page.mouse.click(point.x,point.y);
        const forecast=page.locator('[data-march-forecast]'); await forecast.waitFor();
        assert.match(await forecast.innerText(),/Норвегия · Пехота × 4/);
        await intent(page,()=>forecast.locator('[data-confirm-march]').click());
        const summary=page.locator('[data-battle-summary]').first(); await summary.waitFor();
        if (!retreat) assert.match(await summary.innerText(), /Банер: \+3/); assert.match(await summary.innerText(), /Норвегия/); await shot(summary,'round-battle-start');
        const decision='#eu-decision';
        let rolls=0, choices=0, withdrew=false;
        for(let i=0;i<45 && (await view()).battle;i++) {
            if(await page.locator(decision+' [data-content-pick]').count()){
                const pick=page.locator(decision+' [data-content-pick]');
                const ids=await pick.evaluateAll(els=>els.map(el=>el.dataset.contentPick));
                const id=retreat && ids.includes('continue') ? ids.find(id=>id==='SVEALAND') : ['continue','no','decline','skip'].find(id=>ids.includes(id))||ids[0];
                if (await page.locator(decision+' .battle-loss-choice').count()) {
                    const dice=page.locator(decision+' .battle-dice'); await dice.waitFor();
                    assert.equal(await dice.locator('.battle-dice-row').count(),2);
                    await shot(page.locator(decision+' .content-event'),'round-battle-choice');
                }
                if (ids.includes('continue')) {
                    await shot(page.locator(decision+' .content-event'),'round-retreat'); withdrew=id==='SVEALAND';
                }
                await intent(page,()=>pick.nth(ids.indexOf(id)).click());choices++;
            } else { await click('[data-act=fight]'); rolls++; }
        }
        assert.ok(!(await view()).battle && rolls && choices);
        const log = page.locator('[data-log]'); assert.match(await log.textContent(), /Бой завершён/);
        const result=page.locator('[data-activity-item]').filter({hasText:'Бой завершён'}); await result.waitFor();
        assert.equal(withdrew,retreat); assert.match(await result.innerText(),retreat ? /Победитель: Норвегия/ : /Победитель: Швеция/);
        const toast = page.locator('#eu-toast.show');
        if (await toast.count()) {
            const [a,b] = await Promise.all([toast.boundingBox(), result.boundingBox()]);
            assert.ok(!a || a.y+a.height<=b.y || b.y+b.height<=a.y,'Turn toast overlaps battle result');
        }
        await shot(result,'round-battle-result');
        note('ROUND-BATTLE',{rolls,choices,end:await page.evaluate(()=>EUGame3D.view.log.findLast(e=>e.kind==='battleEnd')?.data)});
        if(!(await page.locator('#eu-tab-events').isVisible())) await click('#eu-drawer-toggle',false);
        await click('#eu-tab-events',false);await click('[data-event-open="159B"]',false);await click('[data-event-pick="159B"]');
        await shot(page.locator(decision+' .content-event'),'round-event'); await click(decision+' [data-content-pick=A]');
        await click('[data-act=pass]');
        await page.locator('[data-phase=peace].current').waitFor();
        for(let i=0;i<40 && (await view()).turn.phase==='peace';i++) {
            const buttons=page.locator(decision+' [data-content-pick]');
            if(await buttons.count()) {
                if(await page.locator('[data-unrest-step]:visible').count()) await shot(page.locator('[data-unrest-step]:visible'),'round-unrest');
                const ids=await buttons.evaluateAll(els=>els.map(el=>el.dataset.contentPick));
                await intent(page,()=>buttons.nth(Math.max(0,ids.indexOf('decline'))).click());
            } else if(await page.locator('[data-peace-pass]:visible').count()) await click('[data-peace-pass]:visible');
            else await click('[data-act=phase]');
        }
        assert.equal((await view()).turn.phase,'income');const report=page.locator('#eu-rebel-report');await report.waitFor();
        assert.match(await report.innerText(),/Швеция · Кубики: 2/); await shot(report,'round-rebels');await click('[data-rebel-report-close]',false);
        await shot(page.locator('#eu-actions'),'round-income'); await click('[data-act=collect]',false);
        if(await page.locator('[data-income-power]:visible').count())await click('[data-income-power] button[type=submit]');
        await page.waitForFunction(()=>EUGame3D.view.turn.phase!=='income' || document.querySelector('[data-act=phase]:not([hidden]):not(:disabled)'));
        if((await view()).turn.phase==='income') await click('[data-act=phase]');
        await page.locator('[data-phase=cleanup].current').waitFor();
        for(let i=0;i<12 && (await view()).turn.phase==='cleanup';i++) {
            const picks = page.locator(decision+' [data-content-pick]:visible');
            if(await picks.count()) { if(!i) await shot(page.locator(decision+' .content-event'),'round-cleanup'); await intent(page,()=>picks.first().click()); }
            else await click('[data-act=phase]');
        }
        await page.waitForFunction(()=>EUGame3D.view.turn.round===2,null,{timeout:6000});
        assert.equal((await view()).turn.phase,'draw');await page.locator('[data-draw-deck=ADM]').waitFor();
        await shot(page,'round-two'); note('ROUND-COMPLETE',{round:(await view()).turn.round,acks:await page.evaluate(()=>confirmations.map(a=>a.cmd))}); await page.close();
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'rebel-dice') {
        const P = contentTable(['france','austria']), me = P.s.mats[0];
        me.stability = 2; me.eventsTaken = 1; me.autoIncome = false;
        me.towns.slice(0,4).forEach(t => { t.unrest = true; });
        P.s.mats[1].bot = true; P.s.mats[1].hasPassed = true;
        const page = await open(); await load(page, P); await pause(page);
        await intent(page, () => page.locator('[data-act=pass]').click());
        const panel = page.locator('#eu-decision');
        await intent(page, () => panel.locator('[data-content-pick="decline"]').click());
        const live = panel.locator('.rebel-step');
        await live.waitFor({timeout:8000});
        assert.equal(await live.locator('[data-rebel-face]').count(), 4);
        await live.screenshot({path:path.join(output,'rebel-roll-choice.png')});
        for (const choice of ['["infantry",false,false]', 'Paris']) {
            const btn = live.locator('[data-content-pick]');
            const at = await btn.evaluateAll((els, id) => els.findIndex(el => el.dataset.contentPick === id), choice);
            assert.ok(at >= 0); await intent(page, () => btn.nth(at).click());
        }
        const report = page.locator('#eu-rebel-report'); await report.waitFor({timeout:8000});
        const seen = await report.innerText();
        assert.ok(await report.locator('.eu-tok-ducat').filter({hasText:'−2'}).first().isVisible());
        for (const text of ['−2','Без последствий','Потерян отряд','Беспокойство снято']) assert.ok(seen.includes(text), seen);
        await report.screenshot({path:path.join(output,'rebel-roll-results.png')});
        const paris = report.locator('[data-map-kind="city"][data-map-id="Paris"]').first();
        await paris.hover(); await page.locator('#eu-codex-tip:not([hidden])').waitFor();
        await paris.click();
        assert.ok(await page.evaluate(() => EUWorld3D._highlight.labels.some(l => l.province === 'Paris')));

        await report.locator('[data-rebel-report-close]').click(); assert.equal(await report.isVisible(), false);
        if (!(await page.locator('#eu-tab-log').isVisible())) await page.locator('#eu-drawer-toggle').click();
        await page.locator('#eu-tab-log').click();
        const archived = page.locator('[data-log] details').filter({hasText:'Кубики: 4'});
        await archived.locator('summary').click(); assert.ok(await archived.locator('[data-rebel-face="nothing"]').isVisible());
        note('REBEL-DICE', {afterPass:true, choicesByClick:2, visibleFaces:4, resultsReopened:true});
        await page.close();
        // A fully automatic roll can begin and end within the Pass command.
        // The player must nevertheless SEE it, without opening the journal.
        const Q = contentTable(['france','austria']); Q.s.mats[0].towns[0].unrest = true;
        Q.s.mats[0].eventsTaken = 1; Q.s.mats[0].autoIncome = false;
        Q.s.mats[1].bot = true; Q.s.mats[1].hasPassed = true;
        const auto = await open(); await load(auto, Q); await pause(auto);
        await intent(auto, () => auto.locator('[data-act=pass]').click());
        const autoReport = auto.locator('#eu-rebel-report'); await autoReport.waitFor({timeout:8000});
        assert.match(await autoReport.innerText(), /Париж/);
        assert.equal(await autoReport.locator('.eu-tok-ducat').innerText(),'−2');
        assert.equal(await auto.evaluate(() => EUGame3D.view.turn.phase), 'income');
        await auto.close(); note('REBEL-DICE-AUTOMATIC', { visibleAfterPass:true });
        const away = contentTable(['france','austria']);
        away.s.mats[0].eventsTaken = 1; away.s.mats[0].autoIncome = false;
        away.s.mats[1].hasPassed = true; away.s.mats[1].bot = true; away.s.mats[1].towns[0].unrest = true;
        const observer = await open(); await load(observer, away); await pause(observer);
        await intent(observer, () => observer.locator('[data-act=pass]').click());
        await observer.waitForFunction(() => EUGame3D.view.turn.phase === 'income');
        assert.equal(await observer.locator('#eu-rebel-report').isVisible(), false);
        assert.equal(await observer.evaluate(() => EUGame3D.view.log.some(r=>r.kind==='peaceStep' && r.data.step==='I')), false);
        await observer.close(); note('FOREIGN-REBEL-DICE', { reported:false });
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-stability') {
        for (const choice of ['Paris', 'decline']) {
            const P = contentTable(['france', 'austria']), me = P.s.mats[0];
            me.stability = 2; me.eventsTaken = 1; me.autoIncome = false;
            me.towns.find(t => t.name === 'Paris').unrest = true;
            P.s.mats[1].hasPassed = true; P.s.mats[1].bot = true;
            const host = await open(); await load(host, P);
            await intent(host, () => host.locator('[data-act=pass]').click());
            const panel = host.locator('#eu-decision');
            await panel.locator('[data-content-pick="Paris"]').waitFor({ timeout: 8000 });
            assert.equal(await panel.locator('[data-content-pick="decline"]').isVisible(), true);
            const step = panel.locator('[data-unrest-step]');
            assert.match(await step.innerText(), /H · Беспорядки/);
            assert.match(await step.locator('.unrest-instruction').innerText(), /Стабильность \+2/);
            if (choice === 'Paris') await step.screenshot({path:path.join(output, 'unrest-step.png')});
            if (choice === 'Paris') {
                // Move only the camera programmatically. Select the city and
                // confirm it with actual pointer clicks, not a socket command.
                const point = await host.evaluate(() => {
                    const w = EUWorld3D, p = EUMap.provinceByName.Paris;
                    w.jumpTo(p.x, p.z, 800, .18);
                    const ring = w._moveMarks.find(m => m.metadata?.kind === 'eventProvince' && m.metadata.name === 'Paris');
                    const xy = w.project(ring.position.x + 37, ring.position.z, ring.position.y);
                    const rect = w.engine.getRenderingCanvas().getBoundingClientRect();
                    return {x: rect.left + xy.x, y: rect.top + xy.y};
                });
                await host.mouse.click(point.x, point.y);
                await intent(host, () => host.locator('.eu-map-confirm .emc-go').click({ timeout: 8000 }));
            } else await intent(host, () => panel.locator('[data-content-pick="decline"]').click());
            const h = await host.evaluate(() => EUGame3D.view.log.find(l => l.kind === 'peaceStep' && l.data.step === 'H').data);
            assert.equal(h.done.some(s => s.remove && s.province === 'Paris'), choice === 'Paris');
            const recap = host.locator('.unrest-report');
            assert.match(await recap.textContent(), choice === 'Paris' ? /Снято: Париж/ : /Игрок отказался/);
            assert.match(await host.locator('[data-log]').textContent(), /Шаг H · Итог беспорядков/);
            await host.close();
        }
        // At H in an ongoing war the occupier's exposed Town counts, the
        // lawful owner's disc beneath it does not. There are no free French
        // Towns to gain more Unrest from the war before the stability choice.
        const Q = contentTable(['france', 'austria']);
        const [fr, at] = [Q.s.mats[0], Q.s.mats[1]];
        fr.towns = fr.towns.filter(t => t.name === 'Paris'); fr.vassals = []; fr.stability = 2;
        fr.autoIncome = false; at.bot = true; Q.s.turn.phase = 'peace'; Q.s.turn.step = 'H';
        Q.s.wars = [{ id:'war', attacker:'france', defender:'austria' }];
        for (const [seat, city] of [[1,'Paris'],[0,'Wien']]) {
            assert.ok(Q.get('occupyProvince')(Q.s, Q.s.mats[seat], seat, Q.get('EUSiege').province(Q.s, city)));
        }
        const page = await open(); await load(page, Q); await pause(page);
        await intent(page, () => page.locator('[data-act=phase]').click());
        const form = page.locator('#eu-decision [data-content-form=answerEvent]');
        assert.equal(await form.locator('[data-content-pick="Paris"]').count(), 0);
        await intent(page, () => form.locator('[data-content-pick="Wien"]').click({ timeout: 8000 }));
        assert.equal(await page.evaluate(() => EUGame3D.view.sieges.provinces.find(p => p.name === 'Wien').occupationUnrest), false);
        await page.close();
        note('PEACE-STABILITY', { passToPeace: true, removedByClick: true, declinedByClick: true, occupiedTownByClick: true });
    }
    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'printing-press') {
        for (const choice of ['A', 'B']) {
            const P = contentTable(['austria', 'france']);
            P.s.mats[1].bot = true; P.s.mats[1].botPower = 5;
            beginEvent(P, '159B', null, 1);
            const host = await open(); await load(host, P); await pause(host);
            const form = host.locator('[data-content-form=answerEvent][data-content-id="159B"]');
            await form.waitFor();
            assert.equal(await host.evaluate(() => EUGame3D.view.eventResolution.actor), 1);
            const pick = () => form.locator(`[data-content-pick="${choice}"]`).click();
            if (choice === 'A') await intent(host, pick);
            else {
                await pick();
                const area = form.locator('[data-content-target]:enabled');
                await intent(host, () => area.selectOption('AUSTRIA'));
            }
            await host.waitForFunction(() => !EUGame3D.view.eventResolution);
            assert.equal(await host.evaluate(() => confirmations.filter(a => a.cmd === 'answerEvent').length), 1);
            await host.close();
        }
        note('PRINTING-PRESS', { botActor: true, bothHumanChoices: true });
    }
    if (!['missions-milestones','reformation-notice','comet-notice','religion-borders','peace-help','suppress-unrest','logistics-march','war-unrest','peace-board','battle-dice','reform-recruit','blocked-outcome','resume-lobby','played-events','sea-conversion','exploration-die','horde-forecast','round-walk','round-retreat','rebel-dice', 'peace-stability', 'printing-press', 'election', 'gold', 'trade', 'allied', 'peace-sequence', 'peace', 'peace-aftermath', 'peace-claims', 'peace-exchange', 'peace-succession', 'peace-alliance', 'event-alliance', 'relations', 'diplomatic-trades', 'relation-losses'].includes(process.env.EU_BROWSER_CASE)) {
    const solo = await open();
    const ids = await solo.locator('[data-lobby-scenario] option').evaluateAll(options => options.map(o => o.value));
    assert.deepEqual(ids, ['S1-00', 'S1-01', 'S1-02', 'S1-03', 'S1-04', 'S1-05', 'S1-06', 'S2-01', 'S2-02', 'S2-03', 'S2-04', 'S2-05', 'S2-06', 'S2-07']);
    await solo.locator('[data-lobby-scenario]').selectOption('S2-07');
    assert.equal(await solo.locator('[data-realm-pick=austria]').isEnabled(), false);
    assert.equal(await solo.locator('[data-realm-pick=france]').isEnabled(), false);
    await solo.locator('[data-lobby-start]').click();
    await solo.waitForFunction(() => EUGame3D.view?.phase === 'play');
    const initial = await solo.evaluate(() => ({ scenario: EUGame3D.view.opts.scenario, player: EUGame3D.player, missions: EUGame3D.view.missions.hand.length,
        cards: EUGame3D.view.hand.map(c => c.id), realms: EUGame3D.view.seats.map(s => s.realm), board: EUGame3D.map.year }));
    assert.deepEqual(initial, { scenario: 'S2-07', player: 'ulm', missions: 3, cards: ['DIP-05-1', 'DIP-07-1'], realms: ['ulm', 'austria', 'france'], board: 1444 });
    await solo.locator('[data-tab=missions]').click();
    assert.equal(await solo.locator('.content-mission').count(), 3);
    await solo.screenshot({ path: path.join(output, 'ulm-missions.png'), timeout: 90000 });
    assert.deepEqual(await solo.evaluate(() => rejections), []); note('SOLO-START', initial); await pause(solo); await solo.close();

    const historic = await open();
    await historic.locator('[data-lobby-scenario]').selectOption('S1-05');
    await historic.locator('[data-realm-pick=castile]').click();
    await historic.locator('[data-lobby-start]').click();
    await historic.waitForFunction(() => EUGame3D.view?.setupPower && !EUGame3D._pendingStart);
    assert.equal(await historic.locator('[data-lobby-start]').isEnabled(), false);
    for (const [key, n] of Object.entries({ adm: 2, dip: 1, mil: 0 })) await historic.locator(`[data-setup-power=${key}]`).fill(String(n));
    await intent(historic, () => historic.locator('[data-setup-power-apply]').click());
    await historic.locator('[data-lobby-start]').click();
    await historic.waitForFunction(() => EUGame3D.view?.phase === 'play');
    const h = await historic.evaluate(() => ({ scenario: EUGame3D.view.opts.scenario, board: EUGame3D.map.year, missions: EUGame3D.view.missions.hand.length,
        monarch: EUGame3D.view.mats[0].monarch, towns: EUGame3D.map.provinces.map(p => p.name), events: EUGame3D.view.events.cards.length, areasOnly: !EUWorld3D.scene.meshes.some(m => /^province:|provinceEngraving/.test(m.name)) }));
    assert.equal(await historic.locator('[data-turn-age]').textContent(), 'ЭПОХА III');
    assert.equal(h.board, 1618); assert.equal(h.missions, 0); assert.equal(h.events, 4); assert.equal(h.areasOnly, true);
    assert.deepEqual(h.monarch, { adm: 5, dip: 4, mil: 3 }); assert.ok(h.towns.includes('Osterode')); assert.equal(h.towns.includes('Marienburg'), false);
    await historic.screenshot({ path: path.join(output, '1618-map.png'), timeout: 90000 });
    assert.deepEqual(await historic.evaluate(() => rejections), []); note('1618-START', { ...h, towns: h.towns.length }); await pause(historic); await historic.close();

    const handPage = await open(); await load(handPage, dipFixture());
    await handPage.locator('[data-card-open=browser-dip07]').click();
    const form = handPage.locator('[data-content-form=playCard]');
    await form.locator('[data-content-reward]').selectOption('venice:vassalize');
    const pay = form.locator('[data-content-target=pay]');
    assert.equal(await pay.count(), 5);
    for (let i = 0; i < 5; i++) await pay.nth(i).selectOption(i < 4 ? 'VENETIA' : 'LOMBARDY');
    const dependent = form.locator('[data-content-when="vassal:naxos"]');
    assert.equal(await dependent.isVisible(), false);
    await form.locator('[data-content-target="vassal:naxos"]').selectOption('take');
    assert.equal(await dependent.isVisible(), true); assert.equal(await dependent.locator('select').isEnabled(), true);
    await dependent.locator('select').selectOption('AEGEAN ARCHIPELAGO');
    await form.locator('[data-content-target="vassal:naxos"]').selectOption('none');
    assert.equal(await dependent.isVisible(), false); assert.equal(await dependent.locator('select').isEnabled(), false);
    await form.locator('[data-content-target="vassal:naxos"]').selectOption('take');
    await intent(handPage, () => form.locator('button[type=submit]').click());
    await handPage.waitForFunction(() => EUGame3D.view.hand.length === 0);
    assert.ok(await handPage.evaluate(() => EUGame3D.view.mats[0].vassals.some(t => t.name === 'Naxos')));
    assert.equal(await handPage.locator('#eu-card-dialog').isVisible(), false);
    note('PRIVATE-CARD-FORM', { conditionalPayment: true, actualServerCommand: true }); await pause(handPage); await handPage.close();

    // Multi-select Province and optional per-die selectors are actual DOM inputs,
    // not a hand-crafted socket command disguised as a UI test.
    const S = contentTable(['venice', 'france']); S.s.mats[0].monarch.mil = 5;
    S.s.mats[0].armies = [{ where: 'NAPLES', units: [{ type: 'infantry', count: 4 }] }];
    S.s.mats[0].units = [{ where: 'NAPLES', type: 'infantry', count: 4 }];
    S.s.wars = [{ attacker: 'venice', defender: 'naples' }];
    beginEvent(S, '114-1', 'B'); success(answer(S, '0')); success(answer(S, 'yes'));
    const siegePage = await open(); await load(siegePage, S);
    const siegeForm = siegePage.locator('[data-content-form=answerEvent]');
    await siegeForm.locator('[data-content-reward]').selectOption('siege');
    const siege = siegeForm.locator('[data-content-variant=siege]');
    await siege.locator('[data-action-field=where] select').selectOption('NAPLES');
    await siege.locator('[data-action-field=provinces] select').selectOption(['Napoli', 'Bari']);
    assert.equal(await siege.locator('[data-action-field=provinces] option:checked').count(), 2);
    await intent(siegePage, () => siegeForm.locator('button[type=submit]').click());
    await siegePage.waitForFunction(() => !EUGame3D.view.eventResolution);
    assert.deepEqual(await siegePage.evaluate(() => EUGame3D.view.mats[0].occupied.map(t => t.name).sort()), ['Bari', 'Napoli']);
    assert.equal(await siegePage.evaluate(() => EUGame3D.view.mats[0].monarch.mil), 2);
    note('GRANTED-SIEGE', { multiSelect: true, initialMilFree: true, extraMilPaid: 3 }); await pause(siegePage); await siegePage.close();

    const D = contentTable(['sweden', 'france']); D.s.turn.age = 3;
    for (const seat of [0, 1]) {
        const where = seat ? 'GÖTALAND & SKÅNE' : 'SVEALAND';
        D.s.mats[seat].armies = [{ where, units: [{ type: 'infantry', count: 12 }] }];
        D.s.mats[seat].units = [{ where, type: 'infantry', count: 12 }];
    }
    D.s.wars = [{ attacker: 'sweden', defender: 'france' }]; beginEvent(D, '309-2', 'B'); success(answer(D, 'yes'));
    const dicePage = await open(); await load(dicePage, D);
    const diceForm = dicePage.locator('[data-content-form=answerEvent]'), activation = diceForm.locator('[data-content-variant=perform]');
    await activation.locator('[data-action-field=from] select').selectOption('SVEALAND');
    await activation.locator('[data-action-field=to] select').selectOption('GÖTALAND & SKÅNE');
    const extras = activation.locator('[data-action-field=battleDice]');
    assert.equal(await extras.locator('select:disabled').count(), 3);
    await extras.locator('[data-action-enabled]').check();
    for (const [i, kind] of ['infantry', 'cavalry', 'artillery'].entries()) await extras.locator('select').nth(i).selectOption(kind);
    await intent(dicePage, () => diceForm.locator('button[type=submit]').click());
    await dicePage.waitForFunction(() => EUGame3D.view.battles.some(b => b.open));
    assert.deepEqual(await dicePage.evaluate(() => EUGame3D.view.battles.find(b => b.open).eventDiceKinds), ['infantry', 'cavalry', 'artillery']);
    assert.equal(await dicePage.locator('[data-act=fight]').isEnabled(), true);
    await intent(dicePage, () => dicePage.locator('[data-act=fight]').click());
    await dicePage.waitForFunction(() => EUGame3D.view.battles.some(b => b.dice && b.round > 1));
    note('GRANTED-DICE', { optionalObject: true, mixedTypes: true, serverBattle: true, actualFightButton: true }); await pause(dicePage); await dicePage.close();

    const F = contentTable(); F.s.mats[0].display = [{ id: 'DIP-05-1', uses: 4, used: 1 }, { id: 'ADM-01-1', uses: 3 }];
    F.s.hands[0] = [{ id: 'MIL-05-1', instance: 'browser-display', paid: true }];
    const displayPage = await open(); await load(displayPage, F);
    await displayPage.locator('[data-card-open=browser-display]').click();
    const displayForm = displayPage.locator('[data-content-form=playCard]');
    await displayForm.locator('[data-content-target=replaceDisplay]').selectOption('DIP-05-1');
    await intent(displayPage, () => displayForm.locator('button[type=submit]').click());
    await displayPage.waitForFunction(() => EUGame3D.view.hand.length === 0);
    assert.deepEqual(await displayPage.evaluate(() => EUGame3D.view.mats[0].display.map(d => d.id)), ['ADM-01-1', 'MIL-05-1']);
    note('DISPLAY-REPLACEMENT', { explicitChoice: true, noThirdDisplay: true }); await pause(displayPage); await displayPage.close();

    // Pending recipient-owned v2 choice loaded through the actual save endpoint.
    const P = contentTable(['netherlands', 'england']); P.s.turn.age = 2; P.s.mats[1].religion = 'protestant';
    for (const m of Object.values(P.s.mats)) m.alliances = [];
    beginEvent(P, '211-1', 'A'); success(answer(P, 'yes'));
    const host = await open(); await load(host, P); const code = await host.evaluate(() => EUNet.code); await pause(host);
    assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
    const guest = await nextGuest(code);
    await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
    assert.equal(await guest.locator('[data-content-form=answerEvent]').count(), 1);
    const decision = guest.locator('[data-content-form=answerEvent]');
    await decision.locator('[data-content-reward]').selectOption('yes');
    await intent(guest, () => decision.locator('button[type=submit]').click());
    await guest.waitForFunction(() => !EUGame3D.view.eventResolution);
    await host.waitForFunction(() => !EUGame3D.view.eventResolution);
    assert.ok(await host.evaluate(() => EUGame3D.view.mats[0].alliances.includes('england')));
    assert.ok(await guest.evaluate(() => EUGame3D.view.mats[1].alliances.includes('netherlands')));
    const layout = await guest.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth })); assert.equal(layout.overflow, false);
    assert.deepEqual(await guest.evaluate(() => rejections), []); note('RECIPIENT-CONSENT', { private: true, savedDecision: true, reciprocalAlliance: true });
    await pause(guest); await guest.close(); await host.close();
    // A passed opponent's Ruler-death Reaction is private, survives a server
    // save/load, and appoints an actual card through the DOM without a Turn.
    const M = contentTable(['france', 'england', 'castile']), victim = M.s.mats[1];
    victim.ruler = { name: 'Robert', fromCard: 'ADM-08-1', mortality: 'квадрат', illHealth: 1 };
    victim.hasPassed = true; M.s.hands[1] = [{ id: 'ADM-02-3', instance: 'browser-ruler', paid: true }];
    const beforeMil = victim.monarch.mil;
    beginEvent(M, '11A-1', 'B');
    for (let i = 0; i < 40 && !M.s.contentEvent?.question?.task.step.label?.startsWith('Правитель'); i++) {
        const q = M.s.contentEvent.question, variants = M.R.pendingEventView(M.s, q.seat).decision.variants;
        const v = variants.find(v => v.id === 'no') || variants[0];
        const targets = Object.fromEntries(v.choices.map(c => [c.key, c.repeated
            ? c.options.flatMap(id => Array(q.choices.find(r => r.id === id)?.limit ?? c.count).fill(id)).slice(0, c.count)
            : c.options.slice(0, c.count)]));
        success(answer(M, v.id, targets));
    }
    assert.equal(M.s.contentEvent.question.seat, 1);
    const mortalityHost = await open(); await load(mortalityHost, M);
    const mortalityCode = await mortalityHost.evaluate(() => EUNet.code); await pause(mortalityHost);
    assert.equal(await mortalityHost.locator('[data-content-form=answerEvent]').count(), 0);
    const mortalityGuest = await nextGuest(mortalityCode);
    await mortalityGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
    const rulerForm = mortalityGuest.locator('[data-content-form=answerEvent]');
    await rulerForm.locator('[data-content-reward]').selectOption('yes');
    await intent(mortalityGuest, () => rulerForm.locator('button[type=submit]').click());
    await rulerForm.locator('[data-content-reward]').selectOption('h:browser-ruler');
    await intent(mortalityGuest, () => rulerForm.locator('button[type=submit]').click());
    await mortalityGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
    assert.deepEqual(await mortalityGuest.evaluate(() => ({ ruler: EUGame3D.view.mats[1].ruler.fromCard,
        passed: EUGame3D.view.mats[1].hasPassed, mil: EUGame3D.view.mats[1].monarch.mil,
        hand: EUGame3D.view.hand.length })), { ruler: 'ADM-02-3', passed: true, mil: beforeMil, hand: 0 });
    note('RULER-REACTION', { private: true, afterPass: true, freeAppointment: true, actualServerCommand: true });
    await pause(mortalityGuest); await mortalityGuest.close(); await mortalityHost.close();

    // Naval Trade is not an Event card, but its recipient-owned continuation
    // must still render, serialize and complete through the shared decision UI.
    const T = contentTable(['england', 'france']); T.s.mats[0].bot = true; T.s.mats[0].botPower = 5; T.s.mats[0].botSpent = 0;
    T.s.mats[1].hasPassed = true;
    T.s.mats[1].armies = [{ where: 'BAY OF BISCAY', units: [{ type: 'lightShip', count: 2 }] }];
    T.s.mats[1].units = [{ where: 'BAY OF BISCAY', type: 'lightShip', count: 2 }];
    T.s.protection = { 'BAY OF BISCAY': { 1: 2 } }; T.s.trade.merchants[1][0].node = 'Bordeaux';
    T.s.tradeDeck = { draw: ['T13-2'], discard: [], setAside: [] };
    const tradeBefore = { ducats: T.s.mats[1].ducats, prestige: T.s.mats[0].prestige };
    success(T.run({ t: 'botNaval', action: 'trade' })); assert.equal(T.s.contentEvent.question.seat, 1);
    const tradeHost = await open(); await load(tradeHost, T); const tradeCode = await tradeHost.evaluate(() => EUNet.code); await pause(tradeHost);
    assert.equal(await tradeHost.locator('[data-content-form=answerEvent]').count(), 0);
    const tradeGuest = await nextGuest(tradeCode);
    await tradeGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
    const tradeForm = tradeGuest.locator('[data-content-form=answerEvent]');
    await tradeForm.locator('[data-content-reward]').selectOption('bordeaux');
    await intent(tradeGuest, () => tradeForm.locator('button[type=submit]').click());
    await tradeGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
    const tradeAfter = await tradeGuest.evaluate(() => ({ ducats: EUGame3D.view.mats[1].ducats, prestige: EUGame3D.view.mats[0].prestige,
        turn: EUGame3D.view.turn.seat, passed: EUGame3D.view.mats[1].hasPassed, events: EUGame3D.view.mats[0].eventsTaken }));
    assert.ok(tradeAfter.ducats > tradeBefore.ducats); assert.equal(tradeAfter.prestige, tradeBefore.prestige + 2);
    assert.equal(tradeAfter.turn, 0); assert.equal(tradeAfter.passed, true); assert.equal(tradeAfter.events, 0);
    note('BOT-TRADE', { syntheticContinuation: true, private: true, afterPass: true, income: true, sameTurn: true });
    await pause(tradeGuest); await tradeGuest.close(); await tradeHost.close();

    const B = contentTable(['venice', 'france']); B.s.wars = [{ attacker: 'venice', defender: 'france' }];
    for (const [seat, units] of [[0, [{ type: 'heavyShip', count: 2 }]], [1, [{ type: 'lightShip', count: 1 }, { type: 'galley', count: 1 }]]]) {
        B.s.mats[seat].armies = [{ where: 'ADRIATIC SEA', units }]; B.s.mats[seat].units = units.map(u => ({ ...u, where: 'ADRIATIC SEA' }));
    }
    B.get('startBattle')(B.s, 'ADRIATIC SEA', 0, null);
    B.env.get("let browserCaptureRoll = 0; rollDie = () => browserCaptureRoll++ === 0 ? 'infantry-double' : 'blank'");
    success(B.run({ t: 'fight' })); assert.equal(B.s.contentEvent.question.seat, 1);
    const battleHost = await open(); await load(battleHost, B); const battleCode = await battleHost.evaluate(() => EUNet.code); await pause(battleHost);
    assert.equal(await battleHost.locator('[data-content-form=answerEvent]').count(), 0);
    const battleGuest = await nextGuest(battleCode);
    await battleGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
    const battleForm = battleGuest.locator('[data-content-form=answerEvent]');
    await battleForm.locator('[data-content-reward]').selectOption(JSON.stringify(['lightShip', false, false, 'whole']));
    await intent(battleGuest, () => battleForm.locator('button[type=submit]').click());
    await battleForm.locator('[data-content-reward]').selectOption('galley');
    await intent(battleGuest, () => battleForm.locator('button[type=submit]').click());
    await battleGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
    assert.equal(await battleGuest.evaluate(() => EUGame3D.view.battles.at(-1).captured), 1);
    assert.ok(await battleGuest.evaluate(() => EUGame3D.view.mats[0].units.some(u => u.type === 'galley')));
    note('BATTLE-CHOICES', { private: true, savedDice: true, ownerChoosesCasualty: true, loserChoosesCapture: true });
    await pause(battleGuest); await battleGuest.close(); await battleHost.close();

    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'allied') {
        for (const event of [false, true]) {
            const P = contentTable(['france', 'castile', 'austria']), m = P.s.mats[1];
            m.hasPassed = true; m.alliances = ['portugal', 'saxony']; m.activeAllies = ['portugal', 'saxony'];
            m.alliedStrength = { portugal: 5, saxony: 4 }; m.alliedManpower = 2; m.alliedUnits = 7;
            m.manpowerAvailable = 6; m.manpowerExhausted = 3; m.influence = [];
            m.armies = [{ where: 'CASTILE', units: [{ type: 'infantry', count: 3, allied: true },
                { type: 'infantry', count: 2 }, { type: 'infantry', count: 1, mercenary: true }] },
                { where: 'ANDALUCIA', units: [{ type: 'cavalry', count: 2, allied: true }] }];
            m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
            P.s.wars = [{ id: 'main', attacker: 'castile', defender: 'england' },
                { id: 'portugal-war', attacker: 'portugal', defender: 'england', allyOf: 'castile', npr: true },
                { id: 'saxony-war', attacker: 'saxony', defender: 'england', allyOf: 'castile', npr: true }];
            P.s.turn.age = 3;
            const dip = P.s.mats[0].monarch.dip;
            if (event) beginEvent(P, '310-1', 'A'); else success(P.run({ t: 'cutTies', alliances: ['portugal'] }, 1));
            assert.equal(P.s.contentEvent.question.task.step.op, 'returnAlliedUnits');
            const host = await open(); await load(host, P); const code = await host.evaluate(() => EUNet.code); await pause(host);
            assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
            assert.equal(await host.evaluate(() => JSON.stringify(EUGame3D.view).includes('returnAlliedUnits')), false);
            const guest = await nextGuest(code);
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
            const form = guest.locator('[data-content-form=answerEvent]'), picks = form.locator('[data-content-target=pick]');
            assert.match(await form.locator('.content-instruction').textContent(), /союзные отряды/);
            assert.equal(await picks.count(), 3);
            const cavalry = JSON.stringify(['ANDALUCIA', 'cavalry', false, true]);
            await picks.nth(0).selectOption('reserve'); await picks.nth(1).selectOption(cavalry); await picks.nth(2).selectOption(cavalry);
            await guest.screenshot({ path: path.join(output, event ? 'event-allied-choice.png' : 'cut-ties-allied-choice.png'), timeout: 90000 });
            await intent(guest, () => form.locator('button[type=submit]').click());
            await guest.waitForFunction(() => EUGame3D.view.mats[1].alliedUnits === 4);
            if (event) {
                await host.waitForFunction(() => EUGame3D.view?.eventResolution?.decision);
                assert.equal(await guest.locator('[data-content-form=answerEvent]').count(), 0);
                assert.equal(await host.evaluate(() => EUGame3D.view.mats[0].monarch.dip), dip);
                const parent = host.locator('[data-content-form=answerEvent]');
                await parent.locator('[data-content-reward]').selectOption('0');
                await intent(host, () => parent.locator('button[type=submit]').click());
            }
            await guest.waitForFunction(() => !EUGame3D.view.eventResolution);
            const result = await guest.evaluate(() => {
                const m = EUGame3D.view.mats[1];
                return { available: m.manpowerAvailable, allied: m.alliedManpower, exhausted: m.manpowerExhausted,
                    black: m.alliedUnits, active: m.activeAllies, cavalry: m.units.filter(u => u.allied && u.type === 'cavalry').length,
                    regulars: m.units.filter(u => !u.allied).reduce((n, u) => n + u.count, 0), passed: m.hasPassed,
                    turn: EUGame3D.view.turn.seat, dip: EUGame3D.view.mats[0].monarch.dip };
            });
            assert.deepEqual(result, { available: 5, allied: 1, exhausted: 3, black: 4, active: ['saxony'], cavalry: 0,
                regulars: 3, passed: true, turn: event ? 2 : 0, dip: dip + (event ? 1 : 0) });
            note(event ? 'EVENT-ALLIED-RETURN' : 'CUT-TIES-ALLIED-RETURN', { private: true, savedDecision: true, afterPass: true,
                reserveAndArmyChoice: true, noRegularLoss: true, parentContinuesOnce: true, actualServerCommand: true });
            await pause(guest); await guest.close(); await host.close();
        }
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'election') {
    // A non-card continuation uses the exact same recipient-owned form. The
    // host cannot answer for the outgoing Emperor, even after that player Passes.
    const E = contentTable(['france', 'austria', 'castile']);
    for (const m of Object.values(E.s.mats)) { m.influence = []; m.marriages = []; m.emperor = false; }
    E.s.mats[1].emperor = true; E.s.mats[1].imperialAuthority = 4; E.s.mats[1].hasPassed = true;
    const electorAreas = E.get('EURulesData').HRE.ELECTOR_AREAS;
    for (const [i, seat] of [0, 1, 0, 2, 2].entries()) E.s.mats[seat].influence.push({ area: electorAreas[i], value: 1 });
    E.s.mats[1].influence.push({ area: 'WESTPHALIA', value: 1 });
    success(E.run({ t: 'electEmperor' })); assert.equal(E.s.contentEvent.question.seat, 1);
    const electionHost = await open(); await load(electionHost, E);
    const electionCode = await electionHost.evaluate(() => EUNet.code); await pause(electionHost);
    assert.equal(await electionHost.locator('[data-content-form=answerEvent]').count(), 0);
    const electionGuest = await nextGuest(electionCode);
    await electionGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision);
    const electionForm = electionGuest.locator('[data-content-form=answerEvent]');
    assert.match(await electionForm.locator('.content-instruction').textContent(), /WESTPHALIA/);
    await electionForm.locator('[data-content-reward]').selectOption('austria');
    await intent(electionGuest, () => electionForm.locator('button[type=submit]').click());
    await electionGuest.waitForFunction(() => EUGame3D.view?.eventResolution?.decision?.text.includes('голосам выборщиков'));
    await electionForm.locator('[data-content-reward]').selectOption('castile');
    await intent(electionGuest, () => electionForm.locator('button[type=submit]').click());
    await electionGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
    const elected = await electionGuest.evaluate(() => ({ emperor: EUGame3D.view.empire.emperor.realm,
        authority: EUGame3D.view.empire.emperor.authority, passed: EUGame3D.view.mats[1].hasPassed, turn: EUGame3D.view.turn.seat }));
    assert.deepEqual(elected, { emperor: 'castile', authority: 4, passed: true, turn: 0 });
    note('IMPERIAL-ELECTION', { private: true, savedDecision: true, afterPass: true, areaTie: true, totalTie: true, actualServerCommand: true });
    await pause(electionGuest); await electionGuest.close(); await electionHost.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'gold') {
        const goldFixture = (bot = false) => {
            const P = contentTable(['austria', 'france', 'castile']);
            for (const m of Object.values(P.s.mats)) { m.emperor = false; m.monarch.adm = 3; }
            const human = P.s.mats[1]; human.hasPassed = true;
            human.towns.push({ name: 'Pest', area: 'HUNGARY', size: 'small' });
            human.influence = P.get('EUGeography').snapshot(P.s).areas.filter(a => !a.distant).map(a => ({ area: a.name, value: 1 }));
            P.s.trade.merchants[1][0].node = 'Wien';
            P.s.tradeDeck = { draw: ['T11-1'], discard: [], setAside: [] };
            if (bot) {
                P.s.mats[0].bot = true; P.s.mats[0].botPower = 5; P.s.mats[0].botSpent = 1;
                P.s.bots[0] = { realm: 'austria', level: 'normal' };
                success(P.run({ t: 'botNaval', action: 'trade' })); success(answer(P, 'wien'));
            } else {
                success(P.run({ t: 'trade' })); success(P.run({ t: 'tradePay', card: 'T11-1', node: 'wien' }));
            }
            return P;
        };
        for (const bot of [false, true]) {
            const G = goldFixture(bot), before = { coins: Object.values(G.s.mats).map(m => m.ducats), prestige: G.s.mats[0].prestige };
            assert.equal(G.s.contentEvent.question.task.step.op, 'tradeGold');
            const host = await open(); await load(host, G); const code = await host.evaluate(() => EUNet.code); await pause(host);
            const guest = await nextGuest(code);
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.mats?.[1]?.hasPassed);
            const hostForm = host.locator('[data-content-form=answerEvent]'), guestForm = guest.locator('[data-content-form=answerEvent]');
            if (!bot) {
                assert.equal(await guestForm.count(), 0, 'only the first recipient sees the first decision');
                assert.match(await hostForm.locator('.content-instruction').textContent(), /Золото/);
                await hostForm.locator('[data-content-reward]').selectOption('adm');
                await intent(host, () => hostForm.locator('button[type=submit]').click());
                await guest.waitForFunction(() => EUGame3D.view?.eventResolution?.decision);
                assert.equal(await guest.evaluate(() => EUGame3D.view.turn.seat), 0);
                assert.equal(await guest.evaluate(() => EUGame3D.view.trade.deck.discard), 0);
            }
            assert.equal(await hostForm.count(), 0, 'the host cannot answer for a passed recipient');
            await guest.waitForFunction(() => EUGame3D.view?.eventResolution?.decision);
            assert.deepEqual(await guestForm.locator('[data-content-reward] option').evaluateAll(options => options.map(o => o.value)), ['adm', 'interest']);
            await guestForm.locator('[data-content-reward]').selectOption('interest');
            await intent(guest, () => guestForm.locator('button[type=submit]').click());
            await guest.waitForFunction(() => !EUGame3D.view.eventResolution);
            const result = await guest.evaluate(() => ({ coins: Object.values(EUGame3D.view.mats).map(m => m.ducats),
                adm: EUGame3D.view.mats[1].monarch.adm, interest: EUGame3D.view.mats[1].interest.length,
                passed: EUGame3D.view.mats[1].hasPassed, activeAdm: EUGame3D.view.mats[0].monarch.adm,
                power: EUGame3D.view.mats[0].botPower, prestige: EUGame3D.view.mats[0].prestige,
                turn: EUGame3D.view.turn.seat, discarded: EUGame3D.view.trade.deck.discard }));
            assert.deepEqual(result.coins, before.coins, 'loading/resuming cannot pay the Trade again');
            assert.equal(result.adm, 3); assert.equal(result.interest, 1); assert.equal(result.passed, true);
            assert.equal(result.turn, bot ? 0 : 2); assert.equal(result.discarded, 1);
            if (bot) { assert.equal(result.power, 7); assert.equal(result.prestige, before.prestige + 2); }
            else assert.equal(result.activeAdm, 2);
            note(bot ? 'BOT-GOLD' : 'TRADE-GOLD', { private: true, afterPass: true, savedDecision: true, bothAlternatives: true, noDuplicateIncome: true, actualServerCommand: true });
            await pause(guest); await guest.close(); await host.close();
        }
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'trade') {
        const fixture = (realms = ['austria', 'france', 'castile']) => {
            const P = contentTable(realms), G = P.get('EUGeography');
            for (const [seat, m] of Object.entries(P.s.mats)) {
                m.emperor = false; m.monarch = { adm: 3, dip: 3, mil: 3 };
                m.influence = G.snapshot(P.s).areas.filter(a => !a.distant).map(a => ({ area: a.name, value: 1 }));
                P.s.trade.merchants[seat] = [{ id: 'browser-m' + seat, node: 'Maghreb' }];
            }
            for (const [seat, name] of [[0, 'Tlemcen'], [0, 'Timbuktu'], [1, 'Tunis'], [2, 'Gharb']]) {
                const province = G.province(name, P.s);
                for (const m of Object.values(P.s.mats)) for (const key of ['towns', 'vassals']) m[key] = m[key].filter(t => t.name !== province.name);
                P.s.mats[seat].towns.push({ name: province.name, area: province.area, size: 'small' });
            }
            P.s.trade.merchants[0].push({ id: 'browser-secondary', node: 'Genoa' });
            P.s.mats[1].hasPassed = true;
            return P;
        };
        const T = fixture(), coins = Object.values(T.s.mats).map(m => m.ducats);
        T.s.tradeDeck = { draw: ['T05-1', 'T02-3', 'T13-2'], discard: [], setAside: [] };
        const host = await open(); await load(host, T); const code = await host.evaluate(() => EUNet.code); await pause(host);
        const guest = await nextGuest(code);
        await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(guest);
        await host.locator('[data-tab=events]').click();
        assert.equal(await host.locator('#eu-events .content-trade').count(), 0);
        await intent(host, () => host.locator('[data-act=trade]:visible').first().click());
        assert.equal(await host.locator('[data-trade-card]').count(), 3);
        assert.equal(await guest.locator('[data-trade-card]').count(), 0);
        assert.equal(await guest.evaluate(() => JSON.stringify(EUGame3D.view).includes('T05-1')), false, 'no hidden reveal leaked through the journal');
        const cloth = host.locator('[data-trade-card="T02-3"]');
        await cloth.locator(':scope > summary').click();
        assert.match(await cloth.locator('[data-trade-node=maghreb] h4').textContent(), /основной/);
        assert.match(await cloth.locator('[data-trade-node=genoa] h4').textContent(), /вторичный/);
        assert.equal(await cloth.locator('[data-trade-pay=genoa]').isEnabled(), true);
        await intent(host, () => cloth.locator('[data-trade-pay=genoa]').click());
        const form = host.locator('[data-content-form=answerEvent]');
        assert.match(await form.locator('.content-instruction').textContent(), /Maghreb/);
        assert.equal(await guest.locator('[data-content-form=answerEvent]').count(), 0);
        assert.deepEqual(await host.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.ducats)), coins);
        assert.equal(await host.locator('[data-trade-decline]').isEnabled(), false);
        await form.locator('[data-content-reward]').selectOption('2');
        await intent(host, () => form.locator('button[type=submit]').click());
        await host.waitForFunction(() => !EUGame3D.view.eventResolution && EUGame3D.view.trade.deck.discard === 3);
        assert.deepEqual(await host.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.ducats)), coins.map((n, i) => n + [5, 5, 8][i]));
        assert.equal(await host.evaluate(() => EUGame3D.view.turn.seat), 2);
        assert.equal(await host.locator('[data-trade-card]').count(), 0);
        note('TRADE-SECONDARY', { allThreeCards: true, secondCardSelectable: true, primaryNotSecondary: true,
            linkedPrimary: true, actorBreaksTie: true, noEarlyPayout: true, actualServerCommand: true });
        await guest.close(); await host.close();

        const E = fixture(['austria', 'papal-states', 'france']);
        E.s.trade.merchants[1][0].node = 'Genoa';
        // Two equal primary Powers, with the passed Pope choosing for them.
        E.s.mats[0].towns = E.s.mats[0].towns.filter(t => t.name !== 'Timbuktu');
        E.s.mats[1].monarch.dip = 0;
        E.s.tradeDeck = { draw: ['T02-3'], discard: [], setAside: [] };
        beginEvent(E, '112-1', 'B'); success(answer(E, 'yes')); success(answer(E, 'T02-3:genoa'));
        assert.equal(E.s.contentEvent.question.seat, 1);
        const before = Object.values(E.s.mats).map(m => m.ducats);
        const eventHost = await open(); await load(eventHost, E); const eventCode = await eventHost.evaluate(() => EUNet.code); await pause(eventHost);
        assert.equal(await eventHost.locator('[data-content-form=answerEvent]').count(), 0);
        const eventGuest = await nextGuest(eventCode);
        await eventGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(eventGuest);
        const eventForm = eventGuest.locator('[data-content-form=answerEvent]');
        assert.match(await eventForm.locator('.content-instruction').textContent(), /Maghreb/);
        await eventForm.locator('[data-content-reward]').selectOption('2');
        await intent(eventGuest, () => eventForm.locator('button[type=submit]').click());
        // The printed historical-Ruler offer is the Event tail, not another
        // Trade. Finish it through its real private form as well.
        await eventGuest.waitForFunction(() => EUGame3D.view.eventResolution?.decision?.variants.some(v => v.id === 'no'));
        await eventForm.locator('[data-content-reward]').selectOption('no');
        await intent(eventGuest, () => eventForm.locator('button[type=submit]').click());
        await eventGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await eventGuest.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.ducats)), before.map((n, i) => n + [5, 5, 8][i]));
        assert.deepEqual(await eventGuest.evaluate(() => ({ turn: EUGame3D.view.turn.seat, actorDip: EUGame3D.view.mats[0].monarch.dip,
            passed: EUGame3D.view.mats[1].hasPassed, dip: EUGame3D.view.mats[1].monarch.dip, discard: EUGame3D.view.trade.deck.discard })),
            { turn: 2, actorDip: 4, passed: true, dip: 0, discard: 1 });
        note('GRANTED-TRADE-TIE', { savedDecision: true, private: true, afterPass: true, recipientNotParentActor: true, noDuplicateIncome: true });
        await eventGuest.close(); await eventHost.close();

        const B = fixture(); B.s.mats[0].bot = true; B.s.mats[0].botPower = 5; B.s.mats[0].botSpent = 1;
        B.s.trade.merchants[1][0].node = 'Wien'; B.s.trade.merchants[2][0].node = null;
        B.s.tradeDeck = { draw: ['T05-1'], discard: [], setAside: [] };
        const botBefore = { coins: B.s.mats[1].ducats, prestige: B.s.mats[0].prestige };
        success(B.run({ t: 'botNaval', action: 'trade' }));
        const botHost = await open(); await load(botHost, B); const botCode = await botHost.evaluate(() => EUNet.code); await pause(botHost);
        const botGuest = await nextGuest(botCode);
        await botGuest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(botGuest);
        assert.equal(await botHost.locator('[data-content-form=answerEvent]').count(), 0);
        const botForm = botGuest.locator('[data-content-form=answerEvent]');
        await botForm.locator('[data-content-reward]').selectOption('wien');
        await intent(botGuest, () => botForm.locator('button[type=submit]').click());
        await botGuest.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await botGuest.evaluate(() => ({ coins: EUGame3D.view.mats[1].ducats, prestige: EUGame3D.view.mats[0].prestige,
            power: EUGame3D.view.mats[0].botPower, turn: EUGame3D.view.turn.seat, discard: EUGame3D.view.trade.deck.discard })),
            { coins: botBefore.coins + 6, prestige: botBefore.prestige + 2, power: 7, turn: 0, discard: 1 });
        note('BOT-SECONDARY', { savedDecision: true, private: true, humanCollector: true, oncePerHuman: true, sameBotTurn: true });
        await botGuest.close(); await botHost.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace') {
        function peaceFixture(enemy = 'denmark') {
            const P = contentTable(['england', 'france', 'castile']); P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
            P.s.wars = [{ id: 'npr-war', attacker: 'england', defender: enemy, npr: true }];
            for (const m of Object.values(P.s.mats)) { m.alliances = []; m.marriages = []; m.occupied = []; m.influence = []; m.prestige = 0; }
            return P;
        }
        function occupy(P, names, seat = 0) {
            for (const name of names) { const row = P.get('EUSiege').province(P.s, name);
                P.s.mats[seat].occupied.push({ name, owner: row.owner, npr: row.npr, size: row.size }); }
        }
        const A = peaceFixture('portugal'), owner = A.s.mats[1];
        const provinces = A.get('EUSiege').realmProvinces(A.s, 'portugal'); occupy(A, provinces.map(p => p.name));
        owner.alliances = ['portugal', 'saxony']; owner.activeAllies = ['portugal', 'saxony']; owner.alliedStrength = { portugal: 5, saxony: 4 }; owner.hasPassed = true;
        owner.alliedManpower = 2; owner.manpowerAvailable = 6; owner.manpowerExhausted = 3; owner.alliedUnits = 7;
        owner.armies = [{ where: 'SEINE', units: [{ type: 'infantry', count: 3, mercenary: false, allied: true }, { type: 'infantry', count: 2, mercenary: false }] },
            { where: 'LOIRE', units: [{ type: 'cavalry', count: 2, mercenary: false, allied: true }] }];
        owner.units = owner.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
        A.s.wars[0].allyOf = owner.id; A.s.wars.push({ id: 'pr-war', attacker: 'england', defender: 'france' }, { id: 'saxony-war', attacker: 'england', defender: 'saxony', npr: true, allyOf: owner.id });
        const host = await open(); await load(host, A); await pause(host); await host.locator('[data-tab=events]').click();
        assert.equal(await host.locator('[data-peace-realm=france] [data-peace-term=white]').isEnabled(), false);
        const annex = host.locator('[data-peace-realm=portugal] [data-peace-term=annexation]'); assert.equal(await annex.isEnabled(), true);
        await host.screenshot({ path: path.join(output, 'npr-peace-terms.png'), timeout: 90000 });
        await intent(host, () => annex.click()); await host.waitForFunction(() => EUGame3D.view.eventResolution?.seat === 1);
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
        const guest = await nextGuest(await host.evaluate(() => EUNet.code));
        await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(guest);
        const form = guest.locator('[data-content-form=answerEvent]'); const picks = form.locator('[data-content-target=pick]'); assert.equal(await picks.count(), 3);
        for (let i = 0; i < 3; i++) await picks.nth(i).selectOption(i ? JSON.stringify(['LOIRE', 'cavalry', false, true]) : 'reserve');
        await guest.screenshot({ path: path.join(output, 'npr-annex-allied-owner.png'), timeout: 90000 });
        await intent(guest, () => form.locator('button[type=submit]').click()); await guest.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await guest.evaluate(() => ({ prestige: EUGame3D.view.mats[1].prestige, units: EUGame3D.view.mats[1].alliedUnits,
            reserve: EUGame3D.view.mats[1].manpowerAvailable, exhausted: EUGame3D.view.mats[1].manpowerExhausted, passed: EUGame3D.view.mats[1].hasPassed,
            wars: EUGame3D.view.wars.map(w => w.id).sort(), annexed: EUGame3D.view.mats[0].annexed })),
            { prestige: -2, units: 4, reserve: 5, exhausted: 3, passed: true, wars: ['pr-war', 'saxony-war'], annexed: ['portugal'] });
        note('NPR-ANNEXATION', { realTermButton: true, noNprMat: true, fullVictoryBeforePrPeace: true, privateAlliedOwner: true, afterPass: true });
        await guest.close(); await host.close();

        const V = peaceFixture(); occupy(V, ['København', 'Lund']); occupy(V, ['Gotland'], 2);
        success(V.run({ t: 'peace', realm: 'denmark', term: 'vassalization' }));
        const saved = await open(); await load(saved, V); await pause(saved);
        const vf = saved.locator('[data-content-form=answerEvent]'); await vf.locator('[data-content-reward]').selectOption('yes');
        await intent(saved, () => vf.locator('button[type=submit]').click());
        await saved.waitForFunction(() => EUGame3D.view.eventResolution?.decision?.variants[0]?.choices[0]?.count === 2);
        for (const [i, area] of ['JUTLAND', 'SJÆLLAND & FYN'].entries()) await vf.locator('[data-content-target=pick]').nth(i).selectOption(area);
        await intent(saved, () => vf.locator('button[type=submit]').click()); await saved.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.equal(await saved.evaluate(() => EUGame3D.view.mats[0].vassals.filter(v => v.name === 'København').length), 2);
        assert.equal(await saved.evaluate(() => EUGame3D.view.mats[0].vassals.some(v => v.name === 'Gotland')), false);
        assert.equal(await saved.evaluate(() => EUGame3D.view.mats[2].occupied[0].name), 'Gotland');
        assert.equal(await saved.evaluate(() => EUGame3D.view.mats[0].influence.reduce((n, i) => n + i.value, 0)), 2);
        note('NPR-VASSALIZATION-SAVE', { savedOptionalDecision: true, selectedInfluence: true, largeVassalPair: true, foreignOccupationPreserved: true }); await saved.close();

        const S = peaceFixture(); occupy(S, ['København']); occupy(S, ['Lund'], 1);
        S.s.mats[0].marriages = [{ realm: 'denmark', disputed: true }]; S.s.mats[1].marriages = ['denmark'];
        S.s.wars.push({ id: 'other-npr-war', attacker: 'france', defender: 'denmark', npr: true });
        const succession = await open(); await load(succession, S); await pause(succession); await succession.locator('[data-tab=events]').click();
        await intent(succession, () => succession.locator('[data-peace-realm=denmark] [data-peace-term=succession]').click());
        await succession.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        const sf = succession.locator('[data-content-form=answerEvent]'); await sf.locator('[data-content-reward]').selectOption('yes');
        await intent(succession, () => sf.locator('button[type=submit]').click());
        await succession.waitForFunction(() => /союз/.test(EUGame3D.view.eventResolution?.decision?.text));
        await sf.locator('[data-content-reward]').selectOption('yes'); await intent(succession, () => sf.locator('button[type=submit]').click());
        await succession.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await succession.evaluate(() => ({ wars: EUGame3D.view.wars.length, prestige: EUGame3D.view.mats[0].prestige,
            rival: EUGame3D.view.mats[1].prestige, ally: EUGame3D.view.mats[0].alliances.includes('denmark'),
            influence: EUGame3D.view.mats[0].influence.reduce((n, i) => n + i.value, 0), occupied: EUGame3D.view.mats[0].occupied.length + EUGame3D.view.mats[1].occupied.length })),
            { wars: 0, prestige: 8, rival: -4, ally: true, influence: 4, occupied: 0 });
        note('NPR-SUCCESSION', { realTermButton: true, allNprWarsEnd: true, tokenOwnerPrestige: true, ownTokenFlipped: true, optionalInfluenceAndAlliance: true }); await succession.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-sequence') {
        function table() {
            const P = contentTable(['england', 'france', 'castile']); P.s.turn.phase = 'peace'; P.s.turn.step = 'D';
            for (const m of Object.values(P.s.mats)) {
                m.prestige = 0; m.claims = []; m.marriages = []; m.alliances = []; m.activeAllies = []; m.occupied = []; m.hasPassed = true;
                m.armies = [{ where: m.id === 'england' ? 'EAST ANGLIA' : m.id === 'castile' ? 'CASTILE' : 'SEINE', units: [{ type: 'infantry', count: 2 }] }];
                m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
            }
            return P;
        }
        function occupation(P, names, seat = 0) {
            for (const name of names) {
                const r = P.get('EUSiege').province(P.s, name), mat = P.s.mats[seat];
                if (r.owner !== 'npr') P.s.mats[r.seat].towns.find(t => t.name === name).occupiedBy = { seat, realm: mat.id, size: r.size };
                mat.occupied.push({ name, owner: r.owner, npr: r.npr, size: r.size });
            }
        }
        async function refuse(p, command) {
            const n = await p.evaluate(() => rejections.length);
            await p.evaluate(cmd => EUNet.send(cmd), command); await p.waitForFunction(n => rejections.length > n, n);
        }
        async function join(p) {
            const guest = await nextGuest(await p.evaluate(() => EUNet.code));
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(guest); return guest;
        }
        const Q = table(); Q.s.wars = [
            { id: 'total', attacker: 'england', defender: 'portugal', npr: true },
            { id: 'human', attacker: 'england', defender: 'france' },
            { id: 'remaining', attacker: 'france', defender: 'denmark', npr: true },
            { id: 'automatic', attacker: 'england', defender: 'milan', npr: true },
        ];
        occupation(Q, Q.get('EUSiege').realmProvinces(Q.s, 'portugal').map(p => p.name));
        occupation(Q, [Q.s.mats[1].towns.find(t => !t.capital).name]); occupation(Q, ['København'], 1);
        const host = await open(); await load(host, Q); await pause(host); await host.locator('[data-tab=events]').click();
        assert.match(await host.locator('[data-act=phase]').innerText(), /Автоматический/);
        await intent(host, () => host.locator('[data-act=phase]').click());
        await host.waitForFunction(() => EUGame3D.view.peace.resolution.stage === 'total');
        assert.equal(await host.evaluate(() => EUGame3D.view.wars.length), 3);
        assert.equal(await host.locator('[data-act=phase]').isEnabled(), false);
        await refuse(host, { t: 'nextPhase' }); assert.equal(await host.evaluate(() => EUGame3D.view.turn.phase), 'peace');
        await intent(host, () => host.locator('[data-peace-realm=portugal] [data-peace-term=white]').click());
        await intent(host, () => host.locator('[data-peace-pass]').click());
        await host.waitForFunction(() => EUGame3D.view.peace.resolution.seat === 1);
        assert.equal(await host.locator('[data-act=phase]').isEnabled(), false); assert.equal(await host.locator('[data-peace-pass]').count(), 0);
        const guest = await join(host); await guest.locator('[data-tab=events]').click();
        await host.screenshot({ path: path.join(output, 'peace-waits-for-next-player.png'), timeout: 90000 });
        await intent(guest, () => guest.locator('[data-peace-realm=denmark] [data-peace-term=white]').click());
        await intent(guest, () => guest.locator('[data-peace-pass]').click());
        await host.waitForFunction(() => EUGame3D.view.peace.resolution.complete);
        for (let i = 0; i < 5; i++) await intent(host, () => host.locator('[data-act=phase]').click());
        assert.equal(await host.evaluate(() => EUGame3D.view.turn.phase), 'income');
        assert.equal(await host.evaluate(() => EUGame3D.view.wars.length), 1, 'the explicitly continued human War survives');
        note('PEACE-SEQUENCE', { automaticFirst: true, mandatoryTotal: true, incomeBypassRejected: true, nextPlayerControlsOwnWindow: true, continuedWar: true, hudWalksSteps: true });
        await guest.close(); await host.close();

        const C = table(); C.s.wars = [{ id: 'consent', attacker: 'england', defender: 'france' }];
        occupation(C, [C.s.mats[1].towns.find(t => !t.capital).name]); success(C.run({ t: 'peace', realm: 'france', term: 'white' }));
        const offer = { t: 'answerEvent', event: C.s.contentEvent.id, decision: C.s.contentEvent.question.token, reward: 'yes' };
        const proposer = await open(); await load(proposer, C); await pause(proposer);
        assert.equal(await proposer.locator('[data-content-form=answerEvent]').count(), 0);
        assert.equal(await proposer.locator('[data-act=phase]').isEnabled(), false); await refuse(proposer, offer);
        const recipient = await join(proposer); await recipient.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        const form = recipient.locator('[data-content-form=answerEvent]');
        await recipient.screenshot({ path: path.join(output, 'peace-saved-private-consent.png'), timeout: 90000 });
        await form.locator('[data-content-reward]').selectOption('no'); await intent(recipient, () => form.locator('button[type=submit]').click());
        await proposer.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.equal(await proposer.evaluate(() => EUGame3D.view.wars.length), 1);
        assert.equal(await proposer.evaluate(() => EUGame3D.view.mats[0].prestige), 0);
        await proposer.locator('[data-tab=events]').click();
        await intent(proposer, () => proposer.locator('[data-peace-realm=france] [data-peace-term=white]').click());
        await recipient.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        await form.locator('[data-content-reward]').selectOption('yes'); await intent(recipient, () => form.locator('button[type=submit]').click());
        await proposer.waitForFunction(() => !EUGame3D.view.eventResolution && !EUGame3D.view.wars.length);
        assert.deepEqual(await proposer.evaluate(() => [EUGame3D.view.mats[0].prestige, EUGame3D.view.mats[1].prestige]), [-1, -1]);
        note('PEACE-CONSENT-SAVE', { loadedPending: true, recipientOnly: true, forgedHostRejected: true, refusalPreservesWar: true, acceptanceEndsWar: true });
        await recipient.close(); await proposer.close();

        const B = table(); B.s.turn.first = 1; B.s.wars = [{ id: 'surrender', attacker: 'france', defender: 'england' }];
        B.s.mats[1].bot = true; B.s.mats[1].botPower = 6; B.s.bots[1] = { realm: 'france', level: 'Hard' };
        const province = B.s.mats[0].towns.find(t => !t.capital); occupation(B, [province.name], 1);
        success(B.run({ t: 'surrender', realm: 'france' }));
        const expected = 2 + B.get('EUSiege').taxValue(province) * 2;
        const botHost = await open(); await load(botHost, B); await pause(botHost);
        assert.match(await botHost.locator('[data-act=phase]').innerText(), /бота/);
        await intent(botHost, () => botHost.locator('[data-act=phase]').click());
        await botHost.waitForFunction(() => EUGame3D.view.peace.resolution.complete);
        assert.deepEqual(await botHost.evaluate(() => [EUGame3D.view.mats[0].prestige, EUGame3D.view.mats[1].prestige]), [-expected, expected]);
        assert.equal(await botHost.evaluate(() => EUGame3D.view.wars.length), 0);
        note('PEACE-BOT-SURRENDER', { realHudButton: true, mandatorySettlement: true, noDoubleSurrenderReward: true, noStall: true }); await botHost.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-aftermath') {
        function table() {
            const P = contentTable(['austria', 'france', 'castile']);
            P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
            for (const m of Object.values(P.s.mats)) {
                m.armies = []; m.units = []; m.occupied = []; m.alliances = []; m.activeAllies = []; m.hasPassed = true;
                m.emperor = false; m.manpowerAvailable = 2; m.manpowerExhausted = 0; m.alliedManpower = 0; m.alliedUnits = 0;
                for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.rebel; delete t.occupiedBy; }
                m.rebels = []; m.rebelUnits = []; m.rebelTowns = [];
            }
            return P;
        }
        function units(P, seat, where, count) {
            const m = P.s.mats[seat];
            m.armies = [{ id: 'army-1', where, onMap: true, units: [{ type: 'infantry', count, mercenary: false }] }];
            m.units = [{ where, type: 'infantry', count, mercenary: false }];
        }
        // The server receives an actual save with the recipient's D4 decision
        // pending, not a client-created picker or a handcrafted relocation.
        const P = table();
        for (const m of Object.values(P.s.mats)) m.towns = m.towns.filter(t => !['Wien', 'Dresden'].includes(t.name));
        for (const name of ['Wien', 'Dresden']) {
            const p = P.get('EUGeography').province(name, P.s); P.s.mats[1].towns.push({ name, area: p.area, size: p.size });
        }
        units(P, 1, 'BOHEMIA', 3);
        success(P.run({ t: 'peaceStep' })); assert.equal(P.s.contentEvent.source, 'peaceAftermath');
        const answerCmd = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'SAXONY' };
        const host = await open(); await load(host, P); await pause(host); await host.locator('[data-tab=events]').click();
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
        assert.equal(await host.locator('[data-act=phase]').isEnabled(), false);
        assert.match(await host.locator('[data-peace-order]').innerText(), /Возврат войск/);
        const n = await host.evaluate(() => rejections.length);
        await host.evaluate(cmd => EUNet.send(cmd), answerCmd); await host.waitForFunction(n => rejections.length > n, n);
        const owner = await nextGuest(await host.evaluate(() => EUNet.code));
        await owner.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(owner);
        const form = owner.locator('[data-content-form=answerEvent]');
        assert.deepEqual(await form.locator('[data-content-reward] option').evaluateAll(options => options.map(o => o.value)), ['AUSTRIA', 'SAXONY']);
        await owner.screenshot({ path: path.join(output, 'peace-aftermath-saved-owner.png'), timeout: 90000 });
        const mil = await owner.evaluate(() => EUGame3D.view.mats[1].monarch.mil);
        await form.locator('[data-content-reward]').selectOption('SAXONY');
        await intent(owner, () => form.locator('button[type=submit]').click());
        await host.waitForFunction(() => !EUGame3D.view.eventResolution && EUGame3D.view.peace.resolution.complete);
        assert.deepEqual(await host.evaluate(() => ({ where: EUGame3D.view.mats[1].armies[0].where,
            count: EUGame3D.view.mats[1].armies[0].units[0].count, flat: EUGame3D.view.mats[1].units[0].where,
            mil: EUGame3D.view.mats[1].monarch.mil })), { where: 'SAXONY', count: 3, flat: 'SAXONY', mil });
        await intent(host, () => host.locator('[data-act=phase]').click());
        assert.equal(await host.evaluate(() => EUGame3D.view.turn.step), 'G');
        assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        note('PEACE-AFTERMATH-OWNER', { loadedDecision: true, ownerOnly: true, hostForgeryRejected: true, nearestTieOptions: true, actualForm: true, freeRelocation: true, phaseBarrier: true });
        await owner.close(); await host.close();

        const B = table(), bot = B.s.mats[1]; bot.bot = true; bot.botPower = 6; bot.botSpent = 0;
        B.s.bots[1] = { realm: bot.id, level: 'Hard' }; units(B, 1, 'SEINE', 3);
        const page = await open(); await load(page, B); await pause(page); await page.locator('[data-tab=events]').click();
        assert.match(await page.locator('[data-act=phase]').innerText(), /Возврат войск/);
        assert.ok(await page.evaluate(() => EUGame3D.view.sieges.armies.some(a => a.realm === 'france')));
        await intent(page, () => page.locator('[data-act=phase]').click());
        await page.waitForFunction(() => EUGame3D.view.peace.resolution.complete);
        assert.deepEqual(await page.evaluate(() => ({ where: EUGame3D.view.mats[1].armies[0].where,
            count: EUGame3D.view.mats[1].armies[0].units[0].count, onMap: EUGame3D.view.mats[1].armies[0].onMap,
            available: EUGame3D.view.mats[1].manpowerAvailable, boardArmy: EUGame3D.view.sieges.armies.some(a => a.realm === 'france') })),
            { where: 'NOT ON MAP', count: 3, onMap: false, available: 2, boardArmy: false });
        assert.equal(await page.locator('[data-content-form=answerEvent]').count(), 0);
        assert.equal(await page.evaluate(() => EUWorld3D._tokens.some(t => t.meta.type === 'army' && t.meta.realm === 'france')), false);
        // The test pauses the expensive render loop. Draw the updated scene
        // once so the screenshot cannot retain the pre-recall GPU frame.
        await page.evaluate(() => EUWorld3D.scene.render());
        await page.screenshot({ path: path.join(output, 'peace-aftermath-bot-off-map.png'), timeout: 90000 });
        note('PEACE-AFTERMATH-BOT', { actualPhaseButton: true, miniatureRemoved: true, noPhantomBoardArmy: true, unitsPreserved: true, noManpowerRefund: true });
        await page.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-claims') {
        function table() {
            const P = contentTable(); P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
            for (const m of Object.values(P.s.mats)) {
                for (const k of ['claims', 'cores', 'casusBelli', 'armies', 'units', 'occupied', 'alliances', 'activeAllies', 'marriages', 'rebels', 'rebelTowns', 'rebelUnits']) m[k] = [];
                m.prestige = 0; m.emperor = false; m.hasPassed = true; m.claimNos = {}; m.alliedManpower = 0; m.alliedUnits = 0;
                for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
            }
            P.s.wars = [{ id: 'claims-war', attacker: 'austria', defender: 'france' }]; return P;
        }
        function hold(P, seat, names, kind = 'towns') {
            for (const m of Object.values(P.s.mats)) for (const k of ['towns', 'vassals']) m[k] = m[k].filter(t => !names.includes(t.name));
            for (const name of names) {
                const p = P.get('EUGeography').province(name, P.s); P.s.mats[seat][kind].push({ name, area: p.area, size: p.size, unrest: false });
            }
        }
        function occupy(P, seat, names) {
            for (const name of names) {
                const row = P.get('EUSiege').province(P.s, name), m = P.s.mats[seat];
                const token = [...P.s.mats[row.seat].towns, ...P.s.mats[row.seat].vassals].find(t => t.name === name);
                token.occupiedBy = { realm: m.id, seat, size: row.size }; m.occupied.push({ name, area: row.area, size: row.size, owner: row.owner });
            }
        }
        function units(P, seat, count, where) {
            const m = P.s.mats[seat]; m.armies = [{ id: 'army-1', where, onMap: true, units: [{ type: 'infantry', count, mercenary: false }] }];
            m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
        }
        function bot(P) {
            const m = P.s.mats[1]; m.bot = true; m.botPower = 3; m.botSpent = 2; P.s.bots[1] = { realm: m.id, level: 'Hard' };
            hold(P, 1, ['Lisboa', 'Beira', 'Porto']); m.towns.filter(t => t.area === 'PORTUGAL').forEach(t => { t.unrest = true; });
            return m;
        }
        const P = table(); units(P, 0, 4, 'AUSTRIA'); units(P, 1, 1, 'SEINE');
        hold(P, 0, ['Tirol']); hold(P, 0, ['Sopron'], 'vassals'); hold(P, 1, ['Champagne', 'Orléans']);
        occupy(P, 0, ['Champagne', 'Orléans']); occupy(P, 1, ['Tirol', 'Sopron']);
        success(P.run({ t: 'peace', realm: 'france', term: 'board' })); success(answer(P, 'resolve', { pick: [] }));
        assert.equal(P.s.contentEvent.question.seat, 1);
        const forged = { t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward: 'resolve', targets: { pick: ['SEINE'] } };
        const host = await open(); await load(host, P); await pause(host); await host.locator('[data-tab=events]').click();
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await host.locator('[data-act=phase]').isEnabled(), false);
        const n = await host.evaluate(() => rejections.length); await host.evaluate(cmd => EUNet.send(cmd), forged); await host.waitForFunction(n => rejections.length > n, n);
        const owner = await nextGuest(await host.evaluate(() => EUNet.code));
        await owner.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(owner);
        const form = owner.locator('[data-content-form=answerEvent]'), picks = form.locator('[data-content-target=pick]');
        assert.equal(await picks.count(), 2);
        assert.deepEqual((await picks.nth(0).locator('option').evaluateAll(options => options.map(o => o.value))).sort(), ['', 'LOIRE', 'SEINE']);
        await picks.nth(0).selectOption('LOIRE'); await picks.nth(1).selectOption('SEINE');
        await owner.screenshot({ path: path.join(output, 'peace-claims-private-owner.png'), timeout: 90000 });
        await intent(owner, () => form.locator('button[type=submit]').click());
        await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => EUGame3D.view.mats[1].claims), ['LOIRE', 'SEINE']);
        assert.deepEqual(await host.evaluate(() => EUGame3D.view.mats[0].claims), []);
        assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        note('PEACE-CLAIMS-OWNER', { loadedNonhostChoice: true, private: true, hostForgeryRejected: true, optionalAreaSelectors: true, actualForm: true, noHumanBotReward: true });
        await owner.close(); await host.close();

        const B = table(), b = bot(B); units(B, 0, 4, 'AUSTRIA'); units(B, 1, 1, 'SEINE');
        hold(B, 1, ['Champagne', 'Orléans']); occupy(B, 0, ['Champagne', 'Orléans']);
        b.claims = ['PORTUGAL', 'IRELAND', 'SAXONY', 'MEXICO', 'NEW ENGLAND', 'TIROL']; b.claimNos = Object.fromEntries(b.claims.map((a, i) => [a, i + 1]));
        const victor = await open(); await load(victor, B); await pause(victor); await victor.locator('[data-tab=events]').click();
        await intent(victor, () => victor.locator('[data-peace-realm=france] [data-peace-term=board]').click());
        await victor.waitForFunction(() => !EUGame3D.view.wars.length && !EUGame3D.view.eventResolution);
        const result = await victor.evaluate(() => {
            const m = EUGame3D.view.mats[1]; return { claims: m.claims, numbers: m.claimNos, cores: m.cores, spent: m.botSpent, power: m.botPower,
                prestige: m.prestige, unrest: m.towns.filter(t => t.area === 'PORTUGAL' && t.unrest).map(t => t.name), phase: EUGame3D.view.turn.phase };
        });
        assert.deepEqual(result, { claims: ['IRELAND', 'SAXONY', 'NEW ENGLAND', 'TIROL', 'SEINE'], numbers: { IRELAND: 2, SAXONY: 3, 'NEW ENGLAND': 5, TIROL: 6, SEINE: 4 },
            cores: ['PORTUGAL'], spent: 3, power: 3, prestige: 2, unrest: ['Porto'], phase: 'peace' });
        assert.equal(await victor.locator('[data-content-form=answerEvent]').count(), 0);
        note('PEACE-CLAIMS-BOT-LOSER', { humanEnforcedBoardButton: true, oneLostClaim: true, numberedShieldReused: true, colonialClaimPreserved: true, coreCostAvailablePower: true, twoUnrestTwoPrestige: true });
        await victor.close();

        const A = table(), a = bot(A); a.claims = ['PORTUGAL']; a.claimNos = { PORTUGAL: 6 };
        a.towns.find(t => t.name === 'Porto').unrest = false; units(A, 1, 3, 'PORTUGAL'); const available = a.manpowerAvailable;
        const auto = await open(); await load(auto, A); await pause(auto); await auto.locator('[data-tab=events]').click();
        assert.match(await auto.locator('[data-act=phase]').innerText(), /Автоматический/);
        await intent(auto, () => auto.locator('[data-act=phase]').click()); await auto.waitForFunction(() => EUGame3D.view.peace.resolution.complete);
        assert.deepEqual(await auto.evaluate(() => {
            const m = EUGame3D.view.mats[1]; return { claims: m.claims, cores: m.cores, prestige: m.prestige, spent: m.botSpent, power: m.botPower,
                unrest: m.towns.filter(t => t.area === 'PORTUGAL' && t.unrest).length, where: m.armies[0].where, onMap: m.armies[0].onMap,
                units: m.armies[0].units[0].count, available: m.manpowerAvailable };
        }), { claims: [], cores: ['PORTUGAL'], prestige: 1, spent: 3, power: 3, unrest: 0, where: 'NOT ON MAP', onMap: false, units: 3, available });
        assert.equal(await auto.evaluate(() => EUWorld3D._tokens.some(t => t.meta.type === 'army' && t.meta.realm === 'france')), false);
        await auto.evaluate(() => EUWorld3D.scene.render()); await auto.screenshot({ path: path.join(output, 'peace-claims-automatic-aftermath.png'), timeout: 90000 });
        note('PEACE-CLAIMS-AUTOMATIC', { realPhaseButton: true, whitePenaltyAndClaimReward: true, lastAvailablePower: true, reliefBeforeD4: true, onlyMiniatureRemoved: true });
        await auto.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-exchange') {
        function table(offer = false) {
            const P = contentTable(); P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 0;
            for (const m of Object.values(P.s.mats)) {
                for (const k of ['claims', 'cores', 'casusBelli', 'armies', 'units', 'occupied', 'alliances', 'activeAllies', 'marriages', 'rebels', 'rebelTowns', 'rebelUnits']) m[k] = [];
                Object.assign(m, { prestige: 0, emperor: false, hasPassed: true, claimNos: {}, alliedManpower: 0, alliedUnits: 0, alliedStrength: {} });
                for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
            }
            P.s.wars = [{ id: 'exchange-war', attacker: 'austria', defender: 'france' }];
            Object.assign(P.s.mats[0], { bot: true, botPower: 5, botSpent: 0 }); P.s.bots[0] = { realm: 'austria', level: 'Hard' };
            const p = P.get('EUGeography').province('Praha', P.s); P.s.mats[0].towns.push({ name: 'Praha', area: p.area, size: p.size, unrest: false });
            for (const [seat, names] of [[0, offer ? ['Berry', 'Bourbon'] : ['Berry', 'Bourbon', 'Champagne']], [1, ['Praha']]]) for (const name of names) {
                const row = P.get('EUSiege').province(P.s, name), m = P.s.mats[seat], t = P.s.mats[row.seat].towns.find(t => t.name === name);
                t.occupiedBy = { realm: m.id, seat, size: row.size }; t.unrest = true;
                m.occupied.push({ name, area: row.area, size: row.size, owner: row.owner });
            }
            for (const [seat, count, where] of [[0, offer ? 1 : 4, 'AUSTRIA'], [1, 1, 'SEINE']]) {
                P.s.mats[seat].armies = [{ id: 'army-1', where, onMap: true, units: [{ type: 'infantry', count }] }];
                P.s.mats[seat].units = [{ where, type: 'infantry', count }];
            }
            return P;
        }
        async function join(host) {
            const guest = await nextGuest(await host.evaluate(() => EUNet.code));
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.eventResolution?.decision); await pause(guest); return guest;
        }
        const P = table(), money = [P.s.mats[0].ducats, P.s.mats[1].ducats];
        const host = await open(); await load(host, P); await pause(host); await host.locator('[data-tab=events]').click();
        await intent(host, () => host.locator('[data-act=phase]').click());
        await host.waitForFunction(() => EUGame3D.view.eventResolution?.seat === 1);
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
        const owner = await join(host), form = owner.locator('[data-content-form=answerEvent]');
        const picks = form.locator('[data-content-target=pick]'); assert.equal(await picks.count(), 1);
        assert.deepEqual(await picks.locator('option').evaluateAll(options => options.map(o => o.value)), ['', 'SEINE']);
        await picks.selectOption('SEINE'); await intent(owner, () => form.locator('button[type=submit]').click());
        await host.waitForFunction(() => !EUGame3D.view.eventResolution && EUGame3D.view.peace.resolution.complete);
        assert.deepEqual(await host.evaluate(() => {
            const a = EUGame3D.view.mats[0], b = EUGame3D.view.mats[1], d = EUGame3D.view.log.findLast(l => l.kind === 'peace').data;
            return { exchange: d.exchange, kept: d.kept, prestige: a.prestige, power: a.botPower, money: [a.ducats, b.ducats],
                ownReturned: a.towns.some(t => t.name === 'Praha' && !t.occupiedBy), enemyReturned: ['Berry', 'Bourbon'].every(n => b.towns.some(t => t.name === n && !t.occupiedBy)),
                claims: [a.claims, b.claims], occupations: a.occupied.length + b.occupied.length };
        }), { exchange: { tax: 2, toBot: ['Praha'], toEnemy: ['Berry', 'Bourbon'] }, kept: ['Champagne'], prestige: 2, power: 5,
            money, ownReturned: true, enemyReturned: true, claims: [[], ['SEINE']], occupations: 0 });
        await host.locator('[data-tab=log]').click();
        assert.match(await host.locator('[data-log]').innerText(), /Австрия ↔ Франция · обмен по 2 Tax: Praha ↔ Berry, Bourbon/);
        await host.evaluate(() => EUWorld3D.scene.render()); await host.screenshot({ path: path.join(output, 'peace-exchange-enforced.png'), timeout: 90000 });
        note('PEACE-EXCHANGE-ENFORCED', { realPhaseButton: true, twoSmallForOneLarge: true, noRansom: true, retainedCoreOnlyPrestige: true, onlyRetainedAreaLossChoice: true, visibleHudLog: true });
        await owner.close(); await host.close();

        for (const choice of ['no', 'yes']) {
            const C = table(true); success(C.run({ t: 'peaceStep' })); assert.equal(C.s.contentEvent.source, 'peaceOffer');
            const proposer = await open(); await load(proposer, C); await pause(proposer);
            assert.equal(await proposer.locator('[data-content-form=answerEvent]').count(), 0);
            assert.equal(await proposer.locator('[data-act=phase]').isEnabled(), false);
            const forged = { t: 'answerEvent', event: C.s.contentEvent.id, decision: C.s.contentEvent.question.token, reward: 'yes' };
            const n = await proposer.evaluate(() => rejections.length); await proposer.evaluate(cmd => EUNet.send(cmd), forged);
            await proposer.waitForFunction(n => rejections.length > n, n);
            const recipient = await join(proposer), consent = recipient.locator('[data-content-form=answerEvent]');
            assert.match(await consent.innerText(), /Взаимный возврат по 2 Tax: вам — Berry, Bourbon; боту — Praha/);
            assert.equal(await recipient.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
            await consent.locator('[data-content-reward]').selectOption(choice);
            if (choice === 'yes') await recipient.screenshot({ path: path.join(output, 'peace-exchange-saved-offer.png'), timeout: 90000 });
            const before = await proposer.evaluate(() => EUGame3D.view.mats);
            await intent(recipient, () => consent.locator('button[type=submit]').click());
            await proposer.waitForFunction(() => !EUGame3D.view.eventResolution);
            assert.equal(await proposer.evaluate(() => EUGame3D.view.wars.length), choice === 'yes' ? 0 : 1);
            if (choice === 'no') assert.deepEqual(await proposer.evaluate(() => EUGame3D.view.mats), before);
            else {
                assert.deepEqual(await proposer.evaluate(() => EUGame3D.view.log.findLast(l => l.kind === 'peace').data.exchange), { tax: 2, toBot: ['Praha'], toEnemy: ['Berry', 'Bourbon'] });
                assert.deepEqual(await proposer.evaluate(() => [EUGame3D.view.mats[0].prestige, EUGame3D.view.mats[1].prestige]), [0, 0]);
                assert.deepEqual(await proposer.evaluate(() => [EUGame3D.view.mats[0].ducats, EUGame3D.view.mats[1].ducats]), [C.s.mats[0].ducats, C.s.mats[1].ducats]);
            }
            note(choice === 'yes' ? 'PEACE-EXCHANGE-ACCEPTED-SAVE' : 'PEACE-EXCHANGE-REFUSED-SAVE', { savedQuote: true, recipientOnly: true, hostForgeryRejected: true, realConsentForm: true, exactSettlement: choice === 'yes', refusalPreservesBoard: choice === 'no' });
            await recipient.close(); await proposer.close();
        }
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-succession') {
        function table(emperor = false) {
            const P = contentTable(); P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 1;
            for (const m of Object.values(P.s.mats)) {
                for (const k of ['claims', 'cores', 'casusBelli', 'armies', 'units', 'occupied', 'alliances', 'activeAllies', 'marriages', 'rebels', 'rebelTowns', 'rebelUnits', 'influence']) m[k] = [];
                Object.assign(m, { prestige: 0, emperor: false, hasPassed: true, alliedManpower: 0, alliedUnits: 0, alliedStrength: {} });
                for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
            }
            for (const id of ['ADM-08-1', 'ADM-02-3', 'DIP-01-2', 'MIL-01-1']) {
                const face = P.get('cardById')(id), pile = P.s.decks[face.deck]; pile.draw = pile.draw.filter(x => x !== id);
                if (id !== 'ADM-08-1') pile.discard.push(id);
            }
            const a = P.s.mats[0], f = P.get('cardById')('ADM-08-1');
            a.ruler = { name: f.character.name, skill: { ...f.character.skills }, fromCard: f.id, illHealth: 1, mortality: f.character.mortality };
            a.general = { ...a.ruler, ruler: true, where: 'AUSTRIA' };
            P.s.wars = [{ id: 'succession', attacker: 'france', defender: 'austria' }]; P.s.mats[1].marriages = [{ realm: 'austria', disputed: true }];
            const capital = a.towns.find(t => t.capital); capital.occupiedBy = { seat: 1, realm: 'france', size: capital.size };
            P.s.mats[1].occupied = [{ name: capital.name, area: capital.area, size: capital.size, owner: 'austria' }];
            for (const [seat, count, where] of [[0, 1, 'AUSTRIA'], [1, 4, 'SEINE']]) {
                P.s.mats[seat].armies = [{ where, units: [{ type: 'infantry', count }] }]; P.s.mats[seat].units = [{ where, type: 'infantry', count }];
            }
            if (emperor) {
                a.emperor = true; a.imperialAuthority = 4;
                const areas = P.get('EURulesData').HRE.ELECTOR_AREAS; a.influence = areas.map(area => ({ area, value: 2 }));
                P.s.mats[1].influence = [{ area: areas[0], value: 2 }];
            }
            return P;
        }
        async function join(host) {
            const p = await nextGuest(await host.evaluate(() => EUNet.code));
            await p.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(p); return p;
        }
        async function refuse(p, cmd) {
            const n = await p.evaluate(() => rejections.length); await p.evaluate(cmd => EUNet.send(cmd), cmd);
            await p.waitForFunction(n => rejections.length > n, n);
        }
        async function declineAlliance(p) {
            await p.waitForFunction(() => /Предложить бесплатный союз/.test(EUGame3D.view.eventResolution?.decision?.text));
            const f = p.locator('[data-content-form=answerEvent]'); await f.locator('[data-content-reward]').selectOption('no');
            await intent(p, () => f.locator('button[type=submit]').click());
        }
        const P = table(), originalPower = JSON.parse(JSON.stringify([P.s.mats[0].monarch, P.s.mats[1].monarch]));
        const host = await open(); await load(host, P); await pause(host); const victor = await join(host);
        await victor.locator('[data-tab=events]').click();
        await intent(victor, () => victor.locator('[data-peace-realm=austria] [data-peace-term=succession]').click());
        await victor.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.equal(await victor.locator('#eu-events').evaluate(el => el.scrollTop), 0);
        assert.match(await victor.locator('[data-peace-order]').innerText(), /Ожидаем решение о мире/);
        assert.match(await host.locator('[data-act=phase]').innerText(), /Ожидаем решение/);
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await host.locator('[data-act=phase]').isEnabled(), false);
        const form = victor.locator('[data-content-form=answerEvent]'), picker = form.locator('[data-content-reward]');
        assert.deepEqual(await picker.locator('option').evaluateAll(options => options.map(o => o.value)), ['no', 'd:ADM-02-3', 'd:DIP-01-2', 'd:MIL-01-1']);
        assert.match(await picker.innerText(), /Henri.*1\/2\/1.*DIP-01-2/);
        const forged = await victor.evaluate(() => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id, decision: EUGame3D.view.eventResolution.decision.token, reward: 'd:MIL-01-1' }));
        await refuse(host, forged); await picker.selectOption('d:DIP-01-2');
        await victor.screenshot({ path: path.join(output, 'peace-succession-victor.png'), timeout: 90000 });
        await intent(victor, () => form.locator('button[type=submit]').click()); await declineAlliance(victor);
        await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => ({ name: EUGame3D.view.mats[0].ruler.name, from: EUGame3D.view.mats[0].ruler.fromCard,
            health: EUGame3D.view.mats[0].ruler.illHealth, general: EUGame3D.view.mats[0].general,
            prestige: EUGame3D.view.mats[1].prestige, power: [EUGame3D.view.mats[0].monarch, EUGame3D.view.mats[1].monarch], wars: EUGame3D.view.wars.length })),
            { name: 'Henri', from: 'DIP-01-2', health: 0, general: null, prestige: 5, power: originalPower, wars: 0 });
        await host.locator('[data-tab=log]').click(); assert.match(await host.locator('[data-log]').innerText(), /Франция ↔ Австрия · новый правитель: Henri/);
        assert.equal(await victor.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        note('PEACE-SUCCESSION-VICTOR', { realNonhostPeaceButton: true, victorOnlyChoice: true, hostForgeryRejected: true, allThreeDiscards: true, printedSkills: true, freeReplacement: true, rulerGeneralRemoved: true, journal: true });
        await victor.close(); await host.close();

        const D = table(); success(D.run({ t: 'peace', realm: 'austria', term: 'succession' }, 1));
        const savedHost = await open(); await load(savedHost, D); await pause(savedHost); const savedVictor = await join(savedHost);
        await savedVictor.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        const no = savedVictor.locator('[data-content-form=answerEvent]'); await no.locator('[data-content-reward]').selectOption('no');
        await intent(savedVictor, () => no.locator('button[type=submit]').click()); await declineAlliance(savedVictor);
        await savedHost.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await savedHost.evaluate(() => ({ ruler: EUGame3D.view.mats[0].ruler, general: EUGame3D.view.mats[0].general, wars: EUGame3D.view.wars.length })),
            { ruler: D.s.mats[0].ruler, general: D.s.mats[0].general, wars: 0 });
        note('PEACE-SUCCESSION-SAVED-DECLINE', { savedVictorChoice: true, optionalRealForm: true, originalRulerAndWoundsPreserved: true, peaceStillConcludes: true });
        await savedVictor.close(); await savedHost.close();

        const E = table(true); success(E.run({ t: 'peace', realm: 'austria', term: 'succession' }, 1)); success(answer(E, 'd:DIP-01-2'));
        assert.equal(E.s.contentEvent.question.task.step.op, 'imperialElection'); assert.equal(E.s.contentEvent.question.seat, 0);
        const emperor = await open(); await load(emperor, E); await pause(emperor); const winner = await join(emperor);
        assert.equal(await winner.locator('[data-content-form=answerEvent]').count(), 0);
        const c = { t: 'answerEvent', event: E.s.contentEvent.id, decision: E.s.contentEvent.question.token, reward: 'austria' }; await refuse(winner, c);
        const election = emperor.locator('[data-content-form=answerEvent]'); assert.match(await election.innerText(), /Имперские выборы: ничья/);
        assert.match(await emperor.locator('[data-act=phase]').innerText(), /Ожидаем решение/);
        await election.locator('[data-content-reward]').selectOption('austria');
        await emperor.screenshot({ path: path.join(output, 'peace-succession-saved-election.png'), timeout: 90000 });
        await intent(emperor, () => election.locator('button[type=submit]').click()); await declineAlliance(winner);
        await emperor.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await emperor.evaluate(() => ({ ruler: EUGame3D.view.mats[0].ruler.fromCard, emperor: EUGame3D.view.mats[0].emperor,
            elections: EUGame3D.view.log.filter(l => l.kind === 'election').length, peace: EUGame3D.view.log.filter(l => l.kind === 'peace').length,
            complete: EUGame3D.view.peace.resolution.complete })), { ruler: 'DIP-01-2', emperor: true, elections: 1, peace: 1, complete: true });
        note('PEACE-SUCCESSION-SAVED-ELECTION', { loadedAfterReplacement: true, outgoingEmperorOwnsTie: true, victorForgeryRejected: true, actualVoteForm: true, resumesPeaceOnce: true });
        await winner.close(); await emperor.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'peace-alliance') {
        function table(full = false, ruler = false) {
            const P = contentTable(); P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.first = 1;
            for (const m of Object.values(P.s.mats)) {
                for (const k of ['claims', 'cores', 'armies', 'units', 'occupied', 'alliances', 'activeAllies', 'marriages', 'rebels', 'rebelTowns', 'rebelUnits', 'influence', 'ideas']) m[k] = [];
                Object.assign(m, { prestige: 0, emperor: false, hasPassed: true, ducats: 0, monarch: { adm: 0, dip: 0, mil: 0 }, alliedManpower: 0, alliedUnits: 0, alliedStrength: {} });
                for (const t of [...m.towns, ...m.vassals]) { t.unrest = false; delete t.occupiedBy; delete t.rebel; }
            }
            P.s.wars = [{ id: 'succession-alliance', attacker: 'france', defender: 'castile' }];
            P.s.mats[1].marriages = [{ realm: 'castile', disputed: true }];
            const capital = P.s.mats[2].towns.find(t => t.capital); capital.occupiedBy = { seat: 1, realm: 'france', size: capital.size };
            P.s.mats[1].occupied = [{ name: capital.name, area: capital.area, size: capital.size, owner: 'castile' }];
            for (const [seat, count, where] of [[1, 4, 'SEINE'], [2, 1, capital.area]]) {
                P.s.mats[seat].armies = [{ where, units: [{ type: 'infantry', count }] }]; P.s.mats[seat].units = [{ where, type: 'infantry', count }];
            }
            if (full) {
                P.s.mats[1].alliances = ['austria', 'denmark', 'portugal']; P.s.mats[0].alliances = ['france'];
                P.s.mats[2].alliances = ['milan', 'savoy', 'venice'];
            }
            if (ruler) { P.s.decks.DIP.draw = P.s.decks.DIP.draw.filter(id => id !== 'DIP-01-2'); P.s.decks.DIP.discard.push('DIP-01-2'); }
            return P;
        }
        async function seats(P) {
            const host = await open(); await load(host, P); await pause(host); const all = [host];
            for (const seat of [1, 2]) {
                const p = await nextGuest(await host.evaluate(() => EUNet.code));
                await p.waitForFunction(seat => EUNet.seat === seat && EUGame3D.view?.phase === 'play', seat); await pause(p); all.push(p);
            }
            return all;
        }
        async function pick(p, id) {
            await p.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
            const form = p.locator('[data-content-form=answerEvent]'); await form.locator('[data-content-reward]').selectOption(id);
            await intent(p, () => form.locator('button[type=submit]').click());
        }
        async function forge(source, wrong, reward = 'yes') {
            const c = await source.evaluate(reward => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id,
                decision: EUGame3D.view.eventResolution.decision.token, reward }), reward);
            const n = await wrong.evaluate(() => rejections.length); await wrong.evaluate(c => EUNet.send(c), c);
            await wrong.waitForFunction(n => rejections.length > n, n);
        }
        async function close(all) { for (const p of all) await p.close(); }
        const A = table(false, true), live = await seats(A), [host, victor, loser] = live;
        await victor.locator('[data-tab=events]').click();
        await intent(victor, () => victor.locator('[data-peace-realm=castile] [data-peace-term=succession]').click());
        await pick(victor, 'd:DIP-01-2');
        await victor.waitForFunction(() => /Предложить бесплатный союз/.test(EUGame3D.view.eventResolution?.decision?.text));
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await loser.locator('[data-content-form=answerEvent]').count(), 0);
        await forge(victor, host); await pick(victor, 'yes');
        await loser.waitForFunction(() => /Союз после наследования/.test(EUGame3D.view.eventResolution?.decision?.text));
        assert.equal(await victor.locator('[data-content-form=answerEvent]').count(), 0); await forge(loser, host); await forge(loser, victor);
        assert.equal(await host.locator('[data-act=phase]').isEnabled(), false);
        assert.deepEqual(await loser.evaluate(() => [EUGame3D.view.mats[1].alliances, EUGame3D.view.mats[2].alliances]), [[], []]);
        await loser.screenshot({ path: path.join(output, 'peace-alliance-recipient-consent.png'), timeout: 90000 });
        await pick(loser, 'yes'); await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => ({ a: EUGame3D.view.mats[1].alliances, b: EUGame3D.view.mats[2].alliances,
            ruler: EUGame3D.view.mats[2].ruler.fromCard, prestige: EUGame3D.view.mats[1].prestige,
            money: [EUGame3D.view.mats[1].ducats, EUGame3D.view.mats[2].ducats], power: [EUGame3D.view.mats[1].monarch, EUGame3D.view.mats[2].monarch] })),
            { a: ['castile'], b: ['france'], ruler: 'DIP-01-2', prestige: 5, money: [0, 0], power: [{ adm: 0, dip: 0, mil: 0 }, { adm: 0, dip: 0, mil: 0 }] });
        await victor.locator('[data-tab=log]').click(); assert.match(await victor.locator('[data-log]').innerText(), /Франция ↔ Кастилия.*союз заключён/);
        note('PEACE-ALLIANCE-CONSENT', { realNonhostPeaceButton: true, rulerThenOffer: true, bothNonhostOwners: true, hostAndVictorForgeryRejected: true, reciprocalTokens: true, free: true, journalAuthor: true });
        await close(live);

        const S = table(true); success(S.run({ t: 'peace', realm: 'castile', term: 'succession' }, 1));
        success(answer(S, 'yes')); success(answer(S, 'yes')); success(answer(S, 'austria'));
        assert.equal(S.s.contentEvent.question.task.step.op, 'relationCommit'); assert.equal(S.s.contentEvent.question.seat, 2);
        const saved = await seats(S), [sh, sv, sl] = saved;
        assert.deepEqual(await sh.evaluate(() => [EUGame3D.view.mats[0].alliances, EUGame3D.view.mats[1].alliances, EUGame3D.view.mats[2].alliances]),
            [['france'], ['austria', 'denmark', 'portugal'], ['milan', 'savoy', 'venice']]);
        assert.equal(await sv.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await sh.locator('[data-content-form=answerEvent]').count(), 0);
        await forge(sl, sh, 'milan');
        assert.deepEqual(await sl.locator('[data-content-reward] option').evaluateAll(o => o.map(x => x.value)), ['no', 'milan', 'savoy', 'venice']);
        await sl.screenshot({ path: path.join(output, 'peace-alliance-saved-token-plan.png'), timeout: 90000 });
        await pick(sl, 'milan'); await sh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await sh.evaluate(() => [EUGame3D.view.mats[0].alliances, EUGame3D.view.mats[1].alliances, EUGame3D.view.mats[2].alliances]),
            [[], ['denmark', 'portugal', 'castile'], ['savoy', 'venice', 'france']]);
        assert.deepEqual(await sh.evaluate(() => EUGame3D.view.log.findLast(l => l.kind === 'peace').data.alliance.retrieved),
            [{ realm: 'france', ally: 'austria' }, { realm: 'castile', ally: 'milan' }]);
        assert.equal(await sl.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        note('PEACE-ALLIANCE-SAVED-TOKENS', { savedAfterFirstTokenPlan: true, oldAlliancesUntouchedWhilePending: true, secondOwnerPrivate: true, hostForgeryRejected: true, bothRetrievalsCommitTogether: true, reciprocalOldTokenRemoved: true });
        await close(saved);

        const R = table(true, true); success(R.run({ t: 'peace', realm: 'castile', term: 'succession' }, 1));
        success(answer(R, 'd:DIP-01-2')); success(answer(R, 'yes'));
        const refused = await seats(R), [rh, rv, rl] = refused;
        const old = plain([R.s.mats[0].alliances, R.s.mats[1].alliances, R.s.mats[2].alliances]);
        await pick(rl, 'no'); await rh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await rh.evaluate(() => [EUGame3D.view.mats[0].alliances, EUGame3D.view.mats[1].alliances, EUGame3D.view.mats[2].alliances]), old);
        assert.deepEqual(await rv.evaluate(() => ({ ruler: EUGame3D.view.mats[2].ruler.fromCard, wars: EUGame3D.view.wars.length,
            prestige: EUGame3D.view.mats[1].prestige, gains: EUGame3D.view.log.filter(l => l.kind === 'peace' && l.data.alliance).length })),
            { ruler: 'DIP-01-2', wars: 0, prestige: 5, gains: 0 });
        note('PEACE-ALLIANCE-SAVED-REFUSAL', { savedRecipientConsent: true, refusalPreservesAllTokens: true, peaceAndRulerRemain: true, noInventedAllianceOrReward: true });
        await close(refused);
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'event-alliance') {
        function table(id = '211-1') {
            const P = contentTable(['castile', id === '211-1' ? 'netherlands' : 'venice', 'france']);
            P.s.turn.age = Number(id[0]); P.s.turn.seat = 1;
            for (const m of Object.values(P.s.mats)) {
                for (const k of ['alliances', 'activeAllies', 'influence', 'ideas', 'armies', 'units']) m[k] = [];
                Object.assign(m, { emperor: false, monarch: { adm: 5, dip: 5, mil: 5 }, prestige: 0, stability: 0,
                    religion: m.id === 'france' ? 'protestant' : 'catholic', alliedUnits: 0, alliedManpower: 0, alliedStrength: {} });
            }
            P.s.mats[0].alliances = [P.s.mats[1].id]; P.s.mats[1].alliances = ['castile', 'denmark', 'portugal'];
            P.s.mats[1].activeAllies = [{ realm: 'denmark', strength: 5 }];
            P.s.mats[2].alliances = ['milan', 'savoy', 'bohemia'];
            P.s.wars = [{ id: 'separate', attacker: P.s.mats[1].id, defender: 'salzburg' }];
            P.s.eventDisplay = [{ id, faceUp: true, ducats: 0 }]; P.s.eventDeck = { age: P.s.turn.age, draw: [], discard: [] };
            return P;
        }
        async function seats(P) {
            const host = await open(); await load(host, P); await pause(host); const all = [host];
            for (const seat of [1, 2]) {
                const p = await nextGuest(await host.evaluate(() => EUNet.code));
                await p.waitForFunction(seat => EUNet.seat === seat && EUGame3D.view?.phase === 'play', seat); await pause(p); all.push(p);
            }
            return all;
        }
        async function pick(p, id) {
            await p.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
            const form = p.locator('[data-content-form=answerEvent]'); await form.locator('[data-content-reward]').selectOption(id);
            await intent(p, () => form.locator('button[type=submit]').click());
        }
        async function forge(source, wrong, reward) {
            const c = await source.evaluate(reward => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id,
                decision: EUGame3D.view.eventResolution.decision.token, reward }), reward);
            const n = await wrong.evaluate(() => rejections.length); await wrong.evaluate(c => EUNet.send(c), c);
            await wrong.waitForFunction(n => rejections.length > n, n);
        }
        async function close(all) { for (const p of all) await p.close(); }
        const A = table(), live = await seats(A), [host, proposer, recipient] = live;
        await proposer.locator('[data-tab=events]').click(); await proposer.locator('[data-event-open="211-1"]').click();
        await proposer.locator('[data-event-option="211-1"]').selectOption('A');
        await intent(proposer, () => proposer.locator('[data-event-pick="211-1"]').click());
        await pick(proposer, 'yes'); await recipient.waitForFunction(() => /принять предложение/.test(EUGame3D.view.eventResolution?.decision?.text));
        assert.equal(await proposer.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
        await forge(recipient, host, 'yes'); await forge(recipient, proposer, 'yes');
        await recipient.screenshot({ path: path.join(output, 'event-alliance-consent.png'), timeout: 90000 });
        await pick(recipient, 'yes'); await proposer.waitForFunction(() => /верните обычный жетон/.test(EUGame3D.view.eventResolution?.decision?.text));
        assert.deepEqual(await proposer.locator('[data-content-reward] option').evaluateAll(o => o.map(x => x.value)), ['no', 'castile', 'portugal']);
        await forge(proposer, proposer, 'denmark');
        const old = await host.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances));
        await pick(proposer, 'castile'); await recipient.waitForFunction(() => /верните обычный жетон/.test(EUGame3D.view.eventResolution?.decision?.text));
        assert.deepEqual(await host.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances)), old);
        assert.equal(await host.locator('[data-act=phase]').isVisible(), false, 'no phase transition is offered during this Action decision');
        await forge(recipient, proposer, 'milan'); await pick(recipient, 'milan'); await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances)),
            [[], ['denmark', 'portugal', 'france'], ['savoy', 'bohemia', 'netherlands']]);
        assert.deepEqual(await host.evaluate(() => [EUGame3D.view.mats[1].monarch.mil, EUGame3D.view.mats[1].monarch.dip, EUGame3D.view.mats[2].monarch.mil]), [8, 7, 5]);
        assert.equal(await host.evaluate(() => EUGame3D.view.wars.length), 1);
        assert.equal(await recipient.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        note('EVENT-ALLIANCE-LIVE', { realNonhost211CardButton: true, privateConsent: true, activeTokenOmittedAndForgeryRejected: true, twoOwnerPlanAtomic: true, reciprocalTokens: true, successOnlyMIL: true, separateWarPreserved: true });
        await close(live);

        const R = table('414-2'); beginEvent(R, '414-2', 'B', 1); success(answer(R, 'yes')); success(answer(R, 'yes')); success(answer(R, 'castile'));
        assert.equal(R.s.contentEvent.question.seat, 2); const saved = await seats(R), [sh, sp, sr] = saved;
        const previous = plain(Object.values(R.s.mats).map(m => m.alliances));
        assert.deepEqual(await sh.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances)), previous);
        assert.equal(await sp.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await sh.locator('[data-content-form=answerEvent]').count(), 0);
        assert.deepEqual(await sr.evaluate(() => [EUGame3D.view.mats[1].monarch.mil, EUGame3D.view.mats[2].monarch.mil]), [5, 5]);
        await forge(sr, sh, 'no'); await sr.screenshot({ path: path.join(output, 'event-alliance-saved-refusal.png'), timeout: 90000 });
        await pick(sr, 'no'); await sh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await sh.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances)), previous);
        assert.deepEqual(await sh.evaluate(() => [EUGame3D.view.mats[1].monarch.dip, EUGame3D.view.mats[1].monarch.mil, EUGame3D.view.mats[2].monarch.mil]), [4, 5, 5]);
        assert.equal(await sp.locator('[data-content-form=answerEvent]').count(), 0, 'refusal cannot grant an Activation');
        note('EVENT-ALLIANCE-SAVED-REFUSAL', { loadedSecondOwnerPlan: true, allOldTokensPreserved: true, privateRecipientOnly: true, hostForgeryRejected: true, printed414OfferCostOnly: true, noMILBonusOrActivation: true });
        await close(saved);

        const L = table(); L.s.mats[2].alliances = []; beginEvent(L, '211-1', 'A', 1); success(answer(L, 'yes')); success(answer(L, 'yes'));
        const q = L.s.contentEvent.question, step = plain(q.task.step); assert.equal(q.seat, 1);
        for (const key of ['retrieve', 'confirmed', 'selector', 'save', 'label']) delete step[key];
        const choices = L.s.mats[1].alliances.map(id => ({ id, label: 'Заменить ' + id,
            steps: [{ op: 'removeRelation', type: 'alliance', target: id }, plain(step)] }));
        q.task.step = { op: 'choice', choices }; q.choices = choices; L.s.mats[1].ideas = ['DIP-IDEA-02'];
        const legacy = await seats(L), [lh, lp, lr] = legacy;
        assert.deepEqual(await lp.locator('[data-content-reward] option').evaluateAll(o => o.map(x => x.value)), ['no', 'yes']);
        assert.match(await lp.locator('[data-content-form=answerEvent]').innerText(), /Использовать свободный жетон/);
        assert.equal(await lr.locator('[data-content-form=answerEvent]').count(), 0); await forge(lp, lh, 'yes'); await forge(lp, lp, 'denmark');
        await lp.screenshot({ path: path.join(output, 'event-alliance-legacy-cabinet.png'), timeout: 90000 });
        await pick(lp, 'yes'); await lh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await lh.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.alliances)),
            [['netherlands'], ['castile', 'denmark', 'portugal', 'france'], ['netherlands']]);
        assert.equal(await lp.evaluate(() => EUGame3D.view.mats[1].monarch.mil), 8);
        note('EVENT-ALLIANCE-LEGACY-CABINET', { loadedOldRemoveThenCommitQuestion: true, safePureProjection: true, realFourthCabinetToken: true, noOldTokenRemoved: true, activeAndHostForgeryRejected: true });
        await close(legacy);
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'relations') {
        function table() {
            const P = contentTable(['austria', 'france', 'castile']);
            for (const m of Object.values(P.s.mats)) {
                for (const key of ['marriages', 'alliances', 'activeAllies', 'ideas', 'influence', 'display']) m[key] = [];
                Object.assign(m, { monarch: { adm: 8, dip: 8, mil: 8 }, ducats: 30, emperor: false });
            }
            P.s.wars = []; return P;
        }
        async function pair(P) {
            const host = await open(); await load(host, P); await pause(host);
            const guest = await nextGuest(await host.evaluate(() => EUNet.code));
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(guest);
            return [host, guest];
        }
        async function pick(page, id, targets = null) {
            await page.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
            const form = page.locator('[data-content-form=answerEvent]');
            await form.locator('[data-content-reward]').selectOption(id);
            if (targets) for (const [i, target] of targets.entries()) await form.locator('[data-content-target=pick]').nth(i).selectOption(target);
            await intent(page, () => form.locator('button[type=submit]').click());
        }
        async function forged(page, command) {
            const before = await page.evaluate(() => rejections.length); await page.evaluate(c => EUNet.send(c), command);
            await page.waitForFunction(n => rejections.length > n, before);
        }
        const P = table(); P.s.mats[1].hasPassed = true;
        for (const m of [P.s.mats[0], P.s.mats[1]]) { m.ideas = ['DIP-IDEA-02']; m.marriages = ['milan', 'savoy', 'bohemia']; }
        const [host, guest] = await pair(P);
        await host.locator('[data-tab=diplo]').click();
        assert.match(await host.locator('#eu-diplo').innerText(), /Браки · 3\/4/);
        const offer = host.locator('[data-relation-action=royalMarriage]');
        await offer.locator('[data-relation-realm]').selectOption('france'); await offer.locator('[data-relation-deck]').selectOption('MIL');
        await offer.locator('[data-relation-alliance]').check();
        await host.screenshot({ path: path.join(output, 'relations-diplomacy-drawer.png'), timeout: 90000 });
        await intent(host, () => offer.locator('button[type=submit]').click());
        await guest.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.equal(await host.locator('[data-content-form=answerEvent]').count(), 0);
        const consent = await guest.evaluate(() => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id, decision: EUGame3D.view.eventResolution.decision.token, reward: 'yes' }));
        await forged(host, consent); assert.equal(await host.evaluate(() => EUGame3D.view.mats[0].monarch.dip), 8);
        await pick(guest, 'yes'); await host.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.equal(await host.evaluate(() => EUGame3D.view.mats[0].monarch.dip), 6);
        await pick(host, 'yes'); await pick(guest, 'yes');
        await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => ({ marriages: EUGame3D.view.mats[0].marriages.length, allies: EUGame3D.view.mats[0].alliances,
            mine: EUGame3D.view.hand.map(c => c.deck), theirs: EUGame3D.view.hands[1], turn: EUGame3D.view.turn.seat })),
            { marriages: 4, allies: ['france'], mine: ['MIL'], theirs: 1, turn: 2 });
        assert.deepEqual(await guest.evaluate(() => EUGame3D.view.hand.map(c => c.deck)), ['MIL']);
        note('PAID-RELATIONS-UI', { realDrawer: true, combinedOneTurn: true, privatePassedRecipient: true, activeChosenDeck: true, perOwnerCabinet: true, hostForgeryRejected: true });
        await host.close(); await guest.close();

        const S = table();
        S.s.mats[0].marriages = ['castile', { realm: 'denmark', disputed: true }, 'portugal']; S.s.mats[2].marriages = ['austria'];
        S.s.mats[1].marriages = ['milan', 'savoy', { realm: 'bohemia', disputed: true }];
        S.s.contentEvent = { version: 2, source: 'scenario', id: 'UI:marriage', title: 'Брак из события', actor: 0,
            qseq: 0, question: null, memory: { root: {} }, rejected: {}, affected: [], steps: [],
            tasks: [{ who: 'austria', scope: 'root', step: { op: 'relation', type: 'marriage', selector: { kind: 'realms', ids: ['france'] } } }] };
        success(S.get('scriptRun')(S.s)); success(answer(S, 'yes')); success(answer(S, 'castile'));
        const before = plain(Object.values(S.s.mats).map(m => m.marriages));
        const [sh, sg] = await pair(S); await sg.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.deepEqual(await sg.locator('[data-content-reward] option').evaluateAll(xs => xs.map(x => x.value)), ['no', 'milan', 'savoy']);
        const bad = await sg.evaluate(() => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id, decision: EUGame3D.view.eventResolution.decision.token, reward: 'bohemia' }));
        await forged(sg, bad); await sg.screenshot({ path: path.join(output, 'relations-saved-marriage.png'), timeout: 90000 });
        assert.deepEqual(await sh.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.marriages)), before);
        await pick(sg, 'no'); await sh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await sh.evaluate(() => Object.values(EUGame3D.view.mats).map(m => m.marriages)), before);
        note('SAVED-MARRIAGE-PLAN', { secondOwnerDeclines: true, neitherOldTokenRemoved: true, disputedProtected: true, actualSaveLoad: true });
        await sh.close(); await sg.close();

        const A = table(); for (const seat of [1, 2]) A.s.mats[seat].hasPassed = true;
        A.s.mats[0].influence = [{ area: 'BAVARIA & SWABIA', value: 2 }];
        A.s.mats[1].influence = [{ area: 'BOHEMIA', value: 2 }]; A.s.mats[1].alliances = ['bohemia'];
        A.s.mats[0].display = [{ id: 'DIP-05-1', uses: 3, used: 0 }];
        A.s.hands[0] = [{ id: 'DIP-03-1', instance: 'browser-new-alliance', paid: true }];
        A.s.decks.DIP.draw = A.s.decks.DIP.draw.filter(id => !['DIP-03-1', 'DIP-05-1'].includes(id));
        const ap = await open(); await load(ap, A); await pause(ap); await ap.locator('[data-tab=diplo]').click();
        const forge = ap.locator('[data-relation-action=forgeAlliance]'); await forge.locator('[data-relation-realm]').selectOption('bavaria');
        await intent(ap, () => forge.locator('button[type=submit]').click());
        await ap.waitForFunction(() => EUGame3D.view.mats[0].alliances.includes('bavaria'));
        assert.equal(await ap.evaluate(() => EUGame3D.view.mats[0].monarch.dip), 6);
        await ap.locator('[data-card-open=browser-new-alliance]').click();
        const card = ap.locator('[data-content-form=playCard]'); await card.locator('[data-content-reward]').selectOption('bohemia');
        await intent(ap, () => card.locator('button[type=submit]').click());
        await pick(ap, 'resolve', Array(2).fill(JSON.stringify(['france', 'BOHEMIA'])));
        await ap.screenshot({ path: path.join(output, 'relations-new-alliance-card.png'), timeout: 90000 });
        await pick(ap, 'resolve', ['BOHEMIA', 'BOHEMIA']); await ap.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await ap.evaluate(() => ({ dip: EUGame3D.view.mats[0].monarch.dip, ducats: EUGame3D.view.mats[0].ducats,
            allies: EUGame3D.view.mats[0].alliances, former: EUGame3D.view.mats[1].alliances, hand: EUGame3D.view.hand.length })),
            { dip: 3, ducats: 28, allies: ['bavaria', 'bohemia'], former: [], hand: 0 });
        note('NPR-RELATION-ACTIONS-UI', { forgeFromDrawer: true, realActionCardForm: true, removeThenPlace: true, spyDiscount: true, singleCosts: true });
        await ap.close();
    }

    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'diplomatic-trades') {
        function table() {
            const P = contentTable(['austria', 'france', 'castile']);
            for (const m of Object.values(P.s.mats)) {
                for (const key of ['marriages', 'alliances', 'activeAllies', 'ideas', 'influence', 'display', 'claims', 'cores']) m[key] = [];
                Object.assign(m, { monarch: { adm: 8, dip: 8, mil: 8 }, ducats: 30, prestige: 0, emperor: false, hasPassed: false, hasTakenTurn: false });
            }
            P.s.mats[0].claims = ['SEINE']; P.s.mats[1].claims = ['AUSTRIA']; P.s.wars = []; return P;
        }
        async function pair(P, viewport) {
            const host = await open(viewport); await load(host, P); await pause(host);
            const guest = await nextGuest(await host.evaluate(() => EUNet.code), viewport);
            await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(guest); return [host, guest];
        }
        async function pick(page, id) {
            await page.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
            const form = page.locator('[data-content-form=answerEvent]'); await form.locator('[data-content-reward]').selectOption(id);
            await intent(page, () => form.locator('button[type=submit]').click());
        }
        async function forged(page, command) {
            const before = await page.evaluate(() => rejections.length); await page.evaluate(c => EUNet.send(c), command);
            await page.waitForFunction(n => rejections.length > n, before);
        }
        const command = page => page.evaluate(() => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id,
            decision: EUGame3D.view.eventResolution.decision.token, reward: 'yes' }));
        const totals = page => page.evaluate(() => ({ cash: [0, 1].map(s => EUGame3D.view.mats[s].ducats), adm: [0, 1].map(s => EUGame3D.view.mats[s].monarch.adm),
            dip: [0, 1].map(s => EUGame3D.view.mats[s].monarch.dip), prestige: [0, 1].map(s => EUGame3D.view.mats[s].prestige), turn: EUGame3D.view.turn.seat }));

        const W = table(); W.s.wars = [{ id: 'money-war', attacker: 'castile', defender: 'france' }]; W.s.mats[1].hasPassed = true;
        const [wh, wg] = await pair(W); await wh.locator('[data-tab=diplo]').click();
        const wf = wh.locator('[data-diplomatic-deal]'); await wf.locator('[data-deal-realm]').selectOption('france');
        const wp = wf.locator('[data-deal-party=france]');
        assert.equal(await wp.locator('[data-deal-mode] option').count(), 1); assert.equal(await wp.locator('[data-deal-marriage]').count(), 0);
        await wp.locator('[data-deal-direction]').selectOption('france'); await wp.locator('[data-deal-amount]').fill('11');
        await wh.screenshot({ path: path.join(output, 'diplomatic-trades-wartime-support.png'), timeout: 90000 });
        await intent(wh, () => wf.locator('[data-deal-submit]').click()); await wg.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.equal(await wh.locator('[data-content-form=answerEvent]').count(), 0); assert.equal(await wg.locator('[data-withdraw-diplomacy]').count(), 0);
        const supportAnswer = await command(wg); await forged(wh, supportAnswer);
        assert.deepEqual(await totals(wh), { cash: [30, 30], adm: [8, 8], dip: [8, 8], prestige: [0, 0], turn: 0 });
        assert.match(await wg.locator('[data-content-form=answerEvent]').innerText(), /11 дукатов/);
        await pick(wg, 'yes'); await wh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await totals(wh), { cash: [41, 19], adm: [8, 8], dip: [6, 8], prestige: [0, 0], turn: 2 });
        assert.equal(await wh.evaluate(() => EUGame3D.view.wars.length), 1);
        note('DIPLOMATIC-WARTIME-SUPPORT-UI', { actualDrawer: true, recipientPaysDucats: true, activePaysRoundedDIP: true, passedRecipient: true, otherTransactionsAbsent: true, hostForgeryRejected: true });
        await wh.close(); await wg.close();

        const P = table(); P.s.mats[0].towns.find(t => t.name === 'Österreich').unrest = true;
        const [host, guest] = await pair(P); await host.locator('[data-tab=diplo]').click();
        const form = host.locator('[data-diplomatic-deal]'); await form.locator('[data-deal-realm]').selectOption('france');
        const party = form.locator('[data-deal-party=france]'); await party.locator('[data-deal-mode]').selectOption('provinces');
        assert.equal(await party.locator('[data-deal-section=support]').isVisible(), false);
        for (const [province, price] of [['Österreich', 3], ['Champagne', 15]]) {
            const box = party.locator(`[data-deal-province="${province}"]`); await box.check();
            await box.locator('xpath=ancestor::article').locator('[data-deal-price]').fill(String(price));
        }
        // Reordering uses the actual UI; both rows remain fully priced.
        const champagne = party.locator('[data-deal-province="Champagne"]').locator('xpath=ancestor::article');
        await champagne.locator('[data-deal-up]').click(); await champagne.locator('[data-deal-down]').click();
        await party.locator('[data-deal-marriage]').check(); await party.locator('[data-deal-alliance]').check(); await party.locator('[data-deal-deck]').selectOption('MIL');
        await host.screenshot({ path: path.join(output, 'diplomatic-trades-province-drawer.png'), timeout: 90000 });
        await intent(host, () => form.locator('[data-deal-submit]').click()); await guest.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        const label = await guest.locator('[data-content-form=answerEvent]').innerText();
        for (const text of ['Österreich', 'Champagne', '3 дукатов', '15 дукатов', '2 Prestige', '4 Prestige', 'Unrest сохраняется', 'MIL']) assert.ok(label.includes(text), text);
        await guest.screenshot({ path: path.join(output, 'diplomatic-trades-consent.png'), timeout: 90000 });
        await pick(guest, 'yes'); await host.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.deepEqual(await totals(host), { cash: [18, 42], adm: [7, 7], dip: [6, 8], prestige: [-2, -4], turn: 0 });
        assert.equal(await host.evaluate(() => EUGame3D.view.mats[1].towns.find(t => t.name === 'Österreich').unrest), true);
        assert.equal(await host.locator('[data-withdraw-diplomacy]').count(), 0);
        await pick(host, 'yes'); await pick(guest, 'no'); await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await totals(host), { cash: [18, 42], adm: [7, 7], dip: [6, 8], prestige: [-2, -4], turn: 1 });
        assert.deepEqual(await host.evaluate(() => EUGame3D.view.hand.map(c => c.deck)), ['MIL']); assert.equal(await guest.evaluate(() => EUGame3D.view.hand.length), 0);
        assert.equal(await host.evaluate(() => EUGame3D.view.mats[0].towns.some(t => t.name === 'Champagne')), true);
        assert.equal(await host.evaluate(() => EUGame3D.view.log.filter(l => l.kind === 'diplomacy').length), 1);
        note('DIPLOMATIC-PROVINCE-BUNDLE-UI', { multiProvincePrices: true, bidirectional: true, realRowReorder: true, coreLossBothSellers: true, unrestPreserved: true, marriageAndAlliance: true, optionalPrivateDraws: true, oneTurn: true });
        await host.close(); await guest.close();

        const S = table(); success(S.run({ t: 'diplomacy', realm: 'france', provinces: [{ province: 'Österreich', seller: 'austria', price: 9 }] }));
        const [sh, sg] = await pair(S); await sg.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        const stale = await command(sg); await forged(sg, { ...stale, targets: { price: ['3'] } });
        await pick(sg, 'no'); await sh.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await totals(sh), { cash: [30, 30], adm: [8, 8], dip: [8, 8], prestige: [0, 0], turn: 0 });
        await sh.locator('[data-tab=diplo]').click(); const sf = sh.locator('[data-diplomatic-deal]'); await sf.locator('[data-deal-realm]').selectOption('france');
        await sf.locator('[data-deal-party=france] [data-deal-amount]').fill('7'); await intent(sh, () => sf.locator('[data-deal-submit]').click());
        await sg.waitForFunction(() => EUGame3D.view.eventResolution?.decision); await forged(sg, stale);
        await intent(sh, () => sh.locator('[data-withdraw-diplomacy]').click()); await sg.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await totals(sh), { cash: [30, 30], adm: [8, 8], dip: [8, 8], prestige: [0, 0], turn: 0 });
        assert.equal(await sh.evaluate(() => EUGame3D.view.log.at(-1).kind), 'diplomacyWithdrawn');
        note('DIPLOMATIC-SAVED-REFUSAL-WITHDRAWAL-UI', { actualLoadedOffer: true, forgedPriceRejected: true, recipientDecline: true, senderWithdrawalButton: true, staleAnswerRejected: true, noPaymentOrTurn: true });
        await sh.close(); await sg.close();

        const A = table(); success(A.run({ t: 'diplomacy', realm: 'france', marriage: true, deck: 'ADM', provinces: [{ province: 'Österreich', seller: 'austria', price: 3 }] }));
        success(answer(A, 'yes')); success(answer(A, 'no'));
        const [ah, ag] = await pair(A, { width: 460, height: 920 }); await ag.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
        assert.deepEqual(await totals(ah), { cash: [33, 27], adm: [7, 7], dip: [7, 8], prestige: [-2, 0], turn: 0 });
        await ag.screenshot({ path: path.join(output, 'diplomatic-trades-saved-draw-mobile.png'), timeout: 90000 });
        await pick(ag, 'yes'); await ah.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await totals(ah), { cash: [33, 27], adm: [7, 7], dip: [7, 8], prestige: [-2, 0], turn: 1 });
        assert.deepEqual(await ag.evaluate(() => EUGame3D.view.hand.map(c => c.deck)), ['ADM']);
        note('DIPLOMATIC-SAVED-DRAW-UI', { acceptedSaleLoadedBeforeLastDraw: true, noRepeatedCostsOrCoreLoss: true, privateMobileForm: true, exactlyOneTurn: true });
        await ah.close(); await ag.close();
    }


    if (!process.env.EU_BROWSER_CASE || process.env.EU_BROWSER_CASE === 'relation-losses') {
        function table() {
            const P = contentTable(['austria', 'france', 'castile']); P.s.turn.age = 2;
            for (const m of Object.values(P.s.mats)) Object.assign(m, { marriages: [], alliances: [], activeAllies: [], influence: [], vassals: [],
                armies: [], units: [], prestige: 1, stability: 1, monarch: { adm: 8, dip: 8, mil: 8 }, emperor: false });
            P.s.areaFaiths = Object.fromEntries(P.get('EUGeography').snapshot(P.s).areas.map(a => [a.name, 'orthodox']));
            Object.assign(P.s.areaFaiths, { AUSTRIA: 'catholic', SEINE: 'catholic', LOMBARDY: 'catholic', WIELKOPOLSKA: 'catholic', FINLAND: 'catholic', BOHEMIA: 'protestant', SAXONY: 'protestant' });
            const m = P.s.mats[0]; m.religion = 'catholic'; m.towns = m.towns.filter(t => t.area === 'AUSTRIA');
            m.marriages = ['milan', { realm: 'france', disputed: true }, 'castile']; P.s.mats[1].marriages = [{ realm: 'austria', disputed: true }]; P.s.mats[2].marriages = ['austria'];
            m.influence = [{ area: 'WIELKOPOLSKA', value: 3 }, { area: 'FINLAND', value: 3 }]; return P;
        }
        async function choose(p, values) {
            await p.waitForFunction(() => EUGame3D.view.eventResolution?.decision);
            const form = p.locator('[data-content-form=answerEvent]'); await form.locator('[data-content-reward]').selectOption('resolve');
            assert.equal(await form.locator('[data-content-target=pick]').count(), values.length);
            for (const [i, value] of values.entries()) await form.locator('[data-content-target=pick]').nth(i).selectOption(value);
            await intent(p, () => form.locator('button[type=submit]').click());
        }
        async function drawer(p) { await p.locator('[data-tab=diplo]').click(); for (const s of await p.locator('.relation-maintenance > summary').all()) await s.click(); }
        async function forged(p, cmd) {
            const n = await p.evaluate(() => rejections.length); await p.evaluate(c => EUNet.send(c), cmd); await p.waitForFunction(n => rejections.length > n, n);
        }
        const P = table(), host = await open(); await load(host, P); await pause(host); await drawer(host);
        const rf = host.locator('[data-state-religion]'); await rf.locator('[data-state-faith]').selectOption('protestant');
        await host.screenshot({ path: path.join(output, 'relation-losses-drawer.png'), timeout: 90000 });
        await intent(host, () => rf.locator('button[type=submit]').click());
        assert.deepEqual(await host.locator('[data-content-target=pick] option').evaluateAll(xs => xs.map(x => x.value).filter(Boolean)), ['milan', 'france']);
        const first = await host.evaluate(() => ({ t: 'answerEvent', event: EUGame3D.view.eventResolution.id,
            decision: EUGame3D.view.eventResolution.decision.token, reward: 'resolve', targets: { pick: ['france'] } }));
        const guest = await nextGuest(await host.evaluate(() => EUNet.code));
        await guest.waitForFunction(() => EUNet.seat === 1 && EUGame3D.view?.phase === 'play'); await pause(guest);
        assert.equal(await guest.locator('[data-content-form=answerEvent]').count(), 0); await forged(guest, first);
        await choose(host, ['france']); await forged(host, first);
        assert.equal(await host.evaluate(() => EUGame3D.view.mats[1].marriages.length), 0);
        await choose(host, ['FINLAND', 'FINLAND', 'FINLAND', 'WIELKOPOLSKA']);
        await choose(host, ['BOHEMIA', 'BOHEMIA', 'SAXONY', 'SAXONY']); await choose(host, ['Steiermark']);
        await host.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await host.evaluate(() => ({ faith: EUGame3D.view.mats[0].religion, prestige: EUGame3D.view.mats[0].prestige,
            stability: EUGame3D.view.mats[0].stability, turn: EUGame3D.view.turn.seat, marriages: EUGame3D.view.mats[0].marriages,
            removed: EUGame3D.view.log.findLast(l => l.kind === 'religion').data.influence.removed })),
            { faith: 'protestant', prestige: -1, stability: 0, turn: 1, marriages: ['milan', 'castile'], removed: 4 });
        note('STATE-RELIGION-UI', { actualDrawer: true, nonFirstDisputedPRMarriage: true, reciprocalLoss: true, foreignAreaInfluence: true,
            marriageDiscount: 1, selectedUnrest: true, privateChoices: true, replayAndForeignAnswerRejected: true, exactlyOneTurn: true });
        await host.close(); await guest.close();

        const S = table(); success(S.run({ t: 'stateReligion', religion: 'protestant' })); success(answer(S, 'resolve', { pick: ['france'] }));
        success(answer(S, 'resolve', { pick: ['FINLAND', 'FINLAND', 'FINLAND', 'WIELKOPOLSKA'] }));
        const mobile = await open({ width: 460, height: 920 }); await load(mobile, S); await pause(mobile);
        assert.equal(await mobile.locator('[data-content-target=pick]').count(), 4);
        assert.equal(await mobile.evaluate(() => EUGame3D.view.mats[0].prestige), -1);
        await mobile.screenshot({ path: path.join(output, 'relation-losses-saved-religion-mobile.png'), timeout: 90000 });
        assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
        await choose(mobile, ['SAXONY', 'SAXONY', 'SAXONY', 'BOHEMIA']); await choose(mobile, ['Österreich']);
        await mobile.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.equal(await mobile.evaluate(() => EUGame3D.view.mats[0].prestige), -1); assert.equal(await mobile.evaluate(() => EUGame3D.view.turn.seat), 1);
        assert.equal(await mobile.evaluate(() => EUGame3D.view.log.filter(l => l.kind === 'religion').length), 1);
        note('STATE-RELIGION-SAVED-MOBILE', { actualSaveLoad: true, completedChoiceNotReplayed: true, selectedRelocationAndUnrest: true, noOverflow: true });
        await mobile.close();

        const C = table(); C.s.areaFaiths.BOHEMIA = 'counter-reformed'; const counter = await open(); await load(counter, C); await pause(counter); await drawer(counter);
        const cf = counter.locator('[data-state-religion]'); await cf.locator('[data-state-faith]').selectOption('counter-reformed');
        await intent(counter, () => cf.locator('button[type=submit]').click()); await counter.waitForFunction(() => EUGame3D.view.turn.seat === 1);
        assert.deepEqual(await counter.evaluate(() => ({ adm: EUGame3D.view.mats[0].monarch.adm, prestige: EUGame3D.view.mats[0].prestige,
            stability: EUGame3D.view.mats[0].stability, marriageCount: EUGame3D.view.mats[0].marriages.length, capitalFaith: EUGame3D.view.religion.faiths.AUSTRIA })),
            { adm: 5, prestige: 1, stability: 1, marriageCount: 3, capitalFaith: 'counter-reformed' });
        note('COUNTER-REFORMATION-UI', { actualDrawer: true, threeADM: true, capitalToken: true, noOrdinaryPenalties: true }); await counter.close();

        const T = table(), m = T.s.mats[0]; m.alliances = ['venice']; m.marriages = ['venice'];
        m.influence = [{ area: 'VENETIA', value: 3 }, { area: 'LOMBARDY', value: 3 }, { area: 'FINLAND', value: 1 }];
        const ties = await open(); await load(ties, T); await pause(ties); await drawer(ties);
        const tf = ties.locator('[data-cut-ties]'); await tf.locator('[data-cut-influence=LOMBARDY]').check();
        await tf.locator('[data-cut-influence=LOMBARDY]').locator('xpath=ancestor::label').locator('[data-cut-count]').fill('1');
        await tf.locator('[data-cut-alliance=venice]').check();
        await intent(ties, () => tf.locator('[data-cut-submit]').click());
        assert.equal(await ties.locator('[data-content-target=pick]').count(), 4);
        assert.deepEqual(await ties.evaluate(() => EUGame3D.view.mats[0].alliances), ['venice']);
        assert.equal(await ties.evaluate(() => EUGame3D.view.mats[0].influence.find(r => r.area === 'LOMBARDY').value), 3);
        await ties.screenshot({ path: path.join(output, 'relation-losses-cut-ties.png'), timeout: 90000 });
        await choose(ties, ['VENETIA', 'VENETIA', 'VENETIA', 'LOMBARDY']); await ties.waitForFunction(() => !EUGame3D.view.eventResolution);
        assert.deepEqual(await ties.evaluate(() => ({ alliances: EUGame3D.view.mats[0].alliances, marriages: EUGame3D.view.mats[0].marriages,
            influence: EUGame3D.view.mats[0].influence, stability: EUGame3D.view.mats[0].stability, turn: EUGame3D.view.turn.seat })),
            { alliances: [], marriages: ['venice'], influence: [{ area: 'FINLAND', value: 1 }, { area: 'LOMBARDY', value: 1 }], stability: 1, turn: 0 });
        note('CUT-TIES-UI', { actualCheckboxesAndPartialCount: true, noMutationBeforeSelectedPenalty: true, fourCubeMarriageDiscount: true, truceAndMinorTurn: true });
        await ties.close();
    }

    assert.deepEqual(errors, []); note('PASS', { errors: 0 });
} catch (error) {
    console.error(error.stack); process.exitCode = 1;
    for (const [i, p] of pages.entries()) if (!p.isClosed()) {
        console.error('PAGE-STATE', await p.evaluate(() => ({ scenario: EUGame3D.view?.opts.scenario, phase: EUGame3D.view?.phase, pending: EUGame3D._pendingStart, rejections, toast: document.querySelector('#eu-toast')?.textContent })).catch(() => null));
        await p.screenshot({ path: path.join(output, `failure-${i}.png`), timeout: 90000 }).catch(() => {});
    }
} finally {
    for (const guests of fixtureGuests.values()) for (const guest of guests) guest.ws.close();
    fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify({ errors, notes }, null, 2)); await browser.close();
}
