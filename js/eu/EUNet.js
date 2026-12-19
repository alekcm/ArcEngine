// EUNet.js — the only place in the client that talks to the server.
//
// Panels never open a socket, never parse a protocol and never guess which
// message belongs to which click: they call send(), and receive `view` and
// `rejected` through callbacks. Every send is numbered, so an answer can be
// matched even when several players act at once.
//
// A single-player game is the same thing: the server runs locally and the
// client still sends commands. That is what keeps one code path for one rule.
/** @satisfies {Record<string, any>} */
const EUNet = {
    /** Seconds between reconnect attempts; 0 — do not reconnect. */
    RETRY_MS: 2000,
    MAX_RETRY: 5,

    ws: null,
    state: 'off',          // 'off' | 'connecting' | 'on' | 'lost'
    code: null,            // room code
    seat: null,            // my seat number
    token: null,           // private return token
    n: 0,                  // counter of the last sent command
    retries: 0,
    queue: [],             // commands sent while the socket was opening
    handlers: { view: [], rejected: [], open: [], closed: [], ack: [], intentCheck: [] },

    /** Address of the game server. Same origin by default: the server serves the page. */
    url() {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        return proto + '//' + location.host + '/eu';
    },

    on(kind, fn) {
        (this.handlers[kind] || (this.handlers[kind] = [])).push(fn);
        return this;
    },

    emit(kind, payload) {
        for (const fn of this.handlers[kind] || []) {
            try { fn(payload); } catch (e) { console.warn('EUNet: обработчик ' + kind + ' упал', e); }
        }
    },

    open() {
        if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return this;
        this.state = 'connecting';
        let ws;
        try {
            ws = new WebSocket(this.url());
        } catch (e) {
            this.state = 'off';
            this.emit('closed', { reason: 'нет соединения с сервером' });
            return this;
        }
        this.ws = ws;
        ws.addEventListener('open', () => {
            this.state = 'on';
            this.retries = 0;
            // A reconnect returns to the same seat with the private token.
            if (this.code && this.token) this.raw({ t: 'join', code: this.code, token: this.token });
            for (const message of this.queue.splice(0)) this.raw(message);
            this.emit('open', {});
        });
        ws.addEventListener('message', e => {
            let msg;
            try { msg = JSON.parse(e.data); } catch { return; }
            this.receive(msg);
        });
        ws.addEventListener('close', () => {
            this.state = 'lost';
            this.emit('closed', { retries: this.retries });
            if (this.retries < this.MAX_RETRY) {
                this.retries++;
                setTimeout(() => this.open(), this.RETRY_MS);
            }
        });
        ws.addEventListener('error', () => { /* close follows */ });
        return this;
    },

    close() {
        this.retries = this.MAX_RETRY;   // no auto-reconnect after a deliberate close
        this.code = null;
        this.token = null;
        this.queue = [];
        if (this.ws) this.ws.close();
        this.ws = null;
        this.state = 'off';
    },

    /** Protocol-level message; panels never send these directly. */
    raw(obj) {
        if (!this.ws || this.ws.readyState !== 1) { this.queue.push(obj); this.open(); return; }
        this.ws.send(JSON.stringify(obj));
    },

    /** Everything a panel needs: create a party, join one, or act at the table. */
    create(name, scenario) { this.raw({ t: 'create', name, scenario: scenario || '' }); return this; },
    join(code, name) { this.raw({ t: 'join', code: String(code || '').toUpperCase(), name }); return this; },
    leave() { this.raw({ t: 'leave' }); this.code = null; this.seat = null; this.token = null; return this; },

    /**
     * §4: the table as a file. The server hands the state over at `/eu/save`, so a
     * browser downloads it with its own download (no socket, no parsing here).
     * @returns {string|null} the address, or null when there is no party yet
     */
    saveUrl() {
        if (!this.code) return null;
        return '/eu/save?code=' + encodeURIComponent(this.code);
    },

    /**
     * §4: put a save back into the lobby. The text of the file is read by the
     * server's own reader, so a broken file is refused with its reason.
     * @param {string} text
     */
    load(text) { this.raw({ t: 'load', save: String(text || '') }); return this; },

    /**
     * Send a game command. The server answers `rejected` for a refusal or acks a
     * fresh view — the panel never changes anything locally.
     */
    send(cmd) {
        if (!this.code) return this;
        this.n++;
        this.raw({ t: 'intent', n: this.n, cmd });
        return this;
    },

    checkIntent(cmd) {
        if (!this.code || this.state !== 'on') return null;
        const n = ++this.n; this.raw({ t:'checkIntent', n, cmd }); return n;
    },

    /** Route one server message to the callbacks. */
    receive(msg) {
        if (msg.t === 'joined') {
            this.code = msg.code;
            this.seat = msg.seat;
            this.token = msg.token || this.token;
            this.emit('open', { seat: msg.seat, code: msg.code });
        } else if (msg.t === 'view') {
            this.emit('view', msg.view);
        } else if (msg.t === 'rejected') {
            this.emit('rejected', { cmd: msg.cmd, message: msg.message, n: msg.n });
        } else if (msg.t === 'intentCheck') {
            this.emit('intentCheck', { n:msg.n, seq:msg.seq, ok:!!msg.ok });
        } else if (msg.t === 'ack') {
            // The server's own confirmation of a command, with the counter the
            // client sent, so a panel can say "loaded" without guessing.
            this.emit('ack', { cmd: msg.cmd, n: msg.n, changed: !!msg.changed });
        } else if (msg.t === 'rooms') {
            this.emit('view', { rooms: msg.rooms });
        } else if (msg.t === 'error') {
            this.emit('rejected', { cmd: null, message: msg.message });
        }
    },
};
