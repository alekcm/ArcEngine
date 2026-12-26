// ============================================================================
//  fs-lan-check.mjs — reconnect identity and private views on the real server
// ----------------------------------------------------------------------------
//  node tools/fs-lan-check.mjs
//
//  This starts an isolated LAN server and uses raw WebSocket clients (no browser
//  or external packages). A public lobby id must never authenticate another seat;
//  the private reconnect id must still work, including when the old socket closes
//  after its replacement has joined. The game engine remains authoritative.
//  The lobby itself is checked too: nothing starts by itself — the guests press
//  «Готов», the host presses «Начать игру», and a faction may be changed until then.
//  So are the team modes: 2x2 (docs/forbidden-stars/18-team-play.md) and the coalition with up to eight
//  seats (19-coalition.md) — the teams, the seating order, the map and the refusals of the server.
// ============================================================================
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import path from 'node:path';
import url from 'node:url';
import { createEngineContext } from './fs-engine.mjs';
import fs from 'node:fs';
import os from 'node:os';
import { lanAddresses, pickInvite, inviteLink, portMatches, openPort, ensureFirewallPort, firstFreePort, addressKind, PORT_LINE as FS_PORT_LINE } from './fs-net-address.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const FS_TEST_ENGINE = createEngineContext();
const BOT_PERSONA_IDS = FS_TEST_ENGINE.FS_BOT.PERSONAS.map(p => p.id).sort();
const BOT_FACTION_IDS = FS_TEST_ENGINE.FS_DATA.factions.map(f => f.id);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function freePort() {
    const server = net.createServer();
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const port = server.address().port;
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    return port;
}

async function startServer(port) {
    const child = spawn(process.execPath, ['tools/fs-server.mjs', '--no-open', '--port=' + port], {
        cwd: ROOT, env: { ...process.env, FS_DEBUG: '1', FS_BOT_DELAY: '0' }, stdio: ['pipe', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    const actualPort = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Сервер не запустился: ' + output)), 20000);
        const scan = () => {
            const match = /http:\/\/localhost:(\d+)\//.exec(output);
            if (!match) return;
            clearTimeout(timeout);
            child.stdout.off('data', scan);
            resolve(Number(match[1]));
        };
        child.stdout.on('data', scan);
        child.once('error', error => { clearTimeout(timeout); reject(error); });
        child.once('exit', code => { clearTimeout(timeout); reject(new Error('Сервер завершился: ' + code + '\n' + output)); });
        scan();
    }).catch(error => { child.kill('SIGTERM'); throw error; });
    return { child, port: actualPort, output: () => output };
}

// Minimal RFC 6455 client: the server sends unmasked text frames; client frames
// are masked. The buffer handles partial TCP reads and large state broadcasts.
class Client {
    constructor(socket, initial) {
        this.socket = socket;
        this.buffer = Buffer.alloc(0);
        this.messages = [];
        this.waiters = [];
        socket.on('data', data => this.read(data));
        socket.on('error', () => {});
        if (initial.length) this.read(initial);
    }

    static async connect(port) {
        const key = crypto.randomBytes(16).toString('base64');
        return new Promise((resolve, reject) => {
            const req = http.request({
                host: '127.0.0.1', port, path: '/ws',
                headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key },
            });
            req.once('upgrade', (res, socket, head) => {
                const expected = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
                if (res.headers['sec-websocket-accept'] !== expected) {
                    socket.destroy(); reject(new Error('Неверное подтверждение WebSocket')); return;
                }
                resolve(new Client(socket, head));
            });
            req.once('response', res => { res.resume(); reject(new Error('Нет WebSocket: HTTP ' + res.statusCode)); });
            req.once('error', reject);
            req.end();
        });
    }

    read(data) {
        this.buffer = Buffer.concat([this.buffer, data]);
        for (;;) {
            const b = this.buffer;
            if (b.length < 2) return;
            let length = b[1] & 0x7f;
            let offset = 2;
            if (length === 126) { if (b.length < 4) return; length = b.readUInt16BE(2); offset = 4; }
            else if (length === 127) { if (b.length < 10) return; length = Number(b.readBigUInt64BE(2)); offset = 10; }
            if (b.length < offset + length) return;
            const payload = b.subarray(offset, offset + length);
            this.buffer = b.subarray(offset + length);
            if ((b[0] & 0x0f) !== 1) continue;
            const message = JSON.parse(payload.toString('utf8'));
            const index = this.waiters.findIndex(waiter => waiter.predicate(message));
            if (index < 0) this.messages.push(message);
            else {
                const waiter = this.waiters.splice(index, 1)[0];
                clearTimeout(waiter.timeout);
                waiter.resolve(message);
            }
        }
    }

    send(message) {
        const payload = Buffer.from(JSON.stringify(message));
        let header;
        if (payload.length < 126) header = Buffer.from([0x81, 0x80 | payload.length]);
        else if (payload.length < 65536) {
            header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0xfe; header.writeUInt16BE(payload.length, 2);
        } else {
            header = Buffer.alloc(10); header[0] = 0x81; header[1] = 0xff; header.writeBigUInt64BE(BigInt(payload.length), 2);
        }
        const mask = crypto.randomBytes(4);
        const masked = Buffer.from(payload);
        for (let i = 0; i < masked.length; i++) masked[i] ^= mask[i % 4];
        this.socket.write(Buffer.concat([header, mask, masked]));
    }

    take(predicate, label) {
        const index = this.messages.findIndex(predicate);
        if (index >= 0) return Promise.resolve(this.messages.splice(index, 1)[0]);
        return new Promise((resolve, reject) => {
            const waiter = { predicate, resolve, timeout: null };
            waiter.timeout = setTimeout(() => {
                const i = this.waiters.indexOf(waiter);
                if (i >= 0) this.waiters.splice(i, 1);
                reject(new Error('Нет ответа: ' + label));
            }, 10000);
            this.waiters.push(waiter);
        });
    }

    close() {
        if (this.socket.destroyed) return Promise.resolve();
        const closed = new Promise(resolve => this.socket.once('close', resolve));
        // An empty, masked close frame lets the server complete its close
        // handler; a bare TCP half-close does not exercise that path reliably.
        this.socket.end(Buffer.from([0x88, 0x80, 0, 0, 0, 0]));
        return closed;
    }
}

const t = kind => message => message.t === kind;
// The ordinary start: the first client is the host (he only presses «Начать
// игру»), everybody else chooses a faction and presses «Готов».
const startParty = async (seats) => {
    for (const [client, faction] of seats) client.send({ t: 'faction', faction });
    for (const [client] of seats.slice(1)) client.send({ t: 'ready', ready: true });
    const [host] = seats[0];
    await host.take(message => message.t === 'room' && message.start && message.start.ok, 'лобби готово к старту');
    host.send({ t: 'start' });
};
const clients = [];
let server;
try {
    server = await startServer(await freePort());
    const connect = async () => { const client = await Client.connect(server.port); clients.push(client); return client; };

    // A plain address must expose the server's actual default room before the
    // client chooses which room-specific secret to send in its first hello.
    const page = await new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port: server.port, path: '/' }, response => {
            let body = '';
            response.setEncoding('utf8');
            response.on('data', chunk => { body += chunk; });
            response.on('end', () => response.statusCode === 200 ? resolve(body) : reject(new Error('HTTP ' + response.statusCode)));
        }).on('error', reject);
    });
    const code = /<meta name="fs-default-room" content="([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4})">/.exec(page);
    assert.ok(code, 'страница должна содержать код комнаты по умолчанию');
    const defaultClient = await connect();
    defaultClient.send({ t: 'hello', room: '', name: 'Адрес без комнаты', id: '' });
    const defaultJoin = await defaultClient.take(t('joined'), 'обычный адрес');
    assert.equal(defaultJoin.room, code[1], 'код страницы совпадает с комнатой по умолчанию сервера');
    assert.ok(!page.includes(defaultJoin.id), 'секрет не публикуется на странице');
    const defaultLobby = await defaultClient.take(t('room'), 'список комнаты по умолчанию');
    assert.ok(!JSON.stringify(defaultLobby).includes(defaultJoin.id), 'секрет не входит в список комнаты');
    const defaultReturn = await connect();
    defaultReturn.send({ t: 'hello', room: '  ' + code[1].toLowerCase() + '  ', name: 'Тот же игрок', id: defaultJoin.id });
    const defaultBack = await defaultReturn.take(t('joined'), 'обычный адрес по каноническому коду');
    assert.equal(defaultBack.id, defaultJoin.id, 'обычный адрес и явный код возвращают одно место');
    assert.equal(defaultBack.seat, defaultJoin.seat, 'при повторном входе не создаётся новое место');
    await defaultClient.close();
    defaultReturn.send({ t: 'ping' });
    const stillConnected = await defaultReturn.take(message => message.t === 'pong' || message.t === 'err', 'сокет после закрытия старого');
    assert.equal(stillConnected.t, 'pong', 'новый сокет не отключился после закрытия старого');
    defaultReturn.send({ t: 'leave' });
    defaultReturn.send({ t: 'ping' });
    await defaultReturn.take(t('pong'), 'выход последнего игрока комнаты по умолчанию');
    const freshDefault = await connect();
    freshDefault.send({ t: 'hello', room: '', name: 'Новый адрес без комнаты' });
    const freshJoin = await freshDefault.take(t('joined'), 'повторный вход в комнату по умолчанию');
    const freshByCode = await connect();
    freshByCode.send({ t: 'hello', room: code[1], name: 'Тот же игрок', id: freshJoin.id });
    const freshBack = await freshByCode.take(t('joined'), 'повторный вход по коду после выхода');
    assert.equal(freshBack.id, freshJoin.id, 'после выхода последнего игрока адрес и код всё ещё ведут в одну комнату');
    await defaultReturn.close();
    await freshDefault.close();
    await freshByCode.close();

    // The WebSocket itself: a ping frame is answered by a pong frame, a message cut in
    // pieces is read whole, and a hello of a wrong shape neither breaks the room nor gives a faction.
    {
        const frames = await connect();
        const raw = [];
        frames.socket.on('data', data => raw.push(data));
        const piece = (first, text) => {
            const body = Buffer.from(text);
            return Buffer.concat([Buffer.from([first, 0x80 | body.length, 0, 0, 0, 0]), body]);
        };
        frames.socket.write(piece(0x89, 'hi'));
        for (let i = 0; i < 100 && !raw.length; i++) await delay(20);
        assert.equal(Buffer.concat(raw).toString('hex'), '8a026869', 'на ping пришёл кадр pong с теми же данными');
        frames.socket.write(piece(0x01, '{"t":"pi'));
        frames.socket.write(piece(0x80, 'ng"}'));
        await frames.take(t('pong'), 'сообщение из двух кусков');
        const odd = 'ODD' + crypto.randomBytes(4).toString('hex').toUpperCase();
        frames.send({ t: 'hello', room: odd, name: { x: 1 }, faction: 'нет такой' });
        await frames.take(t('joined'), 'вход с неверными полями');
        const lobby = await frames.take(t('room'), 'лобби после неверных полей');
        assert.equal(typeof lobby.players[0].name, 'string', 'имя осталось строкой');
        assert.ok(lobby.players[0].faction !== 'нет такой', 'неизвестная фракция не принята');
        await frames.close();
    }

    // A solo test has a visible opponent but only the host is a real player.
    // Its public bot id must never authenticate a socket or reveal either seat.
    for (const mode of ['map', 'battle']) {
        const soloRoom = 'SOLO' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const host = await connect();
        host.send({ t: 'hello', room: soloRoom, name: 'Хозяин теста' });
        const hostJoin = await host.take(t('joined'), 'вход хозяина теста');
        if (mode === 'map') {
            host.send({ t: 'test', mode: 'unknown' });
            const unknown = await host.take(message => message.t === 'err' || message.t === 'state', 'неизвестный тест');
            assert.equal(unknown.t, 'err', 'неизвестный режим не запускает партию');
            assert.match(unknown.msg, /неизвестный режим/i, 'объяснён неверный режим');
            host.send({ t: 'palette', palette: { primary: '#112233' } });
            const unchanged = await host.take(message => message.t === 'room'
                && message.players.some(p => p.palette && p.palette.primary === '#112233'), 'лобби после неизвестного режима');
            assert.equal(unchanged.players.length, 1, 'неизвестный режим не добавляет бота и не меняет лобби');
            host.send({ t: 'test', mode: 'battle', battle: { cards: 'not-an-array' } });
            const malformed = await host.take(message => message.t === 'err' || message.t === 'state', 'ошибка создания тестового боя');
            assert.equal(malformed.t, 'err', 'неверные данные боя отклонены');
            host.send({ t: 'palette', palette: { primary: '#445566' } });
            const afterError = await host.take(message => message.t === 'room'
                && message.players.some(p => p.palette && p.palette.primary === '#445566'), 'лобби после ошибки боя');
            assert.equal(afterError.players.length, 1, 'ошибка создания боя не оставляет бота в лобби');
        }
        host.send({ t: 'faction', faction: 'адептус-механикус' });
        host.send({ t: 'test', mode, battle: { kind: 'ground', units: { 'скитарии': 1 } } });
        const view = await host.take(message => message.t === 'state' && message.solo, 'старт теста ' + mode);
        assert.equal(view.mode, mode, 'выбран нужный режим');
        let undo = 0;
        if (mode === 'map') {
            const unit = view.view.units.find(u => u.seat === view.view.seat);
            assert.ok(unit, 'у активной стороны тестовой карты есть отряд');
            host.send({ t: 'cmd', cmd: { type: 'placeOrder', system: unit.system, order: 'advance' } });
            const first = await host.take(message => message.t === 'err'
                || (message.t === 'state' && message.view.undo === 1), 'первый приказ в тесте');
            assert.equal(first.t, 'state', 'хозяин может сделать первый ход: ' + (first.msg || ''));
            assert.notEqual(first.view.seat, view.view.seat, 'тест показывает хозяину второе место');
            undo = 1;
        }
        const soloLobby = await host.take(message => message.t === 'room' && message.started, 'список теста');
        const bot = soloLobby.players.find(player => player.seat === 1);
        assert.ok(bot && bot.id === 'bot', 'в тесте виден публичный id противника');

        const intruder = await connect();
        intruder.send({ t: 'hello', room: soloRoom, name: 'Чужой', id: bot.id });
        const rejected = await intruder.take(t('joined'), 'отказ публичному id бота');
        assert.equal(rejected.id, '', 'публичный id бота не открывает тестовую партию');
        await intruder.take(t('err'), 'причина отказа в тесте');
        intruder.send({ t: 'undo' });
        intruder.send({ t: 'ping' });
        await intruder.take(t('pong'), 'сокет без места обработан');
        assert.ok(!intruder.messages.some(message => message.t === 'state'), 'чужой не получил состояние теста');

        const restored = await connect();
        restored.send({ t: 'hello', room: soloRoom, name: 'Хозяин теста', id: hostJoin.id });
        const back = await restored.take(t('joined'), 'хозяин вернулся в тест');
        const resumed = await restored.take(message => message.t === 'state' && message.solo, 'состояние возвращённого теста');
        assert.equal(back.id, hostJoin.id, 'секрет хозяина по-прежнему работает');
        assert.equal(resumed.mode, mode, 'сохранился режим теста');
        assert.equal(resumed.view.undo, undo, 'чужая отмена не изменила тест');
        if (mode === 'map') {
            const unit = resumed.view.units.find(u => u.seat === resumed.view.seat);
            assert.ok(unit, 'у второго места есть отряд для приказа');
            restored.send({ t: 'cmd', cmd: { type: 'placeOrder', system: unit.system, order: 'advance' } });
            const second = await restored.take(message => message.t === 'err'
                || (message.t === 'state' && message.view.undo === 2), 'второй приказ в тесте');
            assert.equal(second.t, 'state', 'после переподключения хозяин действует и за второе место: ' + (second.msg || ''));
            assert.equal(second.view.seat, view.view.seat, 'ход вернулся первому месту');
        }
        host.send({ t: 'undo' });
        host.send({ t: 'ping' });
        const stale = await host.take(message => message.t === 'err' || message.t === 'pong', 'старый сокет теста не действует');
        assert.equal(stale.t, 'err', 'соединение заменено и старый сокет не может командовать');
        assert.match(stale.msg, /заменено/i);
        await host.close();
        await intruder.close();
        await restored.close();
    }

    // Starting a solo test must not overwrite other lobby members or let a
    // departed socket keep controlling the new test as the active seat.
    {
        const sharedRoom = 'SHARED' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const host = await connect();
        let departed = await connect(), third = await connect();
        const joins = [];
        for (const [client, name] of [[host, 'Хозяин'], [departed, 'Ушедший'], [third, 'Третий']]) {
            client.send({ t: 'hello', room: sharedRoom, name });
            joins.push(await client.take(t('joined'), 'участник общего лобби'));
        }
        assert.deepEqual(joins.map(join => join.seat), [0, 1, 2]);
        host.send({ t: 'test', mode: 'map' });
        const refused = await host.take(message => message.t === 'err'
            || (message.t === 'state' && message.solo), 'тест в общем лобби');
        assert.equal(refused.t, 'err', 'тест для одного не запускается в общем лобби');
        assert.match(refused.msg, /один|отдельн/i, 'объясняется необходимость отдельной комнаты');
        host.send({ t: 'ping' });
        await host.take(t('pong'), 'синхронизация общего лобби');
        host.messages = host.messages.filter(message => message.t !== 'room');
        await departed.close();
        await host.take(t('room'), 'сервер заметил отключение второго');
        await third.close();
        await host.take(t('room'), 'сервер заметил отключение третьего');
        host.send({ t: 'test', mode: 'map' });
        const offline = await host.take(message => message.t === 'err'
            || (message.t === 'state' && message.solo), 'тест с временно отключёнными участниками');
        assert.equal(offline.t, 'err', 'отключённые места также нельзя заменить ботом');
        departed = await connect();
        departed.send({ t: 'hello', room: sharedRoom, name: 'Ушедший', id: joins[1].id });
        assert.equal((await departed.take(t('joined'), 'возвращение второго в лобби')).seat, 1);
        third = await connect();
        third.send({ t: 'hello', room: sharedRoom, name: 'Третий', id: joins[2].id });
        assert.equal((await third.take(t('joined'), 'возвращение третьего в лобби')).seat, 2);

        departed.send({ t: 'leave' });
        departed.send({ t: 'ping' });
        await departed.take(t('pong'), 'выход второго игрока');
        const two = await host.take(message => message.t === 'room' && !message.started
            && message.players.length === 2 && message.players.some(p => p.name === 'Третий'), 'лобби после выхода');
        assert.deepEqual(two.players.map(p => p.seat), [0, 1], 'места лобби перенумерованы после выхода');
        third.send({ t: 'hello', room: sharedRoom, name: 'Третий', id: joins[2].id });
        assert.equal((await third.take(t('joined'), 'новое место третьего участника')).seat, 1,
            'после выхода место действительно изменилось для участника');
        third.send({ t: 'leave' });
        third.send({ t: 'ping' });
        await third.take(t('pong'), 'выход третьего игрока');
        await host.take(message => message.t === 'room' && !message.started
            && message.players.length === 1 && message.players[0].name === 'Хозяин', 'отдельное лобби');
        host.send({ t: 'faction', faction: 'адептус-механикус' });
        host.send({ t: 'test', mode: 'map' });
        const before = await host.take(message => message.t === 'state' && message.solo, 'тест после выхода гостей');
        const unit = before.view.units.find(u => u.seat === before.view.seat);
        assert.ok(unit, 'у активной стороны есть отряд для приказа');
        host.send({ t: 'cmd', cmd: { type: 'placeOrder', system: unit.system, order: 'advance' } });
        const placed = await host.take(message => message.t === 'err'
            || (message.t === 'state' && message.view.undo === 1), 'приказ в тесте');
        assert.equal(placed.t, 'state', 'хозяин может действовать: ' + (placed.msg || ''));
        for (const client of [departed, third]) {
            client.send({ t: 'undo' });
            client.send({ t: 'ping' });
            await client.take(t('pong'), 'покинувший лобби сокет обработан');
        }
        const restored = await connect();
        restored.send({ t: 'hello', room: sharedRoom, name: 'Хозяин', id: joins[0].id });
        await restored.take(t('joined'), 'хозяин вернулся после попыток отмены');
        const resumed = await restored.take(message => message.t === 'state' && message.solo, 'состояние после попыток отмены');
        assert.equal(resumed.view.undo, 1, 'покинувший лобби не может отменять ход теста');
        departed.send({ t: 'hello', room: 'NEW' + sharedRoom, name: 'В новой комнате' });
        const newJoin = await departed.take(t('joined'), 'ушедший может войти в новую комнату тем же сокетом');
        assert.notEqual(newJoin.id, joins[1].id, 'после выхода выдаётся новый секрет');
        for (const client of [host, departed, third, restored]) await client.close();
    }

    // The lobby of the ordinary party: three friends, two of whom have chosen —
    // the party must wait for the third; «Готов» and «Начать игру» drive the
    // start, the faction may be changed until then, and a seat that has gone
    // silent can be cleared by the host.
    {
        const code = 'LOBBY' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const host = await connect(), guest = await connect(), late = await connect();
        const joins = [];
        for (const [client, name] of [[host, 'Хозяин'], [guest, 'Гость'], [late, 'Третий']]) {
            client.send({ t: 'hello', room: code, name });
            joins.push(await client.take(t('joined'), 'участник лобби'));
        }
        assert.ok(joins.every(join => /^p\d+$/.test(join.publicId)), 'joined называет публичный id места');
        const roomOf = (client, pred, what) => client.take(message => message.t === 'room' && pred(message), what);
        const full = await roomOf(late, m => m.players.length === 3, 'лобби из трёх');
        assert.equal(full.host, joins[0].publicId, 'хозяин — первый вошедший');
        assert.deepEqual(full.players.map(p => p.id), joins.map(join => join.publicId), 'публичные id списка совпадают с joined');
        assert.ok(full.players.every(p => p.online === true && p.ready === false && p.bot === false), 'все на связи, никто не готов');
        assert.equal(full.start.ok, false, 'без фракций старт закрыт');

        // The classic failure: two of three have chosen — nothing may start.
        host.send({ t: 'faction', faction: 'эльдары' });
        guest.send({ t: 'faction', faction: 'орки' });
        guest.send({ t: 'ready', ready: true });
        const twoChosen = await roomOf(host, m => m.players.filter(p => p.faction).length === 2
            && m.players.some(p => p.name === 'Гость' && p.ready), 'двое выбрали');
        assert.equal(twoChosen.started, false, 'двое из трёх выбрали — партия не началась');
        assert.equal(twoChosen.start.ok, false, 'кнопка старта закрыта, пока третий без фракции');
        assert.match(twoChosen.start.msg, /Третий/, 'причина называет того, кого ждём');
        host.send({ t: 'start' });
        const early = await host.take(message => message.t === 'err' || message.t === 'state', 'преждевременный старт');
        assert.equal(early.t, 'err', 'сервер не стартует без третьего');
        assert.match(early.msg, /фракци/i, 'отказ объясняет, чего не хватает');

        // Readiness needs a faction; a guest cannot start the party.
        late.send({ t: 'ready', ready: true });
        assert.match((await late.take(t('err'), 'готовность без фракции')).msg, /фракци/i);
        late.send({ t: 'start' });
        assert.match((await late.take(t('err'), 'старт не хозяином')).msg, /хозяин/i);

        // The faction may be changed as long as the party has not started; a
        // changed faction drops the readiness, an unknown one is refused.
        guest.send({ t: 'faction', faction: 'некроны' });
        const rechosen = await roomOf(host, m => m.players.some(p => p.name === 'Гость' && p.faction === 'некроны'), 'смена фракции');
        assert.equal(rechosen.players.find(p => p.name === 'Гость').ready, false, 'смена фракции снимает готовность');
        guest.send({ t: 'faction', faction: 'клингоны' });
        assert.match((await guest.take(t('err'), 'неизвестная фракция')).msg, /нет такой/i);
        guest.send({ t: 'ready', ready: true });
        await roomOf(host, m => m.players.some(p => p.name === 'Гость' && p.ready), 'гость снова готов');

        // The same faction twice is allowed: the third takes the Necrons too.
        late.send({ t: 'faction', faction: 'некроны' });
        const twins = await roomOf(host, m => m.players.filter(p => p.faction === 'некроны').length === 2, 'две одинаковые фракции');
        assert.match(twins.start.msg, /готовность: Третий/i, 'одинаковые фракции не закрывают старт — ждём только готовность');
        host.send({ t: 'start' });
        const notReady = await host.take(message => message.t === 'err' || message.t === 'state', 'старт без готовности третьего');
        assert.equal(notReady.t, 'err', 'без «Готов» третьего партия не начинается');
        assert.match(notReady.msg, /готовность: Третий/i);

        // The length of the party: eight by default, the host makes it a «блиц»
        // of five; a guest may not, and a length the engine does not know is refused.
        assert.equal(twins.rounds, 8, 'по умолчанию партия на восемь раундов');
        guest.send({ t: 'options', rounds: 5 });
        assert.match((await guest.take(t('err'), 'длину меняет гость')).msg, /хозяин/i);
        host.send({ t: 'options', rounds: 6 });
        assert.match((await host.take(t('err'), 'неподдерживаемая длина партии')).msg, /только 8 раундов.*5 \(блиц\)/i);
        host.send({ t: 'options', rounds: 40 });
        assert.match((await host.take(t('err'), 'длина вне диапазона')).msg, /только 8 раундов.*5 \(блиц\)/i);
        host.send({ t: 'options', rounds: 5 });
        const blitz = await roomOf(late, m => m.rounds === 5, 'все видят блиц на пять раундов');
        assert.equal(blitz.players.length, 3, 'список комнаты тот же');

        // A fourth friend opens the link and closes the tab: his silent seat
        // would block the start — the host clears it. An online seat cannot be cleared.
        const ghost = await connect();
        ghost.send({ t: 'hello', room: code, name: 'Призрак' });
        const ghostJoin = await ghost.take(t('joined'), 'четвёртый участник');
        await roomOf(host, m => m.players.length === 4, 'лобби из четырёх');
        host.send({ t: 'kick', id: ghostJoin.publicId });
        assert.match((await host.take(t('err'), 'убрать игрока на связи')).msg, /на связи/i);
        // A fifth friend is refused at the door: the party is for two to four.
        const fifth = await connect();
        fifth.send({ t: 'hello', room: code, name: 'Пятый' });
        assert.equal((await fifth.take(t('joined'), 'пятый участник')).id, '', 'пятому место не выдаётся');
        assert.match((await fifth.take(t('err'), 'причина отказа пятому')).msg, /четыре игрока/i);
        await fifth.close();
        await ghost.close();
        const offline = await roomOf(host, m => m.players.some(p => p.name === 'Призрак' && p.online === false), 'сервер заметил отключение четвёртого');
        assert.equal(offline.players.length, 4, 'пятый не занял место');
        assert.match(offline.start.msg, /Призрак/, 'молчащее место названо причиной ожидания');
        late.send({ t: 'kick', id: ghostJoin.publicId });
        assert.match((await late.take(t('err'), 'убрать не хозяином')).msg, /хозяин/i);
        host.send({ t: 'kick', id: ghostJoin.publicId });
        await roomOf(host, m => m.players.length === 3 && !m.players.some(p => p.name === 'Призрак'), 'место убрано');

        // Everybody ready — the host starts; every seat gets its own view.
        late.send({ t: 'ready', ready: true });
        const ready = await roomOf(host, m => m.start.ok, 'все готовы');
        assert.equal(ready.players.filter(p => p.ready).length, 2, 'готовы оба гостя, хозяину кнопка «Готов» не нужна');
        host.send({ t: 'start' });
        const views = await Promise.all([host, guest, late].map((client, seat) =>
            client.take(message => message.t === 'state' && message.view.seat === seat, 'состояние места ' + seat)));
        assert.deepEqual(views.map(m => m.view.players[m.view.seat].faction), ['эльдары', 'некроны', 'некроны'], 'партия идёт выбранными фракциями, двое — Некроны');
        assert.ok(views.every(m => m.view.rounds === 5), 'партия началась на пять раундов, как выбрал хозяин');
        const colors = views[0].view.players.map(p => p.color);
        assert.equal(new Set(colors).size, 3, 'два игрока одной фракции получили разные цвета: ' + colors.join(', '));
        assert.equal(views[0].view.players[1].color, views[0].view.players[1].palette.primary, 'цвет игрока — его основная краска');
        const begun = await roomOf(host, m => m.started, 'список начатой партии');
        assert.equal(begun.start.ok, false, 'в начатой партии кнопки старта нет');
        guest.send({ t: 'faction', faction: 'орки' });
        assert.match((await guest.take(t('err'), 'смена фракции после старта')).msg, /уже идёт/i);
        host.send({ t: 'start' });
        assert.match((await host.take(t('err'), 'повторный старт')).msg, /уже идёт/i);
        for (const client of [host, guest, late]) await client.close();
    }

    // Exercise facedown order secrecy on the real server, not just on an
    // in-process projection. Complete setup using each participant's own view,
    // put two orders in one stack, then reconnect and undo the cover.
    {
        const rules = createEngineContext().FS_RULES;
        const code = 'ORDERS' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const actors = [await connect(), await connect()], joins = [];
        for (const [seat, client] of actors.entries()) {
            client.send({ t: 'hello', room: code, name: seat ? 'Сосед' : 'Эльдар' });
            joins.push(await client.take(t('joined'), 'участник проверки приказов'));
        }
        await startParty([[actors[0], 'эльдары'], [actors[1], 'имперская-гвардия']]);
        let views = await Promise.all(actors.map((client, seat) =>
            client.take(message => message.t === 'state' && message.view.seat === seat, 'сборка карты для места ' + seat)));
        views = views.map(message => message.view);
        const apply = async (seat, cmd) => {
            const next = views[0].undo + 1;
            actors[seat].send({ t: 'cmd', cmd });
            const received = await Promise.all(actors.map((client, i) => client.take(message => message.t === 'err'
                || (message.t === 'state' && message.view.undo === next), 'команда места ' + i + ': ' + cmd.type)));
            for (const message of received) assert.equal(message.t, 'state', 'сервер отклонил ' + cmd.type + ': ' + (message.msg || ''));
            views = received.map(message => message.view);
        };
        for (let i = 0; i < 160 && views[0].phase === 'setup'; i++) {
            const seat = views[0].setup.turn, state = views[seat], setup = state.setup;
            let cmd = null;
            if (setup.stage === 'tile') {
                const cell = setup.legalCells[0];
                cmd = { type: 'placeSystemTile', tile: setup.hand[0], row: cell.row, col: cell.col };
            } else if (setup.stage === 'forces') {
                const initial = state.players[seat].initialForces;
                const sys = state.systems.find(system => system.id === setup.currentSystem);
                for (const id of Object.keys(initial.units).filter(id => initial.units[id] > 0)) {
                    const def = rules.unitDef(state, seat, id);
                    const area = sys.areas.find(a => !!a.world === (def.type !== 'ship')
                        && rules.unitsAt(state, sys.id, a.pos).length < rules.capacity(state, sys.id, a.pos));
                    if (area) { cmd = { type: 'setupUnit', unit: id, pos: area.pos }; break; }
                }
                if (!cmd) for (const type of Object.keys(initial.structures).filter(id => initial.structures[id] > 0)) {
                    const area = sys.areas.find(a => a.world && rules.canPlaceStructure(state, seat, sys.id, a.pos, { ignoreControl: true }).ok);
                    if (area) { cmd = { type: 'setupStructure', structure: type, pos: area.pos }; break; }
                }
                if (!cmd) cmd = { type: 'finishSetupForces' };
            } else if (setup.stage === 'objectives') {
                const option = setup.objectiveOptions[0];
                cmd = { type: 'setupObjective', seat: option.seat, pos: option.areas[0] };
            } else if (setup.stage === 'storms') {
                for (const sys of state.systems) {
                    const side = rules.setupStormSides(state, sys.id)[0];
                    if (side) { cmd = { type: 'setupStorm', system: sys.id, side }; break; }
                }
            }
            assert.ok(cmd, 'известный шаг сборки: ' + setup.stage);
            await apply(seat, cmd);
        }
        assert.equal(views[0].phase, 'planning', 'сборка завершена');
        const system = views[0].systems.find(sys => rules.canPlaceOrder(views[0], 0, sys.id)
            && rules.canPlaceOrder(views[1], 1, sys.id));
        assert.ok(system, 'есть общая система для двух приказов');
        const first = views[0].turn, second = 1 - first;
        const face = first === 0 ? 'deploy' : 'dominate';
        await apply(first, { type: 'placeOrder', system: system.id, order: face });
        const pile = view => view.systems.find(sys => sys.id === system.id).tokens;
        assert.equal(pile(views[first])[0].order, face, 'владелец видит свой верхний приказ');
        assert.equal(pile(views[second])[0].order, undefined, 'противник не получает лицо верхнего приказа');
        assert.equal(views[second].players[first].placedOf, undefined, 'счётчик не выдаёт закрытый приказ');
        assert.ok(!views[second].log.some(entry => /выложил приказ «/.test(entry.text)), 'журнал не раскрывает приказ');
        await apply(second, { type: 'placeOrder', system: system.id, order: second === 0 ? 'strategize' : 'advance' });
        assert.equal(pile(views[first])[0].order, undefined, 'владелец не видит приказ под другим жетоном');
        assert.equal(pile(views[first])[1].order, undefined, 'чужой верхний приказ также закрыт');
        assert.equal(pile(views[second])[1].order, second === 0 ? 'strategize' : 'advance', 'свой новый верхний приказ доступен');

        const restored = await connect();
        restored.send({ t: 'hello', room: code, name: 'Вернувшийся', id: joins[first].id });
        assert.equal((await restored.take(t('joined'), 'возвращение владельца приказа')).seat, first);
        const replay = await restored.take(message => message.t === 'state' && message.view.seat === first, 'приказы после reconnect');
        assert.equal(pile(replay.view)[0].order, undefined, 'reconnect не раскрывает накрытый приказ');
        assert.equal(pile(replay.view)[1].order, undefined, 'reconnect не раскрывает чужой приказ');
        await actors[first].close();
        actors[first] = restored;
        restored.send({ t: 'undo' });
        const undone = await Promise.all(actors.map((client, seat) => client.take(message => message.t === 'state'
            && message.view.undo === replay.view.undo - 1, 'отмена последнего приказа для ' + seat)));
        views = undone.map(message => message.view);
        assert.equal(pile(views[first])[0].order, face, 'после отмены владелец снова видит верхний приказ');
        assert.equal(pile(views[second])[0].order, undefined, 'противнику приказ всё ещё закрыт');
        for (const client of actors) await client.close();
    }

    // A bot at the table: the host adds it, sets it up, starts a party with it
    // alone, and the bot plays its turns by itself — the setup of the galaxy and
    // the first orders — while the human's own view never shows the bot's hand.
    {
        const code = 'BOT' + crypto.randomBytes(4).toString('hex').toUpperCase();
        let host = await connect();
        const guest = await connect();
        host.send({ t: 'hello', room: code, name: 'Хозяин' });
        const hostJoin = await host.take(t('joined'), 'хозяин комнаты с ботом');
        guest.send({ t: 'hello', room: code, name: 'Гость' });
        await guest.take(t('joined'), 'гость комнаты с ботом');
        const roomOf = (client, pred, what) => client.take(message => message.t === 'room' && pred(message), what);
        await roomOf(host, m => m.players.length === 2, 'двое в комнате');
        // Only the host adds and sets bots.
        guest.send({ t: 'addBot' });
        assert.match((await guest.take(t('err'), 'бота добавляет гость')).msg, /хозяин/i);
        host.send({ t: 'addBot', faction: 'орки', level: 'novice' });
        const withBot = await roomOf(host, m => m.players.some(p => p.bot), 'бот в списке');
        const bot = withBot.players.find(p => p.bot);
        assert.equal(bot.faction, 'орки', 'бот взял названную фракцию');
        assert.equal(bot.name, 'Варбосс', 'бот назван по фракции');
        assert.equal(bot.persona, 'orks-waaagh', 'характер по умолчанию фракции — её доктрина');
        assert.equal(bot.level, 'novice', 'уровень как попросили');
        assert.equal(bot.ready, true, 'бот всегда готов');
        assert.match(bot.line, /Варбосс: ВАААГХ с первого хода/, 'понятная тактическая подсказка в списке');
        const advertisedPersonaIds = withBot.bots && withBot.bots.personas.map(p => p.id).sort();
        const missingPersonaIds = BOT_PERSONA_IDS.filter(id => !advertisedPersonaIds || !advertisedPersonaIds.includes(id));
        const extraPersonaIds = (advertisedPersonaIds || []).filter(id => !BOT_PERSONA_IDS.includes(id));
        assert.equal(advertisedPersonaIds && advertisedPersonaIds.join('\0'), BOT_PERSONA_IDS.join('\0'), 'лобби знает весь фракционный ростер: '
            + JSON.stringify({ reported: advertisedPersonaIds && advertisedPersonaIds.length, expected: BOT_PERSONA_IDS.length, missingPersonaIds, extraPersonaIds }));
        assert.equal(withBot.bots.levels.length, 3, 'лобби публикует все уровни сложности');
        assert.ok(withBot.bots.personas.some(x => x.id === 'orks-mek' && x.faction === 'орки')
            && withBot.bots.personas.every(x => !!x.faction) && !withBot.bots.personas.some(x => x.id === 'turtle'),
            'каждая публикуемая личность закреплена за своей фракцией; общих нет');
        host.send({ t: 'bot', id: bot.id, persona: '__fs_random_persona__' });
        const randomPersonaRoom = await roomOf(host, m => m.players.some(p => p.bot && p.randomPersona), 'случайная личность выбранной фракции');
        const hiddenPersona = randomPersonaRoom.players.find(p => p.bot);
        assert.deepEqual([hiddenPersona.name, hiddenPersona.faction, hiddenPersona.persona, hiddenPersona.line, hiddenPersona.randomPersona],
            ['Варбосс', 'орки', undefined, undefined, true], 'случайная личность скрыта в лобби при известной фракции');
        host.send({ t: 'bot', id: bot.id, persona: 'orks-mek' });
        const fixedPersonaRoom = await roomOf(host, m => m.players.some(p => p.bot && p.persona === 'orks-mek'), 'личность задана явно');
        const fixedPersonaBot = fixedPersonaRoom.players.find(p => p.bot);
        assert.equal(fixedPersonaBot.randomPersona, undefined, 'явная личность снимает случайный флаг');
        assert.match(fixedPersonaBot.line, /Варбосс: копит на гаргантов/, 'описание выбранной тактики понятно игроку');
        guest.send({ t: 'bot', id: bot.id, level: 'veteran' });
        assert.match((await guest.take(t('err'), 'бота настраивает гость')).msg, /хозяин/i);
        host.send({ t: 'bot', id: bot.id, faction: '__fs_random_faction__' });
        const randomized = await roomOf(host, m => m.players.some(p => p.bot && p.randomFaction), 'случайная фракция бота');
        const hiddenBot = randomized.players.find(p => p.bot);
        assert.deepEqual([hiddenBot.name, hiddenBot.faction, hiddenBot.persona, hiddenBot.line, hiddenBot.randomPersona],
            ['Бот', '', undefined, undefined, true], 'случайные фракция и личность не раскрываются в комнате');
        host.send({ t: 'bot', id: bot.id, persona: 'orks-mek' });
        assert.match((await host.take(t('err'), 'характер при случайной фракции')).msg, /случайно/i);
        host.send({ t: 'bot', id: bot.id, faction: 'некроны', persona: 'necrons-awakening', level: 'veteran' });
        const reset = await roomOf(host, m => m.players.some(p => p.bot && p.faction === 'некроны'), 'бот перенастроен');
        const bot2 = reset.players.find(p => p.bot);
        assert.deepEqual([bot2.name, bot2.persona, bot2.level], ['Фаэрон', 'necrons-awakening', 'veteran'], 'новая фракция переименовала бота, характер и уровень — как задано');
        host.send({ t: 'bot', id: bot.id, persona: 'джедай' });
        assert.match((await host.take(t('err'), 'неизвестный характер')).msg, /характер/i);
        host.send({ t: 'bot', id: bot.id, persona: 'orks-mek' });
        assert.match((await host.take(t('err'), 'доктрина чужой фракции')).msg, /не подходит/i);
        host.send({ t: 'bot', id: bot.id, persona: 'necrons-phalanx' });
        const doctrine = await roomOf(host, m => m.players.some(p => p.bot && p.persona === 'necrons-phalanx'), 'доктрина своей фракции принята');
        assert.match(doctrine.players.find(p => p.bot).line, /Фаэрон: /, 'подпись-намёк следует за характером');
        // The seats are four, bots included: one more bot fills the room, the
        // next is refused, and so is a new guest at the door.
        host.send({ t: 'addBot' });
        const full = await roomOf(host, m => m.players.length === 4, 'четыре места заняты');
        const secondBot = full.players.find(p => p.bot && p.id !== bot.id);
        assert.equal(secondBot.level, 'veteran', 'новый бот по умолчанию ветеран');
        assert.ok(BOT_FACTION_IDS.includes(secondBot.faction) && !secondBot.randomFaction,
            'новый бот получает действительную свободную фракцию без режима «Случайная фракция»');
        assert.ok(secondBot.name && withBot.bots.personas.some(x => x.id === secondBot.persona && x.faction === secondBot.faction),
            'для фракции нового бота выбрана её допустимая личность');
        host.send({ t: 'addBot' });
        assert.match((await host.take(t('err'), 'пятый бот')).msg, /четырёх мест/i);
        const fifth = await connect();
        fifth.send({ t: 'hello', room: code, name: 'Пятый' });
        assert.equal((await fifth.take(t('joined'), 'пятый при ботах')).id, '', 'пятому места нет');
        assert.match((await fifth.take(t('err'), 'причина отказа при ботах')).msg, /бот/i);
        await fifth.close();
        // The host removes a bot and the guest; one human against one bot is a party.
        for (const p of full.players.filter(p => p.bot && p.id !== bot.id)) host.send({ t: 'kick', id: p.id });
        await roomOf(host, m => m.players.length === 3 && m.players.filter(p => p.bot).length === 1, 'лишний бот убран');
        await guest.close();
        const guestGone = await roomOf(host, m => m.players.some(p => p.name === 'Гость' && p.online === false), 'гость отключился');
        host.send({ t: 'kick', id: guestGone.players.find(p => p.name === 'Гость').id });
        await roomOf(host, m => m.players.length === 2 && !m.players.some(p => p.name === 'Гость'), 'гость убран');
        host.send({ t: 'faction', faction: 'эльдары' });
        const readyRoom = await roomOf(host, m => m.start.ok, 'хозяин и бот — можно начинать');
        assert.equal(readyRoom.players.length, 2, 'за столом человек и бот');
        host.send({ t: 'options', rounds: 4 });
        assert.match((await host.take(t('err'), 'четыре раунда запрещены')).msg, /только 8 раундов.*5 \(блиц\)/i);
        host.send({ t: 'options', rounds: 5 });
        await roomOf(host, m => m.rounds === 5, 'блиц с ботом');
        host.send({ t: 'bot', id: bot.id, faction: '__fs_random_faction__' });
        const stillHidden = await roomOf(host, m => m.players.some(p => p.bot && p.randomFaction), 'рандом скрыт перед стартом');
        const hiddenBeforeStart = stillHidden.players.find(p => p.bot);
        assert.deepEqual([hiddenBeforeStart.name, hiddenBeforeStart.faction, hiddenBeforeStart.persona, hiddenBeforeStart.line, hiddenBeforeStart.randomPersona],
            ['Бот', '', undefined, undefined, true], 'до старта имя, фракция, личность и подсказка бота не раскрываются');
        host.send({ t: 'bot', id: bot.id, level: 'novice' });
        const updatedRoom = await roomOf(host, m => m.players.some(p => p.bot && p.randomFaction && p.level === 'novice'), 'случайный режим после обновления лобби');
        const updatedBot = updatedRoom.players.find(p => p.bot);
        assert.deepEqual([updatedBot.name, updatedBot.faction, updatedBot.persona, updatedBot.line, updatedBot.randomPersona],
            ['Бот', '', undefined, undefined, true], 'обновление сложности не раскрывает и не меняет случайную личность');
        const refreshedHost = await connect();
        refreshedHost.send({ t: 'hello', room: code, name: 'Хозяин', id: hostJoin.id });
        assert.equal((await refreshedHost.take(t('joined'), 'хозяин обновил страницу лобби')).id, hostJoin.id);
        const reloadedRoom = await roomOf(refreshedHost, m => m.players.some(p => p.bot && p.randomFaction), 'случайный режим после переподключения');
        const reloadedBot = reloadedRoom.players.find(p => p.bot);
        assert.deepEqual([reloadedBot.name, reloadedBot.faction, reloadedBot.persona, reloadedBot.line, reloadedBot.level, reloadedBot.randomPersona],
            ['Бот', '', undefined, undefined, 'novice', true], 'перезагрузка сохраняет случайный режим и не раскрывает личность');
        await host.close();
        host = refreshedHost;
        host.send({ t: 'start' });
        const startedRoom = await roomOf(host, m => m.started, 'игра началась — теперь фракция раскрыта');
        const startedBot = startedRoom.players.find(p => p.bot);
        assert.ok(BOT_FACTION_IDS.includes(startedBot.faction) && !startedBot.randomFaction, 'при старте сервер выбрал действительную фракцию');
        assert.equal(startedBot.randomPersona, true, 'случайная личность остаётся помеченной как скрытая после старта');
        assert.ok(startedBot.name !== 'Бот' && startedBot.persona === undefined && startedBot.line === undefined,
            'после старта раскрывается только фракция, не имя личности и не подсказка');
        const first = await host.take(message => message.t === 'state' && message.view.seat === 0, 'партия с ботом началась');
        assert.equal(first.view.players[1].faction, startedBot.faction, 'бот играет раскрытой фракцией');
        assert.equal(first.view.players[1].persona, undefined, 'состояние партии не содержит выбранную личность');
        assert.equal(first.view.players[1].line, undefined, 'состояние партии не содержит подсказку личности');
        assert.equal(first.view.rounds, 5, 'длина блиц-партии дошла до состояния');
        // The bot builds its part of the galaxy by itself: the human only acts
        // at his own turns. Every state the human gets is his own view — the
        // bot's hand of tiles is never in it.
        const rules = createEngineContext().FS_RULES;
        let view = first.view, botMoves = 0;
        const humanStep = (state) => {
            const setup = state.setup, seat = 0;
            if (setup.stage === 'draft-suit') {
                const suit = setup.blitzDraft && setup.blitzDraft.availableSuits[0];
                return suit ? { type: 'chooseRequisitionSuit', suit } : null;
            }
            if (setup.stage === 'draft-card') return { type: 'chooseRequisitionCard', index: 0 };
            if (setup.stage === 'requisition') {
                const card = state.players[seat].requisitions && state.players[seat].requisitions[0];
                return card ? { type: 'selectRequisition', card } : null;
            }
            if (setup.stage === 'requisition-effect') return { type: 'resolveRequisition', choice: 0 };
            if (setup.stage === 'tile') { const cell = setup.legalCells[0]; return { type: 'placeSystemTile', tile: setup.hand[0], row: cell.row, col: cell.col }; }
            if (setup.stage === 'forces') {
                const initial = state.players[seat].initialForces;
                const sys = state.systems.find(system => system.id === setup.currentSystem);
                for (const id of Object.keys(initial.units).filter(id => initial.units[id] > 0)) {
                    const def = rules.unitDef(state, seat, id);
                    const area = sys.areas.find(a => !!a.world === (def.type !== 'ship') && rules.unitsAt(state, sys.id, a.pos).length < rules.capacity(state, sys.id, a.pos));
                    if (area) return { type: 'setupUnit', unit: id, pos: area.pos };
                }
                for (const type of Object.keys(initial.structures).filter(id => initial.structures[id] > 0)) {
                    const area = sys.areas.find(a => a.world && rules.canPlaceStructure(state, seat, sys.id, a.pos, { ignoreControl: true }).ok);
                    if (area) return { type: 'setupStructure', structure: type, pos: area.pos };
                }
                return { type: 'finishSetupForces' };
            }
            if (setup.stage === 'objectives') { const option = setup.objectiveOptions[0]; return option ? { type: 'setupObjective', seat: option.seat, pos: option.areas[0] } : null; }
            if (setup.stage === 'storms') {
                for (const sys of state.systems) { const sides = rules.setupStormSides(state, sys.id); if (sides.length) return { type: 'setupStorm', system: sys.id, side: sides[0] }; }
            }
            return null;
        };
        // Every state the server sends is one move; the socket takes them in
        // order, so the next «state» is always the next move, human's or bot's.
        for (let i = 0; i < 300 && view.phase === 'setup'; i++) {
            assert.equal(view.seat, 0, 'хозяину приходит только его вид');
            assert.ok(!view.setup.hands, 'рук сборки других игроков в виде нет');
            if (view.setup.turn === 0) {
                const cmd = humanStep(view);
                assert.ok(cmd, 'у человека есть ход в сборке: ' + view.setup.stage);
                host.send({ t: 'cmd', cmd });
                const next = await host.take(message => message.t === 'err' || message.t === 'state', 'ход человека в сборке: ' + cmd.type);
                assert.equal(next.t, 'state', 'сервер принял ход человека: ' + (next.msg || ''));
                view = next.view;
            } else {
                // The bot's turn: the next state comes from the bot's move alone.
                view = (await host.take(t('state'), 'ход бота в сборке: ' + view.setup.stage)).view;
                botMoves++;
            }
        }
        assert.equal(view.phase, 'planning', 'сборка карты закончена вместе с ботом');
        assert.ok(botMoves >= 6, 'бот сам собирал карту: ходов ' + botMoves);
        // The planning: the human's order is a human command with a snapshot; the
        // bot answers with its own order; «Отменить ход» goes back before the
        // human's order, and the bot's order goes with it.
        const planOf = state => state.systems.reduce((n, sys) => n + sys.tokens.length, 0);
        while (view.turn !== 0 && view.phase === 'planning') view = (await host.take(t('state'), 'бот планирует первым')).view;
        const mine = view.systems.find(sys => rules.canPlaceOrder(view, 0, sys.id));
        const tokensBefore = planOf(view), undoBefore = view.undo;
        host.send({ t: 'cmd', cmd: { type: 'placeOrder', system: mine.id, order: 'dominate' } });
        view = (await host.take(message => message.t === 'state' && planOf(message.view) === tokensBefore + 1, 'приказ человека')).view;
        assert.equal(view.undo, undoBefore + 1, 'снимок для отмены делается перед ходом человека');
        view = (await host.take(message => message.t === 'state' && planOf(message.view) === tokensBefore + 2, 'ответный приказ бота')).view;
        assert.equal(view.undo, undoBefore + 1, 'ход бота снимка не добавляет');
        host.send({ t: 'undo' });
        view = (await host.take(message => message.t === 'state' && planOf(message.view) === tokensBefore, 'отмена возвращает к состоянию до приказа человека')).view;
        assert.equal(view.turn, 0, 'после отмены снова ход человека');
        await host.close();
    }

    // The cards of a battle are chosen at the same time. The human attacks and has not laid his card
    // yet: the bot defender must not wait for him, it lays its own card by itself. The human is played
    // by the brain of a bot behind a real socket until the first battle in which he attacks.
    {
        const { FS_BOT: BOT, CombatTurn: Turn, CombatCards: Cards, CombatSides: Sides } = FS_TEST_ENGINE;
        let proved = false, games = 0;
        while (!proved && games < 6) {
            games++;
            const host = await connect();
            host.send({ t: 'hello', room: 'SIMUL' + crypto.randomBytes(4).toString('hex').toUpperCase(), name: 'Хозяин' });
            await host.take(t('joined'), 'хозяин садится к боту');
            host.send({ t: 'faction', faction: 'орки' });
            host.send({ t: 'addBot', faction: 'эльдары', level: 'novice' });
            host.send({ t: 'options', rounds: 5 });
            await host.take(message => message.t === 'room' && message.start && message.start.ok && message.rounds === 5, 'хозяин и бот готовы к партии');
            host.send({ t: 'start' });
            const brain = BOT.create({ seat: 0, seed: 'lan-simul-' + games, level: 'novice' });
            const nextState = label => host.take(message => message.t === 'state' && message.view.seat === 0, label);
            let view = (await nextState('первое состояние партии')).view;
            for (let i = 0; i < 6000 && !view.over && !proved; i++) {
                const c = view.combat;
                if (c && Turn.of(c).choosing && Sides.sideOf(c, 0) === 'attacker' && !Cards.of(c).laid('attacker')) {
                    // The human does not choose; the card of the bot defender must come by itself.
                    if (!Cards.of(c).laid('defender')) {
                        const botCard = host.take(message => message.t === 'state' && message.view.combat
                            && Cards.of(message.view.combat).laid('defender'), 'карта бота');
                        const reply = await Promise.race([botCard, delay(3000).then(() => null)]);
                        assert.ok(reply, 'бот-защитник сам кладёт карту, пока человек выбирает: за 3 с карты нет');
                        view = reply.view;
                    }
                    assert.equal(Cards.of(view.combat).laid('attacker'), false, 'человек свою карту ещё не клал');
                    assert.equal(Turn.of(view.combat).choosing, true, 'выбор карт ещё идёт: человек остаётся выбирающим');
                    proved = true;
                    break;
                }
                if (!brain.acts(view)) { view = (await nextState('ход бота')).view; continue; }
                const step = brain.next(view);
                const tries = !step ? [] : step.advance ? [{ type: 'combat', action: 'reinforce', count: 0 }] : (step.tries || [step.cmd]);
                let moved = false;
                for (const cmd of tries) {
                    host.send({ t: 'cmd', cmd });
                    const reply = await host.take(message => message.t === 'err' || (message.t === 'state' && message.view.seat === 0), 'ответ сервера на ход человека: ' + cmd.type);
                    if (reply.t === 'state') { view = reply.view; moved = true; break; }
                }
                if (!moved) view = (await nextState('состояние после отказанных ходов человека')).view;
            }
            await host.close();
        }
        assert.ok(proved, 'за ' + games + ' партий человек ни разу не напал на бота: проверка не состоялась');
    }

    // After a middle lobby seat leaves, a normal three-player game must bind
    // each remaining socket to the same seat as the authoritative game state.
    {
        const code = 'REINDEX' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const first = await connect(), middle = await connect(), last = await connect();
        const joins = [];
        for (const [client, name] of [[first, 'Первый'], [middle, 'Ушедший'], [last, 'Оставшийся']]) {
            client.send({ t: 'hello', room: code, name });
            joins.push(await client.take(t('joined'), 'вход до перенумерации'));
        }
        middle.send({ t: 'leave' });
        middle.send({ t: 'ping' });
        await middle.take(t('pong'), 'выход из обычного лобби');
        await first.take(message => message.t === 'room' && message.players.length === 2
            && message.players.some(p => p.name === 'Оставшийся'), 'список после выхода');
        const replacement = await connect();
        replacement.send({ t: 'hello', room: code, name: 'Новый' });
        assert.equal((await replacement.take(t('joined'), 'новый участник')).seat, 2);
        await startParty([[first, 'адептус-механикус'], [last, 'имперская-гвардия'], [replacement, 'некроны']]);
        const views = await Promise.all([first, last, replacement].map((client, seat) =>
            client.take(message => message.t === 'state' && message.view.seat === seat, 'место игры после выхода ' + seat)));
        assert.deepEqual(views.map(message => message.view.players[message.view.seat].name), ['Первый', 'Оставшийся', 'Новый']);
        const setup = views[0].view.setup, cell = setup.legalCells[0];
        first.send({ t: 'cmd', cmd: { type: 'placeSystemTile', tile: setup.hand[0], row: cell.row, col: cell.col } });
        await first.take(message => message.t === 'state' && message.view.undo === 1, 'ход после перенумерации');
        middle.send({ t: 'undo' });
        middle.send({ t: 'ping' });
        await middle.take(t('pong'), 'бывший участник обычной партии обработан');
        const returned = await connect();
        returned.send({ t: 'hello', room: code, name: 'Оставшийся', id: joins[2].id });
        assert.equal((await returned.take(t('joined'), 'возвращение перенумерованного места')).seat, 1);
        const state = await returned.take(message => message.t === 'state' && message.view.seat === 1, 'состояние перенумерованного места');
        assert.equal(state.view.undo, 1, 'покинувший лобби не отменил ход обычной партии');
        for (const client of [first, middle, last, replacement, returned]) await client.close();
    }

    const room = 'PRIVACY' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const a = await connect(), b = await connect(), c = await connect();
    const joins = [];
    for (const [client, name] of [[a, 'Мех'], [b, 'Защитник'], [c, 'Третий']]) {
        // A new player cannot choose the credential the server will trust later.
        client.send({ t: 'hello', room, name, id: name === 'Мех' ? 'chosen-by-client' : '' });
        joins.push(await client.take(t('joined'), 'присоединение ' + name));
    }
    assert.deepEqual(joins.map(join => join.seat), [0, 1, 2]);
    assert.equal(new Set(joins.map(join => join.id)).size, 3, 'секреты разных игроков различаются');
    assert.ok(joins.every(join => typeof join.id === 'string' && join.id.length >= 24), 'секреты непредсказуемы');
    assert.notEqual(joins[0].id, 'chosen-by-client', 'сервер не принимает секрет от нового игрока');
    const lobby = await c.take(message => message.t === 'room' && message.players.length === 3, 'список комнаты');
    for (const join of joins) assert.ok(!JSON.stringify(lobby).includes(join.id), 'секрет не входит в список комнаты');
    const publicId = lobby.players.find(player => player.seat === 0).id;
    assert.notEqual(publicId, joins[0].id, 'публичный id отличается от секрета');

    await startParty([[a, 'адептус-механикус'], [b, 'имперская-гвардия'], [c, 'некроны']]);
    const views = await Promise.all([a, b, c].map((client, seat) =>
        client.take(message => message.t === 'state' && message.view.seat === seat, 'состояние места ' + seat)));
    assert.ok(views.every(message => message.view.phase === 'setup'), 'началась настоящая сборка трёх игроков');
    assert.ok(!JSON.stringify(views[2]).includes(joins[0].id), 'чужой секрет отсутствует в игровом состоянии');
    assert.equal('hands' in views[2].view.setup, false, 'чужие скрытые тайлы не в состоянии третьего игрока');

    for (const stolen of [publicId, 'chosen-by-client', 'p1', [joins[0].id]]) {
        const intruder = await connect();
        intruder.send({ t: 'hello', room, name: 'Чужой', id: stolen });
        const rejected = await intruder.take(t('joined'), 'отказ чужому id');
        assert.equal(rejected.id, '', 'публичный, выбранный или нестроковый id не открывает место');
        await intruder.take(message => message.t === 'err', 'причина отказа');
        assert.ok(!intruder.messages.some(message => message.t === 'state'), 'чужой игрок не получил приватное состояние');
        await intruder.close();
    }

    const rejoined = await connect();
    rejoined.send({ t: 'hello', room, name: 'Мех', id: joins[0].id });
    const back = await rejoined.take(t('joined'), 'своё переподключение');
    const myView = await rejoined.take(message => message.t === 'state' && message.view.seat === 0, 'своё состояние');
    assert.equal(back.id, joins[0].id);
    assert.equal(back.seat, 0);
    assert.deepEqual(myView.view.setup.hand, views[0].view.setup.hand, 'переподключение восстанавливает свои тайлы');

    // The replaced socket may neither undo nor reclaim the seat with another
    // hello; an old close must not detach the newly connected player.
    a.send({ t: 'undo' });
    const stale = await a.take(message => message.t === 'err', 'отказ заменённому сокету');
    assert.match(stale.msg, /заменено/i);
    a.send({ t: 'hello', room, name: 'Старый', id: joins[0].id });
    await a.take(message => message.t === 'err' && /заменено/i.test(message.msg), 'старый сокет не возвращает место');
    await a.close();
    await delay(50);

    const setup = myView.view.setup;
    assert.equal(setup.turn, 0);
    assert.equal(setup.stage, 'tile');
    const cell = setup.legalCells[0];
    const command = { type: 'placeSystemTile', tile: setup.hand[0], row: cell.row, col: cell.col };
    c.send({ t: 'cmd', cmd: command });
    await c.take(message => message.t === 'err', 'чужой ход отклонён');
    rejoined.send({ t: 'cmd', cmd: command });
    const ownerAdvance = await rejoined.take(message => message.t === 'err'
        || (message.t === 'state' && message.view.undo === 1), 'ход после переподключения');
    assert.equal(ownerAdvance.t, 'state', 'новый сокет не отключился после закрытия старого: ' + (ownerAdvance.msg || ''));
    const otherAdvances = await Promise.all([b, c].map((client, seat) =>
        client.take(message => message.t === 'state' && message.view.undo === 1, 'ход для места ' + (seat + 1))));
    assert.deepEqual([ownerAdvance, ...otherAdvances].map(message => message.view.seat), [0, 1, 2],
        'обновление пришло всем своим местам');

    // The normal same-socket rename uses hello too and must keep working.
    rejoined.send({ t: 'hello', room, name: 'Мех снова', id: joins[0].id });
    const renamed = await rejoined.take(t('joined'), 'переименование');
    assert.equal(renamed.id, joins[0].id);
    assert.equal(renamed.seat, 0);

    // Leaving an ongoing party disconnects this socket but reserves its seat:
    // it may not undo the owner's last move, and the secret can reconnect it.
    b.send({ t: 'leave' });
    b.send({ t: 'undo' });
    b.send({ t: 'ping' });
    await b.take(t('pong'), 'вышедший из партии сокет обработан');
    const bBack = await connect();
    bBack.send({ t: 'hello', room, name: 'Защитник', id: joins[1].id });
    const secondJoin = await bBack.take(t('joined'), 'возвращение после выхода из партии');
    const secondView = await bBack.take(message => message.t === 'state' && message.view.seat === 1, 'место после выхода');
    assert.equal(secondJoin.id, joins[1].id, 'место оставлено для переподключения');
    assert.equal(secondView.view.undo, 1, 'сокет после выхода не отменил ход');
    bBack.send({ t: 'undo' });
    await bBack.take(message => message.t === 'state' && message.view.undo === 0, 'вернувшийся участник отменяет ход');

    // The team game 2×2: the host switches it on, every player (a bot too) is
    // in a team, the start waits for two and two, and the server seats the table
    // A, B, A, B — whatever the order the lobby was filled in.
    {
        const code = 'TEAM' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const host = await connect();
        const guest = await connect();
        host.send({ t: 'hello', room: code, name: 'Хозяин' });
        await host.take(t('joined'), 'хозяин командной комнаты');
        guest.send({ t: 'hello', room: code, name: 'Гость' });
        await guest.take(t('joined'), 'гость командной комнаты');
        const roomOf = (client, pred, what) => client.take(message => message.t === 'room' && pred(message), what);
        const picks = room => room.players.map(p => p.team);
        const plain = await roomOf(host, m => m.players.length === 2, 'двое в комнате');
        assert.equal(plain.teams, false, 'командная игра по умолчанию выключена');
        assert.deepEqual(picks(plain), [undefined, undefined], 'без командной игры у игроков нет команд');
        // Off: a pick means nothing; and only the host switches the mode.
        guest.send({ t: 'team', team: 0 });
        assert.match((await guest.take(t('err'), 'выбор команды без режима')).msg, /Командная игра не включена/);
        guest.send({ t: 'options', teams: true });
        assert.match((await guest.take(t('err'), 'режим включает гость')).msg, /выбирает хозяин/);
        // A refused length leaves the mode as it was: nothing is applied by halves.
        host.send({ t: 'options', teams: true, rounds: 7 });
        assert.match((await host.take(t('err'), 'неверная длина вместе с режимом')).msg, /Доступны только 8 раундов/);
        guest.send({ t: 'team', team: 0 });
        assert.match((await guest.take(t('err'), 'режим включился от отказанной длины')).msg, /Командная игра не включена/);
        // On: everybody is put into the shorter team, and two players are not a party.
        host.send({ t: 'options', teams: true });
        const on = await roomOf(host, m => m.teams === true, 'режим 2×2 включён');
        assert.deepEqual(picks(on), [0, 1], 'игроки разошлись по командам: хозяин в А, гость в Б');
        assert.equal(on.start.ok, false, 'вдвоём командную партию не начать');
        assert.match(on.start.msg, /нужно ровно 4 игрока — не хватает 2/, 'причина названа словами');
        host.send({ t: 'faction', faction: 'орки' });
        guest.send({ t: 'faction', faction: 'эльдары' });
        guest.send({ t: 'ready', ready: true });
        // Both humans want А; the bots then fill the shorter team first.
        host.send({ t: 'team', team: 0 });
        guest.send({ t: 'team', team: 0 });
        await roomOf(host, m => m.players.length === 2 && picks(m).every(team => team === 0) && m.players.every(p => p.faction), 'оба игрока выбрали команду А');
        host.send({ t: 'addBot', faction: 'некроны', level: 'novice' });
        const oneBot = await roomOf(host, m => m.players.length === 3 && m.players[2].bot, 'первый бот');
        assert.equal(oneBot.players[2].team, 1, 'бот садится в короткую команду');
        assert.match(oneBot.start.msg, /не хватает 1/, 'до четырёх не хватает одного');
        host.send({ t: 'addBot', faction: 'тираниды', level: 'novice' });
        const four = await roomOf(host, m => m.players.length === 4 && m.players[3].bot && m.start.ok, 'четверо за столом: два и два');
        assert.deepEqual(picks(four), [0, 0, 1, 1], 'команды в порядке входа: А, А, Б, Б');
        const [bot1, bot2] = [four.players[2], four.players[3]];
        // Three against one: refused, in words, and the start button does nothing.
        host.send({ t: 'bot', id: bot2.id, team: 0 });
        const uneven = await roomOf(host, m => m.players.length === 4 && picks(m).join() === '0,0,1,0' && !m.start.ok, 'три против одного');
        assert.match(uneven.start.msg, /по два игрока: сейчас в «А» — 3, в «Б» — 1/, 'причина названа словами');
        host.send({ t: 'start' });
        assert.match((await host.take(t('err'), 'старт трое против одного')).msg, /по два игрока/);
        // Only the host moves a bot; a team is А or Б, nothing else.
        guest.send({ t: 'bot', id: bot2.id, team: 1 });
        assert.match((await guest.take(t('err'), 'бота переставляет гость')).msg, /только хозяин/i);
        host.send({ t: 'bot', id: bot2.id, team: 'Б' });
        assert.match((await host.take(t('err'), 'команда не числом')).msg, /Команды две: А и Б/);
        host.send({ t: 'team', team: 5 });
        assert.match((await host.take(t('err'), 'несуществующая команда')).msg, /Команды две: А и Б/);
        host.send({ t: 'bot', id: bot2.id, team: 1 });
        const even = await roomOf(host, m => m.players.length === 4 && picks(m).join() === '0,0,1,1' && m.start.ok, 'снова два и два');
        assert.equal(even.start.msg || '', '', 'у готового к старту стола нет причины отказа');
        // The party: the server reorders the lobby into the table — А, Б, А, Б.
        host.send({ t: 'start' });
        const started = await roomOf(host, m => m.started, 'командная партия началась');
        assert.deepEqual(started.players.map(p => p.seat), [0, 1, 2, 3], 'места по порядку');
        assert.deepEqual(started.players.map(p => p.name), ['Хозяин', bot1.name, 'Гость', bot2.name], 'за столом команды чередуются: А, Б, А, Б');
        assert.deepEqual(picks(started), [0, 1, 0, 1], 'команды мест: А, Б, А, Б');
        const hostState = await host.take(message => message.t === 'state', 'состояние хозяина');
        const guestState = await guest.take(message => message.t === 'state', 'состояние гостя');
        assert.deepEqual([hostState.view.seat, guestState.view.seat], [0, 2], 'хозяин сел на место 0, гость — на место 2');
        assert.deepEqual(hostState.view.teams, [0, 1, 0, 1], 'партия командная');
        assert.deepEqual(hostState.view.players.map(p => p.faction), ['орки', 'некроны', 'эльдары', 'тираниды'], 'фракции по местам стола');
        assert.equal(hostState.view.players.length, 4, 'за столом четверо');
        await host.close();
        await guest.close();
    }

    // The coalition (docs/forbidden-stars/19-coalition.md): ONE mode per party chosen by the host,
    // a map, up to four teams of two and up to eight seats. The refusals are named in words.
    {
        const code = 'COAL' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const host = await connect();
        const guest = await connect();
        host.send({ t: 'hello', room: code, name: 'Хозяин' });
        await host.take(t('joined'), 'хозяин «Коалиции»');
        guest.send({ t: 'hello', room: code, name: 'Гость' });
        await guest.take(t('joined'), 'гость «Коалиции»');
        const roomOf = (client, pred, what) => client.take(message => message.t === 'room' && pred(message), what);
        const picks = room => room.players.map(p => p.team);
        const plain = await roomOf(host, m => m.players.length === 2, 'двое в комнате');
        assert.deepEqual([plain.party, plain.coalition, plain.map, plain.maxSeats], ['ffa', false, 1, 4], 'по умолчанию — каждый за себя, первая карта, четыре места');
        // Only the host chooses; a mode the server does not know is refused in words.
        guest.send({ t: 'options', mode: 'coalition' });
        assert.match((await guest.take(t('err'), 'режим выбирает гость')).msg, /выбирает хозяин/);
        host.send({ t: 'options', mode: 'клуб' });
        assert.match((await host.take(t('err'), 'неизвестный режим')).msg, /Режимов три/);
        host.send({ t: 'options', map: 3 });
        assert.match((await host.take(t('err'), 'неизвестная карта')).msg, /Карт две/);
        // Off: «Коалиции» nothing to pick, and the 2×2 pick means nothing.
        guest.send({ t: 'team', team: 2 });
        assert.match((await guest.take(t('err'), 'команда без режима')).msg, /Командная игра не включена/);
        // On: ONE mode — the coalition replaces 2×2, and the map is the host's too.
        host.send({ t: 'options', mode: 'teams' });
        await roomOf(host, m => m.party === 'teams' && m.teams === true && m.coalition === false, 'режим 2×2');
        host.send({ t: 'options', mode: 'coalition', map: 2 });
        const on = await roomOf(host, m => m.party === 'coalition', 'режим «Коалиция»');
        assert.deepEqual([on.teams, on.coalition, on.map, on.maxSeats], [true, true, 2, 8], 'режим один: «Коалиция» — и командная игра, вторая карта, восемь мест');
        assert.deepEqual(picks(on), [0, 1], 'игроки разошлись по командам: хозяин в А, гость в Б');
        assert.match(on.start.msg, /Коалиция: нужно от 4 до 8 игроков, по двое в команде — сейчас 2\./, 'причина названа словами');
        // The coalition has up to four teams; a fifth is refused in words.
        guest.send({ t: 'team', team: 3 });
        await roomOf(host, m => picks(m).join() === '0,3', 'гость выбрал команду Г');
        guest.send({ t: 'team', team: 4 });
        assert.match((await guest.take(t('err'), 'пятая команда')).msg, /не больше четырёх: А, Б, В и Г/);
        guest.send({ t: 'team', team: 1 });
        host.send({ t: 'faction', faction: 'орки' });
        guest.send({ t: 'faction', faction: 'эльдары' });
        guest.send({ t: 'ready', ready: true });
        // Bots fill the table: up to six they sit three teams of two; five seats are not a party.
        const names = ['некроны', 'тираниды', 'космодесант', 'империя-тау', 'инквизиция', 'сестры-битвы'];
        for (let i = 0; i < 3; i++) host.send({ t: 'addBot', faction: names[i], level: 'novice' });
        const five = await roomOf(host, m => m.players.length === 5, 'пятый за столом');
        assert.equal(five.start.ok, false, 'пятеро — не команды по двое');
        assert.match(five.start.msg, /нужно от 4 до 8 игроков, по двое в команде — сейчас 5/, 'пять мест — причина названа');
        host.send({ t: 'addBot', faction: names[3], level: 'novice' });
        const six = await roomOf(host, m => m.players.length === 6 && m.start.ok, 'шестеро: три команды по двое');
        assert.deepEqual(picks(six).slice().sort(), [0, 0, 1, 1, 2, 2], 'бот садится в самую короткую из нужных команд: три команды по двое');
        // Three and one and the others: refused in words, and the start does nothing.
        const bot = six.players.find(p => p.bot && p.team === 2);
        host.send({ t: 'bot', id: bot.id, team: 0 });
        const uneven = await roomOf(host, m => m.players.length === 6 && !m.start.ok, 'трое в одной команде');
        assert.match(uneven.start.msg, /по два игрока: сейчас в «А» — 3, в «Б» — 2, в «В» — 1/, 'причина названа словами, по всем командам');
        host.send({ t: 'start' });
        assert.match((await host.take(t('err'), 'старт с неровными командами')).msg, /по два игрока/);
        host.send({ t: 'bot', id: bot.id, team: 2 });
        await roomOf(host, m => m.start.ok, 'снова три команды по двое');
        // Up to eight seats: two bots more, the ninth is refused, and so is a guest at the door.
        host.send({ t: 'addBot', faction: names[4], level: 'novice' });
        host.send({ t: 'addBot', faction: names[5], level: 'novice' });
        const eight = await roomOf(host, m => m.players.length === 8 && m.start.ok, 'восемь мест: четыре команды по двое');
        assert.deepEqual(picks(eight).slice().sort(), [0, 0, 1, 1, 2, 2, 3, 3], 'четыре команды по двое');
        host.send({ t: 'addBot' });
        assert.match((await host.take(t('err'), 'девятый бот')).msg, /не больше восьми мест/);
        const ninth = await connect();
        ninth.send({ t: 'hello', room: code, name: 'Девятый' });
        assert.equal((await ninth.take(t('joined'), 'девятый при ботах')).id, '', 'девятому места нет');
        assert.match((await ninth.take(t('err'), 'причина отказа')).msg, /восемь мест заняты/);
        await ninth.close();
        // 2×2 holds four seats: back to it the party of eight is too big, in words.
        host.send({ t: 'options', mode: 'teams' });
        const tooMany = await roomOf(host, m => m.party === 'teams' && m.players.length === 8, 'обратно в 2×2 с восемью местами');
        assert.match(tooMany.start.msg, /не больше четырёх игроков.*«Коалицию»/, 'в 2×2 восемь мест не начать: причина названа');
        host.send({ t: 'options', mode: 'coalition' });
        await roomOf(host, m => m.party === 'coalition' && m.start.ok, 'снова «Коалиция» — всё готово');
        // The party: the table is seated team by team — А, Б, В, Г, А, Б, В, Г — and the state knows it.
        host.send({ t: 'start' });
        const started = await roomOf(host, m => m.started, 'партия «Коалиции» началась');
        assert.deepEqual(started.players.map(p => p.seat), [0, 1, 2, 3, 4, 5, 6, 7], 'места по порядку');
        assert.deepEqual(picks(started), [0, 1, 2, 3, 0, 1, 2, 3], 'команды мест: А, Б, В, Г, А, Б, В, Г');
        const hostState = await host.take(message => message.t === 'state', 'состояние хозяина');
        assert.deepEqual(hostState.view.teams, [0, 1, 2, 3, 0, 1, 2, 3], 'партия командная');
        assert.deepEqual(hostState.view.coalition, { map: 2 }, 'признак «Коалиции» и карта — в состоянии');
        assert.equal(hostState.view.players.length, 8, 'за столом восемь');
        await host.close();
        await guest.close();
    }
    // The coalition seats up to eight: five people at the door of a coalition room all get a seat.
    {
        const code = 'COAF' + crypto.randomBytes(4).toString('hex').toUpperCase();
        const people = [];
        for (let i = 0; i < 5; i++) {
            const client = await connect();
            client.send({ t: 'hello', room: code, name: 'Игрок ' + (i + 1) });
            const joined = await client.take(t('joined'), 'человек ' + (i + 1) + ' в комнате «Коалиции»');
            assert.notEqual(joined.id, '', 'человек ' + (i + 1) + ' получил место');
            if (i === 0) {
                client.send({ t: 'options', mode: 'coalition' });
                await client.take(message => message.t === 'room' && message.party === 'coalition', 'хозяин включил «Коалицию»');
            }
            people.push(client);
        }
        const full = await people[0].take(message => message.t === 'room' && message.players.length === 5, 'пятеро в комнате «Коалиции»');
        assert.equal(full.players.length, 5, 'пятеро людей в комнате «Коалиции»: места хватает всем');
        for (const client of people) await client.close();
    }

    // --- the invite addresses -------------------------------------------------
    // A friend can only connect to an address that exists in his network. Two
    // ways this silently broke: `family` is the number 4 on Node 18.0–18.3 (not
    // 'IPv4'), which dropped EVERY address; and Windows' VirtualBox/WSL/Hyper-V
    // adapters were ranked above the real one, so the link pointed at a virtual
    // machine. Both are checked on the pure function, then the real server.
    const ifacesOf = list => Object.fromEntries(list.map(([name, addr, family]) =>
        [name, [{ address: addr, family: family, internal: false }]]));
    // A VPN overlay (Radmin 26.x, Tailscale 100.64-127.x) is a real way to play
    // with friends in ANOTHER home network. Filtering it out silently removed
    // the only working address — it must be offered, marked as VPN.
    const withVpn = {
      'Беспроводная сеть': [{ address: '192.168.0.122', family: 'IPv4', internal: false }],
      'Radmin VPN': [{ address: '26.192.168.118', family: 'IPv4', internal: false }],
      'VirtualBox Host-Only Network': [{ address: '192.168.56.1', family: 'IPv4', internal: false }],
    };
    const kinds = lanAddresses({ interfaces: () => withVpn });
    assert.deepEqual(kinds.map(i => i.address), ['192.168.0.122', '26.192.168.118'],
        'адрес VPN (Radmin) предлагается, а виртуальной машины — нет');
    assert.equal(kinds[0].kind, 'lan', 'домашняя сеть помечена как lan');
    assert.equal(kinds[1].kind, 'vpn', 'Radmin помечен как vpn, а не выброшен');
    assert.equal(addressKind('Radmin VPN', '26.192.168.118'), 'vpn', 'адаптер Radmin распознан по имени');
    assert.equal(addressKind('tailscale0', '100.101.5.5'), 'vpn', 'Tailscale распознан');
    assert.equal(addressKind('Ethernet 2', '26.5.5.5'), 'vpn', 'диапазон 26.x распознан и без имени');
    assert.equal(addressKind('VirtualBox Host-Only Network', '192.168.56.1'), 'vm', 'VirtualBox остаётся скрытым');

    const pickList = [
        { address: '192.168.0.122', kind: 'lan' },
        { address: '26.192.168.118', kind: 'vpn' },
    ];
    assert.equal(pickInvite(pickList, ['192.168.0.122', '26.192.168.118']).best.address, '192.168.0.122',
        'при двух рабочих адресах друзьям предлагается домашний, а не VPN');
    assert.equal(pickInvite(pickList, ['26.192.168.118']).best.address, '26.192.168.118',
        'если VPN — единственный рабочий адрес, предлагается он');
    assert.equal(pickInvite(pickList, []).best, null, 'без рабочих адресов ссылки нет');
    assert.deepEqual(pickInvite(pickList, []).vpnOnly, ['26.192.168.118'], 'VPN-адрес назван отдельно');

    const oldNode = ifacesOf([['Wi-Fi', '192.168.1.5', 4]]);
    assert.deepEqual(lanAddresses({ interfaces: () => oldNode }).map(i => i.address), ['192.168.1.5'],
        'Node 18.0–18.3 отдаёт семейство числом 4 — адрес всё равно обязан найтись');
    const modern = ifacesOf([['Wi-Fi', '192.168.1.5', 'IPv4']]);
    assert.deepEqual(lanAddresses({ interfaces: () => modern }).map(i => i.address), ['192.168.1.5'],
        'Node 18.4+ отдаёт семейство строкой IPv4');
    const virtual = ifacesOf([
        ['VirtualBox Host-Only Network', '192.168.56.1', 'IPv4'],
        ['vEthernet (WSL)', '172.28.224.1', 'IPv4'],
        ['Ethernet', '10.0.0.5', 'IPv4'],
    ]);
    assert.equal(lanAddresses({ interfaces: () => virtual })[0].address, '10.0.0.5',
        'настоящий адаптер стоит первым, а не VirtualBox/WSL');
    assert.ok(!lanAddresses({ interfaces: () => virtual }).some(i => i.address === '192.168.56.1'),
        'адрес host-only сети виртуальной машины не предлагается друзьям');
    const onlyLoopback = { 'Loopback': [{ address: '127.0.0.1', family: 'IPv4', internal: true }] };
    assert.deepEqual(lanAddresses({ interfaces: () => onlyLoopback }), [],
        'без сети список пуст, а не заполнен петлёй');
    assert.equal(inviteLink('10.0.0.5', 8080, 'ABCD'), 'http://10.0.0.5:8080/?room=ABCD',
        'ссылка-приглашение собирается одним способом');
    // The running server must report the same addresses in 'joined' that it
    // prints at startup: the lobby's «скопировать ссылку» takes invites[0].
    const inviteHosts = defaultJoin.invites.map(link => /^http:\/\/([^:/]+):\d+\/\?room=([A-Z0-9]{4})$/.exec(link))
        .filter(Boolean);
    assert.equal(inviteHosts.length, defaultJoin.invites.length, 'каждая ссылка-приглашение разобрана');
    for (const [, , roomCode] of inviteHosts) assert.equal(roomCode, defaultJoin.room, 'ссылка ведёт в ту же комнату');
    const expected = lanAddresses().map(i => i.address);
    assert.deepEqual(inviteHosts.map(m => m[1]), expected, 'сервер прислал ровно те адреса, что видит система');
    if (expected.length > 1 && expected.some(h => /^169\.254\./.test(h))) {
        assert.ok(!/^169\.254\./.test(expected[0]),
            'адрес без DHCP не стоит первым, если есть обычный: друзьям уходит invites[0]');
    }

    // fs.bat is the ONLY entrance the host runs, so it must do by itself what
    // used to live in separate scripts: notice that the firewall port is closed
    // and open it. These are the states from the bug report — "Nemesis works on
    // 8090, Forbidden Stars does not on 8080" — checked on the decision function
    // the launcher prints, with a fake netsh on PATH.
    const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-netsh-'));
    const record = path.join(bin, 'added.log');
    // A stateful fake netsh: `add rule` makes the rule visible to the next
    // `show rule`, exactly like the real one — the launcher re-reads the rules
    // after adding, and a fake that always said "nothing" would fail that step.
    const netshSays = (body, opts) => {
        const o = opts || {};
        fs.writeFileSync(path.join(bin, 'netsh'), '#!/bin/sh\ncase "$*" in\n'
            + `  *"show rule"*) if [ -f ${JSON.stringify(record)} ]; then `
            + `printf 'Rule Name:   FS LAN 8080\\nProtocol:  TCP\\nLocalPort:  8080\\nAction:  Allow\\n'; `
            + `else ${body}; fi;;\n`
            + `  *"add rule"*) ${o.ignoreAdd ? 'exit 0' : `( IFS='|'; echo "$*" ) >> ${JSON.stringify(record)}`};;\n`
            + '  *"delete rule"*) rm -f ' + JSON.stringify(record) + '; exit 1;;\n'
            + 'esac\n');
        fs.chmodSync(path.join(bin, 'netsh'), 0o755);
    };
    const withFakeNetsh = async fn => {
        const saved = process.env.PATH;
        process.env.PATH = bin + path.delimiter + saved;
        try { return await fn(); } finally { process.env.PATH = saved; }
    };
    netshSays('exit 0');
    // 1. fs.bat opens the port itself — silently, exactly like nemesis: the rule
    // is added for the port the game will use, and nothing is read back. The
    // read-back was the bug: a correct rule was reported as «не появилось после
    // добавления», which sent the host to open a port that was already open.
    await withFakeNetsh(() => openPort(8080));
    const added = fs.readFileSync(record, 'utf8');
    assert.ok(added.includes('localport=8080'), 'правило добавлено именно для порта игры');
    // The record keeps fields separated by "|" so a rule name that was split
    // into `name=` + "FS" + "LAN" + 8080 shows up as separate fields. Windows
    // would create a rule literally named "FS" and no friend would get in.
    assert.ok(added.split('\n').some(line => line.split('|').includes('name=FS LAN 8080')),
        'имя правила — один аргумент «name=FS LAN 8080», а не «name=» и слова по отдельности');
    // A successful `netsh add` exit code is not proof the policy accepted the
    // rule. Simulate a silent no-op and require the decision helper to report
    // failure instead of claiming the port was opened.
    fs.rmSync(record, { force: true });
    netshSays('exit 0', { ignoreAdd: true });
    const refusedAdd = await withFakeNetsh(() => ensureFirewallPort(8080, { windows: true, admin: true }));
    assert.equal(refusedAdd.state, 'failed', 'если правило не появилось, это не «открыто»');
    // 2. The launch says nothing about the firewall. Whatever netsh answers —
    // rule there, rule missing, netsh missing — the console must not mention a
    // port: the host saw «не удалось открыть порт» on a machine where the port
    // was open, and that single line is the whole complaint.
    const launcher = await new Promise(resolve => {
        const child = spawn(process.execPath, ['tools/fs-launch.mjs', '--no-open', '--port=8399'], {
            cwd: ROOT, env: { ...process.env, FS_FORCE_WIN: '1', PATH: bin + path.delimiter + process.env.PATH },
        });
        let out = '';
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { out += d; });
        child.once('spawn', () => setTimeout(() => child.kill('SIGTERM'), 4000));
        child.once('close', () => resolve(out.replace(/\x1b\[[0-9;]*m/g, '')));
    });
    assert.doesNotMatch(launcher, /брандмауэр|Брандмауэр|не удалось открыть|порт \d+ (?:был )?закрыт|Порт \d+/i,
        'запуск ничего не говорит про брандмауэр и порт');
    assert.match(launcher, /Forbidden Stars — сервер для локальной сети/, 'игра всё равно запускается');
    fs.rmSync(bin, { recursive: true, force: true });

    // The firewall rule must be for the port the game ACTUALLY uses. This bit
    // the launch once: port 8080 was busy, the server moved to 8081, and the
    // rule stayed on 8080 — friends knocked on a closed door.
    const busy = net.createServer();
    await new Promise(resolve => busy.listen(0, '127.0.0.1', resolve));
    const busyPort = busy.address().port;
    assert.equal(await firstFreePort(busyPort), busyPort + 1, 'занятый порт пропускается');
    await new Promise(resolve => busy.close(resolve));
    assert.equal(await firstFreePort(busyPort), busyPort, 'освободившийся порт не пропускается');

    // The diagnosis must not lie about the firewall. A request from this machine
    // to its own address goes through the loopback and never reaches Windows
    // Firewall, so "the LAN address answers" proves nothing — reading the real
    // netsh rules is what does. The port matcher is checked on the shapes netsh
    // prints (English and Russian labels, single ports and ranges).
    assert.equal(portMatches('8080', 8080), true, 'правило на порт 8080 найдено');
    assert.equal(portMatches('9090', 8080), false, 'чужой порт не считается своим');
    assert.equal(portMatches('8000-8100', 8080), true, 'порт внутри диапазона найден');
    assert.equal(portMatches('8000-8100', 9080), false, 'порт вне диапазона не найден');
    const ruBlock = 'Локальный порт:                       8080\nДействие: Разрешить\nПротокол: TCP';
    assert.deepEqual([...ruBlock.matchAll(FS_PORT_LINE)].map(m => m[1]), ['8080'], 'русская подпись порта разобрана');
    const enBlock = 'LocalPort:  80,443,8080\nAction:  Allow\nProtocol:  TCP';
    assert.deepEqual([...enBlock.matchAll(FS_PORT_LINE)].map(m => m[1].split(',').map(x => x.trim())).flat(), ['80', '443', '8080'],
        'несколько портов в одной строке разобраны');

    // cmd.exe reads a .bat in the OEM codepage, so UTF-8 Cyrillic in a batch file
    // comes out as "╨б╨╡╤А╨▓╨╡╤А" — the host sees garbage instead of the error.
    // Every batch file in the repo must stay ASCII-only.
    for (const name of fs.readdirSync(ROOT).filter(f => f.toLowerCase().endsWith('.bat'))) {
        const raw = fs.readFileSync(path.join(ROOT, name));
        assert.ok(!raw.some(byte => byte > 127), name + ': в .bat только ASCII (иначе cmd печатает кракозябры)');
    }

    // --- the report the host actually reads: fs.bat --diag ---------------------
    // The bugs found there were all in the WORDING, and wording is what tells a
    // host to open a port that is already open. So the report is run for real on
    // a made-up machine (tools/fs-net-fixtures.mjs) and its lines are asserted.
    // The fake firewall must speak about the port this check actually used.
    // Its directory was removed by the earlier cleanup, so put it back.
    fs.mkdirSync(bin, { recursive: true });
    fs.rmSync(record, { force: true });
    netshSays(`printf 'Rule Name:   FS LAN ${server.port}\\nProtocol:  TCP\\nLocalPort:  ${server.port}\\nAction:  Allow\\n'`);
    const diag = (env) => new Promise(resolve => {
        const child = spawn(process.execPath,
            ['--import', path.join(ROOT, 'tools', 'fs-net-fixtures.mjs'), path.join(ROOT, 'tools', 'fs-net-diagnose.mjs'), String(server.port)],
            { cwd: ROOT, env: { ...process.env, FS_FORCE_WIN: '1', PATH: bin + path.delimiter + process.env.PATH, ...env } });
        let out = '';
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { out += d; });
        child.once('close', () => resolve(out.replace(/\x1b\[[0-9;]*m/g, '')));
    });
    // Only a VPN address, and it answers: the link must be given and labelled,
    // not withheld. (The fixture cannot answer for real, so it points the probe
    // at 127.0.0.1 — the request is still a real one, to the running server.)
    const vpnOnly = await diag({ FS_FIXTURE_NET: 'radmin', FS_FIXTURE_ANSWER: '26.192.168.118' });
    assert.match(vpnOnly, /http:\/\/26\.192\.168\.118:\d+/, 'адрес VPN предложен как ссылка');
    assert.match(vpnOnly, /только для тех, кто в этой VPN/, 'ссылка через VPN помечена честно');
    assert.doesNotMatch(vpnOnly, /ссылки для друзей нет/, 'ссылка есть — и отказ от неё не печатается');
    // Server up, on this machine's real adapters: the end-to-end wording the host
    // sees must never tell him to open a port the firewall already allows.
    const up = await diag({ FS_FIXTURE_NET: 'current' });
    assert.ok(!/FAIL на порту/.test(up), 'запущенный сервер не считается выключенным');
    assert.doesNotMatch(up, /Открыть порт:/, 'при открытом правиле не предлагается открывать порт');
    // The home address did not get a DHCP lease (169.254) and the VPN one refuses
    // the connection, while the rule for the port IS open. The report must not
    // send the host to open it again — that was the bug this all started with.
    const partial = await diag({ FS_FIXTURE_NET: 'linklocal+radmin', FS_FIXTURE_ANSWER: '169.254.0.21' });
    assert.match(partial, /есть правило, открывающее порт/, 'правило всё-таки прочитано');
    assert.doesNotMatch(partial, /это брандмауэр/, 'отказ VPN-адреса не выдаётся за брандмауэр');
    assert.doesNotMatch(partial, /Открыть порт:/, 'уже открытый порт не предлагается открыть');
    assert.match(partial, /169\.254\.x\.x/, 'адрес без DHCP назван своим именем');
    assert.match(partial, /входящее соединение не на чем проверить/, 'без домашнего адреса проверка честно пропущена');
    // The home address refuses while the rule is open: say that the port is not
    // the culprit, instead of the old "это брандмауэр" + "откройте порт".
    const homeRefused = await diag({});
    assert.match(homeRefused, /не принял подключение, хотя порт открыт/, 'отказ при открытом правиле назван прямо');
    assert.match(homeRefused, /Порт трогать не нужно/, 'при открытом правиле прямо сказано, что порт ни при чём');
    assert.doesNotMatch(homeRefused, /это брандмауэр/, 'при открытом правиле брандмауэр не обвиняется');
    // The other half of the same coin: with NO rule, the advice to open the port
    // is exactly right. Only the rule may drive that advice — never a probe.
    fs.rmSync(record, { force: true });
    netshSays('exit 0');
    const noRule = await diag({ FS_FIXTURE_NET: 'linklocal+radmin', FS_FIXTURE_ANSWER: '169.254.0.21' });
    assert.match(noRule, /нет правила, открывающего порт/, 'без правила так и сказано');
    assert.match(noRule, /Открыть порт:/, 'без правила подсказка «открыть порт» уместна');
    fs.rmSync(record, { force: true });
    netshSays(`printf 'Rule Name:   FS LAN ${server.port}\\nProtocol:  TCP\\nLocalPort:  ${server.port}\\nAction:  Allow\\n'`);
    // Server stopped: the firewall rules must still be reported. They were
    // behind an `if (isUp)` guard and the section printed nothing at all —
    // exactly when the host opens the report.
    server.child.stdin.write('q\n');
    await Promise.race([new Promise(resolve => server.child.once('exit', resolve)), delay(3000)]);
    const down = await diag({});
    assert.match(down, /брандмауэр[\s\S]*есть правило, открывающее порт \d+/, 'правила брандмауэра читаются и при выключенном сервере');
    assert.match(down, /26\.192\.168\.118/, 'адрес Radmin показан и при выключенном сервере');
    assert.match(down, /Сервер не запущен — это единственная находка/, 'выключенный сервер — одна находка, а не пачка проблем');
    assert.doesNotMatch(down, /Проблем: [2-9]/, 'выключенный сервер не считается несколькими проблемами');

    await delay(25);
    for (const join of joins) assert.ok(!server.output().includes(join.id), 'диагностический журнал не раскрывает секрет');
    console.log('  LAN: закрытые id, отказ подмене места и бота, соло-тесты, лобби («Готов»/«Начать игру», смена фракции, одинаковые фракции, длина партии, уборка молчащего места), бот за столом (добавить, настроить, сборка и приказы ботом, отмена хода), командное лобби 2×2 (режим, команды, два и два, рассадка А-Б-А-Б), выход, три приватных состояния и переподключение — без ошибок.');
} catch (error) {
    console.error('  LAN: FAIL — ' + (error && error.stack || error));
    process.exitCode = 1;
    // Do not call process.exit here: that skips `finally` and leaks the server
    // for every caught mutation. Let cleanup close sockets and stop the child;
    // the recorded exit code still makes the test fail normally.
} finally {
    for (const client of clients) client.socket.destroy();
    if (server) {
        if (server.child.exitCode === null && server.child.stdin.writable) server.child.stdin.write('q\n');
        await Promise.race([new Promise(resolve => server.child.once('exit', resolve)), delay(2000)]);
        if (server.child.exitCode === null) {
            server.child.kill('SIGTERM');
            await Promise.race([new Promise(resolve => server.child.once('exit', resolve)), delay(500)]);
        }
    }
    // Close any ancillary sockets or assertion timers left by an aborted LAN
    // scenario, but only after the server and all tracked clients were cleaned.
    if (process.exitCode) process.exit(process.exitCode);
}
