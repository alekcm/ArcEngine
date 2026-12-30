import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
import { contentTable, plain } from './eu-content-support.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Game = require('../js/eu/EUGame3D.js');

function hudFixture() {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EULocaleRu.js', 'js/eu/EULocaleRuEvents.js', 'js/eu/EUI18n.js', 'js/eu/EUPresentation.js', 'js/eu/EUHud.js'], { document: { activeElement: null } });
    const hud = env.get('EUHud');
    const dialog = { open: false, showModal() { this.open = true; } };
    hud._els = { botFeed: { hidden: true, innerHTML: '' }, dialog, dialogBody: { innerHTML: '' } };
    hud._lobbyVisible = false;
    const view = { opts: { startYear: 1444 }, mats: { 0: { id: 'france', bot: false }, 1: { id: 'england', bot: true } }, seats: [{ seat: 0, name: 'Анна', realm: 'france' }, { seat: 1, name: 'Бот', realm: 'england' }] };
    return { hud, view, env };
}

test('private draw and keep card ids never appear in other projections', () => {
    const T = contentTable();
    T.s.log.push({ seq: 1, seat: 0, kind: 'draw', data: { seat: 0, count: 2, cards: ['SECRET-1', 'SECRET-2'] } });
    T.s.log.push({ seq: 2, seat: 0, kind: 'keep', data: { seat: 0, card: 'SECRET-1', paid: 3 } });
    T.s.log.push({ seq: 3, seat: 0, kind: 'bot', data: { card: '01', action: 'Event' } });
    const self = T.View.build(T.s, 0).log, other = T.View.build(T.s, 1).log;
    assert.deepEqual(plain(self.find(x => x.kind === 'draw').data.cards), ['SECRET-1', 'SECRET-2']);
    assert.equal(other.find(x => x.kind === 'draw').data.count, 2);
    assert.equal(other.find(x => x.kind === 'draw').data.cards, undefined);
    assert.equal(other.find(x => x.kind === 'keep').data.card, undefined);
    assert.equal(other.find(x => x.kind === 'bot').data.card, '01');
});

test('feed processes humans and bots including multiple entries of one sequence once', () => {
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    const v = { mats: { 0: { id: 'france' }, 1: { id: 'england', bot: true } }, log: [], seats: [] };
    Game._emitBotFeed(v);
    v.log.push({ seq: 1, seat: 0, kind: 'research', data: { idea: 'x' } }, { seq: 1, seat: 1, kind: 'bot', data: { card: '01' } }, { seq: 1, seat: 1, kind: 'bot', data: { cmd: {} } });
    Game._emitBotFeed(v); Game._emitBotFeed(v);
    assert.equal(shown.length, 1); assert.equal(shown[0].kind, 'research');
    v.log.push({ seq: 1, seat: 0, kind: 'event', data: {} }); Game._emitBotFeed(v); assert.equal(shown.length, 2);
});

test('event option and applied city are shown as independent clickable controls', () => {
    const { hud, view } = hudFixture();
    const row = { seq: 1, seat: 0, kind: 'event', data: { event: '404-2', title: 'The French Revolution', option: 'B', steps: [{ op: 'develop', targets: ['0:Paris'] }] } };
    const entry = hud.formatLogEntry(row, view.seats, view);
    assert.match(entry.detailHtml, /Текст события/); assert.match(entry.detailHtml, /data-map-kind="city"/); assert.match(entry.detailHtml, /Paris/);
    hud.pushBotFeed(entry);
    const html = hud._els.botFeed.innerHTML;
    assert.match(html, /Франция/); assert.match(html, /data-log-seq="1"/); assert.doesNotMatch(html, /Текст события/); assert.match(html, /data-activity-dismiss/);
    assert.doesNotMatch(html, /<button[^>]*>[^<]*<button/);
    hud._dismissActivity('1'); assert.equal(hud._els.botFeed.hidden, true);
});

test('research link opens the real localized idea text', () => {
    const { hud, view, env } = hudFixture();
    const face = env.get('EU_DATA').ideas.ideas[0];
    const entry = hud.formatLogEntry({ seat: 0, kind: 'research', data: { idea: face.title } }, view.seats, view);
    assert.match(entry.detailHtml, /data-activity-idea=/);
    hud.openActivityIdea(face.title); assert.equal(hud._els.dialog.open, true);
    assert.match(hud._els.dialogBody.innerHTML, new RegExp(face.id));
    assert.ok(hud._els.dialogBody.innerHTML.length > 100);
});

test('bot cards do not expose machine details in a notice', () => {
    const { hud, view } = hudFixture();
    const entry = hud.formatLogEntry({ seat: 1, kind: 'bot', data: { action: 'Military', card: '02', paid: 1 } }, view.seats, view);
    assert.doesNotMatch(entry.detailHtml, /Карта бота|Направление|сила/); assert.doesNotMatch(entry.headline, /Military/);
});

test('live recruit, movement, colonization and appointments enter the feed', () => {
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    const v = { mats: { 0: { id: 'france' }, 1: { id: 'england', bot: true } }, log: [], seats: [] }; Game._emitBotFeed(v);
    for (const [i, kind] of ['bot', 'move', 'colonize', 'appoint', 'war', 'displayAction', 'rulerChange', 'characterDeath'].entries())
        v.log.push({ seq: i + 1, seat: 1, kind, data: kind === 'bot' ? { action: 'Recruit' } : {} });
    Game._emitBotFeed(v); assert.deepEqual(shown.map(r => r.kind), ['bot', 'move', 'colonize', 'appoint', 'war', 'displayAction', 'rulerChange', 'characterDeath']);
});

test('card links expose hover text and a readable dialog for played and reusable effects', () => {
    const { hud, view } = hudFixture();
    for (const kind of ['playCard', 'displayAction']) {
        const entry = hud.formatLogEntry({ seat: 0, kind, data: { card: 'MIL-05-1', action: 'innovation', uses: 2, targetDetails: ['MIL-IDEA-01'] } }, view.seats, view);
        assert.match(entry.detailHtml, /data-activity-card="MIL-05-1"/); assert.match(entry.detailHtml, /title="/);
        if (kind === 'displayAction') assert.match(entry.detailHtml, /Военные инновации/);
    }
    hud.openActivityCard('MIL-05-1'); assert.equal(hud._els.dialog.open, true); assert.match(hud._els.dialogBody.innerHTML, /MIL-05-1/);
});

test('notices are collapsible and journal projects 400 entries to reconnecting players', () => {
    const { hud, view } = hudFixture();
    for (let i = 0; i < 12; i++) hud.pushBotFeed(hud.formatLogEntry({ seat: 0, kind: 'colonize', data: { area: 'NEW ENGLAND' } }, view.seats, view));
    assert.equal((hud._els.botFeed.innerHTML.match(/<article/g)||[]).length,2); assert.equal(hud._botFeedItems.length, 12); assert.match(hud._els.botFeed.innerHTML, /data-activity-toggle/);
    hud._activityCollapsed = true; hud._drawBotFeed(); assert.doesNotMatch(hud._els.botFeed.innerHTML, /<article/);
    hud._activityCollapsed = false; hud._drawBotFeed(); assert.match(hud._els.botFeed.innerHTML, /<article/);
    const T = contentTable(); T.s.log = Array.from({ length: 400 }, (_, i) => ({ seq: i + 1, seat: 0, kind: 'pass', data: {} }));
    assert.equal(T.View.build(T.s, 1).log.length, 400);
});

test('actual death and interregnum are distinct public notifications; a rejected command creates neither', () => {
    const T = contentTable(['castile', 'france']); const mat = T.s.mats[0];
    mat.ruler.mortality = 'квадрат'; mat.ruler.illHealth = 1; const old = mat.ruler.name;
    const card = T.get('EU_DATA').events.cards.find(c => c.id === '11A-4');
    T.R.add('testMortalityFeed', { fields: { fail: 'bool?' }, apply(state, cmd) { T.R.secondary(state, card, 0, {}); return cmd.fail ? { ok: false, reason: 'test rollback' } : { ok: true }; } });
    assert.equal(T.run({ t: 'testMortalityFeed', fail: true }).ok, false);
    assert.equal(T.s.log.some(x => x.kind === 'characterDeath'), false);
    assert.equal(T.run({ t: 'testMortalityFeed' }).ok, true);
    const death = T.s.log.find(x => x.kind === 'characterDeath'), change = T.s.log.find(x => x.kind === 'rulerChange');
    assert.equal(death.data.name, old); assert.equal(death.data.role, 'ruler'); assert.equal(death.seat, 0);
    assert.equal(change.data.interregnum, true); assert.equal(change.data.previous, old); assert.equal(change.data.ruler, null);
    const { hud, view } = hudFixture(); const notice = hud.formatLogEntry(change, view.seats, view);
    assert.match(notice.headline, /МЕЖДУЦАРСТВИЕ/); assert.match(notice.detail, /1\/1\/1/);
});

test('real multi-use card command records its public card and selected action', () => {
    const T = contentTable(['france', 'england']); const m = T.s.mats[0];
    m.display = [{ id: 'MIL-05-1', uses: 4, used: 0 }]; m.monarch.mil = 5; m.manpowerExhausted = 3;
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    Game._emitBotFeed(T.View.build(T.s, 1));
    const result = T.run({ t: 'useDisplay', id: 'MIL-05-1', reward: 'manpower' });
    assert.equal(result.ok, true, result.reason);
    const row = T.s.log.find(x => x.kind === 'displayAction'); assert.equal(row.data.card, 'MIL-05-1'); assert.equal(row.data.action, 'manpower');
    Game._emitBotFeed(T.View.build(T.s, 1)); assert.ok(shown.some(item => item.kind === 'displayAction' && item.data.card === 'MIL-05-1'));
});

test('a bot really colonizes, and the resulting authority log reaches the feed', () => {
    const T = contentTable(['castile', 'france']), m = T.s.mats[0];
    m.bot = true; m.botPower = 5; m.botSpent = 0; m.botChart = 'colonize'; m.colonists = 3; m.claims = ['NEW ENGLAND']; m.ideas = ['DIP-IDEA-08'];
    m.armies = ['BAY OF BISCAY', 'EASTERN ATLANTIC', 'NORTHWESTERN ATLANTIC'].map(where => ({ where, units: [{ type: 'lightShip', count: 1 }] }));
    m.units = m.armies.flatMap(a => a.units.map(u => ({ ...u, where: a.where })));
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    Game._emitBotFeed(T.View.build(T.s, 1));
    const result = T.run({ t: 'botTurn' }); assert.equal(result.ok, true, result.reason);
    assert.ok(m.colonies.some(c => c.area === 'NEW ENGLAND'));
    Game._emitBotFeed(T.View.build(T.s, 1)); assert.ok(shown.some(r => r.kind === 'colonize' && r.data.area === 'NEW ENGLAND'));
    const { hud, view } = hudFixture();
    const f = hud.formatLogEntry(shown.find(r => r.kind === 'colonize'), view.seats, view);
    assert.match(f.headline, /Колонизировал/); assert.match(f.detailHtml, /data-map-kind=/);
});

test('leader assigned inside another procedure is recorded, with location and without false deaths', () => {
    const T = contentTable(['france', 'england']);
    T.R.add('testLeaderFeed', { fields: {}, apply(state) { state.mats[0].general = { name: 'Example', where: 'ILE DE FRANCE' }; return { ok: true }; } });
    assert.equal(T.run({ t: 'testLeaderFeed' }).ok, true);
    const log = T.s.log.find(r => r.kind === 'leaderChange');
    assert.equal(log.data.name, 'Example'); assert.equal(log.data.where, 'ILE DE FRANCE');
    assert.equal(T.s.log.some(r => r.kind === 'characterDeath'), false);
});

test('journal retains separate identical actions rather than collapsing repeated moves', () => {
    const { hud, view } = hudFixture(); const logEl = { innerHTML: '' };
    hud.root = { querySelector: selector => selector === '[data-log]' ? logEl : null };
    view.log = Array.from({ length: 2 }, (_, i) => ({ seq: i + 1, at: '1.1', seat: 1, kind: 'bot', data: { action: 'Recruit', where: 'ILE DE FRANCE', units: 1 } }));
    hud._renderLog(view, view.seats); assert.equal((logEl.innerHTML.match(/Набор войск/g) || []).length, 2);
});


test('own actions, retained cards, bot draws and end turns do not notify', () => {
    const shown=[]; Game.hud={formatLogEntry:r=>r,pushBotFeed:r=>shown.push(r)}; Game._feedSeen=null; Game._lastLogSeq=0; Game.playerSeat=0;
    const v={you:{seat:0}, mats:{0:{id:'france'},1:{id:'england',bot:true}},seats:[],log:[]}; Game._emitBotFeed(v);
    v.log.push({seq:1,seat:0,kind:'move',data:{}},{seq:2,seat:1,kind:'keep',data:{}},{seq:3,seat:1,kind:'draw',data:{}},{seq:4,seat:1,kind:'bot',data:{card:'01'}},{seq:5,seat:1,kind:'bot',data:{action:'EndChart'}},{seq:6,seat:1,kind:'core',data:{area:'JUTLAND'}});
    Game._emitBotFeed(v); assert.deepEqual(shown.map(r=>r.kind),['core']);
});


test('core notification has a location link and a glossary term on one visual line', () => {
    const {hud,view}=hudFixture();
    const f=hud.formatLogEntry({seat:1,kind:'bot',data:{action:'Core',area:'JUTLAND'}},view.seats,view);
    assert.equal(f.term,'core'); assert.match(f.detailHtml,/щитовой/); assert.match(f.detailHtml,/data-map-kind=/);
    hud.pushBotFeed(f); assert.match(hud._els.botFeed.innerHTML,/data-term="core"[^>]*>щитовой/); assert.doesNotMatch(hud._els.botFeed.innerHTML, /class="activity-term"/); assert.doesNotMatch(hud._els.botFeed.innerHTML,/<div class="activity-detail"/);
});


test('notifications pause on hover, fade after ten seconds and keep the journal', () => {
    const {hud,view,env}=hudFixture(), scheduled=[]; let now=0;
    env.ctx.Date={now:()=>now};
    env.ctx.setTimeout=(fn,ms)=>{ const timer={fn,ms,at:now+ms}; scheduled.push(timer); return timer; };
    env.ctx.clearTimeout=timer=>{ if(timer) timer.cancelled=true; };
    const advance=ms=>{ const until=now+ms; for (;;) { const timer=scheduled.filter(t=>!t.cancelled && t.at<=until).sort((a,b)=>a.at-b.at)[0]; if(!timer) break; now=timer.at; timer.cancelled=true; timer.fn(); } now=until; };
    view.log=[{seq:1,seat:1,kind:'move',data:{}}];
    hud.pushBotFeed(hud.formatLogEntry(view.log[0],view.seats,view));
    assert.equal(scheduled[0].ms,10000); advance(4000);
    const article={dataset:{activityItem:'1'},closest:()=>article};
    const outside={closest:()=>null};
    hud._activityPointer({target:article,relatedTarget:outside},true);
    advance(20000); assert.equal(hud._botFeedItems.length,1);
    const tip={contains:node=>node===tipNode}, tipNode={closest:()=>null}; hud._els.codexTip=tip; hud._tipAnchor=article;
    hud._activityPointer({target:article,relatedTarget:tipNode},false);
    advance(2000); assert.equal(hud._botFeedItems.length,1);
    hud._activityPointer({target:tipNode,relatedTarget:outside},false);
    advance(5999); assert.equal(hud._botFeedItems[0].fading,false);
    advance(1); assert.equal(hud._botFeedItems[0].fading,true); assert.equal(hud._botFeedItems.length,1);
    advance(349); assert.equal(hud._botFeedItems.length,1);
    advance(1); assert.equal(hud._botFeedItems.length,0); assert.equal(view.log.length,1);
});

test('pending event links open its full card and repeated waiting entries notify once', () => {
    const {hud,view}=hudFixture();
    const row={seq:1,seat:1,kind:'eventPending',data:{event:'404-2',seat:0}};
    const entry=hud.formatLogEntry(row,view.seats,view);
    assert.match(entry.detailHtml,/data-activity-event="404-2"/);
    hud.openActivityEvent('404-2'); assert.equal(hud._els.dialog.open,true);
    assert.ok(hud._els.dialogBody.innerHTML.length>100);
    const shown=[]; Game.hud={formatLogEntry:r=>r,pushBotFeed:r=>shown.push(r)}; Game._feedSeen=null; Game._lastLogSeq=0; Game.playerSeat=0;
    const v={you:{seat:0},mats:view.mats,seats:view.seats,log:[]}; Game._emitBotFeed(v);
    v.log.push(row,{...row,seq:2}); Game._emitBotFeed(v);
    assert.equal(shown.length,1);
    v.log.push({seq:3,seat:1,kind:'event',data:{}},{...row,seq:4}); Game._emitBotFeed(v);
    assert.equal(shown.filter(x=>x.kind==='eventPending').length,2);
});

test('activity feed moves below the measured banner and adapts when it is hidden', () => {
    const {hud}=hudFixture(); hud._els.botFeed.style={}; hud._els.guide={hidden:false,getBoundingClientRect:()=>({bottom:220})};
    hud._positionActivityFeed(); assert.equal(hud._els.botFeed.style.top,'228px');
    hud._els.guide.hidden=true; hud._positionActivityFeed(); assert.equal(hud._els.botFeed.style.top,'96px');
});

test('invitation joins the room in the URL and ignores malformed codes', () => {
    const previousLocation=globalThis.location, previousNet=globalThis.EUNet;
    const joins=[];
    try {
        globalThis.EUNet={join:(code,name)=>joins.push({code,name})};
        globalThis.location={href:'https://example.test/game?room=ab23'};
        Game.hud={_els:{lobbyCode:{value:''}},lobbyName:()=> 'Анна',toast:()=>{}};
        Game.client={}; Game.view=null; Game._joinInvitation();
        assert.deepEqual(joins,[{code:'AB23',name:'Анна'}]);
        assert.equal(Game.hud._els.lobbyCode.value,'AB23');
        globalThis.location.href='https://example.test/game?room=wrong'; Game._joinInvitation();
        assert.equal(joins.length,1);
    } finally { globalThis.location=previousLocation; globalThis.EUNet=previousNet; }
});

test('nested bot research produces only one notice without hiding later research', () => {
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    const v = { mats: { 0: { id: 'france' }, 1: { id: 'england', bot: true } }, you: { seat: 0 }, log: [], seats: [] };
    Game._emitBotFeed(v);
    v.log.push({ seq: 10, seat: 1, kind: 'research', data: { idea: 'Exploration' } },
        { seq: 11, seat: 1, kind: 'bot', data: { action: 'Research', researched: { idea: 'Exploration' } } });
    Game._emitBotFeed(v); Game._emitBotFeed(v);
    assert.deepEqual(shown.map(r => r.kind), ['research']);
    v.log.push({ seq: 20, seat: 1, kind: 'research', data: { idea: 'Exploration' } });
    Game._emitBotFeed(v); assert.equal(shown.length, 2);
});

test('war notice identifies the recorded claim and its area', () => {
    const { hud, view } = hudFixture();
    const e = hud.formatLogEntry({ seat: 1, kind: 'war', data: { realm: 'france', casus: true, casusReason: { type: 'claim', area: 'SEINE' } } }, view.seats, view);
    assert.match(e.detail, /претензия/); assert.match(e.detailHtml, /data-map-kind="area"/);
});

test('real bot research is emitted once', () => {
    const T = contentTable(['france', 'england']);
    T.s.mats[0].bot = true; T.s.mats[0].botChart = 'idea';
    const book = T.R.displayOf(T.s);
    const idea = ['adm', 'dip', 'mil'].flatMap(d => book.display[d] || []).find(id => !(book.researched[id] || []).includes(0));
    assert.ok(idea);
    const shown = []; Game.hud = { formatLogEntry: row => row, pushBotFeed: row => shown.push(row) }; Game._feedSeen = null; Game._lastLogSeq = 0;
    Game._emitBotFeed(T.View.build(T.s, 1));
    const result = T.run({ t: 'botResearch', idea }); assert.equal(result.ok, true, result.reason);
    Game._emitBotFeed(T.View.build(T.s, 1));
    assert.equal(shown.filter(r => r.kind === 'research' || r.kind === 'bot' && r.data.action === 'Research').length, 1);
});

test('actual war log preserves the area that justified the claim', () => {
    const T = contentTable(['france', 'england']);
    const mat = T.s.mats[0], target = T.s.mats[1];
    const area = target.towns[0].area;
    mat.claims = [area]; mat.casusBelli = []; mat.cores = []; mat.marriages = []; mat.ideas = [];
    mat.monarch.mil = 10; mat.interregnum = false;
    const result = T.run({ t: 'declareWar', realm: target.id });
    assert.equal(result.ok, true, result.reason);
    const row = T.s.log.findLast(r => r.kind === 'war');
    assert.deepEqual(plain(row.data.casusReason), { type: 'claim', area });
});

test('bot units off the map are called reserve and deployment is not an ordinary march', () => {
    const {hud,view} = hudFixture();
    const recruit = hud.formatLogEntry({seat:1, kind:'bot', data:{action:'Recruit', where:'NOT ON MAP', units:1}}, view.seats, view);
    assert.match(recruit.headline, /армии вне карты/); assert.doesNotMatch(recruit.detailHtml, /NOT ON MAP/);
    const move = hud.formatLogEntry({seat:1, kind:'bot', data:{action:'March', from:'NOT ON MAP', to:'JUTLAND', units:1}}, view.seats, view);
    assert.match(move.headline, /армию на карте/); assert.doesNotMatch(move.detailHtml, /NOT ON MAP/);
});

test('actual bot off-map recruit and deployment have readable notices', () => {
    const T = contentTable(['france','england']), m = T.s.mats[0];
    m.bot = true; m.botPower = 10; m.botSpent = 0; m.manpowerAvailable = 4;
    m.armies = [{id:'off',where:'NOT ON MAP',onMap:false,units:[{type:'infantry',count:1}]}];
    m.units = [{type:'infantry',count:1,where:'NOT ON MAP'}];
    const r = T.run({t:'botRecruit', count:1, cost:0}); assert.equal(r.ok,true,r.reason);
    const recruit = T.s.log.findLast(x=>x.kind==='bot' && x.data.action==='Recruit');
    const area = m.towns[0].area;
    const moved = T.run({t:'botMarch',from:'NOT ON MAP',to:area,place:true}); assert.equal(moved.ok,true,moved.reason);
    const march = T.s.log.findLast(x=>x.kind==='bot' && x.data.action==='March');
    const {hud,view} = hudFixture();
    const a=hud.formatLogEntry(recruit,view.seats,view), b=hud.formatLogEntry(march,view.seats,view);
    assert.match(a.headline,/армии вне карты/); assert.match(b.headline,/армию на карте/);
    assert.doesNotMatch(a.detailHtml+b.detailHtml,/NOT ON MAP/);
});


test('court projection includes mortality of appointed and hand characters', () => {
    const T = contentTable(), mat = T.s.mats[0];
    mat.advisors = [{name:'Advisor',type:'adm',skill:1,upkeep:1,mortality:'круг'}];
    mat.general = {name:'General',mortality:'крест'};
    const court = T.View.build(T.s,0).characters;
    assert.equal(court.advisors[0].mortality,'круг');
    assert.equal(court.general.mortality,'крест');
});

test('claiming a milestone refreshes the feed with its resource reward, not mission steps', () => {
    const { hud, view } = hudFixture();
    for (const reward of [{ ducats: 5 }, { power: 'adm', amount: 2 }]) {
        const entry = hud.formatLogEntry({ seat: 0, kind: 'milestone', data: { title: 'Full Cabinet', prestige: 3, reward } }, view.seats, view);
        assert.match(entry.detailHtml, /eu-tok-prestige[^>]*><b>\+3<\/b><svg/);
        assert.match(entry.detailHtml, reward.ducats ? /eu-tok-ducat[^>]*><b>\+5<\/b><svg/ : /eu-tok-adm[^>]*><b>\+2<\/b><svg/);
    }
});

test('personal mortality alerts come from committed results, once per character, not from replacements or replayed history', () => {
    const T = contentTable(['castile','france']), mat = T.s.mats[0], other = T.s.mats[1];
    for (const m of [mat, other]) m.ruler.mortality = 'круг';
    mat.advisors = [{name:'A', mortality:'квадрат', illHealth:0}, {name:'B', mortality:'квадрат', illHealth:1}];
    other.general = {name:'C', mortality:'квадрат', illHealth:1};
    const card = T.get('EU_DATA').events.cards.find(c => c.id === '11A-4');
    T.R.add('testHealthNotice', { fields: { fail:'bool?' }, apply(state,cmd) {
        T.R.secondary(state,card,1,{}); return cmd.fail ? {ok:false,reason:'rollback'} : {ok:true};
    }});
    const seen = [], client = Object.assign(Object.create(Game), { _feedSeen:null, hud:{ showMortalityNotice:(dead,d) => seen.push([dead,d.name]) } });
    const sync = () => client._emitBotFeed(T.View.build(T.s,0));
    sync(); assert.equal(T.run({t:'testHealthNotice',fail:true}).ok,false); sync(); assert.deepEqual(seen,[]);
    assert.equal(T.run({t:'testHealthNotice'}).ok,true); sync(); sync();
    assert.deepEqual(seen,[[false,'A'],[true,'B']]);
    client._feedSeen = null; sync(); assert.equal(seen.length,2);
});

test('death alert is assertive, longer lived, and does not replace another character’s alert', () => {
    const nodes = [], timers = [];
    const document = { createElement: () => ({ setAttribute(k,v){ this[k]=v; }, remove(){nodes.splice(nodes.indexOf(this),1);} }) };
    const env = loadScripts(['js/eu/EUI18n.js','js/eu/EUPresentation.js','js/eu/EUHud.js'], { document, setTimeout:(fn,ms)=>timers.push({fn,ms}) });
    const hud = env.get('EUHud'); hud._els = {mortalityNotices:{ appendChild:el=>nodes.push(el), prepend:el=>nodes.unshift(el), get childElementCount(){return nodes.length;} }};
    hud.showMortalityNotice(false,{role:'general',name:'Иван'}); hud.showMortalityNotice(true,{role:'advisors',name:'Анна'});
    assert.deepEqual(nodes.map(n=>n.role), ['alert','status']); assert.match(nodes[0].innerHTML,/персонаж умер.*Советник · Анна/); assert.match(nodes[1].innerHTML,/жетон смертности.*Генерал · Иван/);
    assert.ok(timers[1].ms > timers[0].ms); timers[0].fn(); assert.equal(nodes.length,1); assert.equal(hud._els.mortalityNotices.hidden,false);
    timers[1].fn(); assert.equal(hud._els.mortalityNotices.hidden,true);
});

test('rebel reports follow the affected realm, not the seat which advanced the shared phase', () => {
    const T = contentTable(['france', 'england']);
    const steps = (who, province) => [
        {op:'rebelDice', who, rolls:[{province,result:'nothing'}]},
        {op:'rebelResult', who, rolledFor:province, result:'nothing'}];
    const fr = steps('france','Paris'), en = steps('england','London');
    T.s.log.push({kind:'peaceStep',seat:1,data:{step:'I',done:[...fr,...en]}},
        {kind:'ruleProcedure',seat:1,data:{conversion:{who:'france'},steps:fr}});
    for (const [seat, expected] of [[0,fr],[1,en],[-1,null]]) {
        const log = T.View.build(T.s,seat).log;
        assert.deepEqual(plain(log.findLast(r=>r.kind==='peaceStep')?.data.done || null),expected);
        assert.equal(log.some(r=>r.data?.conversion), seat===0);
    }
    T.s.log.push({kind:'peaceStep',seat:0,data:{step:'I',done:en}});
    assert.equal(T.View.build(T.s,0).log.filter(r=>r.kind==='peaceStep').length,1);
    assert.equal(T.s.log.at(-3).data.done.length,4);
});

test('each realm’s confirmed event decision stays in the journal, not the popup', async () => {
    const {beginEvent,finishChoices} = await import('./eu-content-support.mjs');
    const P = contentTable(['england','france']);
    for (const m of Object.values(P.s.mats)) { m.monarch.adm=6; m.monarch.mil=6; }
    beginEvent(P,'452B'); finishChoices(P,q=>q.seat===0?'0':'1');
    const row=P.s.log.find(r=>r.kind==='event');
    assert.equal(row.data.seat,0);
    const {hud}=hudFixture(), view=P.View.build(P.s,0);
    hud.pushBotFeed(hud.formatLogEntry(row,view.seats,view));
    const html=hud._els.botFeed.innerHTML;
    assert.match(html,/data-activity-event="452B"/);
    assert.doesNotMatch(html,/Заплатить/);
    assert.match(hud.formatLogEntry(row,view.seats,view).detailHtml,/data-map-id="england"[\s\S]*?Заплатить[\s\S]*?data-map-id="france"[\s\S]*?стабильности[\s\S]*?беспорядки/);
    assert.equal(hud._botFeedItems[0].timer,null);
});

test('face-down cards disclose when, but not which card, will be revealed', () => {
    const P=contentTable(['england','france']);
    P.s.eventDisplay=['101-1','102-1','103-1','104-1','105-1'].map(id=>({id,faceUp:false}));
    P.s.mats[1].missionsPending=2;
    const cards=()=>P.R.eventRow(P.s).cards;
    assert.deepEqual(plain(cards().map(c=>c.revealAfter)),['missions','missions','missions',1,2]);
    assert.ok(cards().every(c=>c.id===null && !c.title));
    delete P.s.mats[1].missionsPending;P.R.revealStartingEvents(P.s);
    assert.deepEqual(plain(cards().slice(3).map(c=>c.revealAfter)),[1,2]);
});

test('played events keep each public decision independently of the journal, until the next deal', async () => {
    const {beginEvent,finishChoices} = await import('./eu-content-support.mjs');
    const P=contentTable(['england','france']);
    for(const m of Object.values(P.s.mats)){m.monarch.adm=6;m.monarch.mil=6;}
    beginEvent(P,'452B'); finishChoices(P,q=>q.seat===0?'0':'1');
    const records=()=>plain(P.View.build(P.s,1).events.played);
    const [played]=records(); assert.equal(played.realm,'england');
    assert.deepEqual(played.choices.map(c=>c.realm),['england','france']);
    assert.match(played.choices[0].label,/Заплатить/); assert.match(played.choices[1].label,/стабильности/);
    delete P.s.roundEventHistory; assert.deepEqual(records(),[played]); // Older save.
    P.s.roundEventHistory=[played]; P.s.log=[]; assert.deepEqual(records(),[played]);
    P.R.dealEvents(P.s); assert.deepEqual(records(),[]);
});

test('botEvent journals the Polish succession picked by France once, including after restoring an older save', () => {
    const P = contentTable(['france','poland','england']), s = P.s;
    s.mats[0].bot = s.mats[1].bot = true;
    s.eventDisplay = [{id:'107-1',faceUp:true,ducats:2}];
    assert.equal(P.run({t:'botEvent'}).ok,true);
    const logs = s.log.filter(e => e.kind === 'event' && e.data.event === '107-1');
    assert.equal(logs.length,1);
    assert.equal(s.roundEventHistory.length,1);
    const read = () => plain(P.View.build(s,2).events.played);
    const expected = read(); assert.equal(expected[0].realm,'france'); assert.equal(expected[0].ducats,2);
    s.roundEventHistory.push(plain(expected[0]));
    assert.deepEqual(read(),expected);
    s.log.push(plain(logs[0])); delete s.roundEventHistory;
    assert.deepEqual(read(),expected);
});

test('Comet reports actual replacements, not nested menus, in the notice and the journal', async () => {
    const {beginEvent, finishChoices} = await import('./eu-content-support.mjs');
    const P = contentTable(['muscovy','france']); P.s.turn.age = 2;
    beginEvent(P,'21A-1','A'); finishChoices(P,q => q.choices.find(c=>c.id==='yes')?.id);
    const row = P.s.log.findLast(r=>r.kind==='event');
    assert.equal(row.data.steps.filter(s=>s.op==='cardSwap').length,3);
    assert.ok(row.data.decisions.every(d=>!d.label?.includes(' / ')));
    // No invented replacement for an older save, and no old menu as a decision.
    row.data.decisions.push({seat:0,label:'Idea one / Idea two / Unselected third idea'});
    const {hud,view} = hudFixture(); const entry = hud.formatLogEntry(row,view.seats,view);
    hud.pushBotFeed(entry);
    assert.match(hud._els.botFeed.innerHTML,/Заменено карт: 3/);
    assert.doesNotMatch(hud._els.botFeed.innerHTML,/event-result-row|Unselected third idea/);
    { const html = entry.detailHtml;
        assert.doesNotMatch(html,/Unselected third idea/);
        assert.match(html,/Все игроки: −1 стабильность/);
        assert.equal((html.match(/class="event-result-row">Идея:/g)||[]).length,3);
        assert.match(html,/<\/section>/);
    }
});

test('all catalogue events use a compact notice independent of their printed text or menus', () => {
    const {hud,env,view} = hudFixture(), cards=env.get('EU_DATA').events.cards;
    assert.ok(cards.length >= 431);
    for (const card of cards) {
        const row={seat:0,kind:'event',data:{event:card.id,steps:[],option:card.options?.[0]?.key,
            decisions:[{seat:0,label:'MENU-ONE / MENU-TWO / MENU-THREE'}],
            boardChanges:[{kind:'claim',who:'france',target:'SAXONY',from:null,to:true}]}};
        const entry=hud.formatLogEntry(row,view.seats,view);
        assert.match(entry.eventNotice.title,/data-activity-event=/,card.id);
        assert.equal(entry.eventNotice.summary,'Претензии: Саксония',card.id);
        assert.doesNotMatch(entry.detailHtml,/MENU-ONE/,card.id);
    }
});

test('recorded results drive unrelated scripted and collective event notices, including resumed games', async () => {
    const {beginEvent,finishChoices}=await import('./eu-content-support.mjs');
    const {hud}=hudFixture();
    for (const [event,option,expected] of [['23A-1',null,/Протестантизм/],['21A-2','A',/Контрреформация/],
        ['155B',null,/Заменено карт: 1/],['207-1','B',/Претензии/],['452B',null,/УПР|ВОЕН|стабильность/]]) {
        const P=contentTable(['austria','france','poland']); P.s.turn.age=2;
        beginEvent(P,event,option || undefined);
        if (P.s.contentEvent) P.s=P.State.fromSave(P.State.toSave(P.s)).state;
        // The fixture command runner closes over the original table.
        P.run=(cmd,seat=0)=>P.R.apply(P.s,cmd,{seat});
        finishChoices(P);
        const row=P.s.log.findLast(r=>r.kind==='event'), view=P.View.build(P.s,0);
        assert.match(hud.formatLogEntry(row,view.seats,view).eventNotice.summary,expected,event);
        assert.ok(!JSON.stringify(row.data).includes('noticeBefore'));
    }
});

test('old swap receipts still work; unpicked mortality is not the result of the taken card', () => {
    const {hud,view}=hudFixture();
    const notice = data => hud.formatLogEntry({kind:'event',seat:0,data},view.seats,view).eventNotice.summary;
    assert.equal(notice({event:'21A-1',steps:[{op:'cometSwap',kind:'idea',from:'A',to:'B'}]}),'Заменено карт: 1');
    assert.equal(notice({event:'452B',boardChanges:[],ownSecondaryCount:0,secondary:[{symbol:'mortality',died:[{who:'Unrelated ruler'}]}]}),'Событие завершено');
});
