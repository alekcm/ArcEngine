// ============================================================================
//  eu-server.mjs — the EU4 game server: rooms, seats, state, history, undo.
// ----------------------------------------------------------------------------
//  node tools/eu-server.mjs [--port=8090] [--host=0.0.0.0]
//
//  The server is the only owner of the game state. It loads the EU layer's own
//  scripts (the same files the browser loads) into a sandbox context, so the
//  rules are implemented exactly once — in js/eu/EURules.js — and the server
//  cannot drift from the client.
//
//  A client sends intents; the server:
//    1. validates the command against the schema (EURules.validate)
//    2. applies it (EURules.apply) — the only writer of the state
//    3. keeps a snapshot per command, so undo is exact
//    4. broadcasts EUView.build(state, seat) to every seat, each its own view
//
//  Nothing else in this process knows the rules. Transport only.
//  Zero dependencies: node:http, node:crypto, node:vm.
// ============================================================================
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import vm from 'node:vm';
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const argOf = (name, fallback) => {
    const hit = process.argv.find(a => a.startsWith(`--${name}=`));
    return hit ? hit.split('=')[1] : fallback;
};
const PORT = Number(argOf('port', /^\d+$/.test(process.env.EU_PORT || '') ? process.env.EU_PORT : 8090));
const HOST = argOf('host', process.env.EU_HOST || '0.0.0.0');
// A launcher opens the browser for the player; --no-open keeps it to the console.
const NO_OPEN = process.argv.includes('--no-open') || process.env.EU_NO_OPEN === '1';
const MAX_HISTORY = 80;          // snapshots kept for undo
const MAX_UNDO = 20;             // how far back a host may roll
// How long a room outlives its last connection: a blink of the network must not
// destroy a game that lives only in this process.
const ROOM_GRACE_MS = Number(process.env.EU_ROOM_GRACE_MS || 30 * 60 * 1000);
const MAX_MESSAGE = 32 * 1024 * 1024;   // one client message, a save file included

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8',
};

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', ylw: '\x1b[33m', cyn: '\x1b[36m' };

// ---------------------------------------------------------------------------
//  The EU layer, loaded once, exactly as the browser loads it
// ---------------------------------------------------------------------------
/** @returns {any} the sandbox context with EU_DATA, EUIcons, EUState, EURules, EUView */
function loadLayer() {
    const ctx = vm.createContext({ console, Math, JSON, Number, String, Array, Object, Error, isNaN });
    const files = ['EUData.js', 'EUGeography.js', 'EUIcons.js', 'EURulesData.js', 'EUQaScenarios.js', 'EUPlayers.js', 'EUBudget.js',
        'EUTrade.js', 'EUEffects.js', 'EURebels.js', 'EUNpr.js', 'EUSiege.js', 'EUColonies.js', 'EUState.js', 'EUBotTarget.js', 'EUBotDiplo.js', 'EUBotCuria.js', 'EUBotNaval.js', 'EUBotAdmin.js', 'EUBot.js', 'EURules.js', 'EUView.js'];
    for (const file of files) {
        const full = path.join(ROOT, 'js', 'eu', file);
        vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: 'js/eu/' + file });
    }
    // Top-level `const` is visible to the other files but is NOT a property of the
    // sandbox object (exactly like a browser's window): read it by name.
    const get = name => vm.runInContext(name, ctx);
    // Contracts the transport relies on; fail loudly at boot, not on the first move.
    for (const name of ['EUState', 'EURules', 'EUView']) {
        if (typeof get(name) !== 'object') throw new Error('слой не загрузил ' + name);
    }
    return { ctx, get };
}

let layer;
try {
    layer = loadLayer();
} catch (e) {
    console.error(`${C.red}  Слой js/eu не загрузился: ${e.message}${C.r}`);
    process.exit(1);
}
const State = layer.get('EUState');
const Rules = layer.get('EURules');
const View = layer.get('EUView');

// ---------------------------------------------------------------------------
//  Rooms
// ---------------------------------------------------------------------------
/** @typedef {{ id:string, name:string, state:any, history:any[], players:any[], code:string, dropTimer?:any, resume?:any, restored?:boolean }} Room */
/** @type {Map<string, Room>} */
const rooms = new Map();
/** clientId -> { room, seat } */
const clients = new Map();
let nextClient = 1;
let nextRoom = 1;

/** A room code a person can read out: four letters/digits, no lookalikes. */
function roomCode() {
    const alphabet = 'ACDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (;;) {
        let code = '';
        for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
        if (!rooms.has(code)) return code;
    }
}

function newRoom(hostName, scenario) {
    const code = roomCode();
    const state = State.create({
        seed: (Date.now() ^ (nextRoom * 2654435761)) >>> 0,
        // An unknown id is harmless: EURules reads `state.opts.scenario` only
        // through `scenarioOf`, which falls back to the unrestricted generic
        // setup for any id its own data does not list.
        scenario: typeof scenario === 'string' ? scenario : '',
    });
    /** @type {Room} */
    const room = { id: 'r' + nextRoom++, code, name: 'Партия ' + code, state, history: [], players: [] };
    rooms.set(code, room);
    return room;
}

function viewOf(room, seat) {
    const view = View.build(room.state, seat);
    if (room.resume) {
        const { snapshot, slots } = room.resume;
        view.resume = { age: snapshot.turn.age, round: snapshot.turn.round, realmCount: snapshot.seats.filter(s => s.realm).length, slots: slots.map(slot => {
            const occupant = room.state.seats.find(s => s.choice === slot.seat);
            return { seat: slot.seat, realm: slot.realm, name: slot.name, occupant: occupant?.seat ?? null };
        }) };
    }
    view.undoAvailable = Math.min(room.history.length, MAX_UNDO);
    return view;
}

function send(socket, obj) {
    if (!socket || socket.destroyed) return;
    try { socket.write(frame(JSON.stringify(obj))); } catch { /* the socket is gone; onclose follows */ }
}

function broadcast(room) {
    for (const p of room.players) if (p.socket) send(p.socket, { t: 'view', view: viewOf(room, p.seat) });
}

/** The private key of a seat: only its holder may sit back down on it. */
function seatToken(room, seat) {
    return room.code + '.' + seat + '.' + randomBytes(16).toString('hex') + '.' + room.id;
}

/** Who is this connection? */
function seatOf(clientId) {
    const link = clients.get(clientId);
    if (!link) return null;
    const room = rooms.get(link.room);
    if (!room) return null;
    return { room, seat: link.seat, player: room.players.find(p => p.seat === link.seat) || null };
}

/**
 * Apply one intent. This is the ONLY place that calls EURules.apply; the
 * history snapshot is taken before the state changes, so undo is exact.
 */
function handle(clientId, socket, intent) {
    const t = intent && intent.t;
    if (t === 'list') {
        send(socket, { t: 'rooms', rooms: [...rooms.values()].map(r => ({ code: r.code, name: r.name, seats: r.state.opts.maxSeats, taken: r.players.filter(p => p.connected).length, phase: r.state.phase })) });
        return;
    }
    if (t === 'create') {
        const room = newRoom(null, typeof intent.scenario === 'string' ? intent.scenario : '');
        rooms.get(room.code).players.length = 0;
        join(clientId, socket, room);
        if (typeof intent.name === 'string') applyIntent(clientId, room, { t: 'setName', name: intent.name });
        broadcast(room);
        return;
    }
    if (t === 'join') {
        const room = rooms.get(String(intent.code || '').toUpperCase());
        if (!room) { send(socket, { t: 'error', message: 'нет партии с кодом ' + intent.code }); return; }
        // A reconnecting player presents the private token and gets their seat back.
        if (typeof intent.token === 'string' && takeBack(clientId, socket, room, intent.token)) return;
        join(clientId, socket, room, intent.name);
        return;
    }
    if (t === 'checkIntent') {
        const link = seatOf(clientId);
        if (!link) { send(socket, { t: 'error', message: 'вы не за столом' }); return; }
        const state = link.room.state, cmd = intent.cmd;
        // Evaluate only an ordinary action on a detached clone; do not journal,
        // broadcast, consume RNG or reveal the private draft to anyone else.
        const allowed = new Set(['move','recruit','siege','naval','influence','fabricateClaims','convertArea','coreToken','explore','colonize','research','takeEvent','playCard','appoint','fireCharacter','declareWar','warOnNpr','trade','increaseStability','takeLoan','repayLoan','pass','useDisplay','swapIdea','subjugate','diplomacy','royalMarriage','alliance','forgeAlliance','stateReligion','changeFocus','cutTies','leaveHre','rejoinHre','papalAction','cardinal','disband','retire','shiaDevelop','activatePowerStruggle','refreshManpower','scoreMission','raiseAuthority','seatCuria']);
        let result = { ok:false };
        if (cmd && allowed.has(cmd.t) && state.phase === 'play' && state.turn?.phase === 'action' && Number(state.turn.seat) === Number(link.seat) && !state.eventResolution && !state.trade?.pending?.length && !state.mats?.[link.seat]?.hasPassed && !(state.battles || []).some(b => b.open)) {
            try { result = Rules.apply(State.clone(state), cmd, { seat: link.seat, now: Date.now() }); } catch { result = {ok:false}; }
        }
        send(socket, {t:'intentCheck', n:intent.n, seq:state.seq, ok:!!result.ok});
        return;
    }
    if (t === 'intent') {
        const link = seatOf(clientId);
        if (!link) { send(socket, { t: 'error', message: 'вы не за столом' }); return; }
        // `n` is the client's own counter: every answer carries it back, so a panel
        // knows which button the answer belongs to (and a test need not guess).
        applyIntent(clientId, link.room, intent.cmd, intent.n);
        return;
    }
    if (t === 'save') {
        const link = seatOf(clientId);
        if (!link || !link.room.state.seats.find(s => s.seat === link.seat && s.host)) {
            send(socket, { t: 'rejected', cmd: 'save', message: 'сохранить партию может только организатор' }); return;
        }
        if (link.room.resume) { send(socket, { t: 'rejected', cmd: 'save', message: 'сначала продолжите сохранённую партию' }); return; }
        const state = link.room.state;
        send(socket, { t: 'save', save: State.toSave(state, Date.now()), name: 'eu4-' + link.room.code + '-a' + state.turn.age + 'r' + state.turn.round + '.json' });
        return;
    }
    if (t === 'load') {
        const link = seatOf(clientId);
        const refuse = message => send(socket, { t: 'rejected', cmd: 'load', message });
        if (link && !link.room.state.seats.find(s => s.seat === link.seat)?.host) return refuse('загрузить партию может только организатор');
        if (link && !['lobby', 'over'].includes(link.room.state.phase)) return refuse('партия уже идёт: сохранение кладут в лобби');
        if (typeof intent.save !== 'string' || intent.save.length > 16 * 1024 * 1024) return refuse('файл сохранения отсутствует или слишком велик');
        let snapshot, slots;
        try {
            const read = State.fromSave(intent.save);
            if (!read.ok) return refuse(read.why);
            snapshot = read.state;
            if (!snapshot.seats.every(s => Number.isInteger(s.seat) && s.seat >= 0 && s.seat < snapshot.opts.maxSeats)
                || new Set(snapshot.seats.map(s => s.seat)).size !== snapshot.seats.length) return refuse('некорректные места в сохранении');
            slots = snapshot.seats.filter(s => !snapshot.bots?.[s.seat] && !snapshot.mats?.[s.seat]?.bot);
            if (!slots.length) return refuse('в сохранении нет мест для игроков');
            Rules.resumeExpansion(snapshot);
            for (const slot of slots) View.build(snapshot, slot.seat);
        } catch { return refuse('состояние сохранения повреждено или несовместимо'); }
        const players = link?.room.players.filter(p => p.connected) || [];
        if (players.length > slots.length) return refuse('в сохранении меньше мест, чем игроков в комнате');
        const room = link?.room || newRoom(null, snapshot.opts.scenario);
        // The live lobby is a separate, empty table. No projection, command or
        // undo can reach the private snapshot until the last player is ready.
        const lobby = State.create({ maxSeats: snapshot.opts.maxSeats, scenario: snapshot.opts.scenario, startYear: snapshot.opts.startYear });
        lobby.seq = room.state.seq + 1;
        lobby.seats = players.map(p => ({ seat: p.seat, name: room.state.seats.find(s => s.seat === p.seat)?.name || p.name,
            realm: null, host: p.seat === link.seat, connected: true, ready: false }));
        room.players = players;
        room.state = lobby;
        room.history.length = 0;
        room.resume = { snapshot, slots };
        if (link) broadcast(room); else join(clientId, socket, room, intent.name);
        send(socket, { t: 'ack', cmd: 'load', accepted: true, seq: lobby.seq, changed: true });
        return;
    }
    if (t === 'leave') { leave(clientId, true); return; }
    if (t === 'ping') { send(socket, { t: 'pong', now: Date.now() }); return; }
}

// No setup or gameplay commands in a restore lobby: selection identifies a
// saved seat, independently of both arrival order and who uploaded the file.
function resumeIntent(room, seat, socket, cmd, n) {
    const { slots, snapshot } = room.resume, seats = room.state.seats;
    const mine = seats.find(s => s.seat === seat);
    const refuse = message => send(socket, { t: 'rejected', n, cmd: cmd?.t, message });
    if (cmd?.t === 'chooseResumeSeat') {
        const slot = slots.find(s => s.seat === cmd.seat);
        if (cmd.seat !== null && (!slot || seats.some(s => s !== mine && s.choice === slot.seat))) return refuse('это место недоступно');
        mine.choice = slot?.seat ?? null; mine.realm = slot?.realm ?? null; mine.ready = false;
    } else if (cmd?.t === 'setReady' && typeof cmd.ready === 'boolean') {
        if (mine.choice == null) return refuse('сначала выберите место из сохранения');
        mine.ready = cmd.ready;
    } else return refuse('выберите место из сохранения и подтвердите готовность');
    room.state.seq++;
    if (seats.length === slots.length && seats.every(s => s.connected && s.ready)) {
        const bindings = room.players.map(p => ({ p, source: seats.find(s => s.seat === p.seat),
            link: [...clients.values()].find(c => c.room === room.code && c.seat === p.seat) }));
        snapshot.seq = Math.max(snapshot.seq, room.state.seq) + 1;
        for (const saved of snapshot.seats) saved.host = false;
        for (const { p, source, link } of bindings) {
            const saved = slots.find(s => s.seat === source.choice);
            saved.connected = true; saved.host = source.host; saved.name = source.name;
            p.seat = link.seat = saved.seat; p.name = saved.name; // Keep this connection’s private return token across the handoff.
            send(p.socket, { t: 'joined', code: room.code, seat: p.seat, token: p.token });
        }
        room.state = snapshot;
        room.restored = true;
        delete room.resume;
    }
    broadcast(room);
    send(socket, { t: 'ack', n, cmd: cmd.t, accepted: true, seq: room.state.seq, changed: true });
}

/** The one road from a client command to the state. */
function applyIntent(clientId, room, cmd, n) {
    const link = clients.get(clientId);
    if (!link) return;
    const socket = () => room.players.find(p => p.seat === link.seat)?.socket;
    if (room.resume) return resumeIntent(room, link.seat, socket(), cmd, n);
    const before = State.clone(room.state);
    const res = Rules.apply(room.state, cmd, { seat: link.seat, now: Date.now() });

    if (!res.ok) {
        send(socket(), { t: 'rejected', n, cmd: cmd && cmd.t, message: res.reason });
        return;
    }
    if (res.result && res.result.undo) {
        rollback(room, res.result.undo, link.seat, n);
        return;
    }
    if (res.changed) {
        // Automatic procedures are part of the same undoable user command: when
        // one of them breaks, the whole command is taken back.
        try { Rules.autoAdvanceRound(room.state); }
        catch (e) {
            console.error('autoAdvanceRound:', e);
            room.state = before;
            send(socket(), { t: 'rejected', n, cmd: cmd && cmd.t, message: 'сбой автоматического шага: ' + (e && e.message || e) });
            return;
        }
        room.history.push(before);
        if (room.history.length > MAX_HISTORY) room.history.shift();
    }
    // Views first, then the ack: a client that waits for the ack already holds
    // the new state, so nobody has to guess which broadcast belongs to what.
    broadcast(room);
    send(socket(), { t: 'ack', n, cmd: cmd && cmd.t, accepted: true, seq: room.state.seq, changed: res.changed });
}

/** Exact undo: put back the snapshot taken before the Nth command back. */
function rollback(room, steps, seat, ackN) {
    const howMany = Math.min(steps, room.history.length, MAX_UNDO);
    const socket = () => room.players.find(p => p.seat === seat)?.socket;
    if (howMany < 1) {
        send(socket(), { t: 'rejected', n: ackN, cmd: 'undo', message: 'откатывать нечего' });
        return;
    }
    let snapshot = null;
    for (let i = 0; i < howMany; i++) snapshot = room.history.pop();
    if (!snapshot) return;
    const previousSeq = room.state.seq;
    // Who sits at the table is a fact of the connections, not of the snapshot:
    // a player who joined since keeps the seat, and nobody turns "offline".
    for (const now of room.state.seats) {
        const then = snapshot.seats.find(s => s.seat === now.seat);
        if (then) then.connected = now.connected;
        else if (room.players.some(p => p.seat === now.seat)) snapshot.seats.push({ ...now, realm: null, ready: false });
    }
    room.state = snapshot;
    // Revisions identify broadcasts, not the restored snapshot. Never reuse one.
    room.state.seq = previousSeq;
    // The rollback itself is a fact of the party: it stays in the journal.
    Rules.log(room.state, { kind: 'undo', data: { steps: howMany, by: seat } }, seat);
    room.state.seq++;
    broadcast(room);
    send(socket(), { t: 'ack', n: ackN, cmd: 'undo', accepted: true, seq: room.state.seq, undone: howMany });
}

/** Return to my own seat with the private token; false when the token is not ours. */
function takeBack(clientId, socket, room, token) {
    const player = room.players.find(p => p.token === token);
    if (!player) return false;
    const seat = player.seat;
    leave(clientId);
    // The previous connection of this seat may not have closed yet. It lets go of
    // the seat now, or its late `close` would disconnect the returned player.
    for (const [id, link] of clients) if (link.room === room.code && link.seat === seat) clients.delete(id);
    clearTimeout(room.dropTimer);
    player.connected = true;
    player.socket = socket;
    const s = room.state.seats.find(x => x.seat === seat);
    if (s) s.connected = true;
    clients.set(clientId, { room: room.code, seat });
    send(socket, { t: 'joined', code: room.code, seat, token });
    broadcast(room);
    return true;
}

function join(clientId, socket, room, name) {
    if ((room.restored && !room.resume && room.state.phase !== 'lobby') || (room.resume && room.players.length >= room.resume.slots.length)) {
        send(socket, { t: 'error', message: 'в партии нет свободных мест' }); return;
    }
    leave(clientId); // one seat per connection
    // A bot holds its place at the table, so a person joining never sits on it.
    const taken = new Set(room.players.map(p => p.seat));
    for (const key of Object.keys(room.state.bots || {})) taken.add(Number(key));
    let seat = 0;
    while (taken.has(seat)) seat++;
    if (seat >= room.state.opts.maxSeats) {
        send(socket, { t: 'error', message: 'в партии нет свободных мест' });
        return;
    }
    const player = { seat, name: String(name || 'Игрок ' + (seat + 1)).slice(0, 40), connected: true, socket, token: seatToken(room, seat) };
    clearTimeout(room.dropTimer);
    room.players.push(player);
    room.state.seats.push({ seat, name: player.name, realm: null, ready: false, host: !room.state.seats.some(s => s.host), connected: true });
    clients.set(clientId, { room: room.code, seat });
    send(socket, { t: 'joined', code: room.code, seat, token: player.token });
    broadcast(room);
}

/** @param {boolean} [onPurpose] the player left the table; false — the connection dropped */
function leave(clientId, onPurpose = false) {
    const link = clients.get(clientId);
    if (!link) return;
    clients.delete(clientId);
    const room = rooms.get(link.room);
    if (!room) return;
    const player = room.players.find(p => p.seat === link.seat);
    if (player) { player.connected = false; player.socket = null; }
    const seat = room.state.seats.find(s => s.seat === link.seat);
    if (seat) seat.connected = false;
    if (seat && room.resume) {
        seat.ready = false;
        if (onPurpose) {
            room.players = room.players.filter(p => p !== player);
            room.state.seats = room.state.seats.filter(s => s !== seat);
            if (seat.host && room.state.seats.length) (room.state.seats.find(s => s.connected) || room.state.seats[0]).host = true;
        }
    }
    // A party everybody left is dropped; one whose connections merely broke waits
    // for its players to come back with their tokens.
    if (room.players.some(p => p.connected)) { broadcast(room); return; }
    clearTimeout(room.dropTimer);
    if (onPurpose) { rooms.delete(room.code); return; }
    room.dropTimer = setTimeout(() => { if (rooms.get(room.code) === room) rooms.delete(room.code); }, ROOM_GRACE_MS);
    room.dropTimer.unref();
}

// ---------------------------------------------------------------------------
//  A very small WebSocket (RFC 6455): text messages, no extensions
// ---------------------------------------------------------------------------
function frame(text) {
    const payload = Buffer.from(text, 'utf8');
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x81, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    return Buffer.concat([head, payload]);
}

/** Decode one client frame; null when the buffer holds only part of a frame. */
function decode(buffer) {
    if (buffer.length < 2) return null;
    const opcode = buffer[0] & 0x0f;
    const masked = (buffer[1] & 0x80) !== 0;
    let len = buffer[1] & 0x7f;
    let off = 2;
    if (len === 126) { if (buffer.length < 4) return null; len = buffer.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buffer.length < 10) return null; len = Number(buffer.readBigUInt64BE(2)); off = 10; }
    const maskLen = masked ? 4 : 0;
    if (len > MAX_MESSAGE) return { close: true, size: buffer.length };
    if (buffer.length < off + maskLen + len) return null;
    const mask = masked ? buffer.subarray(off, off + 4) : null;
    const data = Buffer.from(buffer.subarray(off + maskLen, off + maskLen + len));
    if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
    const size = off + maskLen + len;
    if (opcode === 0x8) return { close: true, size };
    if (opcode === 0x9) return { ping: true, size, data };
    // A browser cuts a long message (a save file) into several frames: 0x1 opens
    // it, 0x0 continues it, and FIN marks the last one.
    if (opcode === 0x1 || opcode === 0x0) return { first: opcode === 0x1, fin: (buffer[0] & 0x80) !== 0, part: data, size };
    return { size };
}

// ---------------------------------------------------------------------------
//  HTTP: the game itself + a status line
// ---------------------------------------------------------------------------
const VERSION = (() => {
    try {
        const head = fs.readFileSync(path.join(ROOT, '.git', 'HEAD'), 'utf8').trim();
        if (!head.startsWith('ref:')) return head.slice(0, 7);
        const ref = head.replace('ref:', '').trim();
        return fs.readFileSync(path.join(ROOT, '.git', ref), 'utf8').trim().slice(0, 7);
    } catch { return 'dev'; }
})();
const STARTED = Date.now();

const server = http.createServer(async (req, res) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end('bad url'); return; }
    // A room code alone must not disclose all players' private hands.
    if (pathname === '/eu/save') { res.writeHead(403).end('use the host connection'); return; }
    if (pathname === '/eu/status') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify({
            ok: true, version: VERSION, uptime: Math.round((Date.now() - STARTED) / 1000),
            rooms: [...rooms.values()].map(r => ({ code: r.code, phase: r.state.phase, seq: r.state.seq, seats: r.state.seats.length })),
        }));
        return;
    }
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end('forbidden'); return; }
    try {
        const stat = await fsp.stat(file);
        if (!stat.isFile()) throw new Error('not a file');
        const body = await fsp.readFile(file);
        res.writeHead(200, {
            'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
            'content-length': body.length,
            'cache-control': 'no-store',
        });
        res.end(body);
    } catch {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    }
});

server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return; }
    const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);

    const id = 'c' + (nextClient++);
    let buffer = Buffer.alloc(0);
    /** @type {Buffer[]} */
    let parts = [];
    let partsSize = 0;
    socket.on('data', chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        for (;;) {
            const msg = decode(buffer);
            if (!msg) break;
            buffer = buffer.subarray(msg.size);
            if (msg.close) { socket.end(); return; }
            if (msg.ping) { socket.write(Buffer.concat([Buffer.from([0x8a, msg.data.length]), msg.data])); continue; }
            if (!msg.part) continue;
            if (msg.first) { parts = []; partsSize = 0; }
            parts.push(msg.part); partsSize += msg.part.length;
            if (partsSize > MAX_MESSAGE) { socket.destroy(); return; }
            if (!msg.fin) continue;
            const text = Buffer.concat(parts).toString('utf8');
            parts = []; partsSize = 0;
            let intent;
            try { intent = JSON.parse(text); } catch { continue; }
            // One bad message must not take down every other table of the server.
            try { handle(id, socket, intent); }
            catch (e) {
                console.error('handle:', e);
                send(socket, { t: 'error', message: 'внутренняя ошибка сервера: ' + (e && e.message || e) });
            }
        }
    });
    socket.on('close', () => leave(id));
    socket.on('error', () => leave(id));
});

server.on('error', err => {
    if (err && err.code === 'EADDRINUSE') {
        console.error(`${C.red}  Порт ${PORT} занят. Запустите с --port=${PORT + 1}.${C.r}`);
        process.exit(1);
    }
    throw err;
});

server.listen(PORT, HOST, () => {
    const lan = Object.entries(os.networkInterfaces())
        .flatMap(([, list]) => list || [])
        .filter(i => i.family === 'IPv4' && !i.internal)
        .map(i => i.address);
    console.log(`\n${C.cyn}${C.b}  EU4 — сервер${C.r} ${C.dim}«Цена власти» · ${VERSION}${C.r}`);
    console.log(`  ${C.grn}слушает${C.r}   http://${HOST}:${PORT}`);
    for (const ip of lan) console.log(`  ${C.grn}в сети${C.r}     http://${ip}:${PORT}`);
    console.log(`  ${C.dim}${Object.keys(Rules.INTENTS).length} команд · состояние, история и откат — здесь${C.r}\n`);
    console.log(`  ${C.grn}${C.b}Игра: http://localhost:${PORT}/${C.r} ${C.dim}← открывайте этот адрес${C.r}\n`);
    if (!NO_OPEN) {
        // The page IS the game: the browser lands on the table, no address to type.
        const addr = `http://localhost:${PORT}/`;
        const cmd = process.platform === 'win32' ? 'cmd' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
        const args = process.platform === 'win32' ? ['/c', 'start', '', addr] : [addr];
        try {
            execFile(cmd, args, () => {});
        } catch {
            // A headless box has no browser: the printed address is the answer.
        }
    }
});
