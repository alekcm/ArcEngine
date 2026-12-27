import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SCHOOLS, MAGE_GLYPH_NAME } from '../shared/data/rules-data.mjs';
import { MONSTERS, LEGENDS } from '../shared/data/gen-data.mjs';
import { MON_PANEL, monsterBox } from './monster-layout.mjs';

const client = new URL('../client/', import.meta.url);
const has = p => existsSync(new URL(p, client));
test('supplied model textures, school markers, and ship are available', () => {
    for (const id of Object.keys(SCHOOLS)) {
        assert.ok(has(`assets/models/w-${id}.jpg`), id);
        assert.ok(has(`assets/tokens/${id}.png`), id);
    }
    for (const m of MONSTERS) assert.ok(has(`assets/models/${m.id}.jpg`), m.id);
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

// Монстры: в кадре боя — только иллюстрация печатной карты. Низ иллюстрации замерен по скану
// (tools/monster-layout.mjs), иначе под монстром висела полоса пергамента с текстом способности.
test('монстры: низ иллюстрации замерен, а арт на диске обрезан ровно по нему', () => {
    const size = (file) => {
        const b = readFileSync(new URL(`art/${file}`, client));
        assert.equal(b.toString('latin1', 0, 4), 'RIFF', `${file}: webp`);
        assert.equal(b.toString('latin1', 8, 12), 'WEBP', `${file}: webp`);
        const kind = b.toString('latin1', 12, 16);
        if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
        if (kind === 'VP8L') {
            const bits = b.readUInt32LE(21);
            return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
        }
        if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
        assert.fail(`${file}: неожиданный формат WebP (${kind})`);
    };
    for (const m of MONSTERS) {
        const edge = MON_PANEL[m.id];
        assert.ok(edge, `${m.id}: нет замера низа иллюстрации`);
        assert.ok(edge > 480 && edge < 720, `${m.id}: замер в разумных пределах (${edge})`);
        const box = monsterBox(m.id);
        assert.deepEqual([box.x, box.y, box.w, box.h], [0, 0, 579, edge - 26], `${m.id}: кадр по замеру`);
        const [w, h] = size(`${m.id}.webp`);
        assert.equal(w, 420, `${m.id}: ширина арта`);
        assert.ok(Math.abs(h - Math.round(420 * (edge - 26) / 579)) <= 2,
            `${m.id}: арт обрезан по замеру (${h} px при замере ${edge}) — перезапустить tools/art.mjs monsters`);
    }
    // Кащей — та самая карта, под которой висела полоса текста: его иллюстрация кончается выше всех.
    assert.equal(Math.min(...Object.values(MON_PANEL)), MON_PANEL['MON-29']);
});
