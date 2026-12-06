// DLC audit, part 1: Carnomorphs (original + Redux) — regressions found by fuzzing each enemy set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS, run } from '../shared/engine/core.mjs';
import { RX_CARNOMORPH_EVENT_CARDS } from '../shared/data/carnomorphs-redux.mjs';
import '../shared/engine/turn.mjs';
import '../shared/engine/events.mjs';
import '../shared/engine/carnomorph-events.mjs';
import '../shared/engine/carnomorph-mutations.mjs';

function rxGame() {
    const s = createGame({ rules: 'redux', enemySet: 'carnomorphsRedux', seed: 'rx-audit', players: [
        { name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' },
    ] });
    s.queue = []; s.prompt = null; s.intruders = {};
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; p.passed = false; }
    return s;
}

test('every Redux Carnomorph event card has an engine effect (second «Бушующая мутация» included)', () => {
    for (const card of RX_CARNOMORPH_EVENT_CARDS) {
        const s = rxGame();
        assert.doesNotThrow(() => OPS['carnomorph.eventEffect'](s, { id: card.id }), card.id + ' ' + card.effect);
    }
});

test('Redux «Смена формы»: the forced pass after the move is a real pass with the discard window', () => {
    const s = rxGame(), p = s.players[0];
    const techRooms = Object.keys(s.ship.rooms).filter(r => s.ship.rooms[r].tech);
    assert.ok(techRooms.length >= 2);
    p.room = techRooms[0];
    s.current = p.id;
    OPS['rx.shapeshift'](s, { player: p.id, answer: techRooms[1], then: { op: 'noop' } });
    run(s);
    assert.equal(p.room, techRooms[1]);
    assert.equal(p.passed, true);
    assert.ok(!s.queue.some(x => x.op === 'turn.pass'));
    assert.ok(s.prompt && /Пас/.test(s.prompt.title), 'pass discard window expected');
});

// ---- Chytrids (Lockdown sheet, adapted to the ship) ----
import '../shared/engine/chy-events.mjs';
import { CHYTRID_EVENT_CARDS } from '../shared/data/chytrids.mjs';

function chyGame() {
    const s = createGame({ rules: 'original', enemySet: 'chytrids', seed: 'chy-audit', players: [
        { name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' },
    ] });
    s.queue = []; s.prompt = null; s.intruders = {};
    for (const p of s.players) { p.status = 'active'; p.room = '011'; p.heavy = []; }
    return s;
}
const tileRooms = s => Object.keys(s.ship.rooms).filter(id => !['cockpit', 'hibernatorium', 'engine'].includes(s.ship.rooms[id].kind)).sort();
function setTile(s, id, tile, items) { const rs = s.roomState[id]; rs.tile = tile; rs.explored = true; rs.itemsLeft = items; }

test('Chytrid «Сбой системы жизнеобеспечения»: malfunction in every explored green room', () => {
    const s = chyGame(), rooms = tileRooms(s);
    setTile(s, rooms[0], 'laboratory', 2); setTile(s, rooms[1], 'armory', 2); setTile(s, rooms[2], 'surgery', 1);
    s.roomState[rooms[2]].explored = false;
    const card = CHYTRID_EVENT_CARDS.find(c => c.effect === 'lifeSupport');
    OPS['chy.eventEffect'](s, { id: card.id });
    assert.equal(s.roomState[rooms[0]].malfunction, true);
    assert.equal(s.roomState[rooms[1]].malfunction, false);
    assert.equal(s.roomState[rooms[2]].malfunction, false);
});

test('Chytrid «Уничтожающий пожар»: burning rooms lose their item counters before the fire spreads', () => {
    const s = chyGame(), rooms = tileRooms(s);
    setTile(s, rooms[0], 'armory', 3); s.roomState[rooms[0]].fire = true;
    for (const e of s.ship.rooms[rooms[0]].exits) s.ship.corridors[e.corridor].door = 'open';
    const card = CHYTRID_EVENT_CARDS.find(c => c.effect === 'fire');
    OPS['chy.eventEffect'](s, { id: card.id });
    assert.equal(s.roomState[rooms[0]].itemsLeft, 0);
    assert.ok(s.ship.rooms[rooms[0]].exits.every(e => s.roomState[e.to].fire));
});

// ---- Original base for every expansion + Chytrid card toughness + slime ----
import { chyPowerCheck, spawnChytrid } from '../shared/engine/chytrids.mjs';
import { infectLarva, giveSlime, woundTotal } from '../shared/engine/core.mjs';
import { chytridAttackEffects } from '../shared/engine/combat.mjs';
import { CHYTRID_ATTACK_BY_ID, CHYTRID_ATTACK_CARDS } from '../shared/data/chytrids.mjs';

test('under the original rules every expansion uses the original base: wounds, finite contamination deck, 2018 rooms', () => {
    for (const enemySet of ['carnomorphs', 'chytrids', 'voidseeders']) {
        const s = createGame({ rules: 'original', enemySet, seed: 'base-' + enemySet, players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
        assert.equal(s.players[0].origWounds, true, enemySet + ' origWounds');
        assert.ok(Array.isArray(s.secret.contamDeck), enemySet + ' contamDeck');
        assert.ok(Object.values(s.secret.tiles).some(t => ['cabins', 'shower', 'observation', 'hatchControl', 'cafeteria', 'engineRoom', 'commandCenter', 'airlock', 'contaminated'].includes(t))
            || Object.values(s.secret.tiles).every(t => !['archives', 'repository', 'decon', 'server', 'containment'].includes(t)), enemySet + ' 2018 room pool');
        assert.ok(Object.values(s.secret.tokens).every(t => typeof t === 'object'), enemySet + ' original exploration tokens');
    }
});

test('Voidseeders under the original rules: 2 slime + 2 silence tokens removed, 3 printed Lair tokens dealt', () => {
    const s = createGame({ rules: 'original', enemySet: 'voidseeders', seed: 'lairs', players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    const tokens = Object.values(s.secret.tokens);
    assert.equal(tokens.filter(t => t.effect === 'lair').length, 3);
    assert.ok(tokens.every(t => typeof t === 'object'));
});

test('an INFECTED scan gives a Mutation marker to a Carnomorph character and Madness 5 to a Voidseeder one', () => {
    const c = createGame({ rules: 'original', enemySet: 'carnomorphs', seed: 'inf-c', players: [{ name: 'А', charId: 'soldier' }] });
    c.queue = []; const p = c.players[0]; p.status = 'active';
    assert.equal(infectLarva(c, p), true);
    assert.ok(c.queue.some(x => x.op === 'carnomorph.gainMarker'));
    assert.notEqual(p.larva, true);
    const v = createGame({ rules: 'original', enemySet: 'voidseeders', seed: 'inf-v', players: [{ name: 'А', charId: 'soldier' }] });
    v.queue = []; const q = v.players[0]; q.status = 'active'; q.madness = 1;
    assert.equal(infectLarva(v, q), true);
    assert.equal(q.madness, 5);
    assert.notEqual(q.larva, true);
});

test('slime: Chytrid «Бросок»/«Маленький росток» give Slime under the original rules; Voidseeders never use the slot', () => {
    const s = chyGame(), p = s.players[0];
    assert.ok(chytridAttackEffects(CHYTRID_ATTACK_CARDS.find(c => c.effect === 'charge'), { type: 'stinkhorn' }, p).some(e => e.op === 'origSlime'));
    assert.ok(chytridAttackEffects(CHYTRID_ATTACK_CARDS.find(c => c.effect === 'smallGrowth'), { type: 'stinkhorn' }, p).some(e => e.op === 'origSlime'));
    giveSlime(s, p); assert.equal(p.slime, true);
    const v = createGame({ rules: 'original', enemySet: 'voidseeders', seed: 'slime-v', players: [{ name: 'А', charId: 'soldier' }] });
    v.players[0].status = 'active'; giveSlime(v, v.players[0]); assert.notEqual(v.players[0].slime, true);
});

test('Chytrid toughness by attack cards: Stinkhorn one card, Deathcap the sum of two, Queen card + board', () => {
    const s = chyGame(), r = '002';
    s.roomState[r].chyGerm = { id: 0, color: 'green', level: 1 };
    const st = spawnChytrid(s, 'stinkhorn', r);
    const low = CHYTRID_ATTACK_CARDS.filter(c => c.toughness === 2).map(c => c.id), high = CHYTRID_ATTACK_CARDS.filter(c => c.toughness >= 5).map(c => c.id);
    s.attackDeck = [low[0]]; s.attackDiscard = [];
    assert.equal(chyPowerCheck(s, st, 1).result, 'survived');
    assert.equal(st.hits, 1);
    s.attackDeck = [low[1]];
    assert.equal(chyPowerCheck(s, st, 1).result, 'killed');
    assert.ok(!s.intruders[st.uid]);
    assert.ok(s.roomState[r].objects.some(o => o.type === 'carcass'));
    // Chitin depletion: two cards, the lower one counts.
    const st2 = spawnChytrid(s, 'stinkhorn', r); s.chyWeaknesses = ['chitinDepletion'];
    s.attackDeck = [high[0], low[2]]; st2.hits = 1;
    assert.equal(chyPowerCheck(s, st2, 1).result, 'killed');
    s.chyWeaknesses = [];
    // Deathcap: the sum of two cards.
    const dc = spawnChytrid(s, 'deathcap', r);
    s.attackDeck = [low[0], low[1]]; dc.hits = 3;
    assert.equal(chyPowerCheck(s, dc, 1).result, 'killed');   // 4 ≤ 4
    const dc2 = spawnChytrid(s, 'deathcap', r);
    s.attackDeck = [low[0], high[0]]; dc2.hits = 3;
    assert.equal(chyPowerCheck(s, dc2, 1).result, 'survived');   // 7 > 4
    // Queen: card + figures on the Queen board.
    const q = spawnChytrid(s, 'chyQueen', r);
    const onBoard = s.chyQueenSlots.filter(Boolean).length;
    s.attackDeck = [low[0]]; q.hits = 2 + onBoard - 1;
    assert.equal(chyPowerCheck(s, q, 1).result, 'killed');
    assert.equal(s.chyQueenDead, true);
});

test('expansion kill thresholds count dressed Serious Wounds too (original p. 21)', () => {
    const s = chyGame(), p = s.players[0];
    p.wounds = ['arm']; p.dressed = ['leg'];
    assert.equal(woundTotal(p), 2);
    assert.ok(chytridAttackEffects(CHYTRID_ATTACK_CARDS.find(c => c.effect === 'blow'), { type: 'stinkhorn' }, p).some(e => e.op === 'chyKill'));
});

// ---- Voidseeders under the original rules: original Battle die + Nightmare card check ----
import { dealHits } from '../shared/engine/combat.mjs';
import { spawnVoid } from '../shared/engine/voidseeders.mjs';
import { VOID_ATTACK_CARDS } from '../shared/data/voidseeders.mjs';
import { combatDieFor, ORIGINAL_COMBAT_DIE } from '../shared/engine/core.mjs';

test('Voidseeders under the original rules: original Battle die, Lair hit only on the Adult face or better, kill by the best of two cards', () => {
    const s = createGame({ rules: 'original', enemySet: 'voidseeders', seed: 'void-die', players: [{ name: 'А', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.intruders = {};
    const p = s.players[0]; p.status = 'active'; p.room = '011';
    assert.deepEqual(combatDieFor(s, p), ORIGINAL_COMBAT_DIE);
    const lair = spawnVoid(s, 'lair', '011');
    const vLow = VOID_ATTACK_CARDS.filter(c => c.toughness === 2).map(c => c.id), vHigh = VOID_ATTACK_CARDS.filter(c => c.toughness === 6).map(c => c.id);
    s.attackDeck = [vLow[0], vLow[0]]; s.attackDiscard = [];
    // Small-figure face: no damage to a Lair, no card drawn.
    assert.equal(dealHits(s, p, lair, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'small' }), false);
    assert.equal(lair.hits, 0); assert.equal(s.attackDeck.length, 2);
    // Adult face: 1 Wound; the better of two cards (6) keeps it alive.
    s.attackDeck = [vLow[0], vHigh[0]];
    assert.equal(dealHits(s, p, lair, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'adult' }), false);
    assert.equal(lair.hits, 1);
    // Double crosshair: 2 more Wounds → 3 ≥ the best card 2 → destroyed, carcass left.
    s.attackDeck = [vLow[0], vLow[0]];
    assert.equal(dealHits(s, p, lair, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'two' }), true);
    assert.ok(!s.intruders[lair.uid]);
    assert.equal(s.voidLairsDestroyed, 1);
    // A Lurker is hit by the small-figure face; a Whisperer is not.
    const lurker = spawnVoid(s, 'lurker', '011'); s.attackDeck = [vHigh[0], vHigh[0]];
    dealHits(s, p, lurker, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'small' });
    assert.equal(lurker.hits, 1);
    const wh = spawnVoid(s, 'whisperer', '011'); s.attackDeck = [vHigh[0]];
    dealHits(s, p, wh, 1, 0, { weapon: { item: 'assaultRifle' }, forcedRoll: 'small' });
    assert.equal(wh.hits, 0);
});

// ---- Aftermath turrets on the original base of every expansion ----
import { placeTurret } from '../shared/engine/turrets.mjs';
import { spawnCarnomorph } from '../shared/engine/carnomorphs.mjs';
import { CARNOMORPH_ATTACK_CARDS } from '../shared/data/carnomorphs.mjs';

test('turrets fire in the Fire Damage step of the expansion phases and use the pack toughness check', () => {
    const s = createGame({ rules: 'original', enemySet: 'carnomorphs', seed: 'turret-carn', players: [{ name: 'А', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.intruders = {};
    const p = s.players[0]; p.status = 'active'; p.room = '011';
    const t = placeTurret(s, '003'); assert.ok(t);
    s.secret.turretStatuses[t.id - 1] = 'intruders';
    const it = spawnCarnomorph ? spawnCarnomorph(s, 'shambler', '003') : null;
    if (!it) return;
    const low = CARNOMORPH_ATTACK_CARDS.filter(c => c.toughness === 1).map(c => c.id);
    s.attackDeck = low.length ? [low[0]] : s.attackDeck; s.attackDiscard = [];
    const before = s.attackDeck.length;
    OPS['carnomorph.phaseFire'](s);
    assert.ok(s.attackDeck.length < before, 'a Carnomorph attack card was drawn for the turret shot');
    assert.equal(t.destroyed, true, 'the intruder destroys the active turret in the same step');
});

test('Chytrids under the original rules follow the original Event Phase order: time advances at the start of the Intruder Phase', () => {
    const s = chyGame();
    const time = s.time;
    OPS['phase.intruder'](s);
    assert.equal(s.time, time - 1);
    assert.ok(s.queue.some(x => x.op === 'original.phaseFire'));
});

// ---- Laika / Canine Upgrades ----
import { laikaOptions } from '../shared/engine/actions2.mjs';
import { spawnIntruder } from '../shared/engine/core.mjs';

test('Canine Upgrades: the 1-Hit option replaces a move only while Laika is with the Bounty Hunter', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'laika', players: [{ name: 'А', charId: 'bounty' }, { name: 'Б', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.intruders = {};
    const p = s.players[0]; p.status = 'active'; p.room = '011';
    p.items.push({ uid: 'q-canine', item: 'canineUpgrades' });
    spawnIntruder(s, 'adult', '011');
    p.laika = 'board';
    const withHunter = laikaOptions(s, p).some(o => o.id === 'upgrade');
    const away = s.ship.rooms['011'].exits[0].to;
    p.laika = away;
    const apart = laikaOptions(s, p).some(o => o.id === 'upgrade');
    assert.equal(withHunter, true);
    assert.equal(apart, false);
});
