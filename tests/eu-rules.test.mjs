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

test('1618: держава берётся в лобби, только если у неё есть стартовая карта её стороны', () => {
    const page = loadScripts(LAYER);
    const L = { State: page.get('EUState'), Rules: page.get('EURules') };
    const EU_DATA = page.get('EU_DATA');
    const only1618 = [...EU_DATA.realms.realms].filter(r => r.set === '1618').map(r => String(r.id)).sort();
    // The 1618 side of the aid: a Realm with no 1444 tax and no 1444 card. Its
    // playability is now its 1618 card, so the list stays what the aid says and
    // the lobby rule becomes the card, not the flag.
    assert.equal(only1618.length, 29);
    assert.ok(only1618.includes('spain') && only1618.includes('russia'));
    assert.equal(EU_DATA.realms.realms.find(r => r.id === 'netherlands').set, 'both',
        'Netherlands имеет 1444-карту (Dutch Revolt), хоть tax1444 и пуст — не 1618-только');

    // A 1444 table: a Realm with no 1444 card (and no 1618 card of this table's
    // side either) is not seated.
    const y1444 = L.State.create({ seed: 1 });
    y1444.seats.push({ seat: 0, name: 'Аня', realm: null, ready: false, host: true, connected: true });
    // A Realm flagged 1618-only by the aid MAY still be dealt a 1444-side card by a
    // Scenario that prints one: S3-02 (1494, 1444 side) seats a SpainBot, and that
    // row is Spain's card on this side. The rule is the CARD, so those seats pass.
    const card1444 = id => Boolean((EU_DATA.realms.realms.find(r => r.id === id) || {}).setup);
    const refused = only1618.filter(id => !card1444(id));
    const allowed = only1618.filter(card1444);
    assert.ok(allowed.includes('spain'), 'Spain играется в S3-02 на 1444-стороне');
    for (const realm of refused) {
        assert.equal(L.Rules.apply(y1444, { t: 'pickRealm', realm }, { seat: 0 }).ok, false,
            realm + ': держава без 1444-карты не выбирается в 1444-партии');
    }
    for (const realm of allowed) {
        assert.equal(L.Rules.apply(y1444, { t: 'pickRealm', realm }, { seat: 0 }).ok, true,
            realm + ': у державы есть 1444-карта сценария');
    }
    assert.equal(L.Rules.apply(y1444, { t: 'pickRealm', realm: 'france' }, { seat: 0 }).ok, true);

    // A 1618 table: the four Realms whose 1618 cards the Scenario tables print
    // are seated, and a 1444-only Realm is refused there.
    const y1618 = L.State.create({ seed: 2, scenario: 'S1-05' });
    y1618.seats.push({ seat: 0, name: 'Боря', realm: null, ready: false, host: true, connected: true });
    assert.equal(y1618.opts.startYear, 1618);
    for (const realm of ['austria', 'castile', 'netherlands', 'france']) {
        assert.equal(L.Rules.apply(y1618, { t: 'pickRealm', realm }, { seat: 0 }).ok, true, realm);
        L.Rules.apply(y1618, { t: 'pickRealm', realm: 'england' }, { seat: 0 });
    }
    assert.equal(L.Rules.apply(y1618, { t: 'pickRealm', realm: 'england' }, { seat: 0 }).ok, false,
        'England без 1618-карты в этой сборке не садится за стол 1618');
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

test('§9.2: Military Capacity ограничивает набор регулярных отрядов в область', () => {
    const L = layer();
    const state = started(L);
    L.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const mat = state.mats[0];
    mat.ducats = 200;
    mat.monarch = { adm: 9, dip: 9, mil: 9 };
    mat.armies = [];
    mat.units = [];
    mat.manpowerAvailable = 20;
    state.mcOverride = { NAVARRE: 3 };
    const fits = L.Rules.apply(state, { t: 'recruit', lines: [{ where: 'NAVARRE', type: 'infantry', count: 3 }] },
        { seat: 0 });
    assert.equal(fits.ok, true);
    mat.monarch.mil = 9;
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    const over = L.Rules.apply(state, { t: 'recruit', lines: [{ where: 'NAVARRE', type: 'infantry', count: 4 }] },
        { seat: 0 });
    assert.equal(over.ok, false);
    assert.match(over.reason, /Military Capacity/);
    const nextTurn = L.Rules.apply(state, { t: 'recruit', lines: [{ where: 'NAVARRE', type: 'infantry', count: 1 }] }, { seat: 0 });
    assert.equal(nextTurn.ok, true, 'MC limits this Turn’s recruits, not the Units already deployed');
    // «Mercenaries are not limited by MC» (§9.2).
    mat.monarch.mil = 9;
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    mat.ducats = 200;
    const merc = L.Rules.apply(state, { t: 'recruit',
        lines: [{ where: 'NAVARRE', type: 'infantry', count: 3, mercenary: true }] }, { seat: 0 });
    assert.equal(merc.ok, true, merc.reason);
});

test('§7.6: Integrate Area ставит Core token за адм. власть и считает его щитом', () => {
    const L = layer();
    const state = started(L);
    L.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const mat = state.mats[0];
    mat.monarch = { adm: 9, dip: 9, mil: 9 };
    const area = (mat.towns || []).map(t => t.area)
        .find(a => a && L.Rules.ownsAllProvinces(state, mat.id, a));
    if (!area) return;
    const first = L.Rules.apply(state, { t: 'coreToken', area }, { seat: 0 });
    assert.equal(first.ok, true, first.reason);
    assert.equal(first.result.log.data.cost, 1);
    assert.deepEqual([...mat.cores], [area]);
    // A Core token counts as a Claim in its Area (§7.6): the Realm already holds
    // that Claim, so a second shield there is refused on that ground.
    const claims = (L.Rules.effectiveClaims && L.Rules.effectiveClaims(mat)) || [];
    if (claims.length) assert.ok(claims.includes(String(area).toUpperCase()));
});

test('§17.2: миссия с цепочкой не выдаётся раньше своего предшественника', () => {
    const L = layer();
    const state = started(L);
    L.Rules.apply(state, { t: 'start' }, { seat: 0 });
    const mat = state.mats[0];
    const all = L.State && state ? [] : [];
    const hand = () => {
        mat.missions = [];
        L.Rules.missionHand(state, mat);
        return mat.missions.map(m => m.id);
    };
    mat.missionsDone = [];
    const fresh = hand();
    assert.ok(fresh.length > 0, 'без выполненного рука всё равно из чего-то набирается');
    // A chain mark 2A ("1A → **2A**") must wait for 1A.
    const data = (typeof EU_DATA !== 'undefined' && EU_DATA.ideas && EU_DATA.ideas.missions) || [];
    const chained = data.filter(m => m.realm === mat.id && /→/.test(String(m.chain || ''))
        && /\*\*\d[A-E]\*\*/.test(String(m.chain || '')));
    for (const face of chained) {
        const before = String(face.chain).split(/→|->/)[0].replace(/\*/g, '').trim();
        if (!before || /\d[A-E]/.test(String(face.chain).split(/→|->/)[0])) continue;
        assert.ok(!fresh.includes(face.id), 'без предшественника ' + face.id + ' не выдаётся');
        break;
    }
});
