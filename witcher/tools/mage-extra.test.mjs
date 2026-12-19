import test from 'node:test';
import assert from 'node:assert/strict';
import { MAGE_EXTRA } from '../shared/data/mage-extra-data.mjs';
import { CARDS, MONSTER } from '../shared/engine/util.mjs';
import { linkIndex } from '../shared/engine/fight.mjs';
import { monsterText } from '../shared/monster-text.mjs';
import { existsSync, readFileSync } from 'node:fs';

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
    assert.equal(monsterText(MONSTER['MON-26'].trophy, true), 'Один раз за битву: если в вашей колоде нет карт, увеличьте свой уровень энергии на 3.');
    assert.equal(monsterText(MONSTER['MON-26'].trophy, false), MONSTER['MON-26'].trophy);
});


test('пять серых карт: цвет, особые тексты и связи соответствуют оригиналу', () => {
    for (const c of MAGE_EXTRA) {
        assert.equal(c.color, 'grey', c.id);
        assert.equal(c.terrain, 'joker', c.id);
        assert.ok(c.illustratedExtra && c.text, c.id);
    }
    const ordinaryLink = { links: [{ color: 'blue', fx: {} }] };
    assert.equal(linkIndex(ordinaryLink, CARDS['M-COUNTER-ATTACK-01']), -1);
    assert.equal(linkIndex(ordinaryLink, CARDS['M-ULMA-AVALANCHE-01']), 0);
    assert.ok(existsSync(new URL('../client/assets/cards/frame-grey.webp', import.meta.url)));
    const cards = readFileSync(new URL('../client/cards.js', import.meta.url), 'utf8');
    const styles = readFileSync(new URL('../client/style.css', import.meta.url), 'utf8');
    assert.match(cards, /c\.illustratedExtra \? `<div class="extra-text">\$\{esc\(c\.text\)\}/);
    assert.match(styles, /\.card\.action\.mage-card \.extra-text \{[^}]*overflow: hidden;/);
    assert.match(styles, /\.card\.action\.mage-card\[data-id\^="M-CHAOS-CONTROL"\] \.extra-text \{ font-size: 17px/);
    assert.doesNotMatch(styles, /\.card\.action\.mage-card \.face \.frame \{\s*filter:/);
    assert.match(cards, /dice: c\.special === 'chaosControl'/);
    assert.match(cards, /GLYPH_SVG\.energy\(\)/);
});
