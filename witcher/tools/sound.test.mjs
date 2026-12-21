// Procedural sound (client/sound.js): the "your turn" notification must actually be audible —
// a two-stroke bell, created/resumed from a user gesture (browsers suspend a context first
// created by a server-triggered sound), and silenced by the mute toggle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const made = [];
class FakeParam {
    constructor() { this.value = 0; this.calls = []; }
    setValueAtTime(v) { this.value = v; this.calls.push(v); }
    exponentialRampToValueAtTime(v) { this.calls.push(v); }
}
class FakeAC {
    constructor() {
        this.currentTime = 10;
        this.state = 'running';
        this.destination = {};
        this.resumeCalls = 0;
        this.oscs = [];
        made.push(this);
    }
    resume() { this.resumeCalls++; this.state = 'running'; return Promise.resolve(); }
    createGain() { return { gain: new FakeParam(), connect() {} }; }
    createOscillator() {
        const o = { type: '', frequency: new FakeParam(), connect() {}, start() {}, stop() {} };
        this.oscs.push(o);
        return o;
    }
    createBiquadFilter() { return { frequency: new FakeParam(), connect() {} }; }
    createBuffer(ch, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
}

test('звук: начало хода — заметный двухстишный колокольчик, разблокировка по жесту, мьют молчит', async () => {
    globalThis.window = { AudioContext: FakeAC };
    const { sfx, unlockAudio, setMuted } = await import('../client/sound.js');
    // Gesture unlock creates the context once and reuses it.
    unlockAudio();
    unlockAudio();
    assert.equal(made.length, 1, 'контекст создаётся один раз');
    const ac = made[0];
    // A suspended context (autoplay policy) is resumed by the next gesture unlock.
    ac.state = 'suspended';
    unlockAudio();
    assert.equal(ac.state, 'running', 'suspended-контекст возобновлён жестом');
    assert.ok(ac.resumeCalls >= 1);
    // The turn chime: two bell strokes, each fundamental + octave partial.
    const before = ac.oscs.length;
    sfx('turn');
    const freqs = ac.oscs.slice(before).map(o => o.frequency.value);
    assert.deepEqual(freqs, [880, 1760, 1174.66, 2349.32], 'два удара колокольчика: 880→1174.66 с октавой');
    // Muted: nothing is scheduled.
    setMuted(true);
    const mutedBefore = ac.oscs.length;
    sfx('turn');
    assert.equal(ac.oscs.length, mutedBefore, 'при mute звук хода не играет');
    setMuted(false);
    // The client unlocks audio on real gestures (pointer/key), not only on clicks with sound.
    const app = readFileSync(new URL('../client/app.js', import.meta.url), 'utf8');
    assert.match(app, /addEventListener\('pointerdown', unlockAudio\)/);
    assert.match(app, /addEventListener\('keydown', unlockAudio\)/);
    assert.match(app, /case 'turn':[\s\S]{0,200}sfx\('turn'\)/, 'событие начала хода играет оповещение');
});
