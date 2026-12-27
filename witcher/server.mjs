// ============================================================================
//  Ведьмак: Старый мир — LAN game server (Node >= 18, zero dependencies)
// ----------------------------------------------------------------------------
//  * serves the client (witcher/client), the engine (witcher/shared), Babylon (../libs)
//    and the miniatures (Witcher/**/*.obj -> compact decimated meshes at /models/…);
//  * hand-rolled WebSocket (RFC 6455);
//  * authoritative rules: the full state lives only here, every seat gets its own view;
//  * undo (snapshots), save/load (witcher/saves), reconnect by token, bots.
//
//    node witcher/server.mjs            -> port 8095 (or the next free one)
//    node witcher/server.mjs --port=N
// ============================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { createGame, apply, options, actingSeats } from './shared/engine/core.mjs';
import { viewFor } from './shared/view.mjs';
import { planStateOf, applyPlanStep, replayPlan } from './shared/plan.mjs';
import { botCommand } from './shared/bots.mjs';
import { SCHOOLS, SCHOOL_ORDER, botName, normalizeRules, normalizeExp, normalizeLobbyExp, normalizeBalance, normalizeMageName } from './shared/data/rules-data.mjs';
import { MONSTERS, LEGENDS } from './shared/data/gen-data.mjs';
import { createTutorialGame, tutorialAfterCommand, tutorialScene } from './shared/tutorial.mjs';
import { TUTORIAL_MONSTERS, TUTORIAL_VAMPIRE } from './shared/data/tutorial-data.mjs';
import { objToMesh, objToTexturedMesh, usesPaintTexture } from './tools/obj.mjs';
import { writeScenarios, SCENARIO_NAMES } from './tools/scenarios.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SAVES = path.join(HERE, 'saves');
const argPort = process.argv.find(a => /^--port=\d+$/.test(a));
const PORT_BASE = argPort ? Number(argPort.split('=')[1]) : 8095;
const MAX_SEATS = 5;
const UNDO_LIMIT = 200;
const BOT_DELAY = Number(process.env.WITCHER_BOT_DELAY ?? 650);

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
};

// ---------------------------------------------------------------------------------------------
// Build stamp: a tab that survived a restart compares it and reloads itself.
// ---------------------------------------------------------------------------------------------
// The relief inputs are part of the stamp: a new sculpt or a new painting must reach an open tab as
// well as a fresh one, so an old relief cannot outlive the update that replaced it.
const RELIEF_INPUTS = new Set(['terrain-sculpt.json', 'continent.jpg']);
function buildStamp() {
    const h = crypto.createHash('sha1');
    const walk = (dir) => {
        let list = [];
        try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of list.sort((a, b) => a.name.localeCompare(b.name))) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) walk(p);
            // Pictures too: they are served with an hour of caching, and a replaced token or island
            // painting must reach the table at once — a new file means a new URL (see stamped() in the client).
            else if (/\.(js|mjs|css|html|jpg|jpeg|png|webp)$/.test(e.name) || RELIEF_INPUTS.has(e.name)) { const st = fs.statSync(p); h.update(p + st.size + Math.round(st.mtimeMs)); }
        }
    };
    walk(path.join(HERE, 'client')); walk(path.join(HERE, 'shared'));
    return h.digest('hex').slice(0, 10);
}
const BUILD = buildStamp();

// The relief in play is the sculpt file on this machine, and an edit that was never committed outlives
// every update. Say it once to the whole table: the map they see may not be the one that shipped.
function sculptNote() {
    try {
        const shipped = execFileSync('git', ['show', 'HEAD:witcher/client/assets/terrain-sculpt.json'],
            { cwd: REPO, maxBuffer: 32 << 20, timeout: 3000, stdio: ['ignore', 'pipe', 'ignore'] });
        const local = fs.readFileSync(path.join(HERE, 'client', 'assets', 'terrain-sculpt.json'));
        if (Buffer.compare(shipped, local) === 0) return null;
        console.warn('  Рельеф: локальный terrain-sculpt.json не совпадает с версией из git — игра показывает его.');
        return 'Рельеф карты: файл terrain-sculpt.json на этом компьютере изменён — в игре он, а не версия из обновления.';
    } catch { return null; }   // no git, no such file: nothing to compare against
}
const RELIEF_NOTE = sculptNote();

// ---------------------------------------------------------------------------------------------
// Models: OBJ -> decimated JSON mesh (memory cache)
// ---------------------------------------------------------------------------------------------
const MODEL_FILES = {};
for (const [k, s] of Object.entries(SCHOOLS)) MODEL_FILES['w-' + k] = path.join(REPO, s.model);
for (const m of MONSTERS) MODEL_FILES[m.id] = path.join(REPO, 'Witcher', 'Миниатюры монстров', m.model);
for (const m of [...TUTORIAL_MONSTERS, TUTORIAL_VAMPIRE]) MODEL_FILES[m.id] = path.join(REPO, 'Witcher', 'Миниатюры монстров', m.model);
for (const m of LEGENDS) MODEL_FILES[m.id] = path.join(REPO, 'Witcher', 'Легендарные монстры', m.model);
MODEL_FILES.SHIP = path.join(REPO, 'Witcher', 'Прочее', 'Корабль.obj');
MODEL_FILES.DAGON = path.join(REPO, 'Witcher', 'Миниатюры монстров', 'Дагон.obj');   // «Скеллиге»
const modelCache = new Map();
const MODEL_TRIS = 40000;
const TEXTURED_MODEL_TRIS = 160000; // keep painted miniature materials for detailed but reasonable OBJ meshes.
function modelJson(key, tris = MODEL_TRIS) {
    const ck = key + '@' + tris;
    if (modelCache.has(ck)) return modelCache.get(ck);
    const file = MODEL_FILES[key];
    if (!file || !fs.existsSync(file)) return null;
    const source = fs.readFileSync(file, 'utf8');
    // Keep supplied paint textures for models that fit the existing triangle budget. Fall back
    // to the clustered, game-tinted mesh for unusually dense OBJ files instead of uploading an
    // unbounded textured mesh. Player and mage miniatures never take the «Материалы» photo: those
    // are not UV textures for their OBJs (see tools/obj.mjs usesPaintTexture), so they are tinted
    // with the character's own colour instead.
    const texture = path.join(HERE, 'client', 'assets', 'models', key + '.jpg');
    const textured = usesPaintTexture(key) && fs.existsSync(texture) ? objToTexturedMesh(source) : null;
    const mesh = textured && textured.i.length / 3 <= Math.max(tris, TEXTURED_MODEL_TRIS) ? textured : objToMesh(source, { targetTris: tris });
    if (mesh === textured) mesh.texture = '/client/assets/models/' + key + '.jpg';
    const json = JSON.stringify(mesh);
    modelCache.set(ck, json);
    return json;
}

// ---------------------------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------------------------
function serve(req, res) {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/' || p === '/index.html') { res.writeHead(302, { Location: '/client/' }); res.end(); return; }
    if (p === '/client' || p === '/client/') p = '/client/index.html';
    if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    if (p === '/art-index.json') {
        // Real card art dropped into client/art/<ID>.jpg|png|webp replaces the placeholder.
        const idx = {};
        try { for (const f of fs.readdirSync(path.join(HERE, 'client', 'art'))) { const mm = /^(.+)\.(jpe?g|png|webp|svg)$/i.exec(f); if (mm) idx[mm[1]] = f; } } catch { /* no art yet */ }
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(idx));
        return;
    }
    if (p === '/relief/version') {
        // Stamps of the relief inputs. The client keeps the sculpt it applied and, at every lobby
        // entry, reloads it as soon as these change - so the game's relief always wins.
        const stamp = (f) => { try { const st = fs.statSync(f); return `${Math.round(st.mtimeMs)}-${st.size}`; } catch { return 'none'; } };
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ build: BUILD,
            sculpt: stamp(path.join(HERE, 'client', 'assets', 'terrain-sculpt.json')),
            map: stamp(path.join(HERE, 'client', 'assets', 'continent.jpg')) }));
        return;
    }
    let m;
    if ((m = /^\/models\/([A-Za-z0-9-]+)\.json$/.exec(p))) {
        const q = Number(new URL(req.url, 'http://x').searchParams.get('tris')) || MODEL_TRIS;
        const j = modelJson(m[1], Math.max(500, Math.min(60000, q)));
        if (!j) { res.writeHead(404); res.end(); return; }
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'max-age=3600' });
        res.end(j);
        return;
    }
    const root = p.startsWith('/client/') ? path.join(HERE, 'client')
        : p.startsWith('/shared/') ? path.join(HERE, 'shared')
        : p.startsWith('/libs/') ? path.join(REPO, 'libs') : null;
    if (!root) { res.writeHead(403); res.end(); return; }
    const prefix = p.slice(1).split('/')[0];
    const file = path.join(root, p.slice(prefix.length + 2));
    const rel = path.relative(root, file);
    if (rel.startsWith('..') || path.isAbsolute(rel)) { res.writeHead(403); res.end(); return; }
    fs.stat(file, (e, st) => {
        if (e || !st.isFile()) { res.writeHead(404); res.end('404'); return; }
        if (/index\.html$/.test(file)) {
            const html = fs.readFileSync(file, 'utf8').replace('<script type="module" src="app.js"></script>',
                `<script>window.__BUILD='${BUILD}';</script><script type="module" src="app.js?v=${BUILD}"></script>`);
            res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store' });
            res.end(html);
            return;
        }
        const big = /\.(jpg|png|webp)$/.test(file) || p.startsWith('/libs/');
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': big ? 'max-age=3600' : 'no-store' });
        fs.createReadStream(file).pipe(res);
    });
}

// ---------------------------------------------------------------------------------------------
// WebSocket
// ---------------------------------------------------------------------------------------------
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
class Socket {
    constructor(sock) {
        this.sock = sock; this.buf = Buffer.alloc(0); this.alive = true; this.onmessage = null; this.onclose = null;
        sock.on('data', d => this.feed(d)); sock.on('close', () => this.close()); sock.on('error', () => this.close());
    }
    feed(d) {
        this.buf = Buffer.concat([this.buf, d]);
        for (;;) {
            if (this.buf.length < 2) return;
            const op = this.buf[0] & 0x0f, masked = !!(this.buf[1] & 0x80);
            let len = this.buf[1] & 0x7f, off = 2;
            if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
            else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
            const key = masked ? this.buf.subarray(off, off + 4) : null;
            if (masked) off += 4;
            if (this.buf.length < off + len) return;
            const payload = Buffer.from(this.buf.subarray(off, off + len));
            this.buf = this.buf.subarray(off + len);
            if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= key[i & 3];
            if (op === 8) { this.close(); return; }
            if (op === 9) { this.frame(10, payload); continue; }
            if (op === 1 && this.onmessage) { let msg; try { msg = JSON.parse(payload.toString('utf8')); } catch { continue; } try { this.onmessage(msg); } catch (e) { console.error('handler error', e); } }
        }
    }
    frame(op, payload) {
        if (!this.alive) return;
        const len = payload.length;
        let head;
        if (len < 126) head = Buffer.from([0x80 | op, len]);
        else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
        else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
        try { this.sock.write(Buffer.concat([head, payload])); } catch { this.close(); }
    }
    send(obj) { this.frame(1, Buffer.from(JSON.stringify(obj), 'utf8')); }
    close() { if (!this.alive) return; this.alive = false; try { this.sock.destroy(); } catch { /* */ } if (this.onclose) this.onclose(); }
}

// ---------------------------------------------------------------------------------------------
// Room
// ---------------------------------------------------------------------------------------------
const room = {
    phase: 'lobby',
    seats: [],      // { token, name, school, bot, socket }
    settings: { randomFirst: false, exp: normalizeLobbyExp(['legendary'], 'custom'), balance: 'classic', ...normalizeRules('custom') },   // + mode, rules (house rules)
    state: null,
    undo: [],       // { json, seat, label, self }
    plans: new Map(),   // seat -> приватная копия партии для репетиции фазы I (заготовка хода)
    chat: [],
};
const clients = new Set();
const cleanName = (s) => String(s || '').replace(/[<>]/g, '').trim().slice(0, 20);
const seatOf = (sock) => room.seats.findIndex(s => s.socket === sock);
const hostIndex = () => { const i = room.seats.findIndex(s => s.socket && !s.bot); return i; };
const isHost = (sock) => { const i = seatOf(sock); return i >= 0 && i === hostIndex(); };
// Expansion heroes (Цири) can be picked only while their expansion is switched on.
const schoolAllowed = (k) => !!SCHOOLS[k] && (!SCHOOLS[k].exp || (room.settings.exp || []).includes(SCHOOLS[k].exp));
const freeSchool = () => [...SCHOOL_ORDER, ...Object.keys(SCHOOLS).filter(k => !SCHOOL_ORDER.includes(k))].find(k => schoolAllowed(k) && !room.seats.some(s => s.school === k)) || 'wolf';

function lanAddresses() {
    const out = [];
    for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    return out;
}
function lobbyMsg() {
    return {
        t: 'lobby', phase: room.phase, settings: room.settings, build: BUILD, addresses: lanAddresses(), port: PORT,
        seats: room.seats.map((s, i) => ({ id: i, name: s.name, school: s.school, bot: s.bot, online: !!s.socket || !!s.bot, host: i === hostIndex() })),
        saves: listSaves(),
    };
}
function broadcastLobby() {
    const lobby = lobbyMsg();
    for (const c of clients) {
        // Lobby seats are compacted when a player disconnects or is kicked. Refresh the
        // browser's seat index along with the room view so it cannot act as the wrong player.
        if (room.phase === 'lobby') {
            const seat = seatOf(c);
            c.send({ t: 'welcome', token: seat >= 0 ? room.seats[seat].token : null, seat, build: BUILD, relief: RELIEF_NOTE });
        }
        c.send(lobby);
    }
}

function sendState(sock) {
    if (!room.state) return;
    const seat = seatOf(sock);
    const st = room.state;
    const view = viewFor(st, seat >= 0 ? seat : -1);
    const opts = seat >= 0 ? options(st, seat) : null;
    sock.send({ t: 'state', you: seat, host: isHost(sock), view, options: opts, build: BUILD, undo: undoInfo(seat), chat: room.chat.slice(-50) });
}
function broadcastState() { for (const c of clients) sendState(c); }
/** Приватная копия партии, в которой игрок репетирует свою фазу I: видит её только он. */
function sendPlanState(sock, seat) {
    const st = room.plans.get(seat);
    if (!st) return;
    sock.send({ t: 'planState', you: seat, view: viewFor(st, seat), options: options(st, seat) });
}
function notice(text) { for (const c of clients) c.send({ t: 'notice', text }); }

/** Index of the step an undo returns to: the last person's command. Taking back only the bots' steps
 *  made after it is useless — the bots would repeat them at once. */
function undoTarget() {
    for (let i = room.undo.length - 1; i >= 0; i--) if (!room.seats[room.undo[i].seat]?.bot) return i;
    return room.undo.length - 1;
}
function undoInfo(seat) {
    const i = undoTarget(), last = room.undo[i];
    return { depth: room.undo.length, self: !!(last && last.self && last.seat === seat && i === room.undo.length - 1), label: last ? last.label : '' };
}

/** Can the player take back their own command? Only if it revealed nothing: no RNG used and no deck shrank. */
function revealedNothing(before, after) {
    if (before.rng !== after.rng) return false;
    if (before.actionDeck.length !== after.actionDeck.length || before.elixirDeck.length !== after.elixirDeck.length) return false;
    for (let i = 0; i < before.players.length; i++) if (before.players[i].deck.length !== after.players[i].deck.length) return false;
    // Exploration cards and location tokens (quests) are hidden until drawn.
    if (JSON.stringify(before.explore || null) !== JSON.stringify(after.explore || null)) return false;
    if (JSON.stringify(before.locPiles) !== JSON.stringify(after.locPiles)) return false;
    return true;
}

function runCommand(seat, cmd, label) {
    const st = room.state;
    const json = JSON.stringify(st);
    const before = JSON.parse(json);
    let r;
    try {
        r = apply(st, seat, cmd);
    } catch (e) {
        // An engine error must not hang the table or take the whole server down: put the snapshot
        // back, keep the game playable, and say so. Such errors mean a card asked for a decision
        // nobody at the table can make (see the guards in shared/engine/flow.mjs, ask()).
        room.state = JSON.parse(json);
        console.error('engine error:', label, e);
        return { ok: false, engine: true, err: 'Ошибка движка на шаге «' + label + '»: ' + e.message };
    }
    if (!r.ok) return r;
    tutorialAfterCommand(st, before, seat, cmd);
    // A live combo draft only shows the chosen cards to the table: it is not a step to take back.
    if (cmd.t !== 'draft') room.undo.push({ json, seat, label, self: !room.seats[seat]?.bot && revealedNothing(before, st) });
    if (room.undo.length > UNDO_LIMIT) room.undo.shift();
    if (st.stage === 'over') saveGame('autosave-final');
    return r;
}

let botTimer = null;
let stuckKey = null;
function scheduleBots() {
    clearTimeout(botTimer);
    const st = room.state;
    if (!st || st.stage === 'over') return;
    const acting = actingSeats(st);
    // Nobody can act: that is a card asking for a decision the table cannot make, not a thinking
    // player. Say it once per position instead of freezing silently.
    if (!acting.length) {
        const key = JSON.stringify([st.round, st.stage, (st.queue || []).length, st.prompt && st.prompt.op]);
        if (key !== stuckKey) { stuckKey = key; console.warn('в партии некому действовать:', key); }
    } else stuckKey = null;
    // Turns run in parallel: a human who thinks in one of them must not stop the bots of the others.
    const seats = acting.filter(i => room.seats[i] && (room.seats[i].bot || st.players[i].away));
    if (!seats.length) return;
    botTimer = setTimeout(() => {
        let broken = null;
        const moved = seats.some(seat => {
            const cmd = botCommand(viewFor(st, seat), { options: options(st, seat) });
            if (!cmd) return false;
            const r = runCommand(seat, cmd, `${room.seats[seat].name}: бот`);
            if (!r.ok) console.error('bot command rejected', cmd, r.err);
            if (!r.ok && r.engine && !broken) broken = r.err;
            return r.ok;
        });
        // A bot seat whose step the engine refused would be waited on by the whole table: tell the
        // humans instead of standing still, so the host can take the step back and play on.
        if (!moved) { if (broken) notice('Ход бота не выполнен — ' + broken + ' Хозяин стола может отменить последний шаг.'); return; }
        broadcastState();
        scheduleBots();
    }, BOT_DELAY);
}

// ---------------------------------------------------------------------------------------------
// Saves
// ---------------------------------------------------------------------------------------------
function listSaves() {
    try { return fs.readdirSync(SAVES).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort().reverse().slice(0, 30); } catch { return []; }
}
function saveGame(name) {
    if (!room.state) return null;
    fs.mkdirSync(SAVES, { recursive: true });
    const n = (String(name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || new Date().toISOString().replace(/[:.]/g, '-')).slice(0, 50);
    fs.writeFileSync(path.join(SAVES, n + '.json'), JSON.stringify({ v: 1, seats: room.seats.map(s => ({ name: s.name, school: s.school, bot: s.bot })), state: room.state }));
    return n;
}
function loadGame(name) {
    const f = path.join(SAVES, String(name).replace(/[\/\\]/g, '') + '.json');
    if (!fs.existsSync(f)) return false;
    const data = JSON.parse(fs.readFileSync(f, 'utf8'));
    // Connected humans take the save's human seats (same school first, then in order); the rest
    // of the human seats wait offline for a reconnect, bot seats stay bots.
    const humans = room.seats.filter(o => !o.bot && o.socket);
    const seats = data.seats.map(s => ({ token: crypto.randomBytes(12).toString('hex'), name: s.name, school: s.school, bot: s.bot ? 1 : 0, socket: null }));
    const place = (h, seat) => { seat.token = h.token; seat.socket = h.socket; seat.name = h.name; humans.splice(humans.indexOf(h), 1); };
    for (const seat of seats) { if (seat.bot) continue; const h = humans.find(x => x.school === seat.school); if (h) place(h, seat); }
    for (const seat of seats) { if (seat.bot || seat.socket || !humans.length) continue; place(humans[0], seat); }
    room.seats = seats;
    for (let i = 0; i < seats.length; i++) if (data.state.players[i]) { data.state.players[i].name = seats[i].name; data.state.players[i].bot = seats[i].bot; }
    room.state = data.state;
    room.phase = 'playing';
    room.undo = [];
    room.plans.clear();
    return true;
}

// ---------------------------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------------------------
function onMessage(sock, m) {
    switch (m.t) {
        case 'join': {
            let idx = m.token ? room.seats.findIndex(s => s.token === m.token) : -1;
            if (idx < 0 && room.phase === 'playing') {
                // Unknown browser during a game: take over the first human seat that is offline
                // (a player who switched browser or cleared storage); otherwise spectate.
                idx = room.seats.findIndex(s => !s.bot && !s.socket);
            }
            if (idx >= 0) {
                const s = room.seats[idx];
                const previous = s.socket;
                // Replace the seat reference first: closing the old socket is synchronous, and
                // its onclose callback must see that it no longer owns this seat.
                s.socket = sock;
                if (previous && previous !== sock) previous.close();
            }
            else if (room.phase === 'lobby' && room.seats.length < MAX_SEATS) {
                room.seats.push({ token: crypto.randomBytes(12).toString('hex'), name: cleanName(m.name) || 'Ведьмак ' + (room.seats.length + 1), school: freeSchool(), bot: 0, socket: sock });
                idx = room.seats.length - 1;
            }
            sock.send({ t: 'welcome', token: idx >= 0 ? room.seats[idx].token : null, seat: idx, build: BUILD, relief: RELIEF_NOTE });
            broadcastLobby();
            if (room.state) sendState(sock);
            if (idx >= 0) notice(room.seats[idx].name + ' подключился');
            break;
        }
        case 'lobby': {
            const idx = seatOf(sock);
            if (idx < 0 || room.phase !== 'lobby') return;
            const s = room.seats[idx];
            if (typeof m.name === 'string') s.name = cleanName(m.name) || s.name;
            if (typeof m.school === 'string' && schoolAllowed(m.school) && !room.seats.some((o, i) => i !== idx && o.school === m.school)) {
                s.name = normalizeMageName(s.name, m.school);
                s.school = m.school;
            }
            if (isHost(sock)) {
                if (m.settings) {
                    if (typeof m.settings.randomFirst === 'boolean') room.settings.randomFirst = m.settings.randomFirst;
                    if (typeof m.settings.balance === 'string') room.settings.balance = normalizeBalance(m.settings.balance);
                    if (m.settings.exp) {
                        room.settings.exp = normalizeLobbyExp(m.settings.exp, room.settings.mode);
                        for (const o of room.seats) if (!schoolAllowed(o.school)) { o.school = '-'; o.school = freeSchool(); }
                    }
                    if (typeof m.settings.mode === 'string' || (m.settings.rules && typeof m.settings.rules === 'object')) {
                        // The custom choice is remembered separately: MMR forces everything on, and switching back restores it.
                        const mode = typeof m.settings.mode === 'string' ? m.settings.mode : room.settings.mode;
                        if (mode === 'custom' && m.settings.rules) room.customRules = { ...(room.customRules || {}), ...m.settings.rules };
                        Object.assign(room.settings, normalizeRules(mode, room.customRules || {}));
                        room.settings.exp = normalizeLobbyExp(room.settings.exp, mode);
                    }
                    // Keep MMR invariants even if a stale client submits randomFirst=false by itself.
                    if (room.settings.mode === 'mmr') {
                        room.settings.randomFirst = true;
                        room.settings.exp = normalizeLobbyExp(room.settings.exp, 'mmr');
                    }
                }
                if (m.addBot && room.seats.length < MAX_SEATS) {
                    const school = freeSchool();
                    room.seats.push({ token: crypto.randomBytes(12).toString('hex'), name: botName(room.seats, school), school, bot: 1, socket: null });
                }
                if (m.kick != null) {
                    const k = room.seats[m.kick];
                    if (k && m.kick !== idx) {
                        const kicked = k.socket;
                        // Detach before close(): its synchronous onclose handler must not remove
                        // the now-shifted seat at the same index a second time.
                        k.socket = null;
                        room.seats.splice(m.kick, 1);
                        if (kicked) kicked.close();
                    }
                }
                if (m.botSchool && room.seats[m.botSchool.id]?.bot && schoolAllowed(m.botSchool.school) && !room.seats.some(o => o.school === m.botSchool.school)) {
                    const bot = room.seats[m.botSchool.id];
                    bot.school = m.botSchool.school;
                    // The name follows the hero: a mage bot takes the mage's name, and a bot that
                    // stops being a mage gets a witcher name back instead of keeping the mage's.
                    bot.name = SCHOOLS[bot.school].mage ? SCHOOLS[bot.school].hero : (Object.values(SCHOOLS).some(sc => sc.mage && sc.hero === bot.name) ? botName(room.seats, bot.school, m.botSchool.id) : bot.name);
                }
            }
            broadcastLobby();
            break;
        }
        case 'tutorialStart': {
            if (!isHost(sock) || room.phase !== 'lobby') return;
            const hostSeat = seatOf(sock);
            // The scripted mission is a solo campaign, not an extra player at the table.
            if (room.seats.length !== 1 || room.seats.some(s => s.bot)) { sock.send({ t: 'error', err: 'Для обучающей миссии начните одиночный стол без ботов.' }); return; }
            room.seats = [room.seats[hostSeat]];
            room.seats[0].school = 'wolf';
            for (const c of clients) { const i = seatOf(c); c.send({ t: 'welcome', token: i === 0 ? room.seats[0].token : null, seat: i === 0 ? 0 : -1, build: BUILD, relief: RELIEF_NOTE }); }
            room.state = createTutorialGame(room.seats[0].name);
            room.settings.exp = room.state.exp.slice();
            room.phase = 'playing'; room.undo = []; room.plans.clear();
            console.log('Tutorial mission started:', room.seats[0].name);
            broadcastLobby(); broadcastState();
            break;
        }
        case 'tutorialScene': {
            const idx = seatOf(sock);
            if (idx < 0 || !room.state?.tutorial || room.phase !== 'playing') return;
            const json = JSON.stringify(room.state);
            const r = tutorialScene(room.state, idx, String(m.action || ''));
            if (!r.ok) { if (r.err) sock.send({ t: 'error', err: r.err }); return; }
            room.undo.push({ json, seat: idx, label: 'сюжет обучения', self: false });
            if (room.undo.length > UNDO_LIMIT) room.undo.shift();
            broadcastState();
            break;
        }
        case 'start': {
            if (!isHost(sock) || room.phase !== 'lobby') return;
            room.seats = room.seats.filter(s => s.socket || s.bot);
            if (!room.seats.length) return;
            // Solo is always the custom game: the MMR choice exists only for a table of several
            // players. A lone seat starts with the remembered house rules, never MMR's all-on set.
            const solo = room.seats.length === 1;
            const startMode = solo ? 'custom' : room.settings.mode;
            const startRules = solo && room.settings.mode === 'mmr' ? normalizeRules('custom', room.customRules || {}).rules : room.settings.rules;
            room.settings.exp = normalizeLobbyExp(room.settings.exp, startMode);
            if (startMode === 'mmr') {
                room.settings.randomFirst = true;
                room.settings.exp = normalizeLobbyExp(room.settings.exp, 'mmr');
            }
            const seed = Date.now() & 0x7fffffff;
            const order = room.seats.slice();
            if (room.settings.randomFirst) { for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } }
            room.seats = order;
            // Random-first changes seat indices. Refresh each connected client's local seat before
            // sending the new game state, otherwise their own witcher appears as an opponent and
            // neither they nor the other player can issue the turn command.
            for (const c of clients) {
                const idx = seatOf(c);
                c.send({ t: 'welcome', token: idx >= 0 ? room.seats[idx].token : null, seat: idx, build: BUILD, relief: RELIEF_NOTE });
            }
            room.state = createGame({ seed, players: room.seats.map(s => ({ name: s.name, school: s.school, bot: s.bot })), mode: startMode, rules: startRules, exp: room.settings.exp, balance: room.settings.balance });
            room.phase = 'playing'; room.undo = []; room.plans.clear();
            console.log('Game started:', room.seats.map(s => s.name + '/' + s.school).join(', '));
            broadcastLobby(); broadcastState(); scheduleBots();
            break;
        }
        case 'cmd': {
            const idx = seatOf(sock);
            if (idx < 0 || !room.state) return;
            const r = runCommand(idx, m.cmd, `${room.seats[idx].name}: ${m.label || m.cmd?.t}`);
            if (!r.ok) { sock.send({ t: 'error', err: r.err }); return; }
            broadcastState(); scheduleBots();
            break;
        }
        // ── Заготовка фазы I ────────────────────────────────────────────────────────────
        // Игрок репетирует свою фазу I, пока ход у другого: репетиция идёт на приватной копии
        // состояния. Сами шаги заготовки хранит клиент; здесь — только черновик для интерфейса.
        case 'plan': {
            const idx = seatOf(sock);
            if (idx < 0 || !room.state) return;
            if (!m.on) { room.plans.delete(idx); sendState(sock); break; }
            const st = planStateOf(room.state, idx);
            if (!st) { sock.send({ t: 'error', err: 'Заготовить ход можно только в идущей партии' }); return; }
            room.plans.set(idx, st);
            sendPlanState(sock, idx);
            break;
        }
        case 'planCmd': {
            const idx = seatOf(sock);
            const st = room.plans.get(idx);
            if (!st) { sock.send({ t: 'error', err: 'Заготовка не открыта' }); return; }
            // Шаг проверяется на копии копии: отклонённый шаг не портит уже собранную заготовку,
            // а шаг, которым фаза I заканчивается, в заготовку не входит вовсе.
            const r = applyPlanStep(st, idx, m.cmd);
            if (!r.ok) { sock.send({ t: 'error', err: r.err }); return; }
            room.plans.set(idx, r.state);
            sock.send({ t: 'planOk', cmd: m.cmd, label: m.label });
            sendPlanState(sock, idx);
            break;
        }
        // Отмена шага: черновик собирается заново из настоящего стола и присланного списка.
        case 'planReset': {
            const idx = seatOf(sock);
            if (idx < 0 || !room.state) return;
            const st = planStateOf(room.state, idx);
            if (!st) return;
            const cmds = Array.isArray(m.cmds) ? m.cmds : [];
            if (cmds.length > 100) { sock.send({ t: 'error', err: 'В заготовке слишком много шагов' }); return; }
            for (let i = 0; i < cmds.length; i++) {
                const r = applyPlanStep(st, idx, cmds[i]);
                if (!r.ok) { sock.send({ t: 'error', err: `Не удалось восстановить шаг ${i + 1}: ${r.err}` }); return; }
                // applyPlanStep возвращает изолированную копию, следующий шаг идёт по ней.
                Object.assign(st, r.state);
            }
            room.plans.set(idx, st);
            sendPlanState(sock, idx);
            break;
        }
        // Ход дошёл до меня и я согласился: заготовка разыгрывается целиком — или никак.
        case 'replay': {
            const idx = seatOf(sock);
            if (idx < 0 || !room.state) return;
            if (room.state.stage !== 'turn') { sock.send({ t: 'error', err: 'Партия уже окончена' }); return; }
            const r = replayPlan(room.state, idx, m.cmds);
            room.plans.delete(idx);
            if (!r.ok) { sock.send({ t: 'replayFail', at: r.at, err: r.err }); sendState(sock); return; }
            const before = JSON.parse(r.snapshot);
            room.undo.push({ json: r.snapshot, seat: idx, label: `${room.seats[idx].name}: заготовка фазы I`, self: !room.seats[idx].bot && revealedNothing(before, room.state) });
            if (room.undo.length > UNDO_LIMIT) room.undo.shift();
            if (room.state.stage === 'over') saveGame('autosave-final');
            notice(`${room.seats[idx].name} разыгрывает заготовку фазы I`);
            broadcastState(); scheduleBots();
            break;
        }
        case 'undo': {
            const idx = seatOf(sock);
            const target = undoTarget(), last = room.undo[target];
            if (!last || !room.state) return;
            const self = last.self && last.seat === idx && target === room.undo.length - 1;
            if (!self && !isHost(sock)) { sock.send({ t: 'error', err: 'Отменить чужое или открывшее скрытое действие может только хозяин стола' }); return; }
            room.undo.length = target;
            room.state = JSON.parse(last.json);
            room.state.events = [{ k: 'undo' }];
            notice(`Отмена: ${last.label}`);
            broadcastState(); scheduleBots();
            break;
        }
        case 'save': {
            if (!isHost(sock)) return;
            const n = saveGame(m.name);
            if (n) notice('Партия сохранена: ' + n);
            broadcastLobby();
            break;
        }
        case 'load': {
            if (!isHost(sock)) return;
            if (loadGame(m.name)) {
                // Sandboxes take the lobby's current mode and house rules (to try them out).
                if (/^Песочница/.test(m.name) && room.state) {
                    Object.assign(room.state, normalizeRules(room.settings.mode, room.settings.rules), { balance: normalizeBalance(room.settings.balance), exp: normalizeLobbyExp([...(room.state.exp || []), ...(room.settings.exp || [])], room.settings.mode) });
                }
                notice('Загружена партия: ' + m.name); for (const c of clients) { const i = seatOf(c); c.send({ t: 'welcome', token: i >= 0 ? room.seats[i].token : null, seat: i, build: BUILD, relief: RELIEF_NOTE }); } broadcastLobby(); broadcastState(); scheduleBots();
            }
            break;
        }
        case 'newGame': {
            if (!isHost(sock)) return;
            clearTimeout(botTimer);
            botTimer = null;
            if (room.state && room.state.stage !== 'over') saveGame('Автосохранение');
            room.phase = 'lobby'; room.state = null; room.undo = []; room.plans.clear();
            room.seats = room.seats.filter(s => s.socket || s.bot);
            broadcastLobby();
            for (const c of clients) c.send({ t: 'reset' });
            break;
        }
        case 'chat': {
            const idx = seatOf(sock);
            const text = String(m.text || '').replace(/[<>]/g, '').trim().slice(0, 200);
            if (!text) return;
            const msg = { from: idx >= 0 ? room.seats[idx].name : 'Зритель', text, at: Date.now() };
            room.chat.push(msg); if (room.chat.length > 200) room.chat.shift();
            for (const c of clients) c.send({ t: 'chat', msg });
            break;
        }
        case 'away': {
            // A player may hand their seat to a bot (and take it back).
            const idx = seatOf(sock);
            if (idx < 0 || !room.state) return;
            room.state.players[idx].away = !!m.on;
            broadcastState(); scheduleBots();
            break;
        }
    }
}

// ---------------------------------------------------------------------------------------------
let PORT = PORT_BASE;
const server = http.createServer(serve);
server.on('upgrade', (req, sock) => {
    if (!/^\/ws\b/.test(req.url)) { sock.destroy(); return; }
    const key = req.headers['sec-websocket-key'];
    if (!key) { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const ws = new Socket(sock);
    clients.add(ws);
    // Last line of defence: an engine bug must not take the whole server down with it.
    ws.onmessage = (m) => {
        try { onMessage(ws, m); }
        catch (e) { console.error('engine error:', e); try { ws.send({ t: 'error', err: 'Ошибка движка: ' + e.message }); } catch { /* socket gone */ } }
    };
    ws.onclose = () => {
        clients.delete(ws);
        const i = seatOf(ws);
        if (i >= 0) {
            room.seats[i].socket = null;
            room.plans.delete(i);      // черновик заготовки живёт, пока игрок за столом
            if (room.phase === 'lobby') room.seats.splice(i, 1);
            else notice(room.seats[i].name + ' отключился');
            broadcastLobby();
        }
    };
});
function openBrowser(link) {
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', link]] : process.platform === 'darwin' ? ['open', [link]] : ['xdg-open', [link]];
    try { spawn(cmd[0], cmd[1], { detached: true, stdio: 'ignore' }).unref(); } catch { /* the address is printed anyway */ }
}
function listen(port, tries = 0) {
    server.once('error', (e) => { if (e.code === 'EADDRINUSE' && tries < 20) listen(port + 1, tries + 1); else throw e; });
    server.listen(port, '0.0.0.0', () => {
        PORT = port;
        console.log(`\n  Ведьмак: Старый мир — сервер запущен (сборка ${BUILD})`);
        console.log(`  Этот компьютер:  http://localhost:${port}/`);
        for (const a of lanAddresses()) console.log(`  Друзья по сети:  http://${a}:${port}/`);
        console.log('');
        if (process.argv.includes('--open')) openBrowser(`http://localhost:${port}/`);
    });
}
// Sandbox positions (fight test, poker test, mid-game) are always available in the lobby.
try { if (SCENARIO_NAMES.some(n => !listSaves().includes(n))) writeScenarios(); } catch (e) { console.warn('scenarios:', e.message); }
listen(PORT_BASE);
