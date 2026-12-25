// FSNet.js — the client half of the LAN protocol.
//
// The server (tools/fs-server.mjs) owns the game: the client sends commands
// and receives the new state. Everything is JSON over a WebSocket.
//
//   FSNet.connect({ room, name, id }) -> net
//   net.on('joined' | 'room' | 'state' | 'err', fn)
//   net.cmd({ type: 'placeOrder', … })     — a command of the rules engine
//   net.faction('некроны')                  — the choice of the faction (may change until the start)
//   net.ready(true | false)                 — «Готов»: the faction is locked, waiting for the start
//   net.start()                             — «Начать игру»: the host starts the party
//   net.kick(publicId)                      — the host removes a seat that went offline
//   net.test({ mode: 'map' | 'battle', … }) — a test party of the lobby
//
// The room code and the player name come from the link:
//   <host>:8080/?room=ABCD&name=Аня
// so the host only has to send the link to the friends.

/** @satisfies {Record<string, any>} */
const FSNet = {
    RETRY_SEC: 3,           // s: how often the connection is restored after a break
    // The server sends the whole state after every move, and bots fighting each
    // other move many times a second. Drawing a state costs far more than reading
    // it, so a state that waits behind a newer one is never shown: at most one
    // state per STATE_GAP_MS reaches the game, and it is the latest.
    STATE_GAP_MS: 50,       // ms

    /** @param {{room?:string, name?:string, id?:string}} opts */
    connect(opts) {
        const o = opts || {};
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = proto + '//' + location.host + '/ws';
        const handlers = new Map();
        const net = {
            handlers,
            ws: null,
            connected: false,
            room: o.room || '',
            name: o.name || '',
            id: o.id || '',
            // The public id of this seat (the room list names players by it).
            publicId: '',
            // The colours last sent, repeated in every hello. Not «palette»: that is the method.
            paint: null,
            on(type, fn) {
                if (!handlers.has(type)) handlers.set(type, []);
                handlers.get(type).push(fn);
                return net;
            },
            emit(type, data) {
                for (const fn of handlers.get(type) || []) fn(data);
            },
            send(msg) {
                if (!net.ws || net.ws.readyState !== WebSocket.OPEN) return false;
                net.ws.send(JSON.stringify(msg));
                return true;
            },
            cmd(cmd) {
                return net.send({ t: 'cmd', cmd });
            },
            faction(faction) {
                return net.send({ t: 'faction', faction });
            },
            ready(ready) {
                return net.send({ t: 'ready', ready: ready !== false });
            },
            start() {
                return net.send({ t: 'start' });
            },
            kick(id) {
                return net.send({ t: 'kick', id });
            },
            // The settings of the party the host chooses in the lobby: { rounds, mode, map }
            // — `mode` is 'ffa', 'teams' (2×2) or 'coalition'.
            options(opts) {
                return net.send(Object.assign({ t: 'options' }, opts || {}));
            },
            // «2×2» and «Коалиция»: this player picks his team (0 — А, 1 — Б, 2 — В, 3 — Г). The host sets the
            // teams of the bots with bot(id, { team }).
            team(team) {
                return net.send({ t: 'team', team });
            },
            // «Добавить бота» and the settings of a bot (the host only).
            addBot(opts) {
                return net.send(Object.assign({ t: 'addBot' }, opts || {}));
            },
            bot(id, patch) {
                return net.send(Object.assign({ t: 'bot', id }, patch || {}));
            },
            // The army paint chosen in the lobby: { primary, secondary1, secondary2 }.
            palette(palette) {
                net.paint = palette;
                return net.send({ t: 'palette', palette });
            },
            // «Отменить ход»: take back the last command — any player's.
            undo() {
                return net.send({ t: 'undo' });
            },
            // The test modes of the lobby: a ready map or a battlefield. The
            // server builds the party and the player takes both seats.
            test(opts) {
                return net.send(Object.assign({ t: 'test' }, opts || {}));
            },
            rename(name) {
                net.name = String(name || '').trim().slice(0, 24);
                // The hello message for the existing id updates the lobby name on the server.
                return net.send({ t: 'hello', room: net.room, name: net.name, faction: '', palette: net.paint || null, id: net.id });
            },
        };

        // The states wait here for the game: only the newest one is kept. Every other
        // message keeps its place in the order — the waiting state goes out before it.
        let waiting = null, timerSet = false, lastAt = 0;
        const deliver = () => {
            timerSet = false;
            const msg = waiting;
            waiting = null;
            if (!msg) return;
            lastAt = Date.now();
            net.emit('state', msg);
        };
        // The connection: it is restored if the server is restarted.
        let stopped = false;
        const open = () => {
            const ws = net.ws = new WebSocket(url);
            ws.onopen = () => {
                net.connected = true;
                net.send({ t: 'hello', room: net.room, name: net.name, faction: '', palette: net.paint || null, id: net.id });
            };
            ws.onclose = () => {
                net.connected = false;
                // The state of the broken connection is old: the server sends a new one.
                waiting = null;
                net.emit('close', null);
                if (stopped) return;
                setTimeout(open, FSNet.RETRY_SEC * 1000);
            };
            ws.onerror = () => net.emit('err', 'Нет связи с сервером.');
            ws.onmessage = ev => {
                let msg;
                try { msg = JSON.parse(ev.data); } catch { return; }
                if (!msg || !msg.t) return;
                if (msg.t === 'state') {
                    waiting = msg;
                    // A hidden tab draws no frames and the browser stretches its timers to
                    // seconds: there the state goes straight to the game, as it always did.
                    if (typeof document !== 'undefined' && document.hidden) deliver();
                    else if (!timerSet) {
                        timerSet = true;
                        setTimeout(deliver, Math.max(0, lastAt + FSNet.STATE_GAP_MS - Date.now()));
                    }
                    return;
                }
                if (waiting) deliver();
                if (msg.t === 'joined') {
                    // A refused guest gets an empty id; preserve the credential
                    // so a later reconnect can still retry it.
                    if (msg.id) net.id = msg.id;
                    if (msg.publicId) net.publicId = msg.publicId;
                    net.room = msg.room;
                    net.emit('joined', msg);
                    return;
                }
                net.emit(msg.t, msg);
            };
        };
        open();
        net.stop = () => { stopped = true; if (net.ws) net.ws.close(); };
        return net;
    },
};
