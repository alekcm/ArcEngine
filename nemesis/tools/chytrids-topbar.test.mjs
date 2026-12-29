// chytrids-topbar.test.mjs — the chytrid board in the top bar must read as words, not as a strip of
// coloured squares.
// The «Хитриды» cell used to say «наросты: ▫️ 🟩2 🟪1 · отростков на планшете: 6/8», which is the
// physical board transcribed, not an explanation: a player who does not know the expansion cannot tell
// a growth from a spore from the mycelium reserve. These checks pin the new contract — every number
// names the thing it counts, every number carries a popup that says what it does, and the totals are
// the engine's own reserves, not constants typed twice. There is no browser in the suite, so the checks
// read the shipped files and then run the real branch over a fake top bar.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createGame } from '../shared/engine/setup.mjs';
import { initChytrids, placeGerminator, returnGerminator } from '../shared/engine/chytrids.mjs';
import { CHYTRID_LIMITS, CHYTRID_WEAKNESSES } from '../shared/data/chytrids.mjs';
// The bar draws the chytrid marks (spore, outgrowth, mycelium) instead of typing a green dot, a
// mushroom and a square, so the lifted branch needs the real icon set.
import { ic } from '../client/icons.mjs';

const clientFile = rel => fileURLToPath(new URL('../client/' + rel, import.meta.url));
const app = fs.readFileSync(clientFile('app.js'), 'utf8');
const css = fs.readFileSync(clientFile('style.css'), 'utf8');

/** The «Хитриды» branch of renderTopbar, lifted out of app.js so it can be run without a page. */
function chytridCell(view) {
    const head = "    } else if (v.enemySet === 'chytrids') {";
    const i = app.indexOf(head);
    assert.ok(i >= 0, 'renderTopbar lost the chytrids branch');
    const j = app.indexOf("    } else if (v.weaknessMode) {", i);
    assert.ok(j > i, 'the chytrids branch must stay a single block before the weakness one');
    const body = app.slice(i + head.length, j).replace(/\n    \}$/, '');
    const cells = {};
    const $ = id => (cells[id] = cells[id] || { textContent: '', classList: { add() {} }, innerHTML: '' });
    const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    new Function('v', '$', 'esc', 'ic', 'CHYTRID_LIMITS', 'CHYTRID_WEAKNESSES', body)(view, $, esc, ic, CHYTRID_LIMITS, CHYTRID_WEAKNESSES);
    return cells;
}

/** Drop every <span class="ipop">…</span> block (counting nesting), leaving what the player reads. */
function visible(html) {
    let out = '', k = 0;
    for (;;) {
        const open = html.indexOf('<span class="ipop">', k);
        if (open < 0) return out + html.slice(k);
        out += html.slice(k, open);
        let depth = 0, p = open;
        const tags = /<(\/?)span[^>]*>/g;
        tags.lastIndex = open;
        for (let m; (m = tags.exec(html));) {
            depth += m[1] ? -1 : 1; p = tags.lastIndex;
            if (depth === 0) break;
        }
        k = p;
    }
}
const text = html => visible(html).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const pops = html => [...html.matchAll(/<span class="ipop">([\s\S]*?)<\/span><\/span>/g)].map(m => m[1]);

/** A fresh chytrids table, ready for the engine to be asked what it would do. */
function newGame(seed = 'chy-topbar') {
    const s = createGame({ seed, draft: false, players: [{ name: 'A', charId: 'soldier' }, { name: 'B', charId: 'scout' }] });
    s.enemySet = 'chytrids'; s.phase = 'setup'; s.queue = []; s.prompt = null; s.resume = null; s.intruders = {};
    for (const rs of Object.values(s.roomState)) rs.objects = [];
    initChytrids(s);
    return s;
}

/** A mid-game table: the track half spent, most weaknesses still sealed. */
function midGame() {
    const slots = Array.from({ length: CHYTRID_LIMITS.germinator }, (_, k) => ({
        color: k % 2 ? 'purple' : 'green',
        cube: k === 3 || k === 7 ? null : { id: k, color: k % 2 ? 'purple' : 'green', level: 1 + (k % 3) },
    }));
    return {
        enemySet: 'chytrids', chyGermSlots: slots, chyQueenSlots: [true, true, true, true, true, true, false, false],
        chySporesLeft: 12, chyMyceliumLeft: 5, chyWeaknesses: [], chyAnalyzed: { corpse: true, carcass: false, egg: false },
    };
}

test('CHY-UI-01: the coloured-square strip is gone', () => {
    assert.ok(!app.includes("' · наросты: '"), '«наросты: 🟩2 🟪1» must not come back');
    assert.ok(!app.includes('отростков на планшете'), 'the jargon label must not come back');
    assert.ok(!/chyGermSlots[\s\S]{0,200}▫️/.test(app), 'no placeholder squares for an empty slot');
});

test('CHY-UI-02: every number names what it counts, and its total is «N/M»', () => {
    const cells = chytridCell(midGame());
    const plain = text(cells.tbAdapt.innerHTML);
    for (const want of ['следующий нарост', 'отростки: 6/8', 'споры: 12/15', 'мицелий: 5/8']) {
        assert.ok(plain.includes(want), 'the bar must read «' + want + '», got «' + plain + '»');
    }
    // The germinator is named by colour and level, never by a bare square.
    assert.match(plain, /следующий нарост: зелёный, ур\. 1/);
    assert.ok(!plain.includes('🟩') && !plain.includes('🟪') && !plain.includes('▫️'), 'no coloured squares in the bar');
});

test('CHY-UI-03: the totals are the engine reserves, not typed twice', () => {
    // A fresh game must start with exactly the numbers the bar prints as «из N».
    const s = newGame();
    assert.equal(s.chySporesLeft, CHYTRID_LIMITS.spore);
    assert.equal(s.chyMyceliumLeft, CHYTRID_LIMITS.mycelium);
    assert.equal(s.chyGermSlots.length, CHYTRID_LIMITS.germinator);
    assert.equal(s.chyQueenSlots.length, CHYTRID_LIMITS.stinkhorn);
    // …and the branch reads those totals off CHYTRID_LIMITS instead of hard-coding them.
    // Each number is preceded by the drawn mark of the thing it counts.
    assert.match(app, /ic\('spore'\) \+ ' споры: ' \+ \(v\.chySporesLeft \|\| 0\) \+ '\/' \+ L\.spore/);
    assert.match(app, /ic\('mycelium'\) \+ ' мицелий: ' \+ \(v\.chyMyceliumLeft \|\| 0\) \+ '\/' \+ L\.mycelium/);
    assert.match(app, /ic\('outgrowth'\) \+ ' отростки: ' \+ queen \+ '\/' \+ L\.stinkhorn/);
});

test('CHY-UI-04: each number says what it is and what makes you lose', () => {
    const cells = chytridCell(midGame());
    const html = cells.tbAdapt.innerHTML;
    const all = pops(html).map(p => p.replace(/<[^>]+>/g, ' ')).join(' \u0000 ');
    // what it is
    assert.match(all, /Стойкость 1: столько попаданий его убивают/, 'a level is the growth\'s Toughness');
    assert.match(all, /Отростки — 6 из 8/, 'the offshoot reserve names itself');
    assert.match(all, /Споры — 12 из 15/);
    assert.match(all, /Мицелий — 5 из 8/);
    // what makes you lose
    assert.match(all, /доросший до 3, становится мицелием/, 'what a grown growth turns into');
    assert.match(all, /«Опутывание» — лёгкая рана за каждого отростка/, 'offshoots are the Entangle wounds');
    assert.match(all, /вторая спора на персонаже убьёт его/, 'the second spore kills');
    assert.match(all, /Пустой запас — корабль захвачен/, 'an empty mycelium reserve ends the game');
    // A chip is hoverable in the bar (the floating #tbPop layer), and the bar shows no dead copy.
    assert.match(html, /<span class="itag chytag">/);
    assert.match(app, /e\.target\.closest\('\.itag'\)/, 'the top bar lifts .itag content into #tbPop');
});

test('CHY-UI-04b: no fluff left in those popups', () => {
    // A player reads these mid-game: the popup answers «what is it» and «how do I lose», nothing else.
    const raw = pops(chytridCell(midGame()).tbAdapt.innerHTML);
    assert.equal(raw.length, 5, 'five chips, five popups');
    const body = html => html.replace(/<b>[\s\S]*?<\/b>/, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    for (const html of raw) {
        const text = body(html);
        assert.ok(text.length > 0, 'a popup needs a line of text');
        assert.ok(text.length <= 110, 'too long (' + text.length + '): ' + text);
        assert.ok((text.match(/[.!?](\s|$)/g) || []).length <= 2, 'at most two sentences: ' + text);
    }
    // The explanations that used to pad them are gone for good.
    const joined = raw.map(body).join(' ');
    for (const gone of ['слева направо', 'Трек наростов', 'по-прежнему получают рост', 'расти ему уже некуда',
        'ставить на корабль', 'Их ставят в отсеки и на персонажей', 'текст не знает никто']) {
        assert.ok(!joined.includes(gone), '«' + gone + '» is water: ' + gone);
    }
});

test('CHY-UI-05: an empty track and sealed weaknesses say so in words', () => {
    const v = midGame();
    v.chyGermSlots = v.chyGermSlots.map(s => ({ ...s, cube: null }));
    v.chySporesLeft = 0; v.chyMyceliumLeft = 0; v.chyQueenSlots = Array(8).fill(false);
    const plain = text(chytridCell(v).tbAdapt.innerHTML);
    assert.ok(plain.includes('уязвимости не раскрыты'), 'three sealed weaknesses are one plain sentence');
    assert.ok(plain.includes('следующий нарост: трек пуст'));
    assert.ok(plain.includes('отростки: 0/8') && plain.includes('споры: 0/15') && plain.includes('мицелий: 0/8'));
    // The popup for an empty track says what happens instead (mycelium, not «ничего»).
    const all = pops(chytridCell(v).tbAdapt.innerHTML).map(p => p.replace(/<[^>]+>/g, ' ')).join(' ');
    assert.match(all, /Следующая спора в отсеке сразу станет мицелием/);
});

test('CHY-UI-06: a growth on a room tile is a growth, not a square', () => {
    assert.match(app, /flags\.push\(ic\('outgrowth'\) \+ ' нарост: ' \+ \(rs\.chyGerm\.color === 'green' \? 'зелёный' : 'фиолетовый'\) \+ ', ур\. ' \+ rs\.chyGerm\.level\)/);
    const i = css.indexOf('#tbAdapt .chytag {');
    assert.ok(i >= 0, 'style.css must let the chips be hovered');
    assert.match(css, /\.chydot\.green \{ background: #6fce5a; \}/);
    assert.match(css, /\.chydot\.purple \{ background: #b06fdc; \}/);
    assert.ok(!css.includes('#tbPop .tbhead'), 'the track table is gone, and so is its style');
});

test('CHY-UI-12: the green things on the deck are named where they are seen', () => {
    // «Что за зелёные штуки?» — the moss and the growth sit on the floor of the room, and the room
    // hover is the only place they can be read in words. One line per mark: what it is, and what
    // loses the ship. No rules tour, no count (the topbar already carries the numbers).
    assert.match(app, /if \(rs\.chyGerm\) chyNotes\.push\('Нарост — колония хитридов в отсеке: из неё выходят отростки\.'\)/);
    assert.match(app, /if \(rs\.chyMycelium\) chyNotes\.push\('Мицелий — отсек уже захвачен: когда мицелий некуда положить, корабль потерян\.'\)/);
    assert.match(app, /if \(chyNotes\.length\) html \+= '<div class="dim">' \+ chyNotes\.join\(' '\) \+ '<\/div>';/);
    // the notes come after the flags line, so the icons stay together and the words sit under them
    const flagsAt = app.indexOf("html += '<div>' + flags.join(' · ') + '</div>';");
    const notesAt = app.indexOf('if (chyNotes.length) html += ');
    assert.ok(flagsAt > 0 && notesAt > flagsAt, 'the words follow the icons');
    // and nothing in the room hover is a rules lecture
    const body = app.slice(notesAt - 500, notesAt + 500);
    assert.ok(!/Вы можете|Не забудьте|Совет/.test(body), 'no advice, only what it is and what loses');
});

test('CHY-UI-07: the weakness names keep their rules text', () => {
    const v = midGame();
    v.chyWeaknesses = ['slowReaction', 'parasitism'];
    v.chyAnalyzed = { corpse: true, carcass: true, egg: false };
    const html = chytridCell(v).tbAdapt.innerHTML;
    assert.match(html, new RegExp(CHYTRID_WEAKNESSES.slowReaction.name));
    assert.match(html, new RegExp(CHYTRID_WEAKNESSES.parasitism.name));
    assert.match(html, /не раскрыто: яйцо/, 'what is still sealed is named by its source');
    assert.ok(!html.includes('🔒'), 'no locks: the source words carry the meaning');
});

test('CHY-UI-08: «следующий нарост» is the cube the engine really takes', () => {
    // The bar promises that the cube it names is the one that lands on the ship. The engine takes the
    // leftmost occupied slot, so a returned cube (it goes back to the right) does not jump the queue.
    const s = newGame('chy-next');
    s.chyGermSlots[0].cube = null;                    // the leftmost slot is empty
    const want = s.chyGermSlots.find(sl => sl.cube).cube;
    const room = Object.keys(s.roomState).sort().find(id => !s.roomState[id].chyGerm && !s.roomState[id].chyMycelium);
    assert.equal(placeGerminator(s, room), true);
    assert.equal(s.roomState[room].chyGerm.id, want.id, 'the named cube is the one placed');
    // A cube that comes back to the track takes the rightmost slot of its colour, so it is never next.
    const slots = Array.from({ length: CHYTRID_LIMITS.germinator }, (_, k) => ({ color: k % 2 ? 'purple' : 'green', cube: null }));
    s.chyGermSlots = slots;
    returnGerminator(s, { id: 99, color: 'green', level: 3 });
    assert.deepEqual(s.chyGermSlots.find(sl => sl.cube).cube, { id: 99, color: 'green', level: 1 });
    // …and the bar prints it as the next one.
    const v = midGame(); v.chyGermSlots = s.chyGermSlots;
    assert.match(text(chytridCell(v).tbAdapt.innerHTML), /следующий нарост: зелёный, ур\. 1/);
});

test('CHY-UI-09: «7/7», and a real gap between one entity and the next', () => {
    // A reserve is a fraction, not a sentence: «споры: 12/15» reads faster than «споры: 12 из 15».
    const plain = text(chytridCell(midGame()).tbAdapt.innerHTML);
    assert.match(plain, /отростки: 6\/8/);
    assert.match(plain, /споры: 12\/15/);
    assert.match(plain, /мицелий: 5\/8/);
    assert.ok(!plain.includes(' из '), 'no «N из M» left in the bar');
    // Every entity is its own chip and the separator carries the gap, so nothing runs together.
    assert.match(app, /const sep = '<span class="sep"> · <\/span>';/);
    const chips = [...chytridCell(midGame()).tbAdapt.innerHTML.matchAll(/<span class="itag chytag">/g)].length;
    assert.equal(chips, 5, 'the sealed-weakness line and the four counters, each in its own chip');
    const rule = css.slice(css.indexOf('#tbAdapt .chytag {'), css.indexOf('}', css.indexOf('#tbAdapt .chytag {')));
    assert.match(rule, /padding: 2px 8px/, 'a chip has a plate, so two chips do not read as one word');
    assert.match(rule, /border-radius: 7px/);
    const sepRule = css.slice(css.indexOf('#tbAdapt .sep {'), css.indexOf('}', css.indexOf('#tbAdapt .sep {')));
    assert.match(sepRule, /margin: 0 6px/, 'the gap between entities is a margin on the separator');
    assert.match(css, /#tbAdapt \.chytag:hover \{/, 'a chip answers the pointer, because it carries a popup');
});
