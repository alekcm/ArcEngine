// ============================================================================
//  Nemesis — LAN game server (Node ≥ 18, zero dependencies)
// ----------------------------------------------------------------------------
//  * serves the client (nemesis/client) and the Babylon runtime (../libs);
//  * hand-rolled WebSocket (RFC 6455) — no npm packages;
//  * authoritative rules: the full state lives only here, clients get filtered views;
//  * undo: a JSON snapshot is pushed before every accepted answer; the host may
//    roll back step by step, everyone is notified.
//
//    node server.mjs            -> port 8090 (or the next free one)
//    node server.mjs --port=N
// ============================================================================
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import os from 'node:os';
import crypto from 'node:crypto';
import { createGame } from './shared/engine/setup.mjs';
import { playableEnemySet, validRulesMode, rulesModeOf, enemySetAllowed, lobbyEnemySetId } from './shared/dlc.mjs';
import { answer, claimDestination } from './shared/engine/core.mjs';
import { viewFor } from './shared/view.mjs';
import { CHARACTERS } from './shared/data/cards.mjs';
import { characterPartSlots, characterParts } from './shared/appearance.mjs';

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SAVES_DIR = path.join(HERE, 'saves');
if (!fs.existsSync(SAVES_DIR)) {
    try { fs.mkdirSync(SAVES_DIR, { recursive: true }); } catch { /* ignore */ }
}
const argPort = process.argv.find(a => /^--port=\d+$/.test(a));
const PORT_BASE = argPort ? Number(argPort.split('=')[1]) : 8090;
// The tunnel and direct-IP launchers forward a FIXED port to this process. If the server quietly
// walked up to the next free port, the tunnel would point at nothing and friends would get 502 —
// so those launchers pass --strict-port: stay on the asked port or say why.
const STRICT_PORT = process.argv.includes('--strict-port');
const MAX_PLAYERS = 5;
const UNDO_LIMIT = 300;
// Temporary join link published by nemesis_p2p.bat (tunnel-launcher.mjs) and P2P signalling
// rooms for nemesis_direct_p2p.bat: they live only in this process, no relay is involved.
let TUNNEL_URL = '';
const P2P_SIGNAL = new Map();

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
    '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

// ---------------------------------------------------------------------------------------------
// Build stamp
// ---------------------------------------------------------------------------------------------
/** A stamp of the client's own source (client/ and shared/). It is injected into index.html and
 *  sent with every state: a tab that survived a server restart compares the two and reloads itself,
 *  so nobody ever plays on yesterday's scene while the server serves a new one. */
function buildStamp() {
    const files = [];
    const walk = (dir) => {
        let list = [];
        try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of list) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) walk(p);
            else if (/\.(js|mjs|css|html)$/.test(e.name)) files.push(p);
        }
    };
    walk(path.join(HERE, 'client'));
    walk(path.join(HERE, 'shared'));
    files.sort();
    const h = crypto.createHash('sha1');
    for (const f of files) {
        const st = fs.statSync(f);
        h.update(path.relative(HERE, f)); h.update(String(Math.round(st.mtimeMs))); h.update(String(st.size));
    }
    return h.digest('hex').slice(0, 12);
}
const BUILD = buildStamp();

// ---------------------------------------------------------------------------------------------
// Internet entrances (both are local helpers, not a relay)
// ---------------------------------------------------------------------------------------------
/** The temporary trycloudflare URL of nemesis_p2p.bat. The launcher publishes it from this very
 *  machine, so only a request from loopback may set it; everyone gets it back in the lobby. */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
function serveTunnelApi(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ url: TUNNEL_URL }));
        return;
    }
    if (req.method === 'POST') {
        if (!LOOPBACK.has(req.socket.remoteAddress || '')) { res.writeHead(403); res.end(); return; }
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 2048) req.destroy(); });
        req.on('end', () => {
            try {
                const value = JSON.parse(body || '{}').url;
                if (value !== '' && (typeof value !== 'string' || !/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(value))) throw new Error('invalid URL');
                TUNNEL_URL = value;
                res.writeHead(204); res.end();
                broadcastLobby();
            } catch { res.writeHead(400); res.end('Invalid tunnel URL'); }
        });
        return;
    }
    res.writeHead(405, { Allow: 'GET, POST' }); res.end();
}

/** WebRTC signalling for nemesis_direct_p2p.bat: the host stores its offer under a random room
 *  code, the guest answers it. Only the two short SDP strings pass through; the game itself runs
 *  browser-to-browser. Rooms expire after ten minutes. */
function serveP2PApi(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    const q = new URL(req.url, 'http://x').searchParams;
    const room = q.get('room') || '';
    const part = q.get('part') || '';
    const now = Date.now();
    for (const [key, value] of P2P_SIGNAL) if (now - value.created > 10 * 60_000) P2P_SIGNAL.delete(key);
    if (req.method === 'GET') {
        const signal = P2P_SIGNAL.get(room);
        if (!/^[a-f0-9]{24}$/.test(room) || !signal || !['offer', 'answer'].includes(part)) { res.writeHead(404); res.end(); return; }
        const sdp = signal[part];
        if (!sdp) { res.writeHead(204); res.end(); return; }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ sdp })); return;
    }
    if (req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 128 * 1024) req.destroy(); });
        req.on('end', () => {
            try {
                const data = JSON.parse(body || '{}');
                if (typeof data.sdp !== 'string' || data.sdp.length > 100_000) throw new Error('bad SDP');
                if (data.part === 'offer') {
                    const code = crypto.randomBytes(12).toString('hex');
                    P2P_SIGNAL.set(code, { offer: data.sdp, answer: '', created: Date.now() });
                    res.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ room: code })); return;
                }
                const signal = P2P_SIGNAL.get(data.room);
                if (data.part !== 'answer' || !signal) { res.writeHead(404); res.end(); return; }
                signal.answer = data.sdp;
                res.writeHead(204); res.end();
            } catch { res.writeHead(400); res.end('Invalid P2P signaling payload'); }
        });
        return;
    }
    res.writeHead(405, { Allow: 'GET, POST' }); res.end(); return;
}

// ---------------------------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------------------------
function cleanSaveName(n) { return String(n || '').replace(/[^\p{L}\p{N} _\-\.]/gu, '').trim().slice(0, 50); }

function serveStatic(req, res) {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    // Save files contain every player's hidden state. Download them over the host-only WebSocket.
    if (p.startsWith('/api/save/download')) { res.writeHead(403); res.end('Forbidden'); return; }
    if (p === '/api/tunnel') { serveTunnelApi(req, res); return; }
    if (p === '/api/p2p') { serveP2PApi(req, res); return; }
    // Several launchers open http://<ip>:<port>/client without a trailing slash. Relative links in
    // the page (style.css, app.js) would then resolve one level too high and 403 — the lobby would
    // come up unstyled and dead. Send the browser to the canonical /client/ instead.
    if (p === '/client') { res.writeHead(302, { Location: '/client/' }); res.end(); return; }
    if (p === '/' || p === '/index.html') { res.writeHead(302, { Location: '/client/' }); res.end(); return; }
    if (p === '/client/') p = '/client/index.html';
    if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    // Never serve arbitrary repository files: saves contain the full, unredacted game state.
    // Enforce the selected root after decoding as well, so encoded slashes cannot escape it.
    const root = p.startsWith('/client/') ? path.join(HERE, 'client')
        : p.startsWith('/shared/') ? path.join(HERE, 'shared')
        : p.startsWith('/libs/') ? path.join(REPO, 'libs')
        : p.startsWith('/Nemesis/') ? path.join(REPO, 'Nemesis') : null;
    if (!root) { res.writeHead(403); res.end(); return; }
    const prefix = p.slice(1).split('/')[0];
    const file = path.join(root, p.slice(prefix.length + 2));
    const rel = path.relative(root, file);
    if (rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) { res.writeHead(403); res.end(); return; }
    fs.stat(file, (err, st) => {
        if (err || !st.isFile()) { if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; } res.writeHead(404); res.end('404 ' + p); return; }
        const head = { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-store' };
        // The page carries the build stamp, and the entry module is requested under it: a reload after
        // a restart fetches the new scene instead of a cached one.
        if (/index\.html$/.test(p)) {
            fs.readFile(file, 'utf8', (e2, html) => {
                if (e2) { res.writeHead(500); res.end('500'); return; }
                const out = html.replace('<script type="module" src="app.js"></script>',
                    '<script>window.__BUILD = \'' + BUILD + '\';</script>\n<script type="module" src="app.js?v=' + BUILD + '"></script>');
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(out), 'Cache-Control': 'no-store' });
                res.end(out);
            });
            return;
        }
        res.writeHead(200, head);
        fs.createReadStream(file).pipe(res);
    });
}

// ---------------------------------------------------------------------------------------------
// Minimal WebSocket
// ---------------------------------------------------------------------------------------------
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
class Socket {
    constructor(sock) {
        this.sock = sock; this.buf = Buffer.alloc(0); this.alive = true; this.onmessage = null; this.onclose = null;
        sock.on('data', d => this.feed(d));
        sock.on('close', () => this.close());
        sock.on('error', () => this.close());
    }
    feed(d) {
        this.buf = Buffer.concat([this.buf, d]);
        for (;;) {
            if (this.buf.length < 2) return;
            const b0 = this.buf[0], b1 = this.buf[1];
            const op = b0 & 0x0f, masked = !!(b1 & 0x80);
            let len = b1 & 0x7f, off = 2;
            if (len === 126) { if (this.buf.length < 4) return; len = this.buf.readUInt16BE(2); off = 4; }
            else if (len === 127) { if (this.buf.length < 10) return; len = Number(this.buf.readBigUInt64BE(2)); off = 10; }
            const maskKey = masked ? this.buf.subarray(off, off + 4) : null;
            if (masked) off += 4;
            if (this.buf.length < off + len) return;
            const payload = Buffer.from(this.buf.subarray(off, off + len));
            this.buf = this.buf.subarray(off + len);
            if (masked) for (let i = 0; i < payload.length; i++) payload[i] ^= maskKey[i & 3];
            if (op === 8) { this.close(); return; }
            if (op === 9) { this.frame(10, payload); continue; }
            if (op === 1 && this.onmessage) { try { this.onmessage(JSON.parse(payload.toString('utf8'))); } catch (e) { console.error('bad message', e.message); } }
        }
    }
    frame(op, payload) {
        if (!this.alive) return;
        const len = payload.length;
        let head;
        if (len < 126) head = Buffer.from([0x80 | op, len]);
        else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
        else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
        try { this.sock.write(Buffer.concat([head, payload])); } catch (e) { this.close(); }
    }
    send(obj) { this.frame(1, Buffer.from(JSON.stringify(obj), 'utf8')); }
    close() { if (!this.alive) return; this.alive = false; try { this.sock.destroy(); } catch (e) { /* ignore */ } if (this.onclose) this.onclose(); }
}
function upgrade(req, sock) {
    const key = req.headers['sec-websocket-key'];
    if (!key) { sock.destroy(); return null; }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    return new Socket(sock);
}

// ---------------------------------------------------------------------------------------------
// Room / lobby
// ---------------------------------------------------------------------------------------------
const game = {
    phase: 'lobby',                   // 'lobby' | 'playing'
    seats: [],                        // [{token, name, charId, colors, appearances, ready, socket|null}]
    settings: { rules: 'redux', enemySet: 'redux', mode: 'original', seed: '', draft: false, adaptations: '3', noiseVariant: true, alienMode: 'weaknesses', aftermathRooms: false, intruderPlayer: false, undoAnyone: false }, poses: {},
    state: null,
    undo: [],                         // [{json, label}]
    history: [],                      // labels of accepted actions (for the undo list)
    chat: [],
};
const clients = new Set();            // sockets (spectators included)

function num(v) { v = Number(v); return Number.isFinite(v) ? Math.round(v * 100) / 100 : 0; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function seatOf(socket) { return game.seats.find(s => s.socket === socket); }
function hostSeat() { return game.seats.find(s => s.socket) || game.seats[0]; }
function isHost(socket) { const s = seatOf(socket); return s && s === hostSeat(); }

/** A card one player shows to the whole table (Tab over a card): text only, art from our own folders. */
function shownCard(card) {
    if (!card || typeof card !== 'object') return null;
    const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    const name = text(card.name, 80).trim();
    if (!name) return null;
    const art = text(card.art, 120);
    return { name, text: text(card.text, 400), tag: text(card.tag, 24),
        art: /^art\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+\.jpg$/.test(art) ? art : '' };
}

function lobbyMsg() {
    return { t: 'lobby', phase: game.phase, settings: game.settings,
        seats: game.seats.map((s, i) => ({ id: i, name: s.name, charId: s.charId, colors: s.colors,
            parts: characterParts(s.charId, s.appearances[s.charId]), ready: s.ready, online: !!s.socket, host: s === hostSeat() })),
        characters: Object.fromEntries(Object.entries(CHARACTERS).map(([k, c]) => [k, { name: c.name, color: c.color, health: c.health, zones: c.zones }])),
        addresses: lanAddresses(), port: friendPort(), tunnelUrl: TUNNEL_URL };
}
function broadcastLobby() { for (const c of clients) c.send(lobbyMsg()); }

function sendState(socket, full) {
    if (!game.state) return;
    const seat = seatOf(socket);
    const pid = seat ? game.seats.indexOf(seat) : null;
    const from = full ? 0 : (socket.logSeen || 0);
    const view = viewFor(game.state, pid, from);
    socket.logSeen = game.state.logSeq;
    socket.send({ t: 'state', you: pid, host: isHost(socket), view, full: !!full, build: BUILD, undoDepth: game.undo.length,
        canUndo: pid != null && canSelfUndo(pid), canRollBack: isHost(socket) || !!(game.settings.undoAnyone && pid != null),
        history: game.history.slice(-12), poses: full ? game.poses : undefined });
}

/** May this player take back their own last answer with Esc? The snapshot must be theirs, must not
 *  hide a rolled die or a peeked secret, and it must be their turn again (the same prompt owner). */
function canSelfUndo(pid) {
    const st = game.state; if (!st || !st.prompt) return false;
    const last = game.undo[game.undo.length - 1];
    if (!last || last.noSelf || last.pid !== pid) return false;
    return st.prompt.player === pid;
}
/** Answers that must never be taken back by the player: a rolled die, a peeked hidden card,
 *  a drawn bag token or a table-wide Ready. */
function noSelfUndo(pr) {
    return pr.kind === 'dice' || pr.kind === 'info' || pr.kind === 'bag' || pr.kind === 'ack' || !!pr.secret;
}
function broadcastState(full) { for (const c of clients) sendState(c, full); }
function broadcastNotice(text, kind = 'notice') { for (const c of clients) c.send({ t: 'notice', text, kind }); }

function label(state, choice, pid) {
    const pr = state.prompt; if (!pr) return '?';
    const who = pr.kind === 'ack' ? (pid != null && state.players[pid] ? state.players[pid].name : 'Игрок')
        : pr.player === 'host' ? 'Ведущий' : state.players[pr.player].name;
    let what = '';
    if (pr.secret || pr.kind === 'info') what = 'скрытое действие';
    else if (pr.kind === 'ack') what = choice === 'all' ? 'готово за всех' : 'готово';
    else if (pr.kind === 'bag') what = 'вытягивает жетон из мешка';
    else if (pr.kind === 'turn') what = choice.action === 'card' ? 'карта' : choice.action === 'item' ? 'предмет' : (pr.actions.find(a => a.id === choice.action) || {}).label || choice.action;
    else if (pr.kind === 'choice') what = pr.title + ' → ' + ((pr.options.find(o => o.id === choice) || {}).label || choice);
    else if (pr.kind === 'room') what = pr.title + ' → ' + choice;
    else if (pr.kind === 'cards') what = pr.title;
    else what = pr.title;
    return who + ': ' + what;
}

function onMessage(socket, m) {
    switch (m.t) {
        case 'join': {
            let seat = m.token ? game.seats.find(s => s.token === m.token) : null;
            if (seat) { if (seat.socket && seat.socket !== socket) seat.socket.close(); seat.socket = socket; }
            else if (game.phase === 'lobby' && game.seats.length < MAX_PLAYERS) {
                seat = { token: crypto.randomBytes(12).toString('hex'), name: cleanName(m.name) || 'Игрок ' + (game.seats.length + 1), charId: freeChar(), colors: {}, characterColors: {}, appearances: {}, ready: false, socket };
                game.seats.push(seat);
            }
            socket.send({ t: 'welcome', token: seat ? seat.token : null, seat: seat ? game.seats.indexOf(seat) : null, spectator: !seat });
            broadcastLobby();
            if (game.state) sendState(socket, true);
            if (seat) broadcastNotice((seat.name) + ' подключился.', 'join');
            break;
        }
        case 'lobby': {
            const seat = seatOf(socket); if (!seat || game.phase !== 'lobby') return;
            if (typeof m.name === 'string') seat.name = cleanName(m.name) || seat.name;
            if (typeof m.charId === 'string' && Object.hasOwn(CHARACTERS, m.charId) && !game.seats.some(s => s !== seat && s.charId === m.charId) && m.charId !== seat.charId) {
                // Switching models restores that model's palette instead of leaking or erasing
                // another character's colors. Explicit colors in the same message still override it.
                seat.characterColors[seat.charId] = seat.colors;
                seat.charId = m.charId;
                seat.colors = seat.characterColors[seat.charId] || {};
            }
            if (m.colors && typeof m.colors === 'object') {
                seat.colors = sanitizeColors(seat.charId, m.colors);
                seat.characterColors[seat.charId] = seat.colors;
            }
            // Keep each character's mesh selection independently when a player switches characters.
            if (characterPartSlots(seat.charId).length && m.parts && typeof m.parts === 'object') {
                seat.appearances[seat.charId] = characterParts(seat.charId, m.parts);
            }
            if (typeof m.ready === 'boolean') seat.ready = m.ready;
            if (m.settings && isHost(socket)) {
                // The ruleset is a hard gate: a DLC pack may only be chosen under the original rules.
                if (typeof m.settings.rules === 'string' && validRulesMode(m.settings.rules)) {
                    game.settings.rules = m.settings.rules;
                    if (!enemySetAllowed(game.settings.enemySet, game.settings.rules)) game.settings.enemySet = 'redux';
                }
                if (typeof m.settings.enemySet === 'string' && playableEnemySet(m.settings.enemySet)) {
                    // Choosing a pack is choosing the rules it belongs to: the packs are printed
                    // against the original game, so a host who picks one without naming a ruleset
                    // means the original rules.
                    if (m.settings.rules === undefined && !enemySetAllowed(m.settings.enemySet, game.settings.rules)) game.settings.rules = 'original';
                    if (enemySetAllowed(m.settings.enemySet, game.settings.rules)) game.settings.enemySet = m.settings.enemySet;
                }
                if (m.settings.mode === 'random' || m.settings.mode === 'original') game.settings.mode = m.settings.mode;
                if (typeof m.settings.seed === 'string') game.settings.seed = m.settings.seed.slice(0, 32);
                if (typeof m.settings.draft === 'boolean') game.settings.draft = m.settings.draft;
                if (typeof m.settings.adaptations === 'string' && ['0', '1', '2', '3', 'all', 'none'].includes(m.settings.adaptations)) game.settings.adaptations = m.settings.adaptations;
                if (typeof m.settings.noiseVariant === 'boolean') game.settings.noiseVariant = m.settings.noiseVariant;
                if (m.settings.alienMode === 'evolutions' || m.settings.alienMode === 'weaknesses') game.settings.alienMode = m.settings.alienMode;
                if (typeof m.settings.undoAnyone === 'boolean') game.settings.undoAnyone = m.settings.undoAnyone;
                if (typeof m.settings.intruderPlayer === 'boolean') game.settings.intruderPlayer = m.settings.intruderPlayer;
            }
            if (m.kick !== undefined && isHost(socket)) { const k = game.seats[m.kick]; if (k && k !== seat) { if (k.socket) k.socket.close(); game.seats.splice(m.kick, 1); } }
            broadcastLobby();
            break;
        }
        case 'start': {
            if (!isHost(socket) || game.phase !== 'lobby') return;
            const seats = game.seats.filter(s => s.socket);
            if (seats.length < 1) return;
            game.seats = seats;
            game.state = createGame({ rules: game.settings.rules, enemySet: game.settings.enemySet, seed: game.settings.seed || String(Date.now()), mode: game.settings.mode, draft: game.settings.draft,
                adaptations: game.settings.adaptations, noiseVariant: game.settings.noiseVariant, weaknessMode: game.settings.alienMode === 'weaknesses', aftermathRooms: game.settings.aftermathRooms, intruderPlayer: !!game.settings.intruderPlayer,
                players: seats.map(s => ({ name: s.name, charId: s.charId, colors: s.colors, parts: characterParts(s.charId, s.appearances[s.charId]) })),
                ui: { bagClick: true, eventAck: true } });
            game.phase = 'playing'; game.undo = []; game.history = []; game.poses = {};
            for (const c of clients) c.logSeen = 0;
            broadcastLobby(); broadcastState(true);
            console.log('Game started:', seats.map(s => s.name + '/' + s.charId).join(', '), 'mode=' + game.settings.mode);
            break;
        }
        case 'act': {
            const st = game.state; if (!st || !st.prompt) return;
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            const pr = st.prompt;
            // A table-wide Ready prompt is answered by every player; anything else by its owner
            // (the host may answer for a prompt addressed to the host seat).
            const mayAnswer = pr.kind === 'ack'
                ? ((pr.players || []).includes(pid) || isHost(socket))
                : pr.kind === 'bag' ? (pr.player === pid || isHost(socket))
                : (pr.player === pid || (pr.player === 'host' && isHost(socket)));
            if (!mayAnswer) return;
            const snap = JSON.stringify(st);
            const lbl = label(st, m.answer, pid);
            const noSelf = noSelfUndo(pr);
            // Who is answering: the owner, the host seat, or the host stepping in for an away player.
            // A table-wide Ready is answered per player; "all" is a host-only shortcut.
            let who = pid;
            if (pr.kind === 'ack') who = (m.answer === 'all' && isHost(socket)) ? 'host' : pid;
            else if (pr.player === 'host') who = 'host';
            else if (isHost(socket) && pr.player !== pid) who = 'host';
            let ok = false;
            try { ok = answer(st, who, m.promptId, m.answer); }
            catch (e) {
                console.error('Engine error:', e);
                game.state = JSON.parse(snap);
                broadcastNotice('Ошибка движка при действии «' + lbl + '». Действие отменено. ' + e.message, 'error');
                broadcastState(true);
                return;
            }
            if (!ok) { socket.send({ t: 'notice', text: 'Недопустимый ответ.', kind: 'error' }); sendState(socket, true); return; }
            game.undo.push({ json: snap, label: lbl, pid, noSelf });
            if (game.undo.length > UNDO_LIMIT) game.undo.shift();
            game.history.push(lbl);
            broadcastState(false);
            break;
        }
        // The face-down event card: any player may turn it over for the whole table. It is not an
        // answer, so it does not touch the undo stack — it only flips the card everyone is reading.
        case 'flip': {
            const st = game.state; if (!st || !st.prompt) return;
            const seat = seatOf(socket); if (!seat) return;
            const pr = st.prompt;
            if (pr.kind !== 'ack' || !pr.event) { sendState(socket, true); return; }
            if (pr.flipped) { sendState(socket, true); return; }
            pr.flipped = true;
            broadcastNotice(seat.name + ' переворачивает карту события.', 'event');
            broadcastState(false);
            break;
        }
        // A public announcement: "we fly to point X". Anyone seated may say it, and it is never compared
        // with the real coordinates — lying about where the ship is going is part of the game.
        case 'claim': {
            const st = game.state; const seat = seatOf(socket); if (!st || !seat) return;
            const pid = game.seats.indexOf(seat);
            const value = String(m.dest || '').toUpperCase();
            if (!['A', 'B', 'C', 'D'].includes(value) || !st.players[pid]) return;
            claimDestination(st, st.players[pid], value);
            broadcastState(false);
            break;
        }
        case 'undo': {
            if (!game.state) return;
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            // Esc: the player takes back their own last answer (one step at a time).
            if (m.self) {
                if (!canSelfUndo(pid)) { sendState(socket, true); return; }
                const entry = game.undo.pop(); game.history.pop();
                game.state = JSON.parse(entry.json);
                broadcastNotice('⟲ ' + seat.name + ' вернул(а) шаг назад: «' + entry.label + '».', 'undo');
                broadcastState(true);
                return;
            }
            // The host rolls the table back; with the lobby option on, any seated player may do it too.
            if (!isHost(socket) && !(game.settings.undoAnyone && seat)) return;
            // Nothing to take back: answer with the current state instead of popping an empty stack.
            if (!game.undo.length) { sendState(socket, true); return; }
            const n = Math.max(1, Math.min(Number(m.steps) || 1, game.undo.length));
            let entry = null;
            for (let i = 0; i < n; i++) { entry = game.undo.pop(); game.history.pop(); }
            game.state = JSON.parse(entry.json);
            broadcastNotice('⟲ ' + (isHost(socket) ? 'Ведущий' : seat.name) + ' откатил ' + (n === 1 ? 'действие' : n + ' действия') + ': «' + entry.label + '».', 'undo');
            broadcastState(true);
            break;
        }
        // --- table presence (not part of the game state): cursors, pings, figure poses ---
        case 'cursor': {
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            const msg = { t: 'cursor', pid, x: num(m.x), z: num(m.z), off: !!m.off };
            for (const c of clients) if (c !== socket) c.send(msg);
            break;
        }
        case 'ping': {
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            const now = Date.now(); if (socket.lastPing && now - socket.lastPing < 150) return; socket.lastPing = now;
            const msg = { t: 'ping', pid, x: num(m.x), z: num(m.z), room: typeof m.room === 'string' ? m.room.slice(0, 8) : null };
            for (const c of clients) c.send(msg);
            break;
        }
        case 'pose': {
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            const pose = { dx: clamp(num(m.dx), -6, 6), dz: clamp(num(m.dz), -6, 6), rot: num(m.rot) };
            game.poses[pid] = pose;
            const msg = { t: 'pose', pid, pose };
            for (const c of clients) if (c !== socket) c.send(msg);
            break;
        }
        case 'show': {
            const seat = seatOf(socket); if (!seat) return;
            const pid = game.seats.indexOf(seat);
            const now = Date.now(); if (socket.lastShow && now - socket.lastShow < 350) return; socket.lastShow = now;
            const card = shownCard(m.card); if (!card) return;
            const msg = { t: 'show', pid, from: seat.name, cid: String(m.cid || '').slice(0, 32), card };
            for (const c of clients) c.send(msg);
            break;
        }
        case 'chat': {
            const seat = seatOf(socket);
            const text = String(m.text || '').slice(0, 300);
            if (!text) return;
            const msg = { t: 'chat', from: seat ? seat.name : 'Зритель', text, time: Date.now() };
            game.chat.push(msg);
            for (const c of clients) c.send(msg);
            break;
        }
        case 'save': {
            if (!isHost(socket)) { socket.send({ t: 'notice', text: 'Сохранения доступны только ведущему.', kind: 'error' }); return; }
            if (!game.state) {
                socket.send({ t: 'notice', text: 'Нет активной игры для сохранения.', kind: 'error' });
                return;
            }
            const name = cleanSaveName(m.name) || ('save_' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
            const saveData = {
                version: 1,
                timestamp: Date.now(),
                name,
                state: game.state,
                phase: game.phase,
                settings: game.settings,
                seats: game.seats.map(s => ({ name: s.name, charId: s.charId, colors: s.colors })),
                history: game.history,
                historyRedacted: true,
                poses: game.poses,
            };
            try {
                fs.writeFileSync(path.join(SAVES_DIR, name + '.json'), JSON.stringify(saveData, null, 2), 'utf8');
                broadcastNotice('💾 Игра сохранена: «' + name + '».', 'good');
                socket.send({ t: 'saved', name, data: saveData });
            } catch (err) {
                socket.send({ t: 'notice', text: 'Ошибка сохранения: ' + err.message, kind: 'error' });
            }
            break;
        }
        case 'listSaves': {
            if (!isHost(socket)) { socket.send({ t: 'notice', text: 'Сохранения доступны только ведущему.', kind: 'error' }); return; }
            const list = [];
            try {
                const files = fs.readdirSync(SAVES_DIR);
                for (const f of files) {
                    if (!f.endsWith('.json')) continue;
                    try {
                        const raw = fs.readFileSync(path.join(SAVES_DIR, f), 'utf8');
                        const parsed = JSON.parse(raw);
                        list.push({
                            filename: f.replace(/\.json$/, ''),
                            name: parsed.name || f.replace(/\.json$/, ''),
                            timestamp: parsed.timestamp || fs.statSync(path.join(SAVES_DIR, f)).mtimeMs,
                            players: (parsed.seats || []).map(s => s.name + (s.charId ? ' (' + (CHARACTERS[s.charId]?.name || s.charId) + ')' : '')).join(', '),
                            round: parsed.state?.time != null ? 'Раунд ' + (16 - parsed.state.time) + ' · время ' + parsed.state.time : '',
                        });
                    } catch { /* skip corrupted save */ }
                }
                list.sort((a, b) => b.timestamp - a.timestamp);
            } catch { /* ignore */ }
            socket.send({ t: 'savesList', saves: list });
            break;
        }
        case 'downloadSave': {
            if (!isHost(socket)) { socket.send({ t: 'notice', text: 'Сохранения доступны только ведущему.', kind: 'error' }); return; }
            const name = cleanSaveName(m.name);
            try {
                const data = JSON.parse(fs.readFileSync(path.join(SAVES_DIR, name + '.json'), 'utf8'));
                socket.send({ t: 'saveDownload', name, data });
            } catch (e) { socket.send({ t: 'notice', text: 'Не удалось скачать сохранение.', kind: 'error' }); }
            break;
        }
        case 'load': {
            if (!isHost(socket)) { socket.send({ t: 'notice', text: 'Загружать игру может только ведущий.', kind: 'error' }); return; }
            let saveData = m.data;
            if (!saveData && typeof m.name === 'string') {
                const safe = cleanSaveName(m.name);
                const file = path.join(SAVES_DIR, safe + '.json');
                if (fs.existsSync(file)) {
                    try { saveData = JSON.parse(fs.readFileSync(file, 'utf8')); }
                    catch (e) { socket.send({ t: 'notice', text: 'Ошибка чтения файла: ' + e.message, kind: 'error' }); return; }
                }
            }
            if (!saveData || !saveData.state) {
                socket.send({ t: 'notice', text: 'Не удалось загрузить сохранение.', kind: 'error' });
                return;
            }
            // Older Redux saves have no rules field: they predate the split and are Redux by definition.
            // The user chose not to support them, so a save that names an unknown ruleset is refused
            // rather than guessed at.
            const saveRules = saveData.state.rules === undefined ? 'redux' : rulesModeOf(saveData.state.rules);
            if (!enemySetAllowed(saveData.state.enemySet || 'redux', saveRules)) {
                socket.send({ t: 'notice', text: 'Дополнение из сохранения ещё недоступно.', kind: 'error' }); return;
            }
            // Older saves predate the separate lobby id: restore the variant marker explicitly.
            if (saveData.state.enemySet === 'carnomorphs' && saveRules === 'redux') saveData.state.carnomorphRedux = true;
            // Old Redux saves predate the per-player flag used by the Gastronomic passive.
            if (saveData.state.carnomorphRedux) for (const p of saveData.state.players || []) {
                if (p.mutationCard && p.mutationRedux === undefined) p.mutationRedux = true;
            }
            game.state = saveData.state;
            game.phase = saveData.phase || 'playing';
            game.settings = { ...game.settings, ...(saveData.settings || {}), rules: saveRules,
                enemySet: lobbyEnemySetId(saveData.state.enemySet || 'redux', saveRules) };
            // Old saves may contain secret answers in historical labels; their undo stack is
            // not restored, so discard untrusted legacy history rather than broadcasting it.
            game.history = saveData.historyRedacted === true && Array.isArray(saveData.history) ? saveData.history : [];
            game.poses = saveData.poses || {};
            game.undo = [];
            if (Array.isArray(saveData.seats)) {
                for (let i = 0; i < saveData.seats.length; i++) {
                    const savedSeat = saveData.seats[i];
                    if (game.seats[i]) {
                        game.seats[i].name = savedSeat.name || game.seats[i].name;
                        game.seats[i].charId = savedSeat.charId || game.seats[i].charId;
                        game.seats[i].colors = savedSeat.colors || game.seats[i].colors;
                    } else {
                        game.seats[i] = { token: crypto.randomBytes(8).toString('hex'), name: savedSeat.name, charId: savedSeat.charId, colors: savedSeat.colors, ready: true, socket: null };
                    }
                }
            }
            for (const c of clients) c.logSeen = 0;
            broadcastNotice('📂 Игра загружена: «' + (saveData.name || m.name || 'сохранение') + '».', 'good');
            broadcastLobby();
            broadcastState(true);
            break;
        }
        case 'deleteSave': {
            if (!isHost(socket)) { socket.send({ t: 'notice', text: 'Удалять сохранения может только ведущий.', kind: 'error' }); return; }
            if (typeof m.name === 'string') {
                const safe = cleanSaveName(m.name);
                const file = path.join(SAVES_DIR, safe + '.json');
                if (fs.existsSync(file)) {
                    try { fs.unlinkSync(file); } catch { /* ignore */ }
                }
            }
            onMessage(socket, { t: 'listSaves' });
            break;
        }
        case 'restart': {
            if (!isHost(socket)) return;
            game.phase = 'lobby'; game.state = null; game.undo = []; game.history = [];
            for (const s of game.seats) s.ready = false;
            broadcastLobby();
            for (const c of clients) c.send({ t: 'state', view: null });
            break;
        }
        case 'sync': sendState(socket, true); break;
    }
}

function cleanName(n) { return String(n || '').replace(/[^\p{L}\p{N} _\-\.]/gu, '').trim().slice(0, 20); }
function freeChar() { return Object.keys(CHARACTERS).find(k => !game.seats.some(s => s.charId === k)) || Object.keys(CHARACTERS)[0]; }
function sanitizeColors(charId, colors) {
    const out = {};
    for (const z of CHARACTERS[charId].zones) { const v = colors[z.id]; if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) out[z.id] = v.toLowerCase(); }
    return out;
}
function lanAddresses() {
    const out = [];
    for (const list of Object.values(os.networkInterfaces())) for (const i of list) if (i.family === 'IPv4' && !i.internal) out.push(i.address);
    // Windows puts the virtual adapters first (WSL / Hyper-V "vEthernet", VirtualBox host-only):
    // those addresses (172.x, 192.168.x of a virtual switch) are not reachable from the friend's
    // phone or laptop, yet they were exactly what the lobby told him to open. Real Wi-Fi and
    // Ethernet come last; put them first. 169.254.x is an adapter with no DHCP lease at all.
    const rank = a => a.startsWith('169.254.') ? 3 : a.startsWith('192.168.56.') ? 2 : a.startsWith('172.') ? 2 : 0;
    return out.sort((a, b) => rank(a) - rank(b));
}
/** The port a friend should type. The tunnel and direct-IP launchers start this server on a fixed
 *  port with --strict-port; for them the asked port is the truth. nemesis.bat lets the server walk
 *  up when the port is busy — then the port we actually listen on is the truth. */
function friendPort() { return STRICT_PORT ? PORT_BASE : PORT; }

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------
let PORT = PORT_BASE;
const server = http.createServer(serveStatic);

// The game itself: every client talks over one WebSocket at /ws. Nothing else upgrades, so a stray
// request is dropped here and not left hanging.
server.on('upgrade', (req, sock) => {
    const ws = upgrade(req, sock);
    if (!ws) return;
    clients.add(ws);
    ws.onmessage = m => onMessage(ws, m);
    ws.onclose = () => {
        clients.delete(ws);
        const seat = seatOf(ws);
        if (seat) { seat.socket = null; broadcastNotice(seat.name + ' отключился.', 'leave'); if (game.phase === 'lobby') { /* keep seat for reconnect */ } broadcastLobby(); }
    };
});

function listen(port, tries) {
    server.once('error', e => {
        if (e.code === 'EADDRINUSE' && tries > 0) { listen(port + 1, tries - 1); return; }
        if (e.code === 'EADDRINUSE' && STRICT_PORT) {
            console.error('\n  Порт ' + PORT_BASE + ' занят — туннель и проброс порта идут именно на него.');
            console.error('  Закройте программу, которая его держит, и запустите снова.\n');
        } else console.error(e.message);
        process.exit(1);
    });
    server.listen(port, '0.0.0.0', () => {
        PORT = port;
        let shown = 0;
        for (const a of lanAddresses()) { if (shown++ >= 3) break; console.log('  LAN:            http://' + a + ':' + port); }
        if (TUNNEL_URL || !STRICT_PORT) console.log('  Для друзей:     ' + (shown ? 'адрес LAN выше' : 'localhost:' + port) + (STRICT_PORT ? '' : ' (или запустите nemesis_p2p.bat / nemesis_direct_ip.bat для игры через интернет)'));
        console.log('\n  Nemesis server: http://localhost:' + port + '\n');
    });
}
listen(PORT_BASE, STRICT_PORT ? 0 : 20);
