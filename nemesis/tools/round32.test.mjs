// Card-deck audit, part 4: the numbers the printed sheets carry that the earlier OCR dropped.
// Every expectation below was read off the physical card art in `Nemesis/Колоды` and
// `Nemesis/dlc/...` and is written down here so text, data and behaviour stay in one place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EVENT_CARDS } from '../shared/data/cards.mjs';
import { VOID_EVENT_CARDS, VOID_ATTACK_CARDS } from '../shared/data/voidseeders.mjs';
import { RX_CARNOMORPH_EVENT_CARDS, rxCarnomorphEventText } from '../shared/data/carnomorphs-redux.mjs';
import { eventTextFor } from '../shared/data/event-text.mjs';
import { createGame } from '../shared/engine/setup.mjs';
import { OPS } from '../shared/engine/core.mjs';
import '../shared/engine/events.mjs';

const TIE = 'При равенстве — персонаж с наименьшим числом карт в руке, затем по порядку хода.';
const byId = list => Object.fromEntries(list.map(c => [c.id, c]));

// `4090C7…_EventDeck.png`: each of the nine closest-movement cards prints
// «All [intruders] move towards the closest [survivor]. Ties determined by lowest [card] in hand,
// then Turn order». The eight corridor cards print a single numbered diamond instead.
test('Redux EventDeck: corridor diamonds and the printed closest tie-break', () => {
    const art = {
        breakingIn: { type: 'corridor', num: 1 }, bulkheadsOpen: { type: 'closest' },
        damage: { type: 'none' }, damagingFire: { type: 'corridor', num: 2 },
        eggProtection: { type: 'closest' }, podEjection: { type: 'corridor', num: 3 },
        fireWave: { type: 'closest' }, flammable: { type: 'corridor', num: 4 },
        generatorOverheats: { type: 'none' }, hatching: { type: 'corridor', num: 1 },
        leavingShell: { type: 'none' }, lifeSupport: { type: 'corridor', num: 2 },
        lurking: { type: 'closest' }, malfunction: { type: 'corridor', num: 3 },
        onTheHunt: { type: 'closest' }, protectAndServe: { type: 'closest' },
        scentOfPrey: { type: 'closest' }, shortCircuit: { type: 'corridor', num: 4 },
        systemFailure: { type: 'closest' }, queenAwakens: { type: 'closest' },
    };
    const cards = byId(EVENT_CARDS);
    assert.deepEqual(Object.keys(cards).sort(), Object.keys(art).sort());
    for (const [id, move] of Object.entries(art)) {
        assert.deepEqual(cards[id].move, move, id);
        if (move.type === 'closest') assert.ok(cards[id].text.includes(TIE), id + ' must print the tie-break');
        else assert.ok(!cards[id].text.includes(TIE), id + ' prints no tie-break');
    }
});

// `…CarnoEventDeck.png`: same tie-break sentence on all nine closest bands; eight numbered cards.
test('Redux Carnomorph EventDeck: corridor diamonds and the printed closest tie-break', () => {
    const art = {
        airlockGlitch: { type: 'corridor', num: 1 }, ammoMeltdown: { type: 'corridor', num: 2 },
        beastOnProwl: { type: 'closest' }, bulkheadsOpen: { type: 'closest' },
        chemicalFire: { type: 'corridor', num: 2 }, damagingFire: { type: 'closest' },
        podEjection: { type: 'corridor', num: 3 }, generatorOverheats: { type: 'none' },
        malfunction: { type: 'corridor', num: 4 }, markedPrey: { type: 'corridor', num: 1 },
        quarantine: { type: 'closest' }, rampantMutation: { type: 'none' },
        rampantMutationB: { type: 'none' }, reawakening: { type: 'corridor', num: 4 },
        reawakeningB: { type: 'closest' }, scavengingBiomatter: { type: 'closest' },
        shortCircuit: { type: 'closest' }, stalking: { type: 'closestTwice' },
        structuralWeakness: { type: 'corridor', num: 3 }, systemFailure: { type: 'closest' },
    };
    const cards = Object.fromEntries(RX_CARNOMORPH_EVENT_CARDS.map(c => [c.effect, c]));
    assert.deepEqual(Object.keys(cards).sort(), Object.keys(art).sort());
    for (const [id, move] of Object.entries(art)) {
        assert.deepEqual(cards[id].move, move, id);
        const text = rxCarnomorphEventText(cards[id]);
        if (move.type === 'closest' || move.type === 'closestTwice') assert.ok(text.includes(TIE), id);
        else assert.ok(!text.includes(TIE), id);
        if (move.type === 'corridor') assert.ok(text.includes('коридор ' + move.num + '.'), id);
    }
});

// `Сеятели Пустоты - События.png`: twenty numbered diamonds, 4/1/4/1/4/2/1/3/1/1/4/3/4/3/3/1/2/2/2/3.
test('Void Seeder EventDeck: corridor diamond per card, room tie-break kept as printed', () => {
    assert.deepEqual(VOID_EVENT_CARDS.map(c => c.move.num),
        [4, 1, 4, 1, 4, 2, 1, 3, 1, 1, 4, 3, 4, 3, 3, 1, 2, 2, 2, 3]);
    // «Охота» prints «выберете отсек с наименьшим номером» — a room tie-break, not the hand one.
    for (const card of VOID_EVENT_CARDS.filter(c => c.effect === 'hunt'))
        assert.ok(/наименьшим номером/.test(card.text));
    assert.ok(!VOID_EVENT_CARDS.some(c => c.text.includes(TIE)));
});

// `Сеятели Бездны - Атака.png`: the toughness splat in the top-left corner of all twenty cards.
test('Void Seeder AttackDeck: all twenty printed toughness values', () => {
    assert.deepEqual(VOID_ATTACK_CARDS.map(c => c.toughness),
        [6, 2, 2, 2, 4, 5, 3, 3, 5, 4, 4, 'retreat', 5, 6, 4, 'retreat', 'retreat', 2, 3, 4]);
});

// The tie-break is text only — the engine already picks the Character with the fewest cards in
// hand, so a card that prints it and a card that does not are played the same way.
test('closest movement reads the same from the card text and the journal line', () => {
    const s = createGame({ rules: 'redux', enemySet: 'redux', seed: 'round32',
        players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.intruders = {}; s.bag = [];
    for (const p of s.players) { p.status = 'active'; p.room = '011'; }
    const card = byId(EVENT_CARDS).scentOfPrey;
    const text = eventTextFor(card);
    assert.ok(text.includes(TIE));
    OPS['event.reveal'](s, { id: card.id });
    const journal = s.log.map(l => l.text || l).join('\n');
    assert.ok(journal.includes(TIE), 'the journal repeats the printed tie-break');
});

// `Сеятели Пустоты - События.png` prints two or three nightmare symbols above the corridor
// diamond. Only those figures walk; the symbols are the rule, not decoration.
test('Void Seeder event movement walks exactly the printed miniatures', async () => {
    const { spawnVoid, initVoidseeders } = await import('../shared/engine/voidseeders.mjs');
    const s = createGame({ seed: 'round32-void', draft: false,
        players: [{ name: 'А', charId: 'soldier' }, { name: 'Б', charId: 'scout' }] });
    s.enemySet = 'voidseeders'; s.queue = []; s.prompt = null; s.resume = null; s.intruders = {}; s.bag = [];
    for (const p of s.players) p.status = 'active';
    initVoidseeders(s);
    const card = byId(VOID_EVENT_CARDS).voidEvent1;   // «Агорафобия»: шепчущий + крадущийся
    const corridor = card.move.num;
    const start = Object.keys(s.ship.rooms).find(id => s.ship.rooms[id].exits.some(e => (e.nums || [e.num]).includes(corridor)));
    if (!start) return;
    const edge = s.ship.rooms[start].exits.find(e => (e.nums || [e.num]).includes(corridor));
    s.ship.corridors[edge.corridor].door = 'open';
    s.players.forEach(p => { if (p.room === start || p.room === edge.to) p.room = Object.keys(s.ship.rooms).find(r => r !== start && r !== edge.to); });
    const whisperer = spawnVoid(s, 'whisperer', start), lurker = spawnVoid(s, 'lurker', start);
    OPS['event.movement'](s, { id: card.id });
    assert.equal(whisperer.room, edge.to, 'напечатанный символ двигается');
    assert.equal(lurker.room, start, 'нер напечатанный символ остаётся');
});
