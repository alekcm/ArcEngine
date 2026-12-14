// EUClient.js — the thin EUNet bridge for the 3D view. The server stays the only
// owner of the state and the rules (EURules.js); this object just opens the socket,
// builds a playable party (you + bot realms) and forwards the `view` the server
// broadcasts back to the game. It never computes a number locally.
//
// When there is no server (e.g. the page is opened from a plain static host), the
// client reports disconnection and the game falls back to the built-in 1444 scene
// so the world still renders — it just is not the authoritative game.

const EUClient = {
    view: null,
    live: false,
    scenario: '',
    _onView: null, _onReject: null, _onConnect: null, _onDisconnect: null,
    _lobbyStarted: false,

    init({ onView, onReject, onConnect, onDisconnect }) {
        this._onView = onView; this._onReject = onReject;
        this._onConnect = onConnect; this._onDisconnect = onDisconnect;

        const N = EUNet;
        N.on('view', v => {
            if (!v || v.rooms) return;          // 'rooms' is the lobby list, not a table view
            this.view = v;
            this.live = true;
            if (this._onView) this._onView(v);
        });
        N.on('rejected', r => { if (this._onReject) this._onReject(r); });
        N.on('open', () => { this.live = true; if (this._onConnect) this._onConnect(); });
        N.on('closed', () => { this.live = false; if (this._onDisconnect) this._onDisconnect(); });
        N.open();
        return this;
    },

    get connected() { return EUNet.state === 'on' && !!EUNet.code; },

    /** Create a room as host and, once the lobby view arrives, auto-seat bots. */
    createRoom(name) {
        this._lobbyStarted = false;
        EUNet.create(name || 'Игрок', this.scenario);
    },

    /** Host-only: take a Realm, seat bot Realms and start the game. */
    setupGame(humanRealm, botRealms) {
        if (!EUNet.code) return;
        EUNet.send({ t: 'pickRealm', realm: humanRealm });
        (botRealms || []).forEach((r, i) => EUNet.send({ t: 'botSeat', seat: i + 1, realm: r, level: 'easy' }));
        EUNet.send({ t: 'setReady', ready: true });
        EUNet.send({ t: 'start' });
    },

    /** Send a game command to the server (the only writer of state). */
    send(cmd) {
        if (!this.connected) return false;
        EUNet.send(cmd);
        return true;
    },
};

if (typeof window !== 'undefined') window.EUClient = EUClient;
if (typeof module !== 'undefined') module.exports = EUClient;
