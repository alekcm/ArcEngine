// EU4 V26: the game as a file — `EUState.toSave`/`fromSave` and the buttons of the
// table. A save is the state itself (EUState's own contract: plain JSON, no class
// instances), wrapped in an envelope, with a fingerprint that catches a broken file.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page } from './eu-page.mjs';

function party(base) {
    const R = base.env.get('EURules');
    const state = base.State.create({ seed: 99, scenario: 'S1-01' });
    for (let i = 0; i < 4; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france'], [2, 'england'], [3, 'austria']]) {
        R.apply(state, { t: 'pickRealm', realm }, { seat });
        R.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    // S1-01 prints \"pick two Missions\": each seat takes its first two first.
    for (const seat of state.seats) {
        const choice = R.missionChoiceOf(state, seat.seat);
        R.apply(state, { t: 'pickMissions', ids: choice.options.slice(0, choice.picks).map(o => o.id) }, { seat: seat.seat });
    }
    R.apply(state, { t: 'start' }, { seat: 0 });
    return state;
}

test('сохранение — это состояние стола целиком', () => {
    const P = page();
    const state = party(P);
    const text = P.State.toSave(state, 1700000000000);
    const book = JSON.parse(text);
    assert.equal(book.app, 'eu4-arcengine');
    assert.equal(book.v, P.State.VERSION);
    assert.equal(book.savedAt, 1700000000000);
    assert.equal(book.hash, P.State.hash(state));
    assert.equal(book.state.turn.age, 1);
    assert.equal(book.state.seats.length, 4);
    assert.equal(book.state.mats[0].id, 'castile');
});

test('сохранение читается обратно без потерь', () => {
    const P = page();
    const state = party(P);
    const text = P.State.toSave(state, 1);
    const read = P.State.fromSave(text);
    assert.equal(read.ok, true, read.why);
    // The same table, field for field: the hash is the whole state's fingerprint.
    assert.equal(P.State.hash(read.state), P.State.hash(state));
    assert.equal(read.state.phase, 'play');
    assert.equal(read.state.seats.map(s => s.realm).join(','), 'castile,france,england,austria');
});

test('чужой или испорченный файл отклоняется с причиной', () => {
    const P = page();
    const state = party(P);
    assert.equal(P.State.fromSave('не json').ok, false);
    assert.match(P.State.fromSave('не json').why, /JSON/);
    const other = P.State.fromSave(JSON.stringify({ app: 'другое', state }));
    assert.equal(other.ok, false);
    assert.match(other.why, /не сохранение EU4/);
    // A file of another version is refused whole, not half-read.
    const older = JSON.parse(P.State.toSave(state, 1));
    older.v = P.State.VERSION + 1;
    const wrong = P.State.fromSave(JSON.stringify(older));
    assert.equal(wrong.ok, false);
    assert.match(wrong.why, /версии/);
    // A field this build does not know is a refusal, so nothing is silently dropped.
    const extra = JSON.parse(P.State.toSave(state, 1));
    extra.state.someNewRule = true;
    assert.match(P.State.fromSave(JSON.stringify(extra)).why, /someNewRule/);
    // An edited body no longer matches the fingerprint.
    const broken = JSON.parse(P.State.toSave(state, 1));
    broken.state.mats[0].ducats = 999;
    const bad = P.State.fromSave(JSON.stringify(broken));
    assert.equal(bad.ok, false);
    assert.match(bad.why, /отпечат/);
});

test('продолжение из сохранения идёт тем же ходом и теми же числами', () => {
    const P = page();
    const R = P.env.get('EURules');
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].eventsTaken = 1;
    const read = P.State.fromSave(P.State.toSave(state, 1)).state;
    assert.equal(read.turn.seat, state.turn.seat);
    assert.equal(read.rng, state.rng);
    // The same command on both tables gives the same state: the dice are in the file.
    const a = P.State.clone(read);
    const b = P.State.clone(read);
    const cmd = { t: 'takeEvent' };
    R.apply(a, cmd, { seat: 0 });
    R.apply(b, cmd, { seat: 0 });
    assert.equal(P.State.hash(a), P.State.hash(b));
});

test('кнопки сохранения на столе: адрес файла и загрузка только в лобби', () => {
    const P = page();
    const state = party(P);
    P.Net.code = 'ABCD';
    P.App.view = P.View.build(state, 0);
    P.App.init();
    P.App.show('table');
    assert.equal(P.Net.saveUrl(), '/eu/save?code=ABCD');
    const bars = P.made.filter(e => e.className === 'eu-savebar');
    assert.equal(bars.length > 0, true, 'на столе есть полоса сохранения');
    const box = bars[bars.length - 1];
    const save = box.children.find(c => c.textContent === 'Сохранить');
    assert.equal(save.getAttribute('href'), '/eu/save?code=ABCD');
    assert.equal(save.getAttribute('download'), '');
    const load = box.children.find(c => c.textContent === 'Загрузить');
    // The party is running: a save may not be put over it.
    assert.equal(load.disabled, true);
    // A file of the lobby is accepted: that is where a save is put back.
    const lobby = P.App.view;
    lobby.phase = 'lobby';
    const bar = P.App.saveBar(lobby);
    assert.equal(bar.children.find(c => c.textContent === 'Загрузить').disabled, false);
});

test('подтверждение загрузки произносится вслух, а не молча', () => {
    const P = page();
    const state = party(P);
    P.App.view = P.View.build(state, 0);
    P.App.init();
    // The server's ack of a load reaches the panel's own toast, not a silent path.
    const seen = [];
    P.App.toast_ = (text, kind) => seen.push({ text, kind });
    P.Net.emit('ack', { cmd: 'load', n: 0, changed: true });
    assert.equal(seen.length, 1);
    assert.match(seen[0].text, /Сохранение разложено/);
    // An ack of any other command is not a load and says nothing.
    P.Net.emit('ack', { cmd: 'pickRealm', n: 1, changed: true });
    assert.equal(seen.length, 1);
});
