import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { SCHOOLS, MAGE_GLYPH_NAME } from '../shared/data/rules-data.mjs';
import { MONSTERS, LEGENDS } from '../shared/data/gen-data.mjs';

const client = new URL('../client/', import.meta.url);
const has = p => existsSync(new URL(p, client));
test('supplied model textures, school markers, and ship are available', () => {
    for (const id of Object.keys(SCHOOLS)) {
        assert.ok(has(`assets/models/w-${id}.jpg`), id);
        assert.ok(has(`assets/tokens/${id}.png`), id);
    }
    for (const m of MONSTERS.filter(m => m.id !== 'MON-31')) assert.ok(has(`assets/models/${m.id}.jpg`), m.id);
    for (const m of LEGENDS) assert.ok(has(`assets/models/${m.id}.jpg`), m.id);
    assert.ok(has('assets/models/DAGON.jpg'));
    assert.ok(has('assets/models/SHIP.jpg'));
});
test('mage runes, potion and extra card art are available', () => {
    assert.deepEqual(new Set(Object.values(MAGE_GLYPH_NAME)), new Set(['Руна Даждьбог', 'Руна Девана', 'Руна Зоря', 'Руна Марена', 'Руна Стрибог']));
    for (let i = 1; i <= 5; i++) assert.ok(has(`art/MAGE-RUNE-0${i}.jpg`));
    for (let i = 1; i <= 7; i++) assert.ok(has(`art/MAGE-POTION-0${i}.jpg`));
    for (const id of ['PORTAL', 'ULMA-AVALANCHE', 'ALZUR-LIGHTNING', 'CHAOS-CONTROL', 'COUNTER-ATTACK']) assert.ok(has(`art/M-${id}.jpg`));
});
