// icons-ui.test.mjs — the presentation layer the table actually looks at:
//   * emoji are shown as typed: the hand-drawn swap was rolled back at the table's request,
//   * an empty hand offers «Спасовать» in the hand's place,
//   * a mutation card is chosen by its picture, in the centred card window,
//   * the infected / clean halves are coloured,
//   * the 3D labels and the die faces draw their marks instead of typing a symbol.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ICONS, EM_ALIASES, iconize, ic } from '../client/icons.mjs';
import { bagTokenGlyph } from '../shared/bag-tokens.mjs';
import { createGame } from '../shared/engine/setup.mjs';
import { run } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';
import { CARNOMORPH_MUTATIONS } from '../shared/data/carnomorphs.mjs';
import { mutationOptions } from '../shared/engine/carnomorphs.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.join(HERE, '..');
const APP = fs.readFileSync(path.join(ROOT, 'client', 'app.js'), 'utf8');
const CSS = fs.readFileSync(path.join(ROOT, 'client', 'style.css'), 'utf8');
const SCENE = fs.readFileSync(path.join(ROOT, 'client', 'scene3d.js'), 'utf8');
const DICE = fs.readFileSync(path.join(ROOT, 'client', 'dice.js'), 'utf8');
const VIEW = fs.readFileSync(path.join(ROOT, 'shared', 'view.mjs'), 'utf8');

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu;

test('the client shows the emoji as typed: nothing swaps them on render', () => {
    // The drawn icon set lived in icons.mjs and rewrote every text node of the table. It is off: the
    // table asked for its emoji back, so drawIcons() is a no-op and the safety-net observer is gone.
    assert.ok(!/watchIcons/.test(APP), 'the observer is not wired into the client');
    assert.ok(!/iconizeDom/.test(APP), 'no text node is rewritten');
    assert.match(APP, /function drawIcons\(\) \{ \/\* no-op: system emoji are shown as authored \*\/ \}/);
    assert.ok((APP.match(/drawIcons\(/g) || []).length >= 3, 'the call sites stay: one entry point, not five');
    // rules text and the client may hold emoji freely again — no map has to cover them
    assert.match(APP, /🎒 Рюкзак/);
    assert.match(APP, /🧬 Мутация/);
});

test('the turret is drawn as a turret, not as a toy pistol', () => {
    // The room hover said «🔫 турель»: a pistol emoji is a small arm held in a hand, and a turret is a
    // gun bolted to the deck. The gun on the tripod in the drawn set replaces it, and the emoji alias
    // points at it, so a stray 🔫 anywhere on the table becomes the same picture.
    const turret = ic('turret');
    assert.ok(turret.length > 200, 'иконка турели нарисована');
    assert.ok(turret.startsWith('<svg class="gi"'), 'это иконка набора, а не эмодзи');
    assert.ok(!EMOJI.test(turret), 'в иконке нет эмодзи');
    EMOJI.lastIndex = 0;
    assert.ok(turret.split('<path').length >= 5, 'трипод, корпус и стволы — это несколько линий');
    assert.equal(EM_ALIASES['🔫'], 'turret', 'пистолетный эмодзи ведёт к турели');
    assert.ok(!ICONS.pistol, 'игрушечного пистолета в наборе больше нет');
    // the hover uses the drawn icon; no pistol emoji is left next to the word «турель»
    assert.match(APP, /if \(turret\) flags\.push\(ic\('turret'\) \+ ' турель'/);
    assert.ok(!/flags\.push\('🔫 турель/.test(APP), 'в подсказке комнаты не осталось пистолета');
    // a weapon carried by a character keeps its own mark: that pistol is in a hand, not on the deck
    assert.match(APP, /ITEMS\[i\.item\]\.weapon \? '🔫'/);
    for (const name of ['Лаборатория', 'Управление системой оповещения']) {
        assert.ok(iconize('🔫 ' + name) === turret + ' ' + name, 'текст с эмодзи получает нарисованную турель');
    }
});

test('an empty hand shows the pass button in the hand s place', () => {
    assert.match(APP, /if \(!me\.hand\.length\) \{/);
    assert.match(APP, /id="handPass"/);
    assert.match(APP, /act\(\{ action: 'pass' \}\)/);
    assert.match(CSS, /#hand \.hand-pass/);
});

test('mutation cards are chosen by their picture with both halves coloured', () => {
    const opts = mutationOptions(Object.keys(CARNOMORPH_MUTATIONS).slice(0, 2));
    for (const o of opts) {
        assert.match(o.art, /^carnomorph\/mutation\//);
        assert.equal(o.infected, CARNOMORPH_MUTATIONS[o.id].infected);
        assert.equal(o.clean, CARNOMORPH_MUTATIONS[o.id].clean);
    }
    // the client routes any picture choice to the centred picker and prints the halves
    assert.match(APP, /const cardOpts = pr\.options\.filter\(o => o\.art\);/);
    assert.match(APP, /class="ip-halves"><span class="inf">ЗАРАЖЁН<\/span>/);
    assert.match(CSS, /\.inf \{ color: #e2604f; \}/);
    assert.match(CSS, /\.clean \{ color: #6fd08a; \}/);
});

test('the canvas layers draw their marks instead of typing a device glyph', () => {
    // A DOM text node can carry an emoji; a 3D label or a die face cannot, so those two files must
    // not carry a single symbol from the emoji ranges at all.
    for (const [name, src] of [['scene3d.js', SCENE], ['dice.js', DICE]]) {
        assert.deepEqual([...new Set(src.match(EMOJI) || [])], [], name + ' still types a glyph');
    }
    assert.match(SCENE, /ранения: ' \+ it\.hits/, 'wounds are spelled out on the label');
    assert.match(DICE, /function paintCross\(ctx, cx, cy, r, color\)/);
    assert.match(DICE, /paintCross\(ctx, 64, 66, 34, '#f7f2ea'\)/);
});

test('the dormant icon set is intact, so it can be switched back on with one line', () => {
    assert.ok(Object.keys(ICONS).length > 50, 'the drawings are still there');
    for (const [emoji, name] of Object.entries(EM_ALIASES)) assert.ok(ICONS[name], emoji + ' → ' + name);
    assert.match(iconize('Огонь 🔥'), /<svg class="gi"/);
    assert.equal(ic('flame'), ICONS.flame);
});

/** A finale with one chytrid-spored character — the prompt that shows the spore verdict. */
function chytridFinale() {
    const s = createGame({ rules: 'original', enemySet: 'chytrids', seed: 'spore-icon', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }, { name: 'Борис', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    const regular = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 2);
    p.hand = []; p.deck = [...regular, 'contam#final-a', 'contam#final-b']; p.discard = [];
    s.secret.contamInfected['contam#final-a'] = true;
    p.chySpore = true;
    for (const player of s.players) { player.objectives = [player.objectives[0]]; player.objective = player.objectives[0]; }
    s.queue.push({ op: 'game.end' }); run(s);
    return s;
}

test('the chytrid spore is drawn by the game, not typed as a mushroom', () => {
    // the verdict names a glyph, and that glyph is a real drawing on the set's 24×24 grid
    assert.match(VIEW, /icon: 'spore'/);
    assert.ok(ICONS.spore, 'the spore is part of the icon set');
    assert.match(ICONS.spore, /<svg class="gi gi-spore" viewBox="0 0 24 24"/);
    assert.ok(!/🍄/.test(ICONS.spore), 'no mushroom inside the spore');
    assert.match(CSS, /\.gi-spore \{ stroke: var\(--green\); \}/, 'the spore keeps its own colour');
    assert.match(CSS, /\.final-verdict-ico \.gi \{ width: 34px; height: 34px; \}/, 'it fills the emoji box');
    // the client renders a glyph key as SVG and still shows emoji (and the ☣ fallback) as text
    assert.match(APP, /\(ic\(par\.icon\) \|\| esc\(par\.icon \|\| '☣'\)\)/);

    const v = viewFor(chytridFinale(), 1).prompt;
    assert.equal(v.parasite.label, 'Спора хитрида');
    assert.equal(v.parasite.value, 'есть');
    assert.equal(v.parasite.icon, 'spore', 'the card asks for the drawn spore');
    assert.match(ic(v.parasite.icon), /<svg class="gi gi-spore"/, 'and the client can resolve it');
});

test('the red and blue Metagorgers are drawn, not a bare coloured circle', () => {
    // Both tokens are the same hand-drawn grub — hunched body, six legs, fanged maw — and only the
    // colour of its stroke tells the two prints apart.
    for (const [key, cls] of [['metagorgerRed', 'gi-metagorger-red'], ['metagorgerBlue', 'gi-metagorger-blue']]) {
        assert.ok(ICONS[key], key + ' is part of the icon set');
        assert.match(ICONS[key], new RegExp('<svg class="gi gi-metagorger ' + cls + '" viewBox="0 0 24 24"'));
        assert.ok(!/🔴|🔵/.test(ICONS[key]), key + ' draws its own shape');
        assert.ok(ICONS[key].split('<path').length > 8, key + ' is a full creature, not a dot');
    }
    assert.notEqual(ICONS.metagorgerRed, ICONS.metagorgerBlue, 'the two prints are told apart by colour');
    assert.match(CSS, /\.gi-metagorger-red \{ stroke: #e05252; color: #e05252; \}/);
    assert.match(CSS, /\.gi-metagorger-blue \{ stroke: #5b9cf0; color: #5b9cf0; \}/);
    // the bag knows which tokens have a drawing of their own
    assert.equal(bagTokenGlyph('redMetagorger'), 'metagorgerRed');
    assert.equal(bagTokenGlyph({ type: 'blueMetagorger', value: 2 }), 'metagorgerBlue');
    assert.equal(bagTokenGlyph('adult'), null, 'the rest keep their own picture');
});

test('the chytrid marks are drawn: no green dot that reads as a green room, no mushroom for the outgrowth', () => {
    // Two complaints from the table. First: the spore flag was 🟢, which is exactly the dot that marks
    // a green Room on the same tooltip. Second: the outgrowth token was 🍄, the picture of the Deathcap
    // figure. Both are drawings of this set now, and they are all stroke outlines, so none of them can
    // be mistaken for a filled colour dot.
    assert.ok(!APP.includes('🟢 споры') && !APP.includes('🟢 спора'), 'no green dot for chytrid spores');
    assert.ok(!APP.includes('🍄 мицелий'), 'no mushroom for the mycelium');
    assert.match(APP, /flags\.push\(ic\('spore'\) \+ ' споры'\)/);
    assert.match(APP, /flags\.push\(ic\('mycelium'\) \+ ' мицелий'\)/);
    assert.match(APP, /<span class="tag green">' \+ ic\('spore'\) \+ ' спора/, 'the spore tag on a character');
    // The outgrowth token is the one the user pointed at twice: first it was the 🍄 emoji, then a lumpy
    // head on a bent stalk that still read as a mushroom. It is a lump of the colony's own moss on the
    // deck now, with the next spores lifting off it — no even cap over a straight stem, because that
    // shape belongs to the Deathcap.
    assert.equal(bagTokenGlyph('stinkhorn'), 'outgrowth');
    assert.equal(bagTokenGlyph({ type: 'stinkhorn', value: 1 }), 'outgrowth');
    const out = ICONS.outgrowth;
    assert.ok(out, 'the outgrowth is part of the icon set');
    assert.match(out, /<svg class="gi gi-outgrowth" viewBox="0 0 24 24"/);
    assert.ok(!/🍄|蘑菇/.test(out), 'no mushroom inside the outgrowth');
    assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(out), 'the drawing is made of paths, not a typed picture');
    // a ground line, the lump sitting on it, and spores in the air around it
    assert.match(out, /d="M3\.6 20\.5h16\.8"/, 'the deck it sits on');
    assert.ok(out.split('<path').length >= 3, 'the lump is drawn, not implied');
    assert.ok(out.split('<circle').length >= 4, 'and its spores are in the air, not in a cap');
    // The mycelium mat gets its own drawing too, so the mushroom is gone from the room flags entirely.
    assert.match(ICONS.mycelium, /<svg class="gi gi-mycelium" viewBox="0 0 24 24"/);
    assert.notEqual(ICONS.outgrowth, ICONS.mycelium, 'a growth and the mat it leaves are different pictures');
    assert.notEqual(ICONS.outgrowth, ICONS.spore);
    assert.match(CSS, /\.gi-outgrowth, \.gi-mycelium \{ stroke: var\(--green\); \}/);
    // Both are stroke-only outlines: a filled dot would still be a green Room.
    for (const key of ['spore', 'outgrowth', 'mycelium', 'deathcap']) {
        assert.ok(!/fill="(?!none)/.test(ICONS[key]), key + ' is an outline, not a filled dot');
    }
});

test('the Deathcap token is drawn, not the red mushroom the system font picked', () => {
    // «🍄 Шляпка» on the bag: the mushroom emoji comes out as a small red-capped mushroom on Windows,
    // so the table saw a red mushroom where its own Chytrid token should have been. The token is a
    // drawing of this set now — an even spotted cap over a flared stem, in the Chytrid purple.
    const BAG = fs.readFileSync(path.join(ROOT, 'shared', 'bag-tokens.mjs'), 'utf8');
    assert.ok(!/🍄/.test(BAG.replace(/^\s*\/\/.*$/gm, '')), 'the bag types no mushroom anywhere');
    assert.equal(bagTokenGlyph('deathcap'), 'deathcap');
    assert.equal(bagTokenGlyph({ type: 'deathcap', value: 2 }), 'deathcap');
    const cap = ICONS.deathcap;
    assert.ok(cap, 'the Deathcap is part of the icon set');
    assert.match(cap, /<svg class="gi gi-deathcap" viewBox="0 0 24 24"/);
    assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(cap), 'a drawing, not a typed picture');
    // a cap with spots, the gills line under it, and a stem reaching the ground: the Deathcap's shape
    assert.ok(cap.split('<circle').length >= 4, 'the cap carries its spots');
    assert.match(cap, /d="M6\.6 13\.1h10\.8"/, 'the gills line under the cap');
    assert.notEqual(cap, ICONS.outgrowth, 'the Deathcap and the outgrowth are different creatures');
    assert.ok(!ICONS.mushroom, 'the flat mushroom glyph is gone with the emoji that used it');
    assert.equal(EM_ALIASES['🍄'], 'deathcap', 'a legacy text with the emoji resolves to the Deathcap drawing');
    assert.match(CSS, /\.gi-deathcap \{ stroke: var\(--purple\); \}/, 'a purple Chytrid token, not a red mushroom');
});
