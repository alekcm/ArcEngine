// EU4: the transport around the rules — rooms, seats, the single command road,
// per-seat views and exact undo. The server is started as a real process on a
// free port, because half of what is checked here (binding, upgrades, sockets)
// only exists in a running server.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT } from './browser-scripts.mjs';
import { page as browserPage } from './eu-page.mjs';

let child = null;
let PORT = 0;
const URL_HTTP = () => `http://127.0.0.1:${PORT}`;
const URL_WS = () => `ws://127.0.0.1:${PORT}/eu`;

/** A port nobody is listening on: bind 0, read it, let go. */
function freePort() {
    return new Promise((res, rej) => {
        const srv = net.createServer();
        srv.on('error', rej);
        srv.listen(0, '127.0.0.1', () => {
            const port = srv.address().port;
            srv.close(() => res(port));
        });
    });
}

before(async () => {
    PORT = await freePort();
    child = spawn(process.execPath, [path.join(ROOT, 'tools', 'eu-server.mjs'), '--port=' + PORT, '--host=127.0.0.1'],
        { cwd: ROOT, stdio: 'ignore' });
    // Wait for the HTTP port to answer, then for the socket to be up.
    const t0 = Date.now();
    for (;;) {
        try {
            const r = await fetch(URL_HTTP() + '/eu/status');
            if (r.ok) break;
        } catch { /* not up yet */ }
        if (Date.now() - t0 > 8000) throw new Error('сервер не поднялся');
        await new Promise(r => setTimeout(r, 60));
    }
});

after(() => { if (child) child.kill(); });

/** A tiny client: every message is queued, `next` waits for the first of a kind. */
function client() {
    const ws = new WebSocket(URL_WS());
    let n = 0;
    const queue = [];
    const waiters = [];
    ws.addEventListener('message', e => {
        queue.push(JSON.parse(e.data));
        for (const w of waiters.slice()) w();
    });
    const api = {
        ws,
        open: () => new Promise(r => (ws.readyState === 1 ? r() : ws.addEventListener('open', () => r()))),
        send: o => ws.send(JSON.stringify(o)),
        /** Resolves with the next message (optionally of one type), 3 s guard. */
        next: (want) => new Promise((res, rej) => {
            const timer = setTimeout(() => {
                const i = waiters.indexOf(check);
                if (i >= 0) waiters.splice(i, 1);
                rej(new Error('нет сообщения ' + want));
            }, 3000);
            const check = () => {
                const i = queue.findIndex(m => !want || m.t === want);
                if (i < 0) return;
                clearTimeout(timer);
                const at = waiters.indexOf(check);
                if (at >= 0) waiters.splice(at, 1);
                res(queue.splice(i, 1)[0]);
            };
            waiters.push(check);
            check();
        }),
        /**
         * Send a command and wait for its own answer: `ack` (accepted, with the
         * resulting seq) or `rejected` with a reason. Every send is numbered, so
         * the answer is matched — not guessed from broadcast order.
         */
        act: async (cmd) => {
            n += 1;
            api.send({ t: 'intent', n, cmd });
            // The server broadcasts the new view first, then acks: the last view seen
            // before the ack is exactly the state this command produced.
            let view = null;
            for (;;) {
                const m = await api.next();
                if (m.t === 'view') { view = m.view; continue; }
                if ((m.t === 'ack' || m.t === 'rejected') && m.n === n) {
                    return m.t === 'ack' ? { ok: true, ack: m, view } : { ok: false, reason: m.message };
                }
            }
        },
        /**
         * The view that belongs to an accepted command: the one broadcast right
         * after its ack. Views that were queued earlier are stale and dropped, so
         * a test never reads a table from before its own command.
         */
        /** The view for a finished action: the one act() saw, or the next one. */
        viewAfter: async (ack, seen) => {
            if (seen) return seen;
            for (;;) {
                const m = await api.next();
                if (m.t === 'view' && (!ack || m.view.seq >= ack.seq)) return m.view;
            }
        },
        close: () => ws.close(),
    };
    return api;
}

async function loadLobby(host, save) {
    host.send({t:'load', save});
    let ack; do { ack = await host.next('ack'); } while (ack.cmd !== 'load');
}
async function sit(player, seat) {
    for (const cmd of [{t:'chooseResumeSeat', seat}, {t:'setReady', ready:true}]) {
        const result = await player.act(cmd);
        assert.ok(result.ok, result.reason);
    }
}
async function resumeFixture(P, ...players) {
    await loadLobby(players[0], P.State.toSave(P.s));
    for (const [i, player] of players.entries()) await sit(player, i);
}

/** After an accepted command the server broadcasts a view: wait for that one. */
function fresh(c, res) {
    return c.viewAfter(res && res.ack, res && res.view);
}

test('сервер: статус, раздача страницы, запрет выхода за корень', async () => {
    const st = await (await fetch(URL_HTTP() + '/eu/status')).json();
    assert.equal(st.ok, true);
    assert.ok(Array.isArray(st.rooms));
    const page = await fetch(URL_HTTP() + '/');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    // The root page is the connected 3D client; no separate tabular panel is loaded.
    const html = await page.text();
    assert.match(html, /id="world3d"/);
    assert.match(html, /js\/eu\/EUNet\.js/);
    assert.match(html, /js\/eu\/EUClient\.js/);
    assert.match(html, /js\/eu\/EUGame3D\.js/);
    assert.doesNotMatch(html, /EUApp\.js|overlay\.css|eu-overlay/);
    const escape = await fetch(URL_HTTP() + '/../../etc/passwd');
    assert.notEqual(escape.status, 200);
});

test('лобби: два места, занятая держава отклоняется, старт только у хозяина', async () => {
    const a = client();
    await a.open();
    a.send({ t: 'create', name: 'Аня' });
    const joinedA = await a.next('joined');
    assert.equal(joinedA.seat, 0);
    const code = joinedA.code;
    const first = await a.next('view');
    assert.equal(first.view.you.role, 'host');
    assert.ok(first.view.actions.includes('start'));
    const browserState = browserPage().State.create();
    assert.equal(first.view.opts.startYear, browserState.opts.startYear);
    assert.equal(Object.keys(first.view.adjacency).length, 194);
    assert.deepEqual(first.view.adjacency, JSON.parse(JSON.stringify(browserState.adjacency)),
        'реальная серверная комната и браузер используют один импортированный граф');

    const b = client();
    await b.open();
    b.send({ t: 'join', code, name: 'Боря' });
    const joinedB = await b.next('joined');
    assert.equal(joinedB.seat, 1);
    const second = await b.next('view');
    assert.equal(second.view.seats.length, 2);
    assert.equal(second.view.you.role, 'player');
    assert.ok(!second.view.actions.includes('start'), 'игроку не показывают команду хозяина');

    const picked = await a.act({ t: 'pickRealm', realm: 'castile' });
    assert.equal(picked.ok, true);
    await fresh(a, picked);
    const busy = await b.act({ t: 'pickRealm', realm: 'castile' });
    assert.equal(busy.ok, false);
    assert.match(busy.reason, /занята/);
    const pickedB = await b.act({ t: 'pickRealm', realm: 'france' });
    assert.equal(pickedB.ok, true);
    await fresh(b, pickedB);

    const notHost = await b.act({ t: 'start' });
    assert.equal(notHost.ok, false);
    assert.match(notHost.reason, /недоступно/);

    const tooEarly = await a.act({ t: 'start' });
    assert.equal(tooEarly.ok, false);
    assert.match(tooEarly.reason, /готов/);

    assert.equal((await a.act({ t: 'setReady', ready: true })).ok, true);
    assert.equal((await b.act({ t: 'setReady', ready: true })).ok, true);
    const started = await a.act({ t: 'start' });
    assert.equal(started.ok, true);
    const playView = await fresh(a, started);
    assert.equal(playView.phase, 'play');
    // Checking a private draft returns only a verdict, without changing seq.
    a.send({t:'checkIntent', n:900, cmd:{t:'undo', steps:1}});
    const denied = await a.next('intentCheck');
    assert.equal(denied.ok, false); assert.equal(denied.seq, playView.seq);
    a.send({t:'checkIntent', n:901, cmd:{t:'recruit', lines:[{where:'NOT_A_REAL_AREA',type:'infantry',count:1}]}});
    const invalid = await a.next('intentCheck');
    assert.equal(invalid.ok, false); assert.equal(invalid.seq, playView.seq);
    assert.equal(playView.hand.length, 3, 'первая стартовая раздача автоматическая');
    assert.equal((await b.act({t:'drawCards',deck:'ADM'})).ok, true, 'игроки выбирают колоды независимо');
    let view = playView;
    for (const [c,decks] of [[a,['ADM','DIP','MIL']],[b,['DIP','MIL']]]) for (const deck of decks) {
        const result = await c.act({t:'drawCards',deck}); assert.equal(result.ok,true,result.reason); view=result.view;
    }
    assert.equal(view.draw.flow.stage,'settle');
    assert.equal(view.hand.length,6);
    assert.ok(view.log.filter(e=>e.kind==='draw' && e.seat===0).every(e=>e.data.cards===undefined), 'чужие карты не попадают в журнал');
    const firstView = (await a.act({t:'say',text:'готовлю карты'})).view;
    assert.equal(firstView.hand.length,6);
    for (const [c,hand] of [[a,firstView.hand],[b,view.hand]]) {
        for (const card of hand) {
            const r=await c.act({t:'keepCard',instance:card.instance,keep:false}); assert.equal(r.ok,true,r.reason); view=r.view;
        }
    }
    assert.equal(view.turn.phase,'action','переход без команды хозяина');
    a.close();
    b.close();
});

test('одна дорога: неизвестная команда и плохое поле не меняют состояние', async () => {
    const a = client();
    await a.open();
    a.send({ t: 'create', name: 'Х' });
    await a.next('joined');
    const v0 = await a.next('view');
    const seq = v0.view.seq;

    const bogus = await a.act({ t: 'endTurn' });
    assert.equal(bogus.ok, false);
    assert.match(bogus.reason, /неизвестная команда/);

    const badType = await a.act({ t: 'setReady', ready: 'да' });
    assert.equal(badType.ok, false);
    assert.match(badType.reason, /да\/нет/);

    const noRealm = await a.act({ t: 'pickRealm', realm: 'atlantis' });
    assert.equal(noRealm.ok, false);

    const said = await a.act({ t: 'say', text: 'раз' });
    assert.equal(said.ok, true);
    // setName inside create is one command; two rejections add nothing. The chat
    // line is the only thing that moved the counter.
    assert.ok(said.ack.seq > seq, 'состояние сдвинула только принятая команда');
    assert.ok(said.ack.changed, 'журнал — тоже изменение состояния');
    const v1 = await fresh(a, said);
    assert.equal(v1.log.at(-1).kind, 'chat');
    a.close();
});

test('вид: каждое место видит свой стол; откат возвращает ровно прошлое состояние', async () => {
    const a = client();
    await a.open();
    a.send({ t: 'create', name: 'Аня' });
    const code = (await a.next('joined')).code;
    await a.next('view');
    const picked = await a.act({ t: 'pickRealm', realm: 'england' });
    assert.equal(picked.ok, true);
    await fresh(a, picked);

    const b = client();
    await b.open();
    b.send({ t: 'join', code, name: 'Боря' });
    await b.next('joined');
    await b.next('view');

    const first = await a.act({ t: 'say', text: 'первое' });
    assert.equal(first.ok, true);
    await fresh(a, first);
    const second = await b.act({ t: 'say', text: 'второе' });
    assert.equal(second.ok, true);
    await fresh(b, second);
    const said = await a.act({ t: 'say', text: 'третье' });
    assert.equal(said.ok, true);
    const before = await fresh(a, said);
    assert.match(JSON.stringify(before.log), /третье/);

    const undone = await a.act({ t: 'undo', steps: 1 });
    assert.equal(undone.ok, true);
    assert.equal(undone.ack.undone, 1);
    const after = await fresh(a, undone);
    assert.ok(!JSON.stringify(after.log).includes('третье'), 'откаченная строка исчезла');
    assert.match(JSON.stringify(after.log), /второе/, 'остальное на месте');
    assert.equal(after.log.at(-1).kind, 'undo');
    assert.ok(after.seq > before.seq, 'откат создаёт новую ревизию, а не повторяет прежнюю');
    const continued = await a.act({ t: 'say', text: 'после отката' });
    assert.equal(continued.ok, true);
    assert.ok((await fresh(a, continued)).seq > after.seq);

    const notHost = await b.act({ t: 'undo', steps: 1 });
    assert.equal(notHost.ok, false);
    assert.match(notHost.reason, /недоступно/);
    a.close();
    b.close();
});

test('вид не отдаёт секреты состояния: ни сида, ни колод, ни чужих рук', async () => {
    const a = client();
    await a.open();
    a.send({ t: 'create', name: 'А' });
    await a.next('joined');
    const m = await a.next('view');
    const text = JSON.stringify(m.view);
    for (const secret of ['seed', 'rng', 'decks']) assert.ok(!text.includes('"' + secret + '"'), 'утёк ' + secret);
    a.close();
});

test('сетевое лобби: реальные HUD и клиент создают комнату и освобождают кнопку ожидания', async () => {
    const {loadScripts} = await import('./browser-scripts.mjs');
    const registry = new Map();
    class El {
        constructor() { this.children=[]; this.value=''; this.dataset={}; this.style={setProperty(){}}; this.innerHTML=''; this.textContent=''; this.hidden=false; this.disabled=false; this.classList={toggle(){},add(){},remove(){},contains(){return false;}}; }
        get options(){return this.children;} appendChild(el){this.children.push(el);return el;}
        querySelector(sel){if(!registry.has(sel))registry.set(sel,new El());return registry.get(sel);} querySelectorAll(){return [];}
        addEventListener(){} setAttribute(){} focus(){} scrollIntoView(){} closest(){return null;} replaceChildren(){} getBoundingClientRect(){return {left:0,right:0,top:0,bottom:0,width:0,height:0};}
    }
    const document={body:new El(),activeElement:null,createElement:()=>new El(),addEventListener(){},getElementById:()=>new El()};
    const env=loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EUGeography.js','js/eu/EUAtlasData.js','js/eu/EUCardArt.js','js/eu/EUPresentation.js','js/eu/EUMap.js','js/eu/EUNet.js','js/eu/EUClient.js','js/eu/EUHud.js','js/eu/EUGame3D.js'], {document,WebSocket,URLSearchParams,location:{protocol:'http:',host:'127.0.0.1:'+PORT},requestAnimationFrame:fn=>fn()});
    const H=env.get('EUHud'), G=env.get('EUGame3D'), N=env.get('EUNet'), C=env.get('EUClient');
    const world={camera:{fov:.68,target:{x:0,z:0},radius:5000},applyView(){},setLayer(){return true;},onSelect(){},onHover(){},onCancel(){},onResize(){},select(){},selectArea(){},focus(){},setScenarioPreview(){},setMap(){}};
    H.setControls=()=>{}; H.setMapLayer=()=>{}; H.init();
    G.init({map:env.get('EUMap').build(1444),world,hud:H,client:C});
    const until=async predicate=>{const end=Date.now()+6000;while(!predicate()){if(Date.now()>end)throw Error('тайм-аут: '+JSON.stringify({state:N.state,code:N.code,pending:G._pendingStart,busy:H._lobbyBusy,view:G.view?.seats})); await new Promise(r=>setTimeout(r,20));}};
    try {
        await until(()=>N.state==='on');
        H._selectScenario('S2-01', false); H._chooseRealm('england', false); H._els.lobbyName.value='Анна';
        const button={dataset:{lobbyCreate:''},disabled:false,closest(sel){return sel==='button' ? this : null;}};
        H._click({target:button,stopPropagation(){},preventDefault(){}});
        await until(()=>N.code && !G._pendingStart);
        assert.equal(G.view.phase,'lobby'); assert.equal(G.view.seats.find(s=>s.you).realm,'england');
        assert.equal(H._lobbyBusy,false); assert.match(H._els.lobbyStatus.innerHTML,new RegExp(N.code));
    } finally { N.close(); }
});

test('сервер: откат реально возвращает сыгранную карту, её цену и ход после промежуточной команды', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P = contentTable(['france', 'england']);
    P.s.hands[0] = [{ id: 'ADM-03-3', instance: 'undo-card', paid: true }];
    P.s.decks.ADM.draw = P.s.decks.ADM.draw.filter(id => id !== 'ADM-03-3');
    P.s.mats[0].monarch.adm = 10; P.s.mats[0].ducats = 20;
    const a = client(); await a.open(); a.send({t:'create',name:'Аня'});
    const joined = await a.next('joined'); await a.next('view');
    const b = client(); await b.open(); b.send({t:'join',code:joined.code,name:'Борис'}); await b.next('joined');
    try {
        await resumeFixture(P, a, b);
        const played=await a.act({t:'playCard',instance:'undo-card'});
        assert.equal(played.ok,true,played.reason);
        const afterPlay=await fresh(a,played);
        assert.equal(afterPlay.hand.some(c=>c.instance==='undo-card'),false);
        assert.equal(afterPlay.turn.seat,1);
        const extra=await a.act({t:'say',text:'после карты'}); assert.equal(extra.ok,true);
        const undoExtra=await a.act({t:'undo',steps:1}); assert.equal(undoExtra.ok,true);
        assert.equal(undoExtra.view.hand.some(c=>c.instance==='undo-card'),false);
        assert.ok(undoExtra.view.undoAvailable>=1);
        const undoPlay=await a.act({t:'undo',steps:1}); assert.equal(undoPlay.ok,true);
        const restored=undoPlay.view;
        assert.ok(restored.hand.some(c=>c.instance==='undo-card' && c.paid));
        assert.equal(restored.mats[0].monarch.adm,10); assert.equal(restored.mats[0].ducats,20);
        assert.equal(restored.turn.seat,0); assert.equal(restored.undoAvailable,0);
    } finally { a.close(); b.close(); }
});

test('solo upload without a room waits for Ready, preserves bots and the saved clock', async () => {
    const {contentTable} = await import('./eu-content-support.mjs');
    const P = contentTable(['france', 'england']); P.s.mats[1].bot = true;
    P.s.turn.round = 3; P.s.turn.seat = 1; P.s.roundEventHistory = [];
    const a = client(); await a.open();
    try {
        await loadLobby(a, P.State.toSave(P.s)); await a.next('joined');
        const lobby = (await a.next('view')).view;
        assert.equal(lobby.phase, 'lobby'); assert.deepEqual(lobby.resume.slots.map(s => s.seat), [0]);
        const picked = await a.act({t:'chooseResumeSeat',seat:0}); assert.equal(picked.view.phase,'lobby');
        const started = await a.act({t:'setReady',ready:true}); assert.equal(started.view.phase,'play');
        a.send({t:'save'}); const saved = JSON.parse((await a.next('save')).save).state;
        assert.deepEqual(saved.turn, JSON.parse(JSON.stringify(P.s.turn)));
        assert.equal(saved.rng,P.s.rng); assert.equal(saved.mats[1].bot,true);
    } finally { a.close(); }
});

test('host snapshot restores a multiplayer game only with all original seats present', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P = contentTable(['france', 'england']);
    P.s.hands[0] = [{ id:'ADM-03-3', instance:'secret-host', paid:true }];
    P.s.hands[1] = [{ id:'DIP-03-1', instance:'secret-guest', paid:true }];
    const a=client(), b=client(), c=client(), d=client();
    try {
        await Promise.all([a.open(),b.open(),c.open(),d.open()]);
        a.send({t:'create',name:'Host'}); const room=await a.next('joined');
        b.send({t:'join',code:room.code,name:'Guest'}); await b.next('joined');
        b.send({t:'load',save:P.State.toSave(P.s)}); assert.match((await b.next('rejected')).message,/организатор/);
        b.send({t:'save'}); assert.match((await b.next('rejected')).message,/организатор/);
        await resumeFixture(P, a, b);
        a.send({t:'save'}); const save=await a.next('save');
        assert.match(save.name,/\.json$/); const saved=JSON.parse(save.save);
        assert.equal(saved.state.hands[0][0].instance,'secret-host');
        assert.equal(saved.state.hands[1][0].instance,'secret-guest');
        assert.equal((await fetch(URL_HTTP() + '/eu/save?code=' + room.code)).status,403);
        await loadLobby(c, save.save); const newRoom=await c.next('joined');
        const lobby=(await c.next('view')).view;
        assert.equal(lobby.phase, 'lobby'); assert.equal(lobby.resume.slots.length, 2);
        assert.ok(!JSON.stringify(lobby).includes('secret-host') && !JSON.stringify(lobby).includes('secret-guest'));
        assert.equal((await c.act({t:'start'})).ok,false);
        assert.equal((await c.act({t:'setReady',ready:true})).ok,false);
        await sit(c,1);
        d.send({t:'join',code:newRoom.code,name:'Guest'}); await d.next('joined');
        c.send({t:'load',save:'bad'}); assert.match((await c.next('rejected')).message,/JSON/);
        assert.equal((await d.act({t:'chooseResumeSeat',seat:1})).ok,false);
        await sit(d,0);
        const host=await c.act({t:'say',text:'restored'}); assert.ok(host.ok);
        const guest=await d.act({t:'say',text:'restored'}); assert.ok(guest.ok);
        assert.equal(host.view.you.role,'host'); assert.equal(host.view.you.seat,1);
        assert.equal(host.view.hand[0].instance,'secret-guest');
        assert.equal(guest.view.hand[0].instance,'secret-host');
        assert.ok(!JSON.stringify(guest.view).includes('secret-guest'));
        c.send({t:'load',save:save.save}); assert.match((await c.next('rejected')).message,/партия уже идёт/);
    } finally { a.close(); b.close(); c.close(); d.close(); }
});

test('restoring maps explicit choices to nonconsecutive saved seat numbers', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P=contentTable(['france','england']);
    P.s.seats[1].seat=2; P.s.mats[2]=P.s.mats[1]; delete P.s.mats[1];
    P.s.hands[2]=[{id:'DIP-03-1',instance:'seat-two',paid:true}]; delete P.s.hands[1];
    P.s.turn.seating=[0,2];
    const a=client(), b=client();
    try {
        await Promise.all([a.open(),b.open()]);
        a.send({t:'create',name:'Host'}); const room=await a.next('joined');
        b.send({t:'join',code:room.code,name:'Guest'}); assert.equal((await b.next('joined')).seat,1);
        await loadLobby(a,P.State.toSave(P.s));
        await sit(b,2); await sit(a,0);
        assert.equal((await b.next('joined')).seat,2);
        const result=await b.act({t:'say',text:'ready'}); assert.equal(result.ok,true);
        assert.equal(result.view.you.seat,2); assert.equal(result.view.hand[0].instance,'seat-two');
    } finally { a.close(); b.close(); }
});

test('undo immediately restores stability and the spent power', async () => {
    const {contentTable}=await import('./eu-content-support.mjs');
    const P=contentTable(['england']); P.s.mats[0].stability=0; P.s.mats[0].monarch.adm=10;
    const a=client(); await a.open(); a.send({t:'create',name:'host'}); await a.next('joined');
    try {
        await resumeFixture(P, a);
        const change=await a.act({t:'increaseStability'}); assert.equal(change.ok,true,change.reason);
        assert.equal(change.view.mats[0].stability,1);
        const back=await a.act({t:'undo',steps:1}); assert.equal(back.ok,true,back.reason);
        assert.equal(back.view.mats[0].stability,0); assert.equal(back.view.mats[0].monarch.adm,10);
    } finally { a.close(); }
});

test('server advances deterministic peace steps as one undoable command, stopping for decisions', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P=contentTable(['england','france']);
    P.s.turn.phase='peace'; P.s.turn.step='A'; P.s.turn.seat=null; P.s.peace={}; P.s.wars=[];
    for(const m of Object.values(P.s.mats)) { m.hasPassed=true; m.stability=0; m.armies=[]; m.units=[]; m.autoIncome=false; }
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); const join=await a.next('joined'); await a.next('view');
    const b=client(); await b.open(); b.send({t:'join',code:join.code,name:'Б'}); await b.next('joined');
    try {
        await resumeFixture(P, a, b);
        const start=await a.act({t:'say',text:'начать'}); assert.equal(start.ok,true,start.reason);
        assert.ok(start.view.turn.phase==='income' || start.view.eventResolution, 'automatic progress stops at a player decision');
        assert.ok(start.view.log.some(row=>row.kind==='peaceStep'));
        const back=await a.act({t:'undo',steps:1}); assert.equal(back.ok,true,back.reason);
        assert.equal(back.view.turn.phase,'peace'); assert.equal(back.view.turn.step,'A');
        assert.ok(!back.view.log.some(row=>row.kind==='peaceStep'), 'entire automatic chain is undone');
    } finally { a.close(); b.close(); }
});

test('undo after the Stability card restores its card, cost, stability and unrest', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P=contentTable(['england','france']), m=P.s.mats[0];
    m.stability=1; m.monarch.adm=10; m.towns[0].unrest=true;
    P.s.hands[0]=[{id:'ADM-06-1',instance:'stability-card',paid:true}];
    P.s.decks.ADM.draw=P.s.decks.ADM.draw.filter(id=>id!=='ADM-06-1');
    const target=P.View.build(P.s,0).hand[0].play.variants[0].choices[0].options[0];
    const town=m.towns[0].name;
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); const join=await a.next('joined'); await a.next('view');
    const b=client(); await b.open(); b.send({t:'join',code:join.code,name:'Б'}); await b.next('joined');
    try {
        await resumeFixture(P, a, b);
        const play=await a.act({t:'playCard',instance:'stability-card',reward:'resolve',targets:{unrest:[target]}});
        assert.equal(play.ok,true,play.reason); assert.equal(play.view.mats[0].stability,2); assert.equal(play.view.mats[0].monarch.adm,6);
        const undo=await a.act({t:'undo',steps:1}); assert.equal(undo.ok,true,undo.reason);
        assert.equal(undo.view.mats[0].stability,1); assert.equal(undo.view.mats[0].monarch.adm,10);
        assert.ok(undo.view.hand.some(c=>c.instance==='stability-card'));
        assert.ok(undo.view.mats[0].towns.find(t=>t.name===town).unrest);
    } finally { a.close(); b.close(); }
});

test('collective event previews are private and never apply an answer before confirmation', async () => {
    const {contentTable}=await import('./eu-content-support.mjs');
    const P=contentTable(['england','france','castile']);
    for(const m of Object.values(P.s.mats)) { m.monarch.adm=6; m.monarch.mil=6; }
    P.s.eventDisplay=[{id:'452B',faceUp:true,ducats:0}];
    assert.equal(P.run({t:'takeEvent',event:'452B'}).ok,true);
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); const join=await a.next('joined'); await a.next('view');
    const b=client(); await b.open(); b.send({t:'join',code:join.code,name:'Б'}); await b.next('joined');
    const c=client(); await c.open(); c.send({t:'join',code:join.code,name:'В'}); await c.next('joined');
    try {
        await resumeFixture(P, a, b, c);
        const check=await b.act({t:'say',text:'ожидаю'}); assert.equal(check.ok,true,check.reason);
        assert.ok(check.view.eventResolution.preview); assert.equal(check.view.eventResolution.decision,undefined);
        assert.equal(check.view.mats[1].monarch.adm,6);
        const actor=await a.act({t:'answerEvent',event:'452B',decision:P.s.contentEvent.question.token,reward:'0'});
        assert.equal(actor.ok,true,actor.reason); assert.equal(actor.view.mats[1].monarch.adm,6);
        const guest=await b.act({t:'say',text:'проверка'}); assert.ok(guest.view.eventResolution.decision);
        const accepted=await b.act({t:'answerEvent',event:'452B',decision:guest.view.eventResolution.decision.token,reward:'0'});
        assert.equal(accepted.ok,true,accepted.reason); assert.equal(accepted.view.mats[1].monarch.adm,3);
    } finally { a.close(); b.close(); c.close(); }
});

test('automatic human income and round cleanup are included in one undo snapshot', async () => {
    const { contentTable }=await import('./eu-content-support.mjs');
    const P=contentTable(['england','france']);
    P.s.turn.phase='income'; P.s.turn.step='open'; P.s.turn.seat=null;
    for(const m of Object.values(P.s.mats)) { m.hasPassed=true; m.stability=0; m.armies=[]; m.units=[]; }
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); const join=await a.next('joined'); await a.next('view');
    const b=client(); await b.open(); b.send({t:'join',code:join.code,name:'Б'}); await b.next('joined');
    try {
        await resumeFixture(P, a, b);
        const go=await a.act({t:'say',text:'дальше'}); assert.equal(go.ok,true,go.reason);
        assert.ok(go.view.log.filter(r=>r.kind==='income').length>=2);
        assert.notEqual(go.view.turn.phase,'income');
        const undo=await a.act({t:'undo',steps:1}); assert.equal(undo.ok,true,undo.reason);
        assert.equal(undo.view.turn.phase,'income'); assert.equal(undo.view.income.collected,false);
        assert.equal(undo.view.mats[0].ducats,P.s.mats[0].ducats); assert.equal(undo.view.mats[1].ducats,P.s.mats[1].ducats);
    } finally { a.close(); b.close(); }
});

test('automatic income waits for stability power choice and undo restores it', async () => {
    const {contentTable}=await import('./eu-content-support.mjs');
    const P=contentTable(['england']); P.s.turn.phase='income'; P.s.turn.step='open'; P.s.turn.seat=null;
    const m=P.s.mats[0]; m.stability=3; m.monarch={adm:0,dip:0,mil:0}; m.ruler.skill={adm:1,dip:1,mil:1}; m.advisors=[];
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); await a.next('joined'); await a.next('view');
    try {
        await resumeFixture(P, a);
        const tick=await a.act({t:'say',text:'income'}); assert.equal(tick.ok,true,tick.reason);
        assert.equal(tick.view.turn.phase,'income'); assert.equal(tick.view.income.power.bonus,2);
        const collected=await a.act({t:'collect',powerChoice:['adm','mil']}); assert.equal(collected.ok,true,collected.reason);
        assert.equal(collected.view.mats[0].monarch.adm,2); assert.equal(collected.view.mats[0].monarch.mil,2);
        const undo=await a.act({t:'undo',steps:1}); assert.equal(undo.ok,true,undo.reason);
        assert.equal(undo.view.turn.phase,'income'); assert.equal(undo.view.income.collected,false); assert.equal(undo.view.mats[0].monarch.adm,0);
    } finally {a.close();}
});

test('stability card cannot charge future power and rejected attempts are not undo entries', async () => {
    const {contentTable}=await import('./eu-content-support.mjs');
    const P=contentTable(['england']), m=P.s.mats[0]; m.stability=0; m.monarch.adm=0; m.ruler.skill.adm=6; m.towns[0].unrest=true;
    P.s.hands[0]=[{id:'ADM-06-1',instance:'stability-card',paid:true}];
    P.s.decks.ADM.draw=P.s.decks.ADM.draw.filter(id=>id!=='ADM-06-1');
    const target=P.View.build(P.s,0).hand[0].play.variants[0].choices[0].options[0];
    const a=client(); await a.open(); a.send({t:'create',name:'А'}); await a.next('joined'); await a.next('view');
    try {
        await resumeFixture(P, a);
        const result=await a.act({t:'playCard',instance:'stability-card',reward:'resolve',targets:{unrest:[target]}});
        assert.equal(result.ok,false); assert.match(result.reason,/власти/);
        const refresh=await a.act({t:'say',text:'проверка'}); assert.equal(refresh.ok,true);
        assert.equal(refresh.view.mats[0].stability,0); assert.equal(refresh.view.mats[0].monarch.adm,0);
        assert.ok(refresh.view.hand.some(c=>c.instance==='stability-card')); assert.equal(refresh.view.undoAvailable,1);
    } finally {a.close();}
});

test('цели открывают игру: без выбранных стартовых миссий карты не раздают и события не показывают', async () => {
    const a = client();
    await a.open();
    a.send({ t: 'create', name: 'Аня', scenario: 'S2-01' });
    const joinedA = await a.next('joined');
    const code = joinedA.code;
    await a.next('view');
    const b = client();
    await b.open();
    b.send({ t: 'join', code, name: 'Боря' });
    await b.next('joined');
    await b.next('view');
    assert.equal((await a.act({ t: 'pickRealm', realm: 'england' })).ok, true);
    assert.equal((await b.act({ t: 'pickRealm', realm: 'france' })).ok, true);
    const realms = ['ottomans', 'castile', 'austria', 'poland'];
    for (let i = 0; i < realms.length; i++) {
        const r = await a.act({ t: 'botSeat', seat: 2 + i, realm: realms[i], level: 'easy' });
        assert.equal(r.ok, true, r.reason);
    }
    assert.equal((await a.act({ t: 'setReady', ready: true })).ok, true);
    assert.equal((await b.act({ t: 'setReady', ready: true })).ok, true);
    const started = await a.act({ t: 'start' });
    assert.equal(started.ok, true, started.reason);
    const playView = await fresh(a, started);
    assert.equal(playView.phase, 'play');
    // Пока цели не выбраны: стартовые карты не выданы, брать карты нельзя,
    // а вышедшие события лежат рубашкой вверх — «какие вышли» не видно.
    assert.equal(playView.hand.length, 0, 'стартовая раздача держится до выбора целей');
    assert.ok(playView.draw.flow, 'фаза добора ждёт');
    assert.equal(playView.draw.flow.stage, 'waiting');
    assert.equal((await a.act({ t: 'drawCards', deck: 'ADM' })).ok, false, 'карты нельзя брать до целей');
    assert.ok(playView.events.cards.length > 0, 'расклад событий существует');
    assert.ok(playView.events.cards.slice(0, 3).every(c => !c.faceUp && c.id === null), 'события не раскрыты');
    assert.ok(playView.missionChoice && playView.missionChoice.inGame, 'свой выбор целей показан');
    const picks = playView.missionChoice.options.slice(0, playView.missionChoice.picks).map(m => m.id);
    assert.equal((await a.act({ t: 'pickMissions', ids: picks })).ok, true);
    const mine = await a.act({ t: 'confirmMissions' });
    assert.equal(mine.ok, true, mine.reason);
    let view = mine.view || await fresh(a, mine);
    // Второй игрок ещё не выбрал: ничего не открывается.
    assert.equal(view.hand.length, 0, 'чужой невыбранный выбор держит раздачу');
    const picksB = (view.missionChoice && view.missionChoice.inGame ? view.missionChoice : (await (async () => {
        const r = await b.act({ t: 'say', text: 'смотрю цели' });
        return r.view.missionChoice;
    })())).options.slice(0, 2).map(m => m.id);
    assert.equal((await b.act({ t: 'pickMissions', ids: picksB })).ok, true);
    const last = await b.act({ t: 'confirmMissions' });
    assert.equal(last.ok, true, last.reason);
    view = last.view || await fresh(b, last);
    // Последний выбор целей открывает игру: раздача и раскрытие событий.
    assert.equal(view.hand.length, 3, 'автоматическая стартовая раздача после целей');
    assert.ok(view.events.cards.slice(0, 3).every(c => c.faceUp && c.id), 'события раскрыты');
    assert.equal(view.draw.flow.stage, 'choose');
    for (const c of [a, b]) {
        let hand = null;
        for (const deck of ['ADM', 'DIP', 'MIL']) {
            const r = await c.act({ t: 'drawCards', deck });
            assert.equal(r.ok, true, r.reason);
            hand = r.view.hand;
            view = r.view;
        }
        for (const card of hand) {
            const r = await c.act({ t: 'keepCard', instance: card.instance, keep: false });
            assert.equal(r.ok, true, r.reason);
            view = r.view;
        }
    }
    assert.equal(view.turn.phase, 'action', 'после добора раунд идёт своим чередом');
    a.close();
    b.close();
});

test('возврат за стол: место пускает только свой ключ и переживает закрытие старого соединения', async () => {
    const a = client(), b = client(), thief = client();
    try {
        await Promise.all([a.open(), b.open(), thief.open()]);
        a.send({ t: 'create', name: 'Host' }); const room = await a.next('joined');
        // The room number is public knowledge: a key built from it opens nothing.
        for (let i = 1; i < 60; i++) thief.send({ t: 'join', code: room.code, token: `${room.code}.0.r${i}` });
        const other = await thief.next('joined');
        assert.notEqual(other.seat, room.seat, 'чужое место по угаданному ключу не отдаётся');
        // The player is back before the old connection has closed.
        b.send({ t: 'join', code: room.code, token: room.token });
        assert.equal((await b.next('joined')).seat, room.seat);
        a.close();
        await new Promise(r => setTimeout(r, 150));
        const said = await b.act({ t: 'say', text: 'снова здесь' });
        assert.ok(said.ok, said.reason);
        assert.equal(said.view.seats.find(s => s.seat === room.seat).connected, true);
    } finally { a.close(); b.close(); thief.close(); }
});

test('обрыв связи у последнего игрока не уничтожает партию, а явный выход — закрывает', async () => {
    const a = client(), b = client(), c = client();
    try {
        await Promise.all([a.open(), b.open(), c.open()]);
        a.send({ t: 'create', name: 'Solo' }); const room = await a.next('joined');
        a.close();
        await new Promise(r => setTimeout(r, 150));
        b.send({ t: 'join', code: room.code, token: room.token });
        assert.equal((await b.next('joined')).seat, room.seat);
        b.send({ t: 'leave' });
        await new Promise(r => setTimeout(r, 150));
        const st = await (await fetch(URL_HTTP() + '/eu/status')).json();
        assert.ok(!JSON.stringify(st.rooms).includes(room.code), 'комната закрыта');
    } finally { a.close(); b.close(); c.close(); }
});

test('WebSocket: длинное сообщение, разрезанное браузером на кадры, собирается целиком', async () => {
    // Chromium splits a message above ~128 KB, and a save of Age II weighs ~200 KB.
    const socket = net.connect(PORT, '127.0.0.1');
    try {
        let out = '';
        socket.on('data', d => { out += d.toString('latin1'); });
        const until = async (what) => {
            for (let i = 0; i < 100 && !out.includes(what); i++) await new Promise(r => setTimeout(r, 20));
            assert.ok(out.includes(what), 'нет ответа ' + what);
        };
        const frame = (opcode, fin, text) => {
            const data = Buffer.from(text);   // masked with a zero key
            return Buffer.concat([Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | data.length, 0, 0, 0, 0]), data]);
        };
        socket.write('GET /eu HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
            + 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n');
        await until('101');
        socket.write(frame(0x1, false, '{"t":"pi'));
        socket.write(frame(0x0, false, 'n'));
        socket.write(frame(0x0, true, 'g"}'));
        await until('pong');
    } finally { socket.destroy(); }
});
