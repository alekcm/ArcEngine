import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

import { createGame, applyAction, serializeState, deserializeState } from './shared/engine/core.mjs';
import { viewFor } from './shared/view.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const PORT_BASE = 8085;

// Parse CLI flags
let PORT = PORT_BASE;
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('--port=')) {
    PORT = parseInt(arg.split('=')[1], 10);
  }
}

// MIME types
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.obj': 'text/plain; charset=utf-8',
  '.mtl': 'text/plain; charset=utf-8'
};

// --------------------------------------------------------------------------
// Minimal pure Node.js RFC 6455 WebSocket Implementation
// --------------------------------------------------------------------------
class Socket {
  constructor(sock) {
    this.sock = sock;
    this.buf = Buffer.alloc(0);
    this.alive = true;
    this.onmessage = null;
    this.onclose = null;
    sock.on('data', d => this.feed(d));
    sock.on('close', () => this.close());
    sock.on('error', () => this.close());
  }

  feed(d) {
    this.buf = Buffer.concat([this.buf, d]);
    for (;;) {
      if (this.buf.length < 2) return;
      const op = this.buf[0] & 0x0f;
      const masked = !!(this.buf[1] & 0x80);
      let len = this.buf[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        len = Number(this.buf.readBigUInt64BE(2));
        off = 10;
      }
      const key = masked ? this.buf.subarray(off, off + 4) : null;
      if (masked) off += 4;
      if (this.buf.length < off + len) return;
      const payload = Buffer.from(this.buf.subarray(off, off + len));
      this.buf = this.buf.subarray(off + len);
      if (masked) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= key[i & 3];
      }
      if (op === 8) {
        this.close();
        return;
      }
      if (op === 9) {
        this.frame(10, payload);
        continue;
      }
      if (op === 1 && this.onmessage) {
        let msg;
        try {
          msg = JSON.parse(payload.toString('utf8'));
        } catch {
          continue;
        }
        try {
          this.onmessage(msg);
        } catch (e) {
          console.error('WebSocket handler error:', e);
        }
      }
    }
  }

  frame(op, payload) {
    if (!this.alive) return;
    const len = payload.length;
    let head;
    if (len < 126) {
      head = Buffer.from([0x80 | op, len]);
    } else if (len < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x80 | op;
      head[1] = 126;
      head.writeUInt16BE(len, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x80 | op;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(len), 2);
    }
    try {
      this.sock.write(Buffer.concat([head, payload]));
    } catch {
      this.close();
    }
  }

  send(obj) {
    this.frame(1, Buffer.from(JSON.stringify(obj), 'utf8'));
  }

  close() {
    if (!this.alive) return;
    this.alive = false;
    try {
      this.sock.destroy();
    } catch {}
    if (this.onclose) this.onclose();
  }
}

// --------------------------------------------------------------------------
// Room State
// --------------------------------------------------------------------------
const room = {
  phase: 'lobby', // 'lobby' | 'playing'
  seats: [
    { seat: 0, name: 'Игрок 1', heroId: 'beor', socket: null },
    { seat: 1, name: 'Игрок 2', heroId: 'ailei', socket: null },
    { seat: 2, name: 'Игрок 3', heroId: 'maggot', socket: null },
    { seat: 3, name: 'Игрок 4', heroId: 'arev', socket: null }
  ],
  playerCount: 1,
  state: null,
  history: [],
  chat: []
};

const clients = new Set();

function broadcastRoom() {
  const lobbyPayload = {
    type: 'lobby_update',
    phase: room.phase,
    seats: room.seats.map(s => ({
      seat: s.seat,
      name: s.name,
      heroId: s.heroId,
      occupied: !!s.socket
    })),
    playerCount: room.playerCount,
    chat: room.chat.slice(-30)
  };

  for (const ws of clients) {
    if (room.phase === 'lobby') {
      ws.send(lobbyPayload);
    } else {
      const seat = ws.seatIndex ?? 0;
      ws.send({
        type: 'game_update',
        view: viewFor(room.state, seat),
        canUndo: room.history.length > 0
      });
    }
  }
}

function handleMessage(ws, msg) {
  if (!msg || !msg.type) return;

  switch (msg.type) {
    case 'join': {
      const reqSeat = msg.seat !== undefined ? msg.seat : room.seats.findIndex(s => !s.socket);
      const target = room.seats[reqSeat] || room.seats[0];
      target.socket = ws;
      target.name = msg.name ? String(msg.name).slice(0, 20) : target.name;
      ws.seatIndex = target.seat;
      broadcastRoom();
      break;
    }

    case 'select_hero': {
      const s = room.seats[ws.seatIndex ?? 0];
      if (s && msg.heroId) {
        s.heroId = msg.heroId;
        broadcastRoom();
      }
      break;
    }

    case 'set_player_count': {
      if (msg.count >= 1 && msg.count <= 4) {
        room.playerCount = msg.count;
        broadcastRoom();
      }
      break;
    }

    case 'start_game': {
      const activeConfigs = room.seats.slice(0, room.playerCount).map(s => ({
        seatIndex: s.seat,
        charId: s.heroId
      }));
      room.state = createGame({ playerConfigs: activeConfigs });
      room.history = [];
      room.phase = 'playing';
      broadcastRoom();
      break;
    }

    case 'action': {
      if (!room.state) return;
      try {
        // Save history snapshot before mutation
        room.history.push(serializeState(room.state));
        if (room.history.length > 30) room.history.shift();

        applyAction(room.state, msg.action);
        broadcastRoom();
      } catch (err) {
        ws.send({ type: 'error', message: err.message });
      }
      break;
    }

    case 'undo': {
      if (room.history.length > 0) {
        const last = room.history.pop();
        room.state = deserializeState(last);
        broadcastRoom();
      }
      break;
    }

    case 'save_game': {
      if (!room.state) return;
      const saveDir = path.join(__dirname, 'saves');
      if (!fs.existsSync(saveDir)) fs.mkdirSync(saveDir, { recursive: true });
      const filename = `save_${Date.now()}.json`;
      fs.writeFileSync(path.join(saveDir, filename), serializeState(room.state), 'utf8');
      ws.send({ type: 'notify', message: `Игра сохранена в ${filename}` });
      break;
    }

    case 'chat': {
      if (msg.text) {
        room.chat.push({
          sender: room.seats[ws.seatIndex ?? 0]?.name || 'Игрок',
          text: String(msg.text).slice(0, 200),
          time: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
        });
        broadcastRoom();
      }
      break;
    }
  }
}

// --------------------------------------------------------------------------
// HTTP Static File Server
// --------------------------------------------------------------------------
function serveStatic(req, res) {
  let reqUrl = req.url.split('?')[0];
  if (reqUrl === '/') reqUrl = '/client/index.html';

  let filePath;
  if (reqUrl.startsWith('/client/')) {
    filePath = path.join(__dirname, reqUrl);
  } else if (reqUrl.startsWith('/shared/')) {
    filePath = path.join(__dirname, reqUrl);
  } else if (reqUrl.startsWith('/libs/')) {
    filePath = path.join(REPO_ROOT, reqUrl);
  } else if (reqUrl.startsWith('/data/')) {
    filePath = path.join(REPO_ROOT, reqUrl);
  } else if (reqUrl.startsWith('/images/')) {
    // Map /images/<name> to Mods/Images/<name>
    const imgName = reqUrl.replace('/images/', '');
    filePath = path.join(REPO_ROOT, 'Mods', 'Images', imgName);
  } else {
    filePath = path.join(__dirname, 'client', reqUrl);
  }

  // Security check: stay within REPO_ROOT
  if (!filePath.startsWith(REPO_ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('File not found: ' + reqUrl);
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stats.size,
      'Cache-Control': 'no-cache',
      'Access-Control-Allow-Origin': '*'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

// --------------------------------------------------------------------------
// Launch Server
// --------------------------------------------------------------------------
const server = http.createServer(serveStatic);

server.on('upgrade', (req, sock) => {
  if (!/^\/ws\b/.test(req.url)) {
    sock.destroy();
    return;
  }
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    sock.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  sock.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
    'Upgrade: websocket\r\n' +
    'Connection: Upgrade\r\n' +
    'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
  );

  const ws = new Socket(sock);
  clients.add(ws);
  ws.onmessage = (msg) => handleMessage(ws, msg);
  ws.onclose = () => {
    clients.delete(ws);
    const seat = room.seats.find(s => s.socket === ws);
    if (seat) seat.socket = null;
    broadcastRoom();
  };

  // Initial update
  if (room.phase === 'lobby') {
    ws.send({
      type: 'lobby_update',
      phase: room.phase,
      seats: room.seats.map(s => ({
        seat: s.seat,
        name: s.name,
        heroId: s.heroId,
        occupied: !!s.socket
      })),
      playerCount: room.playerCount,
      chat: room.chat.slice(-30)
    });
  } else {
    ws.send({
      type: 'game_update',
      view: viewFor(room.state, 0),
      canUndo: room.history.length > 0
    });
  }
});

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.push(a.address);
    }
  }
  return out;
}

function listen(p) {
  server.listen(p, '0.0.0.0', () => {
    console.log(`================================================================`);
    console.log(`  ОСКВЕРНЁННЫЙ ГРААЛЬ: ПАДЕНИЕ АВАЛОНА (TAINTED GRAIL)`);
    console.log(`  Сервер успешно запущен на порту ${p}`);
    console.log(`  Локально:   http://localhost:${p}`);
    for (const ip of lanAddresses()) {
      console.log(`  По сети:    http://${ip}:${p}`);
    }
    console.log(`================================================================`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Порт ${p} занят, пробуем ${p + 1}...`);
      listen(p + 1);
    } else {
      console.error(err);
    }
  });
}

listen(PORT);
