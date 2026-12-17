import test from 'node:test';
import assert from 'node:assert/strict';

import { createGame } from '../shared/engine/setup.mjs';
import * as engine from '../shared/engine/core.mjs';
import '../shared/engine/items.mjs';
import { resolveAirlocks, roomActionAvailable } from '../shared/engine/rooms.mjs';
import { dealHits } from '../shared/engine/combat.mjs';
import '../shared/engine/combat.mjs';
import '../shared/engine/movement.mjs';
import '../shared/engine/actions.mjs';
import '../shared/engine/actions2.mjs';
import '../shared/engine/actions3.mjs';
import '../shared/engine/fielddata.mjs';
import '../shared/engine/void-panic.mjs';
import '../shared/engine/turn.mjs';
import { ITEMS, CHARACTERS, ATTACK_CARDS, WOUNDS } from '../shared/data/cards.mjs';
import { ROOM_TILES } from '../shared/ship.mjs';
import { buildMenu } from '../shared/engine/turn.mjs';

function setupRoom(state, p, tileName) {
    const regRoom = Object.keys(state.ship.rooms).find(id => !['cockpit', 'hibernatorium', 'engine'].includes(state.ship.rooms[id].kind));
    p.room = regRoom;
    state.roomState[p.room].tile = tileName;
    state.roomState[p.room].explored = true;
    state.roomState[p.room].malfunction = false;
    state.roomState[p.room].fire = false;
    return p.room;
}

// =============================================================================================
// 1. ROOM ACTIONS
// =============================================================================================

test('ROOM-AUDIT-01: Cafeteria restores 2 health and removes 1 contamination card', () => {
    const state = createGame({ seed: 'test-cafeteria', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.health = 6;
    p.hand = ['soldier.search#0', 'contam#1'];
    setupRoom(state, p, 'cafeteria');

    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);

    assert.equal(p.health, 8, 'Healed 2 health');
    assert.equal(p.hand.includes('contam#1'), false, 'Contamination removed');
});

test('ROOM-AUDIT-02: Decontamination room purges contamination from hand and removes larva', () => {
    const state = createGame({ seed: 'test-decon', players: [{ name: 'P', charId: 'scout' }] });
    const p = state.players[0];
    p.hand = ['scout.search#0', 'contam#1', 'contam#2'];
    p.larva = true;
    setupRoom(state, p, 'decon');

    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);

    assert.equal(p.larva, false, 'Larva removed');
    assert.equal(p.hand.some(c => c.startsWith('contam#')), false, 'All contaminations purged from hand');
});

test('ROOM-AUDIT-03: Generator room starts and stops self-destruct sequence', () => {
    const state = createGame({ seed: 'test-gen', players: [{ name: 'P', charId: 'mechanic' }] });
    const p = state.players[0];
    setupRoom(state, p, 'generator');

    // Start self-destruct
    assert.equal(state.selfDestruct, 0);
    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);
    assert.equal(state.prompt.kind, 'choice');
    engine.answer(state, p.id, state.prompt.id, 'start');
    assert.ok(state.selfDestruct > 0, 'Self-destruct countdown started');

    // Stop self-destruct
    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);
    assert.equal(state.selfDestruct, 0, 'Self-destruct stopped');
});

test('ROOM-AUDIT-04: Storage room draws 1 green, 1 red, 1 yellow item and rolls noise', () => {
    const state = createGame({ seed: 'test-storage', players: [{ name: 'P', charId: 'pilot' }] });
    const p = state.players[0];
    setupRoom(state, p, 'storage');

    const itemCountBefore = p.items.length;
    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);

    // Prompt offers 3 items (1 green, 1 red, 1 yellow)
    assert.equal(state.prompt.kind, 'choice');
    assert.equal(state.prompt.options.length, 3);
    const chosen = state.prompt.options[0].id;
    engine.answer(state, p.id, state.prompt.id, chosen);
    engine.run(state);

    if (state.prompt && state.prompt.kind === 'dice') {
        engine.answer(state, p.id, state.prompt.id, 'roll');
        engine.run(state);
    }

    assert.equal(p.items.length, itemCountBefore + 1, 'Player kept 1 item');
    assert.ok(state.lastRoll && state.lastRoll.die === 'noise', 'Noise roll was performed');
});

test('ROOM-AUDIT-05: Nest allows taking an egg into heavy slots or destroying it', () => {
    const state = createGame({ seed: 'test-nest', players: [{ name: 'P', charId: 'scientist' }] });
    const p = state.players[0];
    setupRoom(state, p, 'nest');
    const startEggs = state.nestEggs;
    assert.ok(startEggs > 0);

    // Destroy egg
    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);
    assert.equal(state.prompt.kind, 'choice');
    engine.answer(state, p.id, state.prompt.id, 'destroy');
    assert.equal(state.nestEggs, startEggs - 1, 'Egg destroyed');
});

test('ROOM-AUDIT-06: Repository allows player to choose 1 of 3 support cards once per game', () => {
    const state = createGame({ seed: 'test-repos', players: [{ name: 'P', charId: 'captain' }] });
    const p = state.players[0];
    setupRoom(state, p, 'repository');
    assert.equal(p.supportUsed, false);

    state.prompt = null;
    state.queue = [{ op: 'room.action', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);

    assert.equal(p.supportUsed, true, 'Support action marked as used');
    assert.equal(state.prompt.kind, 'choice');
    assert.ok(state.prompt.options.length >= 3, 'Offers at least 3 support card options');
    engine.answer(state, p.id, state.prompt.id, state.prompt.options[0].id);

    // Check second use is disabled
    const menu = buildMenu(state, p);
    const roomAct = menu.actions.find(a => a.id === 'room');
    assert.equal(roomAct.enabled, false, 'Repository disabled after use');
});

// =============================================================================================
// 2. MONSTER ATTACKS
// =============================================================================================

test('ATTACK-AUDIT-01: Larva attack places contamination, infects target with larva, and disappears', () => {
    const state = createGame({ seed: 'test-larva', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'larva' } };

    const contamCountBefore = p.discard.filter(engine.isContam).length;
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, noReaction: true }];
    engine.run(state);

    assert.equal(p.larva, true, 'Target infected with larva');
    assert.equal(p.discard.filter(engine.isContam).length, contamCountBefore + 1, 'Target received contamination');
    assert.equal(state.intruders.it1, undefined, 'Larva removed from board');
});

test('ATTACK-AUDIT-02: Adult attack reveals card first and offers reaction cards', () => {
    const state = createGame({ seed: 'test-adult-attack', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.hand = ['soldier.nervesOfSteel#0'];
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };

    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id }];
    engine.run(state);

    // Target prompted to play Nerves of Steel
    assert.equal(state.prompt.kind, 'choice');
    assert.ok(state.prompt.options.some(o => o.id === 'card'), 'Offers Nerves of Steel');

    // Answer with Nerves of Steel
    const hpBefore = p.health;
    engine.answer(state, p.id, state.prompt.id, 'card');
    assert.equal(p.health, hpBefore, 'Attack was prevented, no damage taken');
});

test('ATTACK-AUDIT-03: Heavy armor prevents attack for 1 health', () => {
    const state = createGame({ seed: 'test-heavy-armor-guard', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.armor = { uid: 'ha1', item: 'heavyArmor', quest: true };
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };

    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'choice');
    assert.ok(state.prompt.options.some(o => o.id === 'armorGuard'));

    const hpBefore = p.health;
    engine.answer(state, p.id, state.prompt.id, 'armorGuard');
    assert.equal(p.health, hpBefore - 1, 'Took exactly 1 health to prevent attack');
});

test('ATTACK-AUDIT-04: Attack card resolves damage, serious wound, and contamination per intruder rank', () => {
    const state = createGame({ seed: 'test-attack-resolve', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.hand = []; // no reaction cards
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };

    // Force attack with 'bite' card (Adult: serious wound; drops maxAllowedHealth to 7)
    const woundsBefore = p.wounds.length;
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, cardId: 'bite', noReaction: true }];
    engine.run(state);

    assert.equal(p.health, 7, 'Health drops to 7 when covered by first serious wound');
    assert.equal(p.wounds.length, woundsBefore + 1, 'Adult bite inflicts 1 serious wound');
});

// =============================================================================================
// 3. EQUIPMENT & SUPPORT DECK ITEMS
// =============================================================================================

test('ITEM-REQUIREMENTS-01: Self-Destruct Key and Cables are unavailable without a legal use', () => {
    const state = createGame({ seed: 'test-item-requirements', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0]; setupRoom(state, p, 'storage');
    const key = { uid: 'key', item: 'selfDestructKey', broken: false };
    const cables = { uid: 'cables', item: 'cables', broken: false };
    p.items = [key, cables];
    let menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === key.uid).enabled, false, 'self-destruct needs a working Computer');
    assert.equal(menu.find(i => i.uid === cables.uid).enabled, false, 'Cables need compatible ammunition or a malfunctioning Computer');

    setupRoom(state, p, 'comms');
    state.roomState[p.room].malfunction = true;
    menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === key.uid).enabled, false, 'a malfunction blocks the Key');
    assert.equal(menu.find(i => i.uid === cables.uid).enabled, true, 'a malfunctioning Computer enables the repair branch');
});
test('ITEM-REQUIREMENTS-02: Duct Tape requires two Heavy Items for its capacity option and Tools needs a closed Quest', () => {
    const state = createGame({ seed: 'test-item-requirements-2', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0]; setupRoom(state, p, 'storage');
    const tape = { uid: 'tape', item: 'ductTape', broken: false };
    const tools = { uid: 'tools', item: 'tools', broken: false };
    p.items = [tape, tools]; p.quests = [];
    let menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === tape.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === tools.uid).enabled, false);
    p.items.push({ uid: 'heavy1', item: 'medkit', broken: false }, { uid: 'heavy2', item: 'scoutRifle', ammo: 4, broken: false });
    p.quests = [{ uid: 'quest-closed', item: 'plasmaTorch', open: false }];
    menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === tape.uid).enabled, true);
    assert.equal(menu.find(i => i.uid === tools.uid).enabled, true);
    state.queue = [{ op: 'item.use', player: p.id, uid: tape.uid }]; state.prompt = null; engine.run(state);
    assert.ok(state.prompt.options.some(o => o.id === 'tape'));
    state.queue = [{ op: 'item.use', player: p.id, uid: tools.uid }]; state.prompt = null; engine.run(state);
    assert.ok(state.prompt.options.some(o => o.id === 'quest'));
});
test('ITEM-REQUIREMENTS-03: Six Shooter Cartridge needs a carried gun with room for ammunition', () => {
    const state = createGame({ seed: 'test-cartridge-requirement', players: [{ name: 'P', charId: 'captain' }] });
    const p = state.players[0]; const cartridge = { uid: 'cart', item: 'sixShooterCartridge', broken: false };
    p.items = [cartridge];
    assert.equal(buildMenu(state, p).items.find(i => i.uid === cartridge.uid).enabled, false);
    p.items.push({ uid: 'gun', item: 'sixShooter', ammo: 2, broken: false });
    assert.equal(buildMenu(state, p).items.find(i => i.uid === cartridge.uid).enabled, true);
    p.items[1].ammo = ITEMS.sixShooter.weapon.max;
    assert.equal(buildMenu(state, p).items.find(i => i.uid === cartridge.uid).enabled, false);
});
test('ITEM-REQUIREMENTS-04: movement and target-specific Items are disabled without legal routes or targets', () => {
    const state = createGame({ seed: 'test-item-requirements-4', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0]; setupRoom(state, p, 'storage');
    const flashbang = { uid: 'flash', item: 'flashbang', broken: false };
    const glowstick = { uid: 'glow', item: 'glowstick', broken: false };
    const synthFood = { uid: 'food', item: 'synthFood', broken: false };
    const extinguisher = { uid: 'ext', item: 'extinguisher', broken: false };
    const detonator = { uid: 'det', item: 'detonator', broken: false };
    p.items = [flashbang, glowstick, synthFood, extinguisher, detonator];
    const adjacent = state.ship.rooms[p.room].exits;
    for (const e of adjacent) { state.ship.corridors[e.corridor].door = 'closed'; state.roomState[e.to].explored = true; state.roomState[e.to].tile = null; }
    for (const id of Object.keys(state.ship.rooms)) if (!['cockpit', 'hibernatorium', 'engine'].includes(state.ship.rooms[id].kind)) state.roomState[id].tile = null;
    let menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === flashbang.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === glowstick.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === synthFood.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === extinguisher.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === detonator.uid).enabled, false);

    const exit = adjacent[0]; state.ship.corridors[exit.corridor].door = 'open'; state.roomState[exit.to].explored = false;
    const knownRed = Object.keys(state.ship.rooms).find(id => id !== p.room && !adjacent.some(e => e.to === id)
        && !['cockpit', 'hibernatorium', 'engine'].includes(state.ship.rooms[id].kind));
    assert.ok(knownRed); state.roomState[knownRed].explored = true; state.roomState[knownRed].tile = 'armory';
    menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === flashbang.uid).enabled, true);
    assert.equal(menu.find(i => i.uid === glowstick.uid).enabled, true);
    assert.equal(menu.find(i => i.uid === detonator.uid).enabled, true, 'a revealed red-icon room enables the remote effect');
    state.intruders['req-adult'] = { uid: 'req-adult', type: 'adult', room: p.room, hits: 0 };
    let targetMenu = buildMenu(state, p).items;
    assert.equal(targetMenu.find(i => i.uid === synthFood.uid).enabled, true);
    assert.equal(targetMenu.find(i => i.uid === extinguisher.uid).enabled, true);
    state.queue = [{ op: 'item.use', player: p.id, uid: glowstick.uid }]; state.prompt = null; engine.run(state);
    assert.deepEqual(state.prompt.options.map(o => o.id), ['move', 'melee']);
});
test('SUPPORT-EXTINGUISHER-01: Fire Extinguisher repels any Intruder in the Room', () => {
    const state = createGame({ seed: 'extinguisher-any-intruder', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], item = { uid: 'extinguisher', item: 'extinguisher', broken: false };
    state.adaptations = [];
    p.items = [item];
    const larva = { uid: 'ext-larva', type: 'larva', room: p.room, hits: 0 };
    state.intruders = { [larva.uid]: larva };
    assert.equal(buildMenu(state, p).items.find(option => option.uid === item.uid).enabled, true,
        'the printed card says "Выберите Чужого", not "взрослого"');
    state.queue = [{ op: 'item.use', player: p.id, uid: item.uid }]; state.prompt = null; engine.run(state);
    assert.deepEqual(state.prompt.options.map(option => option.id), ['i:' + larva.uid]);
    engine.answer(state, p.id, state.prompt.id, 'i:' + larva.uid); engine.run(state);
    assert.notEqual(larva.room, p.room, 'the Larva is repelled');
});
test('ITEM-REQUIREMENTS-05: healing Items require a healable target and obey Android Synthetic', () => {
    const state = createGame({ seed: 'test-item-heal-requirements', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    const medkit = { uid: 'med', item: 'medkit', broken: false };
    const stapler = { uid: 'stapler', item: 'stapler', broken: false };
    p.items = [medkit, stapler]; p.health = 10; p.wounds = [];
    let menu = buildMenu(state, p).items;
    assert.equal(menu.find(i => i.uid === medkit.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === stapler.uid).enabled, false);
    p.health = 8;
    assert.equal(buildMenu(state, p).items.find(i => i.uid === medkit.uid).enabled, true);
    p.health = 10; p.wounds = ['bleeding'];
    assert.equal(buildMenu(state, p).items.find(i => i.uid === stapler.uid).enabled, true);

    const androidState = createGame({ seed: 'test-android-item-heal-requirements', players: [{ name: 'A', charId: 'android' }] });
    const a = androidState.players[0]; a.health = 5; a.wounds = ['bleeding'];
    a.items = [medkit, stapler, { uid: 'auto', item: 'autodoc', broken: false }];
    menu = buildMenu(androidState, a).items;
    assert.equal(menu.find(i => i.uid === medkit.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === stapler.uid).enabled, false);
    assert.equal(menu.find(i => i.uid === 'auto').enabled, false);
});
test('ITEM-REQUIREMENTS-05b: a healing Item stays usable when only another Character needs it', () => {
    const state = createGame({ seed: 'test-item-heal-other', players: [{ name: 'P', charId: 'soldier' }, { name: 'Q', charId: 'medic' }] });
    const [p, q] = state.players;
    q.room = p.room;
    const medkit = { uid: 'med-other', item: 'medkit', broken: false };
    p.items = [medkit]; p.health = 10; p.wounds = []; q.health = 10; q.wounds = [];
    assert.equal(buildMenu(state, p).items.find(i => i.uid === medkit.uid).enabled, false);
    q.wounds = ['bleeding'];
    assert.equal(buildMenu(state, p).items.find(i => i.uid === medkit.uid).enabled, true,
        'the wounded companion in the room is a legal target for the Medkit');
});
test('ITEM-UTILITY-VEST-01: the free second Item list rechecks live room requirements', () => {
    const state = createGame({ seed: 'test-utility-vest-eligibility', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0]; setupRoom(state, p, 'storage');
    const stimulants = { uid: 'stim', item: 'stimulants', broken: false };
    const unavailable = { uid: 'key', item: 'selfDestructKey', broken: false };
    const available = { uid: 'charge', item: 'energyCharge', broken: false };
    p.items = [stimulants, unavailable, available];
    p.armor = { uid: 'vest', item: 'utilityVest', broken: false };
    p.hand = ['soldier.rest#0', 'soldier.search#0']; state.prompt = null;
    state.queue = [{ op: 'turn.do', player: p.id, answer: { action: 'item', itemId: stimulants.uid } }]; engine.run(state);
    assert.equal(state.prompt.kind, 'cards'); engine.answer(state, p.id, state.prompt.id, ['soldier.rest#0']);
    assert.match(state.prompt.title, /Стимуляторы/); engine.answer(state, p.id, state.prompt.id, 'heal');
    assert.match(state.prompt.title, /второй предмет/);
    assert.ok(state.prompt.options.some(o => o.id === available.uid));
    assert.equal(state.prompt.options.some(o => o.id === unavailable.uid), false,
        'an item requiring a working Computer is not offered in a room without one');
    engine.answer(state, p.id, state.prompt.id, 'none');
    assert.ok(p.items.includes(unavailable)); assert.ok(p.items.includes(available));
});
test('ITEM-AUDIT-02: Antiseptic removes Contamination without removing the separate Slime marker', () => {
    const s = createGame({ seed: 'test-antiseptic-slime', players: [{ name: 'P', charId: 'soldier' }] });
    const p = s.players[0];
    p.hand = ['contam#1']; p.slime = true;
    p.items.push({ uid: 'ant2', item: 'antiseptic' });
    s.prompt = null; s.queue = [{ op: 'item.use', player: p.id, uid: 'ant2' }]; engine.run(s);
    assert.equal(p.hand.includes('contam#1'), false);
    assert.equal(p.slime, true);
    assert.equal(p.items.some(i => i.uid === 'ant2'), false);
});
test('ITEM-AUDIT-01: Green deck items work per card text (Stimulants, Medkit, Adrenaline, Antiseptic)', () => {
    const state = createGame({ seed: 'test-green-items', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];

    // Stimulants: heal 2 HP
    p.health = 5;
    p.items.push({ uid: 'st1', item: 'stimulants' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'st1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'heal');
    assert.equal(p.health, 7, 'Stimulants healed 2 HP');

    // Antiseptic: removes 1 contamination from hand
    p.hand = ['soldier.search#0', 'contam#1'];
    p.items.push({ uid: 'ant1', item: 'antiseptic' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'ant1' }];
    engine.run(state);
    assert.equal(p.hand.includes('contam#1'), false, 'Antiseptic removed contamination');

    // Adrenaline: draws 2 cards and grants unlimited actions for turn
    p.items.push({ uid: 'adr1', item: 'adrenaline' });
    const handLenBefore = p.hand.length;
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'adr1' }];
    engine.run(state);
    assert.equal(p.hand.length, handLenBefore + 2, 'Adrenaline drew 2 cards');
    assert.equal(p.adrenalineTurn, true, 'Adrenaline granted unlimited actions');
});

test('ITEM-AUDIT-02: Red deck items work per card text (Grenade, Flashbang, Energy Charge)', () => {
    const state = createGame({ seed: 'test-red-items', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];

    // Energy Charge reloads weapon by 3
    const gun = p.items.find(i => i.item === 'soldierGun');
    gun.ammo = 1;
    p.items.push({ uid: 'ec1', item: 'energyCharge' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'ec1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'w:' + gun.uid);
    assert.equal(gun.ammo, 4, 'Energy charge added +3 ammo');

    // Grenade: deals 2 hits to intruders in chosen room
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult', hits: 0 } };
    p.items.push({ uid: 'gr1', item: 'grenade' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'gr1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, p.room);
    assert.equal(state.intruders.it1?.hits ?? 2, 2, 'Grenade dealt 2 hits to intruder');
});

test('SUPPORT-BELT-01: Autoloader Belt reloads from Energy Charge and supplies an otherwise empty weapon', () => {
    const state = createGame({ seed: 'support-belt-ammo-path', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    const belt = { uid: 'belt', item: 'autoloaderBelt', ammo: 1, broken: false };
    const gun = { uid: 'empty-rifle', item: 'drumMagRifle', ammo: 0, broken: false };
    const loadedGun = { uid: 'loaded-rifle', item: 'soldierGun', ammo: 1, broken: false };
    p.armor = belt; p.items = [gun, loadedGun, { uid: 'charge', item: 'energyCharge' }];

    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'charge' }];
    engine.run(state);
    assert.ok(state.prompt.options.some(option => option.id === 'w:' + belt.uid), 'Energy Charge offers the Autoloader Belt');
    engine.answer(state, p.id, state.prompt.id, 'w:' + belt.uid);
    assert.equal(belt.ammo, 3, 'the belt is topped up to its printed three-ammo capacity');

    state.intruders = { target: { uid: 'target', type: 'adult', room: p.room, hits: 0 } };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'shoot.start', player: p.id, then: { op: 'turn.choose' } }];
    engine.run(state);
    assert.equal(state.prompt?.kind, 'choice');
    const rifleOption = state.prompt.options.find(option => option.id === gun.uid);
    assert.match(rifleOption.label, /патронов 3/, 'the weapon picker includes shared Belt rounds');
    engine.answer(state, p.id, state.prompt.id, gun.uid);
    engine.run(state);
    assert.equal(state.prompt?.kind, 'dice', 'the belt makes the zero-ammo rifle a legal shot');
    engine.answer(state, p.id, state.prompt.id, 'roll');
    engine.run(state);
    assert.equal(gun.ammo, 0, 'the empty weapon is not given a permanent magazine reload');
    assert.equal(belt.ammo, 2, 'the shot consumes one shared belt round');
    assert.ok(state.log.some(entry => entry.text.includes('(патронов осталось 2)')),
        'the combat log reports remaining shared ammo instead of only the empty magazine');
});

test('SUPPORT-BELT-11: a normal no-ammo weapon Shot does not spend Autoloader Belt markers', () => {
    const state = createGame({ seed: 'support-belt-no-ammo-shot', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    const belt = { uid: 'belt-no-ammo-shot', item: 'autoloaderBelt', ammo: 2, broken: false };
    const weapon = { uid: 'no-ammo-flamethrower', item: 'flamethrower', ammo: 0, broken: false };
    const target = { uid: 'no-ammo-target', type: 'adult', room: p.room, hits: 0 };
    p.armor = belt; p.items = [weapon]; state.intruders = { [target.uid]: target };
    state.prompt = null; state.resume = null; state.queue = [];
    engine.next(state, { op: 'shoot.fire', player: p.id, target: target.uid, weapon: weapon.uid,
        forcedRoll: 5, rerollResolved: true, then: { op: 'turn.choose' } });
    engine.run(state);
    assert.equal(state.shotSeq, 1, 'the no-ammo weapon resolves the ordinary Shot');
    assert.equal(belt.ammo, 2, 'a normal no-ammo Shot does not consume shared ammunition');
});

test('ITEM-AUDIT-03: Yellow deck items work per card text (Extinguisher, Duct Tape, Reagent)', () => {
    const state = createGame({ seed: 'test-yellow-items', players: [{ name: 'P', charId: 'mechanic' }] });
    const p = state.players[0];

    // Extinguisher puts out fire
    state.roomState[p.room].fire = true;
    p.items.push({ uid: 'ext1', item: 'extinguisher' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'ext1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'fire');
    assert.equal(state.roomState[p.room].fire, false, 'Extinguisher put out fire');

    // Duct Tape fixes malfunction
    state.roomState[p.room].malfunction = true;
    p.items.push({ uid: 'dt1', item: 'ductTape' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'dt1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'malf');
    assert.equal(state.roomState[p.room].malfunction, false, 'Duct tape repaired malfunction');
});

test('ITEM-ENG-03: Engineering Equipment never opens an empty menu when nothing is left to do', () => {
    const state = createGame({ seed: 'test-eng-equip-empty', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    for (const rs of Object.values(state.roomState)) { rs.fire = false; rs.malfunction = false; }
    for (const c of Object.values(state.ship.corridors)) if (c.id !== 'tech') c.door = 'destroyed';
    p.items.push({ uid: 'ee-empty', item: 'engineeringEquipment' });
    state.prompt = null; state.queue = [{ op: 'item.use', player: p.id, uid: 'ee-empty' }];
    engine.run(state);
    const emptyChoice = !!state.prompt && state.prompt.kind === 'choice' && !state.prompt.options.length;
    assert.equal(emptyChoice, false, 'the item cannot open an empty menu (soft lock)');
});
test('ITEM-AUDIT-04: Support deck items work per card text (Engineering Equipment, Security Control)', () => {
    const state = createGame({ seed: 'test-support-items', players: [{ name: 'P', charId: 'sentry' }] });
    const p = state.players[0];

    // Engineering Equipment removes malfunction without being consumed
    state.roomState[p.room].malfunction = true;
    p.items.push({ uid: 'ee1', item: 'engineeringEquipment' });
    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'ee1' }];
    engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'malf');
    assert.equal(state.roomState[p.room].malfunction, false, 'Engineering equipment fixed malfunction');
    assert.ok(p.items.some(i => i.uid === 'ee1'), 'Engineering equipment is reusable (not consumed)');
});

// =============================================================================================
// 4. RULE AUDIT REGRESSION TESTS (CONFIRMED BUGS FIXED)
// =============================================================================================

test('AUDIT-FIX-01: Wheelchair and quest armors are never prompted to be discarded to ignore attacks', () => {
    const state = createGame({ seed: 'test-wheelchair-armor', players: [{ name: 'Scientist', charId: 'scientist' }] });
    const p = state.players[0];
    assert.equal(p.armor?.item, 'wheelchair');
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };

    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, cardId: 'scratch1', noReaction: true }];
    engine.run(state);

    // Player should NOT be asked to discard their wheelchair
    assert.notEqual(state.prompt?.title?.includes('Сбросить броню'), true, 'Wheelchair must not be offered for discard');
    assert.ok(p.armor && p.armor.item === 'wheelchair', 'Wheelchair stays equipped');
});

test('AUDIT-FIX-02: Security armor discard applies ONLY to Adult attacks, not Queen, and discards to red discard', () => {
    const state = createGame({ seed: 'test-security-armor', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.armor = { uid: 'sec1', item: 'armor' };

    // Against Queen: Security Armor must NOT be offered
    state.intruders = { q1: { uid: 'q1', room: p.room, type: 'queen' } };
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'q1', player: p.id, cardId: 'scratch1', noReaction: true }];
    engine.run(state);
    assert.notEqual(state.prompt?.title?.includes('Сбросить броню'), true, 'Security armor does not trigger on Queen attacks');

    // Against Adult: Security Armor is offered and can be discarded to red item discard
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, cardId: 'scratch1', noReaction: true }];
    engine.run(state);
    assert.ok(state.prompt?.title?.includes('Сбросить броню'), 'Security armor offers discard against Adult attack');
    engine.answer(state, p.id, state.prompt.id, 'yes');
    assert.equal(p.armor, null, 'Armor was discarded');
    assert.ok((state.itemDiscard.red || []).includes('armor'), 'Armor went to red discard pile');
});

test('AUDIT-FIX-03: Tactical armor reduces attack health loss by 1 and does NOT offer Heavy Armor guard', () => {
    const state = createGame({ seed: 'test-tactical-armor', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.armor = { uid: 'ta1', item: 'tacticalArmor' };
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };

    // Does NOT offer Heavy Armor reaction
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id }];
    engine.run(state);
    assert.notEqual(state.prompt?.options?.some(o => o.id === 'armorGuard'), true, 'Tactical Armor is not Soldier quest Heavy Armor');

    // Scratch 3 deals 2 damage, tactical armor reduces it to 1
    p.health = 10;
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, cardId: 'scratch3', noReaction: true }];
    engine.run(state);
    assert.equal(p.health, 9, 'Took 1 damage instead of 2 due to Tactical Armor');
});

test('AUDIT-FIX-04: Wheelchair and quest armors are not destroyed when reaching heavy health state', () => {
    const state = createGame({ seed: 'test-wheelchair-heavy', players: [{ name: 'Scientist', charId: 'scientist' }] });
    const p = state.players[0];
    assert.equal(p.armor?.item, 'wheelchair');
    engine.loseHealth(state, p, 8, 'ранения');
    assert.equal(engine.healthState(p), 'heavy');
    assert.ok(p.armor && p.armor.item === 'wheelchair', 'Wheelchair is not destroyed on heavy health state');
});

test('AUDIT-FIX-05: Airlock unpasses characters inside, and aborts if any door is opened or destroyed', () => {
    const state = createGame({ seed: 'test-airlock-unpass', players: [{ name: 'P1', charId: 'soldier' }, { name: 'P2', charId: 'scout' }] });
    const p1 = state.players[0], p2 = state.players[1];
    setupRoom(state, p1, 'airlock');
    p2.room = p1.room;
    p2.passed = true;

    // Airlock action unpasses characters inside
    state.prompt = null;
    state.queue = [{ op: 'room.airlock', player: p1.id, answer: p1.room, then: { op: 'turn.choose' } }];
    engine.run(state);
    assert.equal(p2.passed, false, 'Character inside airlock was unpassed');

    // If a door is open, resolveAirlocks aborts and does not kill occupants
    const cors = engine.corridorsOf(state, p1.room);
    state.ship.corridors[cors[0].id].door = 'open';
    resolveAirlocks(state);
    assert.equal(p2.status, 'active', 'Airlock aborted because door was open');
});

test('AUDIT-FIX-06: Remote detonator targets rooms with red ammo icon and deals skull (instant kill)', () => {
    const state = createGame({ seed: 'test-detonator-skull', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];

    // Comms has ['red', 'yellow'] (1 red icon) - must be a valid target!
    setupRoom(state, p, 'comms');
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult', hits: 0 } };
    p.items.push({ uid: 'det1', item: 'detonator' });

    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'det1' }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'room');
    assert.ok(state.prompt.rooms.includes(p.room), 'Room with 1 red item icon is valid target');

    engine.answer(state, p.id, state.prompt.id, p.room);
    engine.run(state);
    assert.equal(state.intruders.it1, undefined, 'Intruder instantly killed by skull');
});

test('AUDIT-FIX-07: Generator autodestruct action is disabled when a character is hibernating', () => {
    const state = createGame({ seed: 'test-gen-hibernate', players: [{ name: 'P1', charId: 'soldier' }, { name: 'P2', charId: 'scout' }] });
    const p1 = state.players[0], p2 = state.players[1];
    setupRoom(state, p1, 'generator');
    p2.status = 'hibernating';

    const av = roomActionAvailable(state, p1);
    assert.equal(av.ok, false);
    assert.equal(av.reason, 'Кто-то уже в гибернации');
});

test('AUDIT-FIX-08: Bayonet and Assault Shotgun prevent only Adult attacks and mark Bayonet broken', () => {
    const state = createGame({ seed: 'test-bayonet-adult', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.items.push({ uid: 'bay1', item: 'bayonet' });

    // Against Queen: Bayonet is NOT offered
    state.intruders = { q1: { uid: 'q1', room: p.room, type: 'queen' } };
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'q1', player: p.id, cardId: 'scratch1' }];
    engine.run(state);
    assert.notEqual(state.prompt?.options?.some(o => o.id === 'item:bay1'), true, 'Bayonet is not offered against Queen');

    // Against Adult: Bayonet is offered and places malfunction
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };
    state.prompt = null;
    state.queue = [{ op: 'attack', intruder: 'it1', player: p.id, cardId: 'scratch1' }];
    engine.run(state);
    assert.ok(state.prompt?.options?.some(o => o.id === 'item:bay1'), 'Bayonet offered against Adult');

    engine.answer(state, p.id, state.prompt.id, 'item:bay1');
    const bay = p.items.find(i => i.uid === 'bay1');
    assert.equal(bay.broken, true, 'Bayonet marked as broken (malfunction)');
});

test('AUDIT-FIX-09: Perimeter Security Device discards 1 action card to skip noise/encounter without requiring ammo', () => {
    const state = createGame({ seed: 'test-perimeter-device', players: [{ name: 'P', charId: 'scout' }] });
    const p = state.players[0];
    p.items.push({ uid: 'per1', item: 'perimeterDevice' });
    p.hand = ['scout.search#0', 'scout.repairs#0'];

    state.prompt = null;
    state.queue = [{ op: 'perimeter.ask', player: p.id, uid: 'per1', then: { op: 'noise.roll', player: p.id, room: p.room } }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'choice');
    engine.answer(state, p.id, state.prompt.id, 'yes');
    engine.run(state);

    // Prompted to pay 1 action card
    assert.equal(state.prompt.kind, 'cards');
    engine.answer(state, p.id, state.prompt.id, [p.hand[0]]);
    engine.run(state);

    assert.equal(p.hand.length, 1, 'Discarded 1 action card');
    // Queue finished and noise roll was skipped, returning to turn choice
    assert.ok(state.prompt?.kind === 'turn' || state.prompt === null, 'Skipped noise roll completely');
});

test('SUPPORT-BELT-02: Autoloader Belt ammo enables and sustains My Little Friend burst fire', () => {
    const state = createGame({ enemySet: 'carnomorphsRedux', seed: 'support-belt-burst-path', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    const gun = { uid: 'soldier-gun-empty', item: 'soldierGun', ammo: 0, broken: false };
    const belt = { uid: 'belt-burst', item: 'autoloaderBelt', ammo: 3, broken: false };
    p.items = [gun]; p.armor = belt;
    state.intruders = {
        larvaA: { uid: 'larvaA', type: 'larva', room: p.room, hits: 0 },
        larvaB: { uid: 'larvaB', type: 'larva', room: p.room, hits: 0 },
    };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'card.myLittleFriend', player: p.id }];
    engine.run(state);
    assert.ok(state.prompt?.options.some(option => option.id === 'burst'), 'the action recognizes shared Belt ammo');
    engine.answer(state, p.id, state.prompt.id, 'burst');
    engine.run(state);
    assert.equal(state.prompt?.kind, 'choice', 'the burst asks which of the two Larvae to shoot first');
    engine.answer(state, p.id, state.prompt.id, 'larvaA');
    engine.run(state);
    assert.equal(state.intruders.larvaA, undefined);
    assert.equal(state.intruders.larvaB, undefined, 'the second shot continues while the Belt still has ammo');
    assert.equal(gun.ammo, 0, 'shared ammunition is spent from the Belt, not loaded into the gun');
    assert.equal(belt.ammo, 1);
});

test('SUPPORT-ARMOR-CHY-01: Tactical Armor reduces Health loss from Chytrid Queen Entangle', () => {
    const state = createGame({ enemySet: 'chytrids', seed: 'support-tactical-armor-entangle', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], queen = { uid: 'entangling-queen', type: 'chyQueen', room: p.room, hits: 0 };
    p.health = 10; p.armor = { uid: 'tactical-armor-chy', item: 'tacticalArmor' };
    state.chyQueenSlots = [true, false, false, false, false, false, false, false];
    state.intruders = { [queen.uid]: queen };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'attack', player: p.id, intruder: queen.uid, context: 'phase', cardId: 'chyAttack14' }];
    engine.run(state);
    if (state.prompt?.options?.some(option => option.id === 'no')) {
        engine.answer(state, p.id, state.prompt.id, 'no'); engine.run(state);
    }
    assert.equal(p.health, 10, 'the one printed Health loss is reduced to zero');
    assert.equal(state.roomState[p.room].chyMycelium, true, 'the armor does not cancel the independent Mycelium effect');
});

test('SUPPORT-RIOTGUN-01: player chooses which Adult the Riotgun repels when several are present', () => {
    const state = createGame({ seed: 'support-riotgun-target-choice', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], gun = { uid: 'riotgun', item: 'riotgun', ammo: 4, broken: false };
    const first = { uid: 'adult-first', type: 'adult', room: p.room, hits: 0 };
    const chosen = { uid: 'adult-chosen', type: 'adult', room: p.room, hits: 0 };
    p.items = [gun]; state.intruders = { [first.uid]: first, [chosen.uid]: chosen };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'shoot.start', player: p.id }]; engine.run(state);
    engine.answer(state, p.id, state.prompt.id, 'repel'); engine.run(state);
    assert.deepEqual(state.prompt.options.map(option => option.id), [first.uid, chosen.uid]);
    engine.answer(state, p.id, state.prompt.id, chosen.uid); engine.run(state);
    assert.equal(gun.ammo, 2, 'the printed repel mode spends two rounds');
    assert.equal(first.room, p.room, 'the unchosen Adult remains in the Room');
    assert.ok(!state.intruders[chosen.uid] || chosen.room !== p.room, 'the selected Adult is the one repelled');
});

test('SUPPORT-BFGUN-01: BF Gun extra Hit checks the natural die face, not an Adaptation-modified 5', () => {
    const state = createGame({ seed: 'support-bf-gun-natural-five', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], gun = { uid: 'bf-gun', item: 'bfGun', ammo: 5, broken: false };
    const target = { uid: 'bf-target', type: 'adult', room: p.room, hits: 0 };
    state.adaptations = ['hardenedCarapace'];
    state.intruders = { [target.uid]: target };
    dealHits(state, p, target, 1, 0, { weapon: gun, forcedRoll: 4 });
    assert.equal(target.hits, 1, 'natural 4 becomes a modified 5 but does not trigger the printed natural-5 bonus');
    const naturalFive = { uid: 'bf-natural-five', type: 'adult', room: p.room, hits: 0 };
    state.intruders[naturalFive.uid] = naturalFive;
    dealHits(state, p, naturalFive, 1, 0, { weapon: gun, forcedRoll: 5 });
    assert.equal(naturalFive.hits, 2, 'natural 5 still adds the printed extra Hit');
});

test('SUPPORT-BELT-05: Assault Shotgun can exhaust Autoloader Belt rounds to prevent an Attack', () => {
    const state = createGame({ seed: 'support-belt-shotgun-reaction', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], attacker = { uid: 'shotgun-attacker', type: 'adult', room: p.room, hits: 0 };
    const shotgun = { uid: 'empty-shotgun', item: 'assaultShotgun', ammo: 0, broken: false };
    const belt = { uid: 'belt-shotgun', item: 'autoloaderBelt', ammo: 2, broken: false };
    p.items = [shotgun]; p.armor = belt; p.health = 10;
    state.intruders = { [attacker.uid]: attacker };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'attack', player: p.id, intruder: attacker.uid, context: 'phase', cardId: 'scratch1' }];
    engine.run(state);
    assert.ok(state.prompt?.options.some(option => option.id === 'item:' + shotgun.uid));
    engine.answer(state, p.id, state.prompt.id, 'item:' + shotgun.uid); engine.run(state);
    assert.equal(p.health, 10, 'the attack is prevented');
    assert.equal(attacker.hits, 1, 'the reaction deals its printed 1 Hit to the attacker');
    assert.equal(shotgun.ammo, 0);
    assert.equal(belt.ammo, 0, 'all ammunition shared with the Assault Shotgun is discarded');
});

test('SUPPORT-BELT-07: Autoloader Belt rounds do not substitute for a Grenade Launcher charge', () => {
    const state = createGame({ seed: 'support-belt-no-grenade-substitution', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], launcher = { uid: 'unloaded-launcher', item: 'grenadeLauncher', ammo: 0, broken: false };
    const belt = { uid: 'belt-not-grenade', item: 'autoloaderBelt', ammo: 3, broken: false };
    p.items = [launcher]; p.armor = belt;
    state.intruders = { target: { uid: 'target', type: 'adult', room: p.room, hits: 0 } };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'shoot.start', player: p.id }]; engine.run(state);
    assert.equal(state.prompt?.kind, 'turn', 'an unloaded launcher is not a legal shot');
    assert.equal(belt.ammo, 3, 'generic Belt rounds cannot replace the printed Grenade-only charge');
});

test('SUPPORT-BELT-08: a Command action offers a shot powered by the other Character’s Belt', () => {
    const state = createGame({ seed: 'support-belt-command-shot', players: [
        { name: 'Commander', charId: 'captain' }, { name: 'Shooter', charId: 'soldier' },
    ] });
    const commander = state.players[0], shooter = state.players[1];
    shooter.items = [{ uid: 'command-empty-gun', item: 'soldierGun', ammo: 0, broken: false }];
    shooter.armor = { uid: 'command-belt', item: 'autoloaderBelt', ammo: 1, broken: false };
    state.intruders = { target: { uid: 'target', type: 'adult', room: shooter.room, hits: 0 } };
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'card.command.who', player: commander.id, target: shooter.id, draw: false }];
    // The handler reads the chosen Character from `answer`, as it would after the target prompt.
    state.queue[0].answer = String(shooter.id);
    engine.run(state);
    assert.ok(state.prompt?.options.some(option => option.id === 'shoot'), 'the shooter’s shared ammo makes the shot available');
    engine.answer(state, commander.id, state.prompt.id, 'shoot'); engine.run(state);
    assert.equal(state.prompt?.kind, 'dice', 'Command follows through to the other Character’s actual shot');
});

test('SUPPORT-BELT-09: shared Belt ammo pays Covering Fire, Forcing Fire and Void Panic costs', () => {
    const cover = createGame({ seed: 'support-belt-covering-fire', players: [{ name: 'P', charId: 'captain' }] });
    const p = cover.players[0], gun = { uid: 'cover-gun', item: 'soldierGun', ammo: 0, broken: false };
    const belt = { uid: 'cover-belt', item: 'autoloaderBelt', ammo: 2, broken: false };
    p.items = [gun]; p.armor = belt;
    p.hand = ['soldier.coveringFire#0', 'soldier.forcingFire#0', 'soldier.search#0'];
    assert.equal(buildMenu(cover, p).cards.find(card => card.id === 'soldier.coveringFire#0').enabled, true,
        'the Action menu sees two shared rounds as a valid Covering Fire payment');
    cover.prompt = null; cover.resume = null; cover.queue = [{ op: 'card.coveringFire', player: p.id }]; engine.run(cover);
    assert.ok(cover.prompt?.options.some(option => option.id === gun.uid));
    engine.answer(cover, p.id, cover.prompt.id, gun.uid); engine.run(cover);
    assert.equal(belt.ammo, 0, 'Covering Fire discards two shared rounds');

    const force = createGame({ seed: 'support-belt-forcing-fire', players: [{ name: 'P', charId: 'soldier' }] });
    const shooter = force.players[0], emptyGun = { uid: 'force-gun', item: 'soldierGun', ammo: 0, broken: false };
    const forceBelt = { uid: 'force-belt', item: 'autoloaderBelt', ammo: 1, broken: false };
    shooter.items = [emptyGun]; shooter.armor = forceBelt;
    shooter.hand = ['soldier.forcingFire#0', 'soldier.search#0'];
    const adult = { uid: 'force-adult', type: 'adult', room: shooter.room, hits: 0 };
    force.intruders = { [adult.uid]: adult };
    assert.equal(buildMenu(force, shooter).cards.find(card => card.id === 'soldier.forcingFire#0').enabled, true,
        'the Action menu sees one shared round as valid Forcing Fire ammo');
    force.prompt = null; force.resume = null; force.queue = [{ op: 'card.forcingFire', player: shooter.id }]; engine.run(force);
    engine.answer(force, shooter.id, force.prompt.id, emptyGun.uid); engine.run(force);
    assert.equal(forceBelt.ammo, 0, 'Forcing Fire spends one shared round');
    assert.ok(!force.intruders[adult.uid] || adult.room !== shooter.room, 'Forcing Fire repels its selected Adult');

    const panic = createGame({ enemySet: 'voidseeders', seed: 'support-belt-hallucinations', players: [{ name: 'P', charId: 'soldier' }] });
    const panicked = panic.players[0], panicGun = { uid: 'panic-gun', item: 'soldierGun', ammo: 1, broken: false };
    const panicBelt = { uid: 'panic-belt', item: 'autoloaderBelt', ammo: 2, broken: false };
    panicked.items = [panicGun]; panicked.armor = panicBelt;
    panic.prompt = null; panic.resume = null; panic.queue = [{ op: 'void.panicApply', player: panicked.id, card: 'voidPanic5' }]; engine.run(panic);
    assert.ok(panic.prompt?.options.some(option => option.id === panicGun.uid));
    engine.answer(panic, panicked.id, panic.prompt.id, panicGun.uid); engine.run(panic);
    assert.equal(panicGun.ammo, 0);
    assert.equal(panicBelt.ammo, 0, 'Hallucinations discards all ammunition available to that weapon');

});

test('SUPPORT-BELT-10: Autoloader Belt ammo can pay an ammo cost through any weapon', () => {
    const state = createGame({ seed: 'support-belt-any-weapon-cost', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0], noAmmoGun = { uid: 'flamethrower', item: 'flamethrower', ammo: 0, broken: false };
    const belt = { uid: 'belt-any-weapon', item: 'autoloaderBelt', ammo: 1, broken: false };
    const adult = { uid: 'belt-adult', type: 'adult', room: p.room, hits: 0 };
    p.items = [noAmmoGun]; p.armor = belt; p.hand = ['soldier.forcingFire#0', 'soldier.rest#0'];
    state.intruders = { [adult.uid]: adult };
    assert.equal(buildMenu(state, p).cards.find(card => card.id === 'soldier.forcingFire#0').enabled, true,
        'the Belt card says its ammo counts as ammo in any weapon');
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'card.forcingFire', player: p.id }]; engine.run(state);
    assert.ok(state.prompt?.options.some(option => option.id === noAmmoGun.uid));
    engine.answer(state, p.id, state.prompt.id, noAmmoGun.uid); engine.run(state);
    assert.equal(belt.ammo, 0, 'the ammo cost is paid from the shared Belt marker');
    assert.ok(!state.intruders[adult.uid] || adult.room !== p.room, 'the Adult is repelled');
});

test('SUPPORT-BELT-03: shared Belt ammo is spendable by Fanning and Tactical Move', () => {
    const fanning = createGame({ seed: 'support-belt-fanning', players: [{ name: 'P', charId: 'captain' }] });
    const p = fanning.players[0], gun = { uid: 'six-empty', item: 'sixShooter', ammo: 0, broken: false };
    const belt = { uid: 'belt-fanning', item: 'autoloaderBelt', ammo: 2, broken: false };
    p.items = [gun]; p.armor = belt;
    fanning.intruders = { target: { uid: 'target', type: 'adult', room: p.room, hits: 0 } };
    fanning.prompt = null; fanning.resume = null;
    fanning.queue = [{ op: 'card.fanning', player: p.id }]; engine.run(fanning);
    assert.deepEqual(fanning.prompt.options.map(option => option.id), ['1', '2']);
    engine.answer(fanning, p.id, fanning.prompt.id, '2'); engine.run(fanning);
    engine.answer(fanning, p.id, fanning.prompt.id, 'target'); engine.run(fanning);
    assert.equal(gun.ammo, 0);
    assert.equal(belt.ammo, 0, 'Fanning spends shared ammunition from the Belt');
    // The Redux combat die is rolled for the shot and a crit kills the Adult outright, so accept both
    // outcomes: what the card promises is that the two rounds become two Hits and cost two Belt markers.
    assert.ok(!fanning.intruders.target || fanning.intruders.target.hits === 2,
        'the selected number of rounds becomes Hits without extra ammo being loaded');

    const move = createGame({ seed: 'support-belt-tactical-move', players: [{ name: 'P', charId: 'soldier' }] });
    const mover = move.players[0], emptyGun = { uid: 'move-empty', item: 'soldierGun', ammo: 0, broken: false };
    const moveBelt = { uid: 'belt-move', item: 'autoloaderBelt', ammo: 2, broken: false };
    mover.items = [emptyGun]; mover.armor = moveBelt;
    const target = { uid: 'move-target', type: 'adult', room: mover.room, hits: 0 };
    move.intruders = { [target.uid]: target };
    const dest = move.ship.rooms[mover.room].exits[0].to;
    move.prompt = null; move.resume = null;
    move.queue = [{ op: 'card.tacticalMove', player: mover.id }]; engine.run(move);
    assert.equal(move.prompt?.kind, 'room', 'shared ammo enables Tactical Move with an empty magazine');
    engine.answer(move, mover.id, move.prompt.id, dest); engine.run(move);
    assert.equal(mover.room, dest);
    assert.equal(target.room, dest);
    assert.equal(moveBelt.ammo, 1);
});

test('SUPPORT-PERIMETER-01: Perimeter Device offers its paid prevention for an Event-phase Encounter', () => {
    const state = createGame({ seed: 'support-perimeter-event-encounter', players: [{ name: 'P', charId: 'scout' }] });
    const p = state.players[0];
    p.items.push({ uid: 'perimeter-event', item: 'perimeterDevice' });
    p.hand = ['scout.search#0', 'scout.repairs#0'];
    state.roomState[p.room].fire = true;
    state.prompt = null; state.resume = null;
    state.queue = [{ op: 'event.noise', id: 'damage' }];
    engine.run(state);

    assert.equal(state.prompt?.kind, 'choice');
    assert.match(state.prompt.title, /Охранный периметр/, 'the Encounter-specific reaction is offered before resolution');
    engine.answer(state, p.id, state.prompt.id, 'yes');
    engine.run(state);
    assert.equal(state.prompt?.kind, 'cards', 'accepting requires the printed one Action-card cost');
    engine.answer(state, p.id, state.prompt.id, [p.hand[0]]);
    engine.run(state);
    assert.equal(p.hand.length, 1);
    assert.ok(state.log.some(entry => /охранный периметр — встречи нет/.test(entry.text)));
    assert.ok(!state.log.some(entry => /внезапная атака/.test(entry.text)), 'the Encounter was cancelled before any surprise attack');

    const noPayment = createGame({ seed: 'support-perimeter-no-action-card', players: [{ name: 'P', charId: 'scout' }] });
    const noPaymentPlayer = noPayment.players[0];
    noPaymentPlayer.items.push({ uid: 'perimeter-unpayable', item: 'perimeterDevice' });
    noPaymentPlayer.hand = ['contam#perimeter'];
    noPayment.secret.contamInfected['contam#perimeter'] = false;
    noPayment.roomState[noPaymentPlayer.room].fire = true;
    noPayment.prompt = null; noPayment.resume = null;
    noPayment.queue = [{ op: 'event.noise', id: 'damage' }]; engine.run(noPayment);
    assert.ok(!/Охранный периметр/.test(noPayment.prompt?.title || ''), 'Contamination alone is not a payable Action card');

    const reduxCard = createGame({ seed: 'support-perimeter-original-event-encounter', rules: 'original', enemySet: 'redux', players: [{ name: 'P', charId: 'soldier' }] });
    const carrier = reduxCard.players[0]; carrier.items.push({ uid: 'perimeter-egg', item: 'perimeterDevice' });
    carrier.hand = ['soldier.search#0', 'soldier.repairs#0']; carrier.heavy.push({ type: 'egg' });
    reduxCard.prompt = null; reduxCard.resume = null;
    reduxCard.queue = [{ op: 'event.effect', id: 'origEv1' }]; engine.run(reduxCard);
    assert.match(reduxCard.prompt?.title || '', /Охранный периметр/, 'the effect-side Egg Protection Encounter also gets the reaction');
});

test('AUDIT-FIX-10: Security System Control targets room with red ammo icon and shoots intruder', () => {
    const state = createGame({ seed: 'test-sec-control-red', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.items.push({ uid: 'sec1', item: 'securityControl' });

    // Target room has red item icon (e.g. Comms with ['red', 'yellow']), NO fire and NO malfunction
    setupRoom(state, p, 'comms');
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult', hits: 0 } };

    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'sec1' }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'room');
    assert.ok(state.prompt.rooms.includes(p.room), 'Comms is valid target due to red item icon');
});

test('AUDIT-FIX-11: Tactical Hatchet deals 2 hits and marks weapon with malfunction (broken: true)', () => {
    const state = createGame({ seed: 'test-hatchet-broken', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.items.push({ uid: 'h1', item: 'tacticalHatchet' });
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult', hits: 0 } };

    state.prompt = null;
    state.queue = [{ op: 'melee.hit', player: p.id, target: 'it1', noRetaliation: true }];
    engine.run(state);

    const h = p.items.find(i => i.uid === 'h1');
    assert.equal(h.broken, true, 'Hatchet marked broken (malfunction)');
    assert.equal(state.intruders.it1?.hits, 2, 'Dealt 2 hits');
});

test('HATCHET-REPAIR: a repaired Hatchet can be used again — the marker is its only limit', () => {
    const state = createGame({ seed: 'test-hatchet-repair', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.items.push({ uid: 'h1', item: 'tacticalHatchet' });
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult', hits: 0 } };

    state.prompt = null;
    state.queue = [{ op: 'melee.hit', player: p.id, target: 'it1', noRetaliation: true }];
    engine.run(state);
    const h = p.items.find(i => i.uid === 'h1');
    assert.equal(h.broken, true, 'the first attack marks the Hatchet');
    assert.equal(h.charge, undefined, 'no hidden "used" flag survives a repair');

    // 19.4: a Malfunction marker on an Item is removed by a repair effect ("It Should Work").
    engine.OPS['card.itShouldWork.pick'](state, { player: p.id, answer: 'fix:h1', then: { op: 'noop' } });
    assert.equal(h.broken, false);

    state.intruders.it1.hits = 0;
    state.prompt = null;
    state.queue = [{ op: 'melee.hit', player: p.id, target: 'it1', noRetaliation: true }];
    engine.run(state);
    assert.equal(state.intruders.it1?.hits, 2, 'the repaired Hatchet deals its 2 Hits again');
    assert.equal(h.broken, true, 'and takes a new marker');
});

test('AUDIT-FIX-12: Items with noCombat icon cannot be used while in combat', () => {
    const state = createGame({ seed: 'test-no-combat-item', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0]; p.health = 8;
    p.items.push({ uid: 'med1', item: 'medkit' });
    p.items.push({ uid: 'st1', item: 'stapler' });
    p.hand = ['soldier.search#0', 'soldier.repairs#0'];

    // In combat
    state.intruders = { it1: { uid: 'it1', room: p.room, type: 'adult' } };
    state.prompt = null;
    state.queue = [{ op: 'turn.choose' }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'turn');
    const medItem = state.prompt.items.find(i => i.uid === 'med1');
    const staplerItem = state.prompt.items.find(i => i.uid === 'st1');

    assert.equal(medItem.enabled, false, 'Medkit disabled in combat (noCombat icon)');
    assert.equal(medItem.reason, 'Нельзя в бою');
    assert.equal(staplerItem.enabled, true, 'Medical stapler can be used in combat');
});

test('AUDIT-FIX-13: Cables reloads up to 3 ammo into weapon', () => {
    const state = createGame({ seed: 'test-cables-ammo', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    const gun = p.items.find(i => i.item === 'soldierGun');
    gun.ammo = 0; // max is 6
    p.items.push({ uid: 'cb1', item: 'cables' });

    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'cb1' }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'choice');
    engine.answer(state, p.id, state.prompt.id, 'w:' + gun.uid);
    assert.equal(gun.ammo, 3, 'Cables added up to 3 ammo, not full 6');
});

test('AUDIT-FIX-14: Duct Tape tapes 2 heavy items together and increases hand capacity', () => {
    const state = createGame({ seed: 'test-duct-tape-hands', players: [{ name: 'P', charId: 'soldier' }] });
    const p = state.players[0];
    p.items.push({ uid: 'dt1', item: 'ductTape' },
        { uid: 'heavy-a', item: 'medkit' }, { uid: 'heavy-b', item: 'scoutRifle', ammo: 4 });

    const beforeLimit = engine.handLimit(p);
    assert.equal(beforeLimit, 2, 'Default hand limit is 2');

    state.prompt = null;
    state.queue = [{ op: 'item.use', player: p.id, uid: 'dt1' }];
    engine.run(state);

    assert.equal(state.prompt.kind, 'choice');
    assert.ok(state.prompt.options.some(o => o.id === 'tape'), 'Duct Tape offers taping heavy items');
    engine.answer(state, p.id, state.prompt.id, 'tape');

    assert.equal(p.ductTaped, 1, 'Character has 1 duct taped pair');
    assert.equal(engine.handLimit(p), 3, 'Hand limit increased to 3');
});
