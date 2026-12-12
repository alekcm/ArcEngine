import test from 'node:test';
import assert from 'node:assert/strict';
import { MAGE_EXTRA } from '../shared/data/mage-extra-data.mjs';
import { CARDS } from '../shared/engine/util.mjs';

test('карты с фото: копии, цены, значки и связи транскрибированы', () => {
    assert.equal(MAGE_EXTRA.length, 24);
    assert.equal(MAGE_EXTRA.filter(c => c.name === 'Портал').length, 5);
    const ulma = MAGE_EXTRA.filter(c => c.name === 'Лавина Ульмы');
    assert.equal(ulma.length, 4);
    assert.deepEqual(ulma.map(c => c.links[0].color), ['blue', 'yellow', 'purple', 'red']);
    assert.ok(ulma.every(c => c.any && c.fx.dmg === 1 && c.fx.draw === -2 && c.links[0].fx.dmg === 1));
    const alzur = MAGE_EXTRA.filter(c => c.name === 'Молнии Альзура');
    assert.equal(alzur.length, 5);
    assert.ok(alzur.every(c => c.fx.dmg === 4 && c.fx.draw === 2 && c.special === 'energyZero'));
    const chaos = MAGE_EXTRA.filter(c => c.name === 'Контроль хаоса');
    assert.equal(chaos.length, 5);
    assert.ok(chaos.every(c => c.fx.barrier === 2 && c.special === 'chaosControl'));
    const counter = MAGE_EXTRA.filter(c => c.name === 'Контратака');
    assert.equal(counter.length, 5);
    assert.ok(counter.every(c => c.fx.draw === 2 && c.fx.energy === 2 && c.onDiscard.dmg === 2));
    for (const c of MAGE_EXTRA) assert.equal(CARDS[c.id], c);
});
