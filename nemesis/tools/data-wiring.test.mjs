// data-wiring.test.mjs — no dead data. Every printable card/effect in the data files must reach a
// handler in the engine: a character or Computer card needs `OPS['card.<effect>']`, an Item needs a
// `case` for its `use` in the Item interpreters, and every Weakness / Adaptation / Mutation / Event
// effect must be named somewhere in the engine (otherwise the card would silently do nothing).
// Run: node --test nemesis/tools/data-wiring.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { OPS } from '../shared/engine/core.mjs';
import { CHARACTERS, COMPUTER_CARDS, ITEMS, WEAKNESSES, EVENT_CARDS, ORIGINAL_EVENT_CARDS } from '../shared/data/cards.mjs';
import { VOID_WEAKNESSES, VOID_EVENT_CARDS } from '../shared/data/voidseeders.mjs';
import { CHYTRID_WEAKNESSES, CHYTRID_EVENT_CARDS } from '../shared/data/chytrids.mjs';
import { CARNOMORPH_ADAPTATIONS, CARNOMORPH_MUTATIONS } from '../shared/data/carnomorphs.mjs';

const engineDir = join(dirname(fileURLToPath(import.meta.url)), '../shared/engine');
const engineFiles = readdirSync(engineDir).filter(f => f.endsWith('.mjs'));
// Loading each engine module registers its OPS handlers (there is no barrel file).
for (const f of engineFiles) await import(join(engineDir, f));
const sources = engineFiles.map(f => readFileSync(join(engineDir, f), 'utf8')).join('\n');
const literal = key => sources.includes("'" + key + "'") || sources.includes('"' + key + '"');

test('WIRE-01: every Character / Common / Computer card reaches OPS[\'card.<effect>\']', () => {
    const effects = new Set();
    for (const ch of Object.values(CHARACTERS)) {
        for (const [id, c] of Object.entries(ch.cards || {})) effects.add(c.effect || id);
    }
    for (const [id, c] of Object.entries(COMPUTER_CARDS)) if (c && c.effect) effects.add(c.effect);
    // Reaction cards (Stop It!, Duck and Cover, Sentinel, …) have no standalone op: they are found in
    // hand by name inside the reaction wiring, so a literal reference is the correct evidence — but
    // such a card must be flagged `reaction`, otherwise the menu would offer it as a normal action
    // and the engine would answer «эффект не реализован».
    const reactions = new Map();
    for (const ch of Object.values(CHARACTERS)) {
        for (const [id, c] of Object.entries(ch.cards || {})) reactions.set(c.effect || id, !!c.reaction || !!c.reactionToo);
    }
    const missing = [], unflagged = [];
    for (const e of effects) {
        if (OPS['card.' + e]) continue;
        if (!literal(e)) missing.push(e);
        else if (!reactions.get(e)) unflagged.push(e);
    }
    assert.deepEqual(missing, [], 'cards without a handler: ' + missing.join(', '));
    assert.deepEqual(unflagged, [], 'reaction-only cards that are not flagged as reactions: ' + unflagged.join(', '));
});

test('WIRE-02: every Item has an interpreter case for its printed use', () => {
    const uses = new Set(Object.values(ITEMS).map(d => d.use).filter(Boolean));
    const missing = [...uses].filter(u => !new RegExp("case\\s+'" + u + "'").test(sources));
    assert.deepEqual(missing, [], 'item uses without a case: ' + missing.join(', '));
    // Every card sits in a deck the game actually builds.
    const decks = new Set(['green', 'red', 'yellow', 'blue', 'support', 'start']);
    for (const [key, def] of Object.entries(ITEMS)) assert.ok(decks.has(def.deck), key + ': unknown deck ' + def.deck);
});

test('WIRE-03: every Weakness / Adaptation / Mutation is honoured by the engine', () => {
    const groups = { base: WEAKNESSES, void: VOID_WEAKNESSES, chytrids: CHYTRID_WEAKNESSES,
        carnomorphAdaptations: CARNOMORPH_ADAPTATIONS, carnomorphMutations: CARNOMORPH_MUTATIONS };
    const missing = [];
    for (const [group, table] of Object.entries(groups)) {
        for (const key of Object.keys(table || {})) if (!literal(key)) missing.push(group + '.' + key);
    }
    assert.deepEqual(missing, [], 'cards that would do nothing: ' + missing.join(', '));
});

test('WIRE-04: every Event card effect is named in the engine', () => {
    const groups = { base: EVENT_CARDS, original: ORIGINAL_EVENT_CARDS, voidseeders: VOID_EVENT_CARDS, chytrids: CHYTRID_EVENT_CARDS };
    const missing = [];
    for (const [group, cards] of Object.entries(groups)) {
        for (const card of cards || []) {
            const key = card.effect || card.id;
            if (!literal(key)) missing.push(group + '.' + key);
        }
    }
    assert.deepEqual(missing, [], 'events that would do nothing: ' + missing.join(', '));
});
