import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success } from './eu-content-support.mjs';

// Optional Rules from the Scenario books (SIII OR8–OR15, DD OR17–OR19), toggled
// by the host's `setOptionalRules` lobby choice. Each rule's engine hook has one
// focused behavioural test here; the S4-05 printed defaults are covered in
// eu-s4-05-optional-rules.test.mjs. OR9 (Aggressive DNPRs) resolves inside the
// secondaryDNPR script step and is covered by eu-npr.test.mjs.

test('OR: setOptionalRules guards the lobby, the code list and the wholesale replace', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.phase = 'lobby';
    assert.equal(P.run({ t: 'setOptionalRules', codes: ['OR99'] }).ok, false);
    success(P.run({ t: 'setOptionalRules', codes: ['OR11', 'OR11', 'OR13'] }));
    assert.deepEqual([...P.s.opts.optionalRules], ['OR11', 'OR13']); // deduped
    assert.deepEqual([...P.R.OPTIONAL_RULE_CODES], ['OR8', 'OR9', 'OR10', 'OR11', 'OR12', 'OR13', 'OR14', 'OR15', 'OR17', 'OR18', 'OR19']);
    P.s.phase = 'play';
    assert.equal(P.run({ t: 'setOptionalRules', codes: [] }).ok, false);
});

test('OR8: solo eclipse steps appear only under the toggle', () => {
    const P = contentTable(['austria', 'france']);
    P.s.opts.scenario = 'S3-02';
    const austria = P.s.mats[0], france = P.s.mats[1];
    france.bot = true;
    france.towns = [];
    austria.towns = [{ name: 'Wien', area: 'AUSTRIA', size: 'large' }];
    const tax = P.get('scenarioTaxIncome');
    assert.ok(tax(austria) > tax(france), 'fixture: human out-earns the bot');
    const steps = P.get('scenarioBotReplacementSteps');
    P.s.opts.optionalRules = ['OR8'];
    const on = steps(P.s, false);
    assert.ok(on.some(s => s.op === 'scenarioReplace' && s.old === 'france'), JSON.stringify(on));
    P.s.opts.optionalRules = [];
    assert.equal(steps(P.s, false).length, 0);
});

test('OR10: a DNPR refuses an alliance while the PR holds its Core cities', () => {
    const P = contentTable(['france', 'castile', 'austria']);
    P.s.dnpr = { pink: 'denmark' };
    const core = P.get('EUSiege').provinces(P.s)
        .find(r => P.get('missionCoreOwner')(P.s, r.name, true) === 'denmark');
    assert.ok(core, 'fixture: a province whose printed Core owner is Denmark');
    const france = P.s.mats[0];
    france.towns.push({ name: core.name, area: core.area });
    france.monarch.dip = 10;
    P.s.opts.optionalRules = ['OR10'];
    const refused = P.run({ t: 'forgeAlliance', realm: 'denmark' });
    assert.equal(refused.ok, false);
    assert.ok(String(refused.reason).includes('коронных землях'), refused.reason);
    P.s.opts.optionalRules = [];
    const plain = P.run({ t: 'forgeAlliance', realm: 'denmark' });
    if (!plain.ok) assert.ok(!String(plain.reason).includes('коронных землях'), plain.reason);
});

test('OR13: Forge Alliance as a free Minor Action, once per Turn', () => {
    const P = contentTable(['france', 'castile', 'austria']);
    const NPR = P.get('EUNpr');
    const target = NPR.realms(P.s).find(r => NPR.provinces(P.s, r.id).length);
    assert.ok(target, 'fixture: an NPR with provinces');
    const area = P.get('scriptAreas')(P.s, target.id)[0];
    const france = P.s.mats[0];
    france.monarch.dip = 0;
    france.armies = [{ id: 1, leader: '', where: area, units: [{ type: 'infantry', count: 99 }] }];
    P.s.opts.optionalRules = ['OR13'];
    assert.equal(P.R.or13ForgeEligible(P.s, france, target.id), true);
    const seatBefore = P.s.turn.seat;
    success(P.run({ t: 'forgeAlliance', realm: target.id }));
    assert.ok((france.alliances || []).includes(target.id));
    assert.equal(P.s.turn.seat, seatBefore, 'a Minor Action does not end the Turn');
    assert.equal(P.R.or13ForgeEligible(P.s, france, target.id), false, 'once per Turn');
    const again = P.run({ t: 'forgeAlliance', realm: target.id });
    assert.equal(again.ok, false);
});

test('OR11: Cardinal Dies goes through the 1–6 curia under the toggle', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.opts.optionalRules = ['OR11'];
    P.s.curia = { track: ['france', 'castile', 'austria', 'france', 'castile', 'austria'], roma: null };
    const plan = P.get('crowdedCuriaPlan')(P.s);
    assert.equal(plan.gain, false); // all six cells filled
    assert.equal(plan.remove, true);
    const out = P.get('applyCrowdedCuria')(P.s, 'austria', 'remove');
    assert.equal(out.removed.realm, 'austria'); // 2–2–2 tie: the rightmost of the most numerous
    assert.equal(out.removed.index, 5);
    assert.equal(P.s.curia.track.length, 6);
    // A free cell inside 1–6 makes gaining legal again.
    P.s.curia.track = ['france', null, 'castile'];
    assert.equal(P.get('crowdedCuriaPlan')(P.s).gain, true);
    const gained = P.get('applyCrowdedCuria')(P.s, 'austria', 'gain');
    assert.equal(gained.gained.index, 1); // the leftmost open slot
});

test('OR11 off: the classic Cardinal Dies removal is untouched', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.opts.optionalRules = [];
    P.s.curia = { track: ['france'], roma: null };
    P.get('applyCardinalDies')(P.s);
    assert.equal(P.s.curia.track.includes('france'), false);
});

test('OR12: the End of Age routine grows the Idea display one row per completed Age', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.opts.optionalRules = ['OR12'];
    P.s.turn.age = 2;
    const report = P.get('runEndOfAge')(P.s, 2);
    assert.ok(report.grownIdeas.length >= 1, JSON.stringify(report.grownIdeas));
    const display = P.get('ideaDisplay')(P.s).display;
    for (const deck of ['adm', 'dip', 'mil']) assert.ok(display[deck].length <= 4, deck);
    const deck = [...new Set(report.grownIdeas.map(g => g.deck))][0];
    assert.equal(display[deck].length, 4);
    const deckIds = P.R.eventDeck(P.s, 3, 0);
    assert.equal(deckIds.includes('354B'), false, '354B swapped out under OR12');
});

test('OR12 off: display stays at three per deck and 354B stays in the deck', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.opts.optionalRules = [];
    P.s.turn.age = 2;
    const report = P.get('runEndOfAge')(P.s, 2);
    assert.equal(report.grownIdeas.length, 0);
    const display = P.get('ideaDisplay')(P.s).display;
    for (const deck of ['adm', 'dip', 'mil']) assert.ok(display[deck].length <= 3, deck);
});

test('OR14: Full Annexation of a human is refused without the toggle, allowed with it', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    const reason = P.get('peaceTermReason');
    P.s.opts.optionalRules = [];
    assert.ok(String(reason(P.s, {}, 'austria', 'france', 'annexation')).includes('только для NPR'));
    P.s.opts.optionalRules = ['OR14'];
    const allowed = reason(P.s, {}, 'austria', 'france', 'annexation');
    assert.ok(allowed === null || !String(allowed).includes('только для NPR'), String(allowed));
    // The display keeps the eliminated PR's slot (players + 1 Events).
    P.s.seats[2].realm = null;
    P.R.dealEvents(P.s);
    assert.equal(P.s.eventDisplay.length, 4);
    assert.ok(P.s.eventDisplay.filter(s => s.extra).length >= 2);
    P.s.opts.optionalRules = [];
    P.R.dealEvents(P.s);
    assert.equal(P.s.eventDisplay.length, 3);
});

test('OR15: the RM+Alliance alliance cannot be cut, and a disputed flip queues an offer', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    const austria = P.s.mats[0], france = P.s.mats[1];
    austria.marriages = ['france']; austria.alliances = ['france'];
    france.marriages = ['austria']; france.alliances = ['austria'];
    P.s.opts.optionalRules = ['OR15'];
    assert.equal(P.get('or15TeamPartner')(P.s, austria), 'france');
    const cut = P.run({ t: 'cutTies', alliances: ['france'] });
    assert.equal(cut.ok, false);
    assert.ok(String(cut.reason).includes('неразрывен'), cut.reason);
    P.s.opts.optionalRules = [];
    assert.equal(P.get('or15TeamPartner')(P.s, austria), null);
    const plainCut = P.run({ t: 'cutTies', alliances: ['france'] });
    if (!plainCut.ok) assert.ok(!String(plainCut.reason).includes('неразрывен'), plainCut.reason);

    // The flip: Austria's token on France disputes; France (capital) gets the offer.
    austria.alliances = []; france.alliances = [];
    P.s.opts.optionalRules = ['OR15'];
    const flipped = P.get('flipMarriagesOn')(P.s, 'france');
    assert.ok([...flipped].includes('austria'));
    assert.ok(P.s.or15Offers.some(o => o.capital === 'france' && o.with === 'austria'));
    P.s.contentEvent = { tasks: [], steps: [], queueAt: 0 };
    P.get('drainOr15Offers')(P.s, { who: 'austria', scope: 'root' });
    assert.ok(P.s.contentEvent.tasks.some(t => t.step.op === 'or15Alliance' && t.who === 'france'));
});

test('OR12: step 3B completes an incomplete row before creating a new row', () => {
    const P = contentTable(['austria', 'france', 'castile']);
    P.s.opts.optionalRules = ['OR12'];
    const display = P.get('ideaDisplay')(P.s).display;
    // Break the grid: one deck column is a card short, so the row is incomplete.
    display.adm.pop();
    P.s.turn.age = 2;
    const report = P.get('runEndOfAge')(P.s, 2);
    assert.equal(display.adm.length, 3, 'the incomplete row is completed first');
    assert.equal(display.dip.length, 3, 'no new row is created this step');
    assert.equal(display.mil.length, 3);
    assert.ok(report.grownIdeas.length >= 1 && report.grownIdeas.every(g => g.deck === 'adm'), JSON.stringify(report.grownIdeas));
});
