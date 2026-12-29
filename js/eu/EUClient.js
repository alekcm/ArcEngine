// EUClient.js — the thin EUNet bridge for the 3D view. The server stays the only
// owner of the state and the rules (EURules.js); this object just opens the socket,
// selects a named Scenario and forwards the `view` the server
// broadcasts back to the game. It never computes a number locally.
//
// When there is no server (e.g. the page is opened from a plain static host), the
// client reports disconnection and the game falls back to the built-in 1444 scene
// so the world still renders — it just is not the authoritative game.

const EUClient = {
    view: null,
    live: false,
    scenario: 'S2-01',
    _onView: null, _onReject: null, _onConnect: null, _onDisconnect: null, _onAck: null, _onIntentCheck: null,

    init({ onView, onReject, onConnect, onDisconnect, onAck, onIntentCheck, onSave }) {
        this._onView = onView; this._onReject = onReject;
        this._onConnect = onConnect; this._onDisconnect = onDisconnect; this._onAck = onAck; this._onIntentCheck = onIntentCheck;

        const N = EUNet;
        N.on('view', v => {
            if (!v || v.rooms) return;          // 'rooms' is the lobby list, not a table view
            this.view = v;
            this.live = true;
            if (this._onView) this._onView(v);
        });
        N.on('rejected', r => { if (this._onReject) this._onReject(r); });
        N.on('intentCheck', a => { if (this._onIntentCheck) this._onIntentCheck(a); });
        N.on('ack', a => { if (this._onAck) this._onAck(a); });
        N.on('save', data => { if (onSave) onSave(data); });
        N.on('open', () => { this.live = true; if (this._onConnect) this._onConnect(); });
        N.on('closed', () => { this.live = false; if (this._onDisconnect) this._onDisconnect(); });
        N.restore();
        N.open();
        return this;
    },

    get connected() { return EUNet.state === 'on' && !!EUNet.code; },

    /** Imported scenarios of Books I–III; no generic or unimported fallback. */
    createRoom(name, scenario) {
        if (scenario === undefined) scenario = this.scenario;
        if (!EU_DATA.scenarios.scenarios.some(s => s.id === scenario && /^(S[1-4]-|QA-E[1-4]$)/.test(s.id))) return false;
        this.scenario = scenario;
        EUNet.create(name || 'Игрок', scenario);
        return true;
    },

    save() { if (!this.connected) return false; EUNet.save(); return true; },
    load(text, name) { if (EUNet.state !== 'on' && EUNet.state !== 'connecting') return false; EUNet.load(text, name); return true; },

    checkIntent(cmd) { return this.connected ? EUNet.checkIntent(cmd) : null; },

    /** Send a game command to the server (the only writer of state). */
    send(cmd) {
        if (!this.connected) return false;
        EUNet.send(cmd);
        return true;
    },
};

if (typeof window !== 'undefined') window.EUClient = EUClient;
if (typeof module !== 'undefined') module.exports = EUClient;
