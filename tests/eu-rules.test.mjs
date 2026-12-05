// EU4 layer without the network: the state, the one command road and the view.
// Everything here runs in node:vm through browser-scripts.mjs — the same files
// the browser and the server load, so a rule cannot differ between them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function layer() {
    const page = loadScripts(LAYER);
    return {
        State: page.get('EUState'),
        Rules: page.get('EURules'),
        View: page.get('EUView'),
    };
}

/** A lobby with two seated, ready players. */
function started(L) {
    const state = L.State.create({ seed: 7 });
    state.seats.push({ seat: 0, name: 'Аня', realm: null, ready: false, host: true, connected: true });
    state.seats.push({ seat: 1, name: 'Боря', realm: null, ready: false, host: false, connected: true });
    L.Rules.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 0 });
    L.Rules.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 1 });
    L.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    L.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 1 });
    return state;
}

test('состояние: каждое поле объявлено, форма совпадает с описанием', () => {
    const L = layer();
    const state = L.State.create({ seed: 3 });
    assert.deepEqual([...L.State.undeclared(state)], []);
    assert.deepEqual(Object.keys(state).sort(), Object.keys(L.State.SHAPE).sort());
    for (const [field, visibility] of Object.entries(L.State.SHAPE)) {
        assert.ok(['public', 'seat', 'secret'].includes(visibility), `${field}: негодный класс видимости`);
    }
});

test('случайность: живёт в состоянии и воспроизводится по сиду', () => {
    const L = layer();
    const a = L.State.create({ seed: 42 });
    const b = L.State.create({ seed: 42 });
    const seqA = Array.from({ length: 8 }, () => L.State.random(a));
    const seqB = Array.from({ length: 8 }, () => L.State.random(b));
    assert.deepEqual(seqA, seqB, 'тот же сид — та же последовательность');
    assert.ok(seqA.every(v => v >= 0 && v < 1));
    const c = L.State.create({ seed: 43 });
    assert.notDeepEqual(Array.from({ length: 8 }, () => L.State.random(c)), seqA);
    assert.equal(a.rng, 8, 'счётчик бросков — часть состояния');
    // Fisher–Yates keeps the multiset and is deterministic.
    const d1 = L.State.create({ seed: 9 });
    const d2 = L.State.create({ seed: 9 });
    const deck = ['a', 'b', 'c', 'd', 'e'];
    assert.deepEqual(L.State.shuffle(d1, deck), L.State.shuffle(d2, deck));
    assert.deepEqual(L.State.shuffle(d1, deck).slice().sort(), deck);
    assert.deepEqual(deck, ['a', 'b', 'c', 'd', 'e'], 'исходный список не тронут');
});

test('команды: неизвестная, чужая роль и плохое поле отклоняются без изменений', () => {
    const L = layer();
    const state = started(L);
    const frozen = JSON.stringify(state);

    assert.equal(L.Rules.apply(state, { t: 'teleport' }, { seat: 0 }).ok, false);
    assert.equal(L.Rules.apply(state, { t: 'setReady', ready: 'yes' }, { seat: 0 }).ok, false);
    assert.equal(L.Rules.apply(state, { t: 'start' }, { seat: 1 }).ok, false, 'игрок не хозяин');
    assert.equal(L.Rules.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 1 }).ok, false, 'держава занята');
    assert.equal(L.Rules.apply(state, { t: 'say', text: '  ' }, { seat: 0 }).ok, false, 'пустой чат');
    assert.equal(JSON.stringify(state), frozen, 'отказы не меняют состояние ни на байт');
});

test('DEBT-BOT-4: ровно 15 держав помечены set=1618, Netherlands — нет; pickRealm их не берёт', () => {
    const page = loadScripts(LAYER);
    const L = { State: page.get('EUState'), Rules: page.get('EURules'), View: page.get('EUView') };
    const EU_DATA = page.get('EU_DATA');
    const only1618 = [...EU_DATA.realms.realms].filter(r => r.set === '1618').map(r => String(r.id)).sort();
    // DEBT-DC-1 (closed): the Distant Continents realm aid prints economy as
    // "2D"/"Muslim 15D+v", not WE/EE's "C 9+v" — once the importer reads that
    // format too, 15 more DC Realms with no 1444 table row at all join this
    // list (Aceh, Banten, Basra, Bukhara, Demak, Fulo, Jenne, Kanem Bornu,
    // Kazakh, Khiva, Mughals, Persia, Taungu, Warsangali, Yarkand) — and Nogai,
    // previously miscounted as 1618-only by the very same parsing bug, now
    // correctly reads `both` (its own 1444 row is "2D").
    assert.deepEqual(only1618, ['aceh', 'algiers', 'banten', 'basra', 'brandenburg-prussia',
        'bukhara', 'demak', 'fulo', 'gazikumukh', 'jenne', 'kanem-bornu', 'kazakh', 'khiva',
        'kurland', 'mughals', 'parma', 'persia', 'polish-lithuania', 'russia', 'spain', 'stettin',
        'taungu', 'transylvania', 'tripoli', 'tuscany', 'warsangali', 'wolgast', 'yarkand',
        'zaporozhie']);
    assert.equal(EU_DATA.realms.realms.find(r => r.id === 'netherlands').set, 'both',
        'Netherlands имеет 1444-карту (Dutch Revolt), хоть tax1444 и пуст — не 1618-только');
    const state = L.State.create({ seed: 1 });
    state.seats.push({ seat: 0, name: 'Аня', realm: null, ready: false, host: true, connected: true });
    for (const realm of only1618) {
        assert.equal(L.Rules.apply(state, { t: 'pickRealm', realm }, { seat: 0 }).ok, false,
            realm + ': 1618-только держава не выбирается в 1444-партии');
    }
    // The guard is a named rule (`r.set !== '1618'`), not a coincidence of
    // `r.setup` being empty: a Realm that somehow got BOTH a setup card and the
    // 1618 flag must still be refused.
    const franceEntry = EU_DATA.realms.realms.find(r => r.id === 'france');
    const savedSet = franceEntry.set;
    franceEntry.set = '1618';
    assert.equal(L.Rules.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 0 }).ok, false,
        'set=1618 отказывает, даже когда setup-карта есть');
    franceEntry.set = savedSet;
    assert.equal(L.Rules.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 0 }).ok, true,
        'france снова берётся после возврата set=both');
});

test('команды: seq растёт только при изменении, журнал пишется один раз', () => {
    const L = layer();
    const state = started(L);
    const seq = state.seq;
    const lines = state.log.length;
    const r1 = L.Rules.apply(state, { t: 'say', text: 'привет' }, { seat: 0 });
    assert.equal(r1.ok, true);
    assert.equal(state.seq, seq + 1);
    assert.equal(state.log.length, lines + 1);
    assert.equal(state.log.at(-1).data.text, 'привет');
    assert.equal(state.log.at(-1).seat, 0);

    // An accepted command that changes nothing does not move the counter.
    const before = state.seq;
    const r2 = L.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    assert.equal(r2.ok, true);
    assert.equal(r2.changed, false);
    assert.equal(state.seq, before);
});

test('старт партии: только все готовы и только хозяин', () => {
    const L = layer();
    const state = L.State.create({ seed: 1 });
    state.seats.push({ seat: 0, name: 'A', realm: null, ready: false, host: true, connected: true });
    L.Rules.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 0 });
    assert.equal(L.Rules.apply(state, { t: 'start' }, { seat: 0 }).ok, false, 'один игрок — не партия');
    state.seats.push({ seat: 1, name: 'Б', realm: null, ready: false, host: false, connected: true });
    L.Rules.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 1 });
    L.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    assert.equal(L.Rules.apply(state, { t: 'start' }, { seat: 0 }).ok, false, 'второй не готов');
    L.Rules.apply(state, { t: 'setReady', ready: true }, { seat: 1 });
    assert.equal(L.Rules.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    assert.equal(state.phase, 'play');
    assert.equal(state.turn.seat, 0);
});

test('вид: секреты спрятаны, чужое место не видно, своё — видно', () => {
    const L = layer();
    const state = started(L);
    // A hand entry is `{ instance, id, paid }`: the view hands its owner the
    // printed face and the id, and nobody else's cards at all.
    state.hands[0] = [{ instance: 'card-a#1', id: 'ADM-01-1', paid: true }];
    state.hands[1] = [{ instance: 'card-b#2', id: 'MIL-01-1', paid: false }];

    const host = L.View.build(state, 0);
    const guest = L.View.build(state, 1);
    const watcher = L.View.build(state, -1);

    for (const v of [host, guest, watcher]) {
        const text = JSON.stringify(v);
        for (const secret of ['seed', 'rng', 'decks']) assert.ok(!text.includes('"' + secret + '"'), 'утёк ' + secret);
    }
    assert.deepEqual(host.hand.map(c => c.id), ['ADM-01-1']);
    assert.deepEqual(guest.hand.map(c => c.id), ['MIL-01-1']);
    assert.equal(host.hand[0].title, 'Central Authority', 'владелец видит печатное лицо');
    assert.equal(host.hands[1], 1, 'чужая рука — только число карт');
    assert.equal(watcher.hand, null);
    assert.equal(host.you.role, 'host');
    assert.equal(guest.you.role, 'player');
    assert.equal(watcher.you.role, 'spectator');
    assert.ok(host.actions.includes('start'));
    assert.ok(!guest.actions.includes('start'));
    assert.deepEqual([...watcher.actions], []);
    assert.equal(host.seats[0].you, true);
    assert.equal(host.seats[1].you, false);
});

test('откат: команда undo говорит серверу, на сколько шагов вернуться', () => {
    const L = layer();
    const state = started(L);
    const before = L.State.hash(state);
    const res = L.Rules.apply(state, { t: 'undo', steps: 2 }, { seat: 0 });
    assert.equal(res.ok, true);
    assert.equal(res.result.undo, 2);
    assert.equal(L.State.hash(state), before, 'сама undo ничего не меняет — это делает сервер по снимку');
    assert.equal(L.Rules.apply(state, { t: 'undo', steps: 0 }, { seat: 0 }).ok, false);
});
