// die-order.test.mjs — the noise die answers first, the exploration token after it.
//
// The engine turns the room's exploration token over while it walks the character in, and only then
// rolls the die for that entry (the client learns both in one breath). Showing the token on arrival
// meant the table read which token was drawn while the die was still tumbling — the complaint that
// outlived the first fix, because nothing on the client actually waited for the die:
//   * the 3D flip of the room was held under the ORIGINAL rules only, so in Redux the token turned
//     over under the die;
//   * the «Жетон исследования: …» banner was never held at all — it appeared on the message that
//     carried the roll, ~2 seconds before the die left the table.
// Both now hang off one gate: `die.isVisible()`. The queue itself lives in client/banner-queue.mjs and
// is tested here as a unit; the wiring in app.js and the flip in scene3d.js are pinned by reading the
// shipped files (there is no browser in the suite).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeBannerQueue } from '../client/banner-queue.mjs';

const clientFile = rel => fileURLToPath(new URL('../client/' + rel, import.meta.url));
const app = fs.readFileSync(clientFile('app.js'), 'utf8');
const scene = fs.readFileSync(clientFile('scene3d.js'), 'utf8');
const css = fs.readFileSync(clientFile('style.css'), 'utf8');

/** A queue wired to a die that this test can pick up and put down. */
function rig(onTable) {
    const shown = [];
    const q = makeBannerQueue(text => shown.push(text));
    let die = onTable;
    q.setGate(() => die);
    return { q, shown, dieGone() { die = false; }, dieBack() { die = true; } };
}

test('DIE-01: while the die is on the table the token banner waits', () => {
    const t = rig(true);
    assert.equal(t.q.push('Жетон исследования: Опасность'), false, 'not shown yet');
    assert.deepEqual(t.shown, []);
    assert.equal(t.q.size, 1);
    t.q.flush();                                  // asked to flush, but the die is still there
    assert.deepEqual(t.shown, []);
    assert.equal(t.q.size, 1, 'still waiting');
    t.dieGone();
    assert.equal(t.q.flush(), true);
    assert.deepEqual(t.shown, ['Жетон исследования: Опасность']);
    assert.equal(t.q.size, 0, 'the queue is empty once it has spoken');
});

test('DIE-02: with no die on the table the banner is immediate', () => {
    const t = rig(false);
    assert.equal(t.q.push('Жетон исследования: Тишина'), true);
    assert.deepEqual(t.shown, ['Жетон исследования: Тишина']);
    assert.equal(t.q.flush(), false, 'nothing waited, so the flush is a no-op');
});

test('DIE-03: two tokens in one breath arrive in order, on one line', () => {
    const t = rig(true);
    t.q.push('Жетон исследования: Пожар');
    t.q.push('Жетон исследования: Неисправность');
    t.dieGone();
    t.q.flush();
    assert.deepEqual(t.shown, ['Жетон исследования: Пожар · Жетон исследования: Неисправность']);
});

test('DIE-04: the client sends the token banner through that queue, never straight to the screen', () => {
    assert.match(app, /const exploreBanners = makeBannerQueue\(\(text, tone\) => showCenterTurnBanner\(text, tone\)\);/);
    assert.match(app, /exploreBanners\.setGate\(\(\) => !!\(dice && dice\.isVisible\(\)\)\)/,
        'the gate is the die on screen, and nothing else');
    assert.match(app, /exploreBanners\.push\('Жетон исследования: ' \+ explorationTokenLabel\(en\.token\), tone\)/);
    assert.ok(!app.includes("showCenterTurnBanner('Жетон исследования: '"),
        'the banner must not be shown on arrival: that is what put the token before the die');
});

test('DIE-08: the «Опасность» token banner is yellow, so a cancelled roll does not look broken', () => {
    // Under both rulesets the danger token turns the noise roll over itself: the die either never
    // leaves the table or is forced to its Danger face. A plain banner read as «the roll did not
    // happen», i.e. as a bug, so the token that cancels a roll is painted the noise yellow.
    const t = rig(true);
    t.q.push('Жетон исследования: Опасность', 'danger');
    assert.deepEqual(t.shown, [], 'the tone does not break the die gate');
    t.dieGone();
    t.q.flush();
    assert.deepEqual(t.shown, ['Жетон исследования: Опасность'], 'the text is still the token name');
    // what the queue hands the screen
    const shown = [];
    const q = makeBannerQueue((text, tone) => shown.push([text, tone]));
    q.push('Жетон исследования: Опасность', 'danger');
    q.push('Жетон исследования: Тишина', 'quiet');
    assert.deepEqual(shown, [['Жетон исследования: Опасность', 'danger'], ['Жетон исследования: Тишина', 'quiet']]);
    // when several waited, the strongest tone wins the one line
    const mixed = [];
    const q2 = makeBannerQueue((text, tone) => mixed.push([text, tone]));
    let shut = true;
    q2.setGate(() => shut);
    q2.push('Жетон исследования: Пожар');
    q2.push('Жетон исследования: Опасность', 'danger');
    q2.push('Жетон исследования: Тишина', 'quiet');
    shut = false;
    q2.flush();
    assert.equal(mixed.length, 1);
    assert.equal(mixed[0][0], 'Жетон исследования: Пожар · Жетон исследования: Опасность · Жетон исследования: Тишина');
    assert.equal(mixed[0][1], 'danger', 'yellow outranks the quieter tones');
    // the client reads the effect off the token and passes it on
    assert.match(app, /const effect = en\.token && typeof en\.token === 'object' \? en\.token\.effect : en\.token;/);
    assert.match(app, /const tone = effect === 'danger' \? 'danger' : effect === 'silence' \? 'quiet' : '';/);
    assert.match(app, /el\.className = 'turn-center-banner show' \+ \(tone \? ' ' \+ tone : ''\);/);
    assert.match(css, /\.turn-center-banner\.danger \{[^}]*#f1c40f/, 'the danger banner is the noise yellow');
    // «Тишина» gets a colour of its own — blue — so the two roll-cancelling tokens are told apart at
    // a glance instead of both reading as the same yellow banner.
    const quiet = css.slice(css.indexOf('.turn-center-banner.quiet {'));
    const quietBody = quiet.slice(0, quiet.indexOf('}'));
    assert.match(quietBody, /#4aa3df/, 'the silence banner is blue');
    assert.ok(!/f1c40f|ffe89a/.test(quietBody), 'and never the danger yellow');
    assert.notEqual(quietBody, css.slice(css.indexOf('.turn-center-banner.danger {')).slice(0, 10), 'two different tones');
});

test('DIE-05: the room flip is held for every ruleset, not just the original one', () => {
    // Freeze: the die prompt path holds the flip.
    assert.match(app, /if \(scene\) scene\.setTokenHold\(true\);/);
    // Release: only the die decides. The old line asked `v.rules === 'original'` and left Redux
    // tables with the token turning over under the die.
    assert.match(app, /if \(scene\) scene\.setTokenHold\(dieOnTable\(\)\);/);
    assert.ok(!/setTokenHold\(v\.rules === 'original'/.test(app), 'the ruleset must not gate the flip');
    assert.match(app, /function dieOnTable\(\) \{ return !!\(dice && dice\.isVisible\(\)\); \}/);
    // The scene keeps the flips it was told to hold and replays them in order when released.
    assert.match(scene, /if \(this\.tokenHold\) this\.pendingFlips\.push\(f\.room\);/);
    assert.match(scene, /setTokenHold\(on\) \{\n        this\.tokenHold = !!on;\n        if \(this\.tokenHold\) return;/);
});

test('DIE-06: the fade-out of the die releases the flip and then the banner', () => {
    const at = app.indexOf('dice.afterHide = () => {');
    assert.ok(at >= 0, 'the die still needs its after-hide hook');
    const body = app.slice(at, app.indexOf('};', at));
    const flip = body.indexOf('scene.setTokenHold(dieOnTable())');
    const banner = body.indexOf('exploreBanners.flush()');
    assert.ok(flip >= 0 && banner >= 0, 'both gates open when the die is gone');
    assert.ok(flip < banner, 'the room turns over first, the words come on top of it');
    // The landing hook re-renders, which is what queues the flip in the first place.
    assert.match(app, /dice\.onLanded = \(\) => \{\n            app\.rollHold = false;/);
});

test('DIE-07: an undo, a reconnect or a lost die cannot leave the queue armed forever', () => {
    // Every path that reaches a normal render releases the banner, and the die is asked first.
    const at = app.indexOf('if (app.rollHold) return;   // die tumbling');
    const body = app.slice(at, at + 900);
    assert.match(body, /scene\.setTokenHold\(dieOnTable\(\)\);/);
    assert.match(body, /exploreBanners\.flush\(\);/);
    // A reconnect starts from a fresh baseline: the queue is empty and no old token is replayed.
    assert.match(app, /if \(m\.full\) \{\n                app\.surpriseNoticeSeen = m\.view\.surpriseNotice\?\.n \|\| 0;/);
});
