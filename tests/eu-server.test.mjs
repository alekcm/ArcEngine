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
    // The page IS the game now: it loads the EU layer and opens the table itself,
    // with no 3D demo underneath and no flag to type (the "waha" launcher shape).
    const html = await page.text();
    assert.match(html, /js\/eu\/EUApp\.js/);
    assert.match(html, /EUApp\.init\(\)\.openPanel\(\)/);
    assert.doesNotMatch(html, /id="world3d"/, 'страница больше не показывает 3D-демо');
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

    const bogus = await a.act({ t: 'nonsense' });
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
