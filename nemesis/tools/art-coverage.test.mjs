// ART-01..05 — every card and item resolves to an existing illustration in client/art.
// The resolvers below mirror client/cards.js (lists and aliases are parsed out of its source,
// so the test follows the wiring the client actually ships).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHARACTERS, ITEMS, FIELD_DATA } from '../shared/data/cards.mjs';
import { ORIGINAL_CHARACTERS } from '../shared/data/original-characters.mjs';

const src = readFileSync(fileURLToPath(new URL('../client/cards.js', import.meta.url)), 'utf8');
const grabArr = n => eval(src.match(new RegExp('const ' + n + ' = (\\[[\\s\\S]*?\\]);'))[1]);
const grabObj = n => eval('(' + src.match(new RegExp('const ' + n + ' = (\\{[\\s\\S]*?\\});'))[1] + ')');
const ART_DECKS = grabObj('ART_DECKS'), ART_FIELD = grabArr('ART_FIELD'), ART_ITEMS = grabArr('ART_ITEMS');
const ART_EVENTS = grabArr('ART_EVENTS'), ART_ATTACK = grabArr('ART_ATTACK');
const ORIGINAL_EVENT_ART = grabArr('ORIGINAL_EVENT_ART'), ORIGINAL_ATTACK_ART = grabArr('ORIGINAL_ATTACK_ART');
const CHY_EVENT_ART_ALIAS = grabObj('CHY_EVENT_ART_ALIAS'), CHY_ATTACK_ART_ALIAS = grabObj('CHY_ATTACK_ART_ALIAS');
const RX_CARNO_ATTACK_ART = grabObj('RX_CARNO_ATTACK_ART');
const ART_ITEM_ALIAS = grabObj('ART_ITEM_ALIAS');
const artExists = rel => existsSync(fileURLToPath(new URL('../client/art/' + rel, import.meta.url)));

function crewCard(rules, owner, key) {
    if (rules === 'original' && ORIGINAL_CHARACTERS[owner] && ORIGINAL_CHARACTERS[owner].cards[key]) return ORIGINAL_CHARACTERS[owner].cards[key];
    const ch = CHARACTERS[owner];
    return ch && ch.cards[key] ? ch.cards[key] : null;
}
function cardArt(rules, cardId) {
    const [owner, key] = cardId.split('#')[0].split('.');
    if (owner === 'field') return ART_FIELD.includes(key) ? 'field/' + key + '.jpg' : null;
    const list = ART_DECKS[owner]; if (!list) return null;
    const d = crewCard(rules, owner, key);
    const alt = { repairs: 'fastRepairs', fastRepairs: 'repairs', basicRepairs: 'repairs' };
    for (const k of [d && d.art, key, alt[(d && d.art) || key]]) if (k && list.includes(k)) return owner + '/' + k + '.jpg';
    if (d && d.art) for (const [o, l] of Object.entries(ART_DECKS)) if (l.includes(d.art)) return o + '/' + d.art + '.jpg';
    return null;
}
const itemArt = key => { const k = ART_ITEM_ALIAS[key] || key; return ART_ITEMS.includes(k) ? 'items/' + k + '.jpg' : null; };
function eventArt(id) {
    const o = /^origEv(\d+)$/.exec(String(id));
    if (o && ORIGINAL_EVENT_ART[Number(o[1])]) return 'events/' + ORIGINAL_EVENT_ART[Number(o[1])] + '.jpg';
    if (/^chyEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'chytrids/event/' + (CHY_EVENT_ART_ALIAS[id] || id) + '.jpg';
    if (/^voidEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'voidseeders/event/' + id + '.jpg';
    if (/^carnoEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'carnomorph/event/' + id + '.jpg';
    if (/^rxEvent(?:[1-9]|1[0-9]|20)$/.test(id)) return 'carnomorph/redux/event/' + id + '.jpg';
    return ART_EVENTS.includes(id) ? 'events/' + id + '.jpg' : null;
}
function attackArt(id) {
    const o = /^origAtk(\d+)$/.exec(String(id));
    if (o && ORIGINAL_ATTACK_ART[Number(o[1])]) return 'attack/' + ORIGINAL_ATTACK_ART[Number(o[1])] + '.jpg';
    if (/^chyAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'chytrids/attack/' + (CHY_ATTACK_ART_ALIAS[id] || id) + '.jpg';
    if (/^voidAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'voidseeders/attack/' + id + '.jpg';
    if (/^carnoAttack(?:[1-9]|1[0-9]|20)$/.test(id)) return 'carnomorph/attack/' + id + '.jpg';
    const rx = /^rxAtk-([a-zA-Z]+)-\d+$/.exec(String(id));
    if (rx) {
        const shared = RX_CARNO_ATTACK_ART[rx[1]];
        return shared ? 'carnomorph/attack/' + shared + '.jpg' : 'carnomorph/redux/attack/' + rx[1] + '.jpg';
    }
    const k = String(id).replace(/\d+$/, '');
    return ART_ATTACK.includes(k) ? 'attack/' + k + '.jpg' : null;
}

test('ART-01 every character card (Redux and original decks) resolves to an existing illustration', () => {
    const missing = [];
    for (const rules of ['redux', 'original']) {
        const sets = rules === 'redux' ? CHARACTERS : ORIGINAL_CHARACTERS;
        for (const [cid, ch] of Object.entries(sets))
            for (const key of Object.keys(ch.cards)) {
                const rel = cardArt(rules, cid + '.' + key);
                if (!rel || !artExists(rel)) missing.push(rules + ':' + cid + '.' + key + ' -> ' + rel);
            }
    }
    assert.deepEqual(missing, []);
});

test('ART-02 every item resolves to an existing illustration', () => {
    const missing = Object.keys(ITEMS).filter(k => { const rel = itemArt(k); return !rel || !artExists(rel); });
    assert.deepEqual(missing, [], 'items without art: ' + missing.join(', '));
});

test('ART-03 every numbered event/attack/panic deck resolves to an existing illustration', () => {
    const missing = [];
    const check = (label, rel) => { if (!rel || !artExists(rel)) missing.push(label + ' -> ' + rel); };
    for (let i = 1; i <= 20; i++) {
        check('origEv' + i, eventArt('origEv' + i));
        check('origAtk' + i, attackArt('origAtk' + i));
        for (const p of ['chyEvent', 'voidEvent', 'carnoEvent', 'rxEvent']) check(p + i, eventArt(p + i));
        for (const p of ['chyAttack', 'voidAttack', 'carnoAttack']) check(p + i, attackArt(p + i));
        check('voidPanic' + i, 'voidseeders/panic/voidPanic' + i + '.jpg');
    }
    for (const e of ['bash', 'bite', 'devour', 'miss', 'regurgitate', 'slash', 'spawn', 'whiplash'])
        check('rxAtk-' + e, attackArt('rxAtk-' + e + '-0'));
    for (const k of Object.keys(FIELD_DATA)) check('field:' + k, cardArt('redux', 'field.' + k));
    assert.deepEqual(missing, []);
});

test('ART-05 Redux Carnomorph attacks reuse the ordinary illustrations of the same printed paintings', () => {
    assert.deepEqual(RX_CARNO_ATTACK_ART, {
        bash: 'carnoAttack3', bite: 'carnoAttack9', devour: 'carnoAttack5',
        regurgitate: 'carnoAttack1', slash: 'carnoAttack18', spawn: 'carnoAttack7', whiplash: 'carnoAttack13',
    });
    // «Укус» Redux and «Укус» of the ordinary Carnomorphs are the same card on the printed sheets: one art.
    assert.equal(attackArt('rxAtk-bite-0'), attackArt('carnoAttack9'));
    assert.equal(attackArt('rxAtk-bite-3'), 'carnomorph/attack/carnoAttack9.jpg');
    for (const [effect, ordinary] of Object.entries(RX_CARNO_ATTACK_ART))
        assert.equal(attackArt('rxAtk-' + effect + '-0'), 'carnomorph/attack/' + ordinary + '.jpg', effect);
    // MISS has no ordinary counterpart on the printed sheet and keeps its Redux illustration.
    assert.equal(attackArt('rxAtk-miss-0'), 'carnomorph/redux/attack/miss.jpg');
});

test('ART-04 the formerly blank cards borrow their already-painted illustrations', () => {
    assert.equal(cardArt('original', 'pilot.oldFriend'), 'pilot/piloting.jpg');
    assert.equal(cardArt('original', 'scientist.accessDenied'), 'scientist/computerSkills.jpg');
    assert.equal(cardArt('original', 'scout.suppressingFire'), 'soldier/coveringFire.jpg');
    assert.equal(cardArt('original', 'bounty.aimedShot'), 'soldier/forcingFire.jpg');
    assert.equal(itemArt('craftFlamethrower'), 'items/flamethrower.jpg');
    assert.equal(itemArt('craftTaser'), 'items/taser.jpg');
    assert.equal(itemArt('craftMolotov'), 'items/reagent.jpg');
    assert.equal(itemArt('craftAntidote'), 'items/needleGun.jpg');
});
