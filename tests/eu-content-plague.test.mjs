// The Plague (13A-1): staged goals for the two picks, valid Area options only,
// and a decision form that shows the goal instead of a «Цель» row — with no
// confirm button, because a filled map target submits itself.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, beginEvent, answer, success } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

test('the plague decision offers a staged goal and only valid Areas at each pick', () => {
    const P = contentTable(['castile', 'france', 'england']);
    beginEvent(P, '13A-1', null, 0);
    const q = P.s.contentEvent.question;
    const v1 = P.R.pendingEventView(P.s, q.seat).decision;
    const c1 = v1.variants[0].choices[0];
    assert.equal(c1.key, 'pick');
    assert.match(c1.goal, /свою область с городом/);
    assert.notEqual(v1.text, c1.goal, 'the card text stays the explanation');
    // Only Areas with an own Town light up: Andalusia yes, Aragon not yet.
    assert.ok(c1.options.includes('ANDALUCIA'));
    assert.ok(!c1.options.includes('ARAGON'), 'Aragon is not a valid first pick');

    answer(P, 'resolve', { pick: ['ANDALUCIA'] });
    const q2 = P.s.contentEvent.question;
    const v2 = P.R.pendingEventView(P.s, q2.seat).decision;
    const c2 = v2.variants[0].choices[0];
    assert.match(c2.goal, /соседнюю область/);
    assert.equal(v2.text, v1.text, 'the instruction never replaces the card text');
    // Adjacent to Andalusia: Aragon is valid HERE…
    assert.ok(c2.options.includes('ARAGON'));
    // …but a value outside the offered set is refused as an invalid target.
    const bad = answer(P, 'resolve', { pick: ['NOT_AN_OPTION'] });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /недопустимые цели/);
    // The real neighbour resolves the plague; the card's secondary effect
    // (pirates) then asks its own question — that is a different decision.
    success(answer(P, 'resolve', { pick: ['ARAGON'] }));
    assert.deepEqual(P.s.contentEvent.memory.root.disease, ['ANDALUCIA', 'ARAGON'], 'both tokens were placed');
    assert.notEqual(P.s.contentEvent.question.task.step.op, 'plaguePath', 'the plague picks are over');
});

test('the decision form shows one caps goal line and no confirm button', () => {
    const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUI18n.js', 'js/eu/EULocaleRu.js', 'js/eu/EULocaleRuEvents.js',
        'js/eu/EUGlossary.js', 'js/eu/EUPresentation.js', 'js/eu/EUContentUI.js']);
    env.get('EUI18n').set('ru');
    const P = contentTable(['castile', 'france', 'england']);
    beginEvent(P, '13A-1', null, 0);
    const q = P.s.contentEvent.question;
    const decision = P.R.pendingEventView(P.s, q.seat).decision;
    const ui = env.get('EUContentUI');
    const html = ui.form(decision, 'answerEvent', '13A-1');
    // One goal line, the «Цель» key hidden behind .ct-key, no bottom button.
    assert.match(html, /class="ct-goal">Выберите свою область с городом/);
    assert.match(html, /<span class="ct-key">Цель<\/span>/);
    assert.match(html, /data-content-auto="1"/);
    assert.doesNotMatch(html, /<button type="submit"/);
    // The instruction paragraph still carries the card text.
    assert.match(html, /content-instruction/);
});
