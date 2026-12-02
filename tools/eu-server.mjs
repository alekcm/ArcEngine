// ============================================================================
//  eu-server.mjs — the EU4 game server (M0 skeleton: rooms + state, no rules yet)
// ----------------------------------------------------------------------------
//  node tools/eu-server.mjs                 port 8090
//  node tools/eu-server.mjs --port=9000
//
//  Why its own server: the dev server (tools/dev-server.mjs) is a static file
//  server bound to 127.0.0.1. Multiplayer over a local network needs a process
//  that binds 0.0.0.0, owns the game state and hands each seat its own view.
//
//  From day one the server is the only owner of the state:
//    * clients send intents, the server applies them and broadcasts views;
//    * a view is built by allowlist (view(state, seat)) — hidden information
//      (other players' action cards, the bot deck) never leaves the process;
//    * the RNG lives next to the state, so a replay is a list of intents.
//
//  M0 scope: rooms, seats, join/leave, state broadcast, static files next to the
//  server (same repository). Rules, turns and phases arrive in M3+.
//  Zero dependencies: node:http only, exactly like the dev server.
// ============================================================================
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import { createHash } from 'node:crypto';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const argPort = process.argv.find(a => /^--port=\d+$/.test(a));
const PORT = argPort ? Number(argPort.split('=')[1])
    : (/^\d+$/.test(process.env.EU_PORT || '') ? Number(process.env.EU_PORT) : 8090);
const HOST = process.env.EU_HOST || '0.0.0.0';

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
    '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.md': 'text/markdown; charset=utf-8',
};

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', cyn: '\x1b[36m' };

// ---------------------------------------------------------------------------
//  Rooms and seats
// ---------------------------------------------------------------------------

/** @typedef {{ id: string, name: string, seats: number, players: any[], log: any[] }} Room */

/** @type {Map<string, Room>} */
const rooms = new Map();
/** @type {Map<string, { room: string, seat: number }>} */
const clients = new Map();

let nextClient = 1;
let nextRoom = 1;

function newRoom(name, seats) {
    const id = 'r' + (nextRoom++).toString(36) + Math.random().toString(36).slice(2, 6);
    /** @type {Room} */
    const room = { id, name: String(name || 'Партия'), seats: Math.max(1, Math.min(6, seats | 0 || 4)), players: [], log: [] };
    rooms.set(id, room);
    return room;
}

/**
 * What one seat may see of the state.
 * M0 has no hidden information yet; the allowlist already exists so that M3
 * cannot leak by accident: everything not listed here never goes over the wire.
 * @param {Room} room
 * @param {number} seat
 */
function view(room, seat) {
    return {
        room: { id: room.id, name: room.name, seats: room.seats },
        you: seat,
        players: room.players.map(p => ({
            seat: p.seat,
            connected: p.connected,
            // A seat's own private fields only go to that seat.
            ...(p.seat === seat ? { token: p.token } : {}),
        })),
        phase: 'lobby',
        log: room.log.slice(-40),
    };
}

function broadcast(room) {
    for (const p of room.players) {
        if (p.socket) send(p.socket, { t: 'view', view: view(room, p.seat) });
    }
}

function seatOf(clientId) {
    const link = clients.get(clientId);
    if (!link) return null;
    const room = rooms.get(link.room);
    if (!room) return null;
    return { room, seat: link.seat, player: room.players.find(p => p.seat === link.seat) };
}

// --- a very small WebSocket (RFC 6455) writer ------------------------------
// Text frames only, no fragmentation, no permessage-deflate: enough for JSON
// views, and it keeps the port at zero dependencies.
function frame(text) {
    const payload = Buffer.from(text, 'utf8');
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x81, len]);
    else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
    else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
    return Buffer.concat([head, payload]);
}

function send(socket, obj) {
    if (!socket || socket.destroyed) return;
    try { socket.write(frame(JSON.stringify(obj))); } catch { /* the socket is gone; onclose will follow */ }
}

/** Decode one client frame (masked, text) — returns null when incomplete. */
function decode(buffer) {
    if (buffer.length < 2) return null;
    const opcode = buffer[0] & 0x0f;
    const masked = (buffer[1] & 0x80) !== 0;
    let len = buffer[1] & 0x7f;
    let off = 2;
    if (len === 126) { if (buffer.length < 4) return null; len = buffer.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (buffer.length < 10) return null; len = Number(buffer.readBigUInt64BE(2)); off = 10; }
    const maskLen = masked ? 4 : 0;
    if (buffer.length < off + maskLen + len) return null;
    const mask = masked ? buffer.subarray(off, off + 4) : null;
    const data = Buffer.from(buffer.subarray(off + maskLen, off + maskLen + len));
    if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
    if (opcode === 0x8) return { close: true, size: off + maskLen + len };
    if (opcode === 0x9) return { ping: true, size: off + maskLen + len, data };
    let text = null;
    try { text = data.toString('utf8'); } catch { /* ignore */ }
    return { text, size: off + maskLen + len };
}

// ---------------------------------------------------------------------------
//  HTTP: static files + the upgrade that starts a game session
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (pathname === '/eu/status') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: clients.size, uptime: Math.round(process.uptime()) }));
        return;
    }
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const file = path.join(ROOT, rel);
    // Never serve outside the repository.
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
    const accept = createHash('sha1')
        .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.setNoDelay(true);

    const id = 'c' + (nextClient++);
    let buffer = Buffer.alloc(0);

    socket.on('data', chunk => {
        buffer = Buffer.concat([buffer, chunk]);
        for (;;) {
            const msg = decode(buffer);
            if (!msg) break;
            buffer = buffer.subarray(msg.size);
            if (msg.close) { socket.end(); return; }
            if (msg.ping) { socket.write(Buffer.concat([Buffer.from([0x8a, msg.data.length]), msg.data])); continue; }
            if (!msg.text) continue;
            let intent;
            try { intent = JSON.parse(msg.text); } catch { continue; }
            handle(id, socket, intent);
        }
    });
    socket.on('close', () => leave(id));
    socket.on('error', () => leave(id));
});

/** Apply one client intent. Unknown intents are ignored, never fatal. */
function handle(clientId, socket, intent) {
    const t = intent && intent.t;
    if (t === 'list') {
        send(socket, { t: 'rooms', rooms: [...rooms.values()].map(r => ({ id: r.id, name: r.name, seats: r.seats, taken: r.players.length })) });
        return;
    }
    if (t === 'create') {
        const room = newRoom(intent.name, intent.seats);
        join(clientId, socket, room, intent.name);
        return;
    }
    if (t === 'join') {
        const room = rooms.get(intent.room);
        if (!room) { send(socket, { t: 'error', message: 'нет такой партии' }); return; }
        join(clientId, socket, room, intent.name);
        return;
    }
    if (t === 'leave') { leave(clientId); return; }
    if (t === 'chat') {
        const link = seatOf(clientId);
        if (!link) return;
        link.room.log.push({ t: 'chat', seat: link.seat, text: String(intent.text || '').slice(0, 300) });
        broadcast(link.room);
        return;
    }
    if (t === 'ping') { send(socket, { t: 'pong', now: Date.now() }); return; }
}

function join(clientId, socket, room, name) {
    leave(clientId); // one seat per connection
    const seat = room.players.length;
    if (seat >= room.seats) { send(socket, { t: 'error', message: 'в партии нет свободных мест' }); return; }
    const player = {
        seat,
        name: String(name || 'Игрок ' + (seat + 1)).slice(0, 40),
        token: Math.random().toString(36).slice(2, 10),
        connected: true,
        socket,
    };
    room.players.push(player);
    clients.set(clientId, { room: room.id, seat });
    room.log.push({ t: 'join', seat, name: player.name });
    send(socket, { t: 'joined', room: room.id, seat });
    broadcast(room);
}

function leave(clientId) {
    const link = clients.get(clientId);
    if (!link) return;
    clients.delete(clientId);
    const room = rooms.get(link.room);
    if (!room) return;
    const player = room.players.find(p => p.seat === link.seat);
    if (player) { player.connected = false; player.socket = null; }
    room.log.push({ t: 'left', seat: link.seat });
    // A room with nobody left is dropped: the host owns the party.
    if (!room.players.some(p => p.connected)) rooms.delete(room.id);
    else broadcast(room);
}

// ---------------------------------------------------------------------------
server.listen(PORT, HOST, () => {
    const lan = Object.entries(os.networkInterfaces())
        .flatMap(([, list]) => list || [])
        .filter(i => i.family === 'IPv4' && !i.internal)
        .map(i => i.address);
    console.log(`\n${C.cyn}${C.b}  EU4 — сервер${C.r} ${C.dim}«Цена власти»${C.r}`);
    console.log(`  ${C.grn}слушает${C.r}   http://${HOST}:${PORT}`);
    for (const ip of lan) console.log(`  ${C.grn}в сети${C.r}     http://${ip}:${PORT}`);
    console.log(`  ${C.dim}раздача статики + WebSocket /eu · состояние держит сервер${C.r}\n`);
});
