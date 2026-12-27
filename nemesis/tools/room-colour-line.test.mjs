// room-colour-line.test.mjs — the room tooltip names the colour of the name band ONCE.
//   node --test nemesis/tools/room-colour-line.test.mjs
// The original game prints one colour per Room (the colour of its name band), and the tooltip used to
// spell it out twice — «Комната жёлтая: 0 жёлтая» — because it printed the sentence and then the deck
// list, which is the same word again. Now the line is the colour's dot and the colour's word, plus the
// Search counter; a white Room (searchable with any deck) gets a drawn white dot and «белая».
//
// There is no browser in the suite, so the real branch is lifted out of app.js and run over the real
// ORIGINAL_ROOM_INFO / searchDecks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ORIGINAL_ROOM_INFO, ROOM_TILES, searchDecks } from '../shared/ship.mjs';

const clientFile = rel => fileURLToPath(new URL('../client/' + rel, import.meta.url));
const app = fs.readFileSync(clientFile('app.js'), 'utf8');
const css = fs.readFileSync(clientFile('style.css'), 'utf8');

const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

/** `roomSearchLine`, together with the colour tables it reads, lifted out of app.js. */
function lift() {
    const start = app.indexOf('const ROOM_COLOUR_DOT');
    const head = app.indexOf('function roomSearchLine', start);
    assert.ok(start >= 0 && head > start, 'app.js lost the room colour tables');
    const end = app.indexOf('\n}', head) + 2;
    const src = app.slice(start, end) + '\nreturn roomSearchLine;';
    return new Function('esc', 'ORIGINAL_ROOM_INFO', 'searchDecks', 'ROOM_TILES', src)(esc, ORIGINAL_ROOM_INFO, searchDecks, ROOM_TILES);
}

/** What a player reads: the markup without tags, whitespace squeezed. */
const visible = html => html.replace(/<span class="cdot"><\/span>/g, '◯').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const occurrences = (hay, needle) => hay.split(needle).length - 1;

test('ROOM-01: the colour is named once, and it is the room\'s own band', () => {
    const roomSearchLine = lift();
    for (const [tile, dot, word] of [['comms', '🟡', 'жёлтая'], ['armory', '🔴', 'красная'], ['laboratory', '🟢', 'зелёная']]) {
        assert.equal(ORIGINAL_ROOM_INFO[tile].color, word === 'жёлтая' ? 'yellow' : word === 'красная' ? 'red' : 'green', tile);
        const html = roomSearchLine(tile, { rules: 'original' }, { itemsLeft: 3 });
        const text = visible(html);
        assert.ok(!text.includes('Комната'), tile + ': the sentence wrapper is gone, got «' + text + '»');
        assert.equal(occurrences(text, word), 1, tile + ': the colour is printed exactly once, got «' + text + '»');
        assert.ok(text.startsWith(dot), tile + ': the line opens with the colour dot, got «' + text + '»');
        assert.ok(text.includes('· предметов: 3'), tile + ': the Search counter is still there, got «' + text + '»');
    }
});

test('ROOM-02: a white room shows a white circle and the word «белая»', () => {
    const roomSearchLine = lift();
    const html = roomSearchLine('cabins', { rules: 'original' }, { itemsLeft: 2 });
    assert.ok(/<span class="cdot"><\/span> белая/.test(html), 'a drawn white dot and «белая», got «' + html + '»');
    assert.match(css, /#roomInfo \.cdot \{[^}]*background: #fff/, 'the white dot is a filled white circle');
    assert.ok(!html.includes('любая колода'), 'the deck list is what repeated the colour, it is gone');
    const text = visible(html);
    assert.equal(occurrences(text, 'белая'), 1, '«белая» once, got «' + text + '»');
});

test('ROOM-03: a room that cannot be searched says so, and no colour leaks into it', () => {
    const roomSearchLine = lift();
    for (const tile of ['nest', 'contaminated']) {
        assert.equal(ORIGINAL_ROOM_INFO[tile].color, 'dark', tile + ' is a dark room');
        assert.equal(searchDecks(tile, 'original').length, 0);
        const text = visible(roomSearchLine(tile, { rules: 'original' }, {}));
        assert.equal(text, 'Поиск невозможен', tile + ': got «' + text + '»');
    }
    // The Redux ruleset keeps its item icons: they are not colour words at all.
    const redux = visible(roomSearchLine('comms', { rules: 'redux' }, {}));
    assert.match(redux, /^Предметы: /, 'the Redux line is unchanged, got «' + redux + '»');
});
