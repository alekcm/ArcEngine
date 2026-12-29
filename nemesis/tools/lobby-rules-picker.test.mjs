// lobby-rules-picker.test.mjs — the ruleset buttons in the lobby are buttons, not essays.
//   node --test nemesis/tools/lobby-rules-picker.test.mjs
// Each of the two rules was sold with a small line under its name («Игра 2018 года · пять чужих ·
// дополнения точно по их книгам» / «Обновлённые правила · только Чужие Redux, без дополнений») and a
// paragraph under the pair of them, which spelled out the dice, the weaknesses and the packs. The
// table asked for the names only, so the picker is two labelled buttons and nothing else — the choice
// still has to work, and the ruleset still has to drive the rest of the settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = p => fs.readFileSync(new URL('../client/' + p, import.meta.url), 'utf8');
const html = read('index.html');
const css = read('style.css');
const app = read('app.js');

const picker = html.slice(html.indexOf('<div id="rulesPick"'), html.indexOf('<div class="row"><label>Набор врагов</label>'));

test('LOBBY-01: the rules buttons carry their names and nothing else', () => {
    assert.ok(picker.length > 0, 'the rules picker is still in the lobby');
    assert.match(picker, /<b>Оригинальные правила<\/b>/);
    assert.match(picker, /<b>Правила Redux<\/b>/);
    assert.doesNotMatch(picker, /<small>/, 'no description on the buttons');
    assert.doesNotMatch(picker, /Игра 2018 года|Обновлённые правила|пять чужих/, 'the sales pitch is gone');
    // Both buttons stay real radio buttons, so the keyboard and the host lock keep working.
    assert.equal((picker.match(/class="rules-opt"/g) || []).length, 2);
    assert.match(picker, /data-rules="original" role="radio"/);
    assert.match(picker, /data-rules="redux" role="radio"/);
});

test('LOBBY-02: nothing explains the rulesets under the buttons either', () => {
    assert.ok(!html.includes('rulesHint'), 'the paragraph under the picker is gone from the page');
    assert.ok(!app.includes('rulesHint'), 'and nothing writes into it any more');
    assert.ok(!app.includes('Оригинальные правила: пять чужих'), 'the original rules blurb is gone');
    assert.ok(!app.includes('Правила Redux: Чужие Redux'), 'the Redux rules blurb is gone');
    assert.ok(!css.includes('#rulesHint'), 'no orphan style for it');
    assert.ok(!/\.rules-opt small/.test(css), 'no orphan style for the button descriptions');
    // The picker still drives the lobby: the chosen ruleset is read from the settings and applied.
    assert.match(app, /for \(const el of document\.querySelectorAll\('#rulesPick \.rules-opt'\)\)/);
    assert.match(app, /const rules = L\.settings\.rules \|\| 'redux';/);
    assert.match(app, /enemySetsFor\(rules\)/, 'the enemy sets still follow the chosen ruleset');
    // The section heading itself is a label, not a description, and stays.
    assert.match(html, /<div class="rules-title">ПРАВИЛА ИГРЫ<\/div>/);
});
