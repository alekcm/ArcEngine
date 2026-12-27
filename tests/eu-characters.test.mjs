// EU4 V11: Characters — the bottom half of an Action Card.
// rules/07-governing.md §7.2-7.3, rules/05-basic-actions.md §5.2 (Appoint is a
// Minor Action), rules/09a (a Leader's Battle Dice, one Leader per side).
// The faces and their prices come from cards.json and are never counted here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/** A started party, two Realms, the clock pinned to the Action Phase of seat 0. */
function party(P) {
    const state = P.State.create({ seed: 11 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    // What opening the Action Phase does (EURules.beginActionPhase): the mat's
    // status starts clean, so "a Minor Action does not spend the Turn" is a
    // statement about this flag and not about an absent value.
    for (const mat of Object.values(state.mats)) mat.hasTakenTurn = false;
    state.mats[0].monarch = { adm: 6, dip: 6, mil: 6 };
    return state;
}

/** Put a known face into a hand, as if it had been drawn and paid for. */
function give(state, seat, id) {
    const instance = id + '#test';
    state.hands[seat] = (state.hands[seat] || []).concat([{ instance, id, paid: true }]);
    return instance;
}

/** The first face of the deck that satisfies `where(character)`. */
function face(P, where) {
    const found = P.Data0.cards.cards.find(c => c.character && where(c.character));
    assert.ok(found, 'в данных нет подходящего персонажа');
    return found;
}

test('данные: у каждого советника есть тип, навык и печатное содержание', () => {
    const P = page();
    const cards = P.Data0.cards.cards;
    const advisors = cards.filter(c => c.character.kind === 'advisor');
    const leaders = cards.filter(c => c.character.kind === 'leader');
    // 108 printed cards, every one with a character on the bottom half (§6).
    assert.equal(advisors.length + leaders.length, cards.length);
    assert.ok(advisors.length > 0 && leaders.length > 0);
    for (const c of advisors) {
        const ch = c.character;
        assert.ok(['adm', 'dip', 'mil'].includes(ch.type), c.id + ': тип советника');
        assert.ok(ch.skill >= 1 && ch.skill <= 3, c.id + ': навык 1–3');
        assert.ok(ch.upkeep >= 1, c.id + ': содержание в дукатах');
    }
    for (const c of leaders) {
        const ch = c.character;
        assert.ok(ch.skills && 'adm' in ch.skills, c.id + ': навыки 3/1/2');
        // A printed dash is not a price: such a Leader cannot be a General.
        assert.ok(ch.appoint === null || ch.appoint >= 1, c.id + ': цена генерала или прочерк');
        if (ch.appoint === null) assert.equal(ch.dice, '', c.id + ': генерал без цены не даёт кубиков');
    }
});

test('советники: три типа, у каждого навык и содержание из карты', () => {
    const P = page();
    const advisors = P.Data0.cards.cards.filter(c => c.character.kind === 'advisor');
    for (const type of ['adm', 'dip', 'mil']) {
        const ofType = advisors.filter(c => c.character.type === type);
        assert.ok(ofType.length > 0, 'есть советники типа ' + type);
    }
    // The printed skill is 1–3 and the upkeep is one of the printed prices; the
    // data carries both, so nothing here has to be invented.
    const skills = new Set(advisors.map(c => c.character.skill));
    assert.deepEqual([...skills].sort(), [1, 2, 3]);
});

test('appoint: советник платится дукатами и садится в свой слот', () => {
    const P = page();
    const state = party(P);
    const adm = face(P, ch => ch.kind === 'advisor' && ch.type === 'adm');
    const instance = give(state, 0, adm.id);
    const before = state.mats[0].ducats;
    const handBefore = state.hands[0].length;

    const r = P.Rules.apply(state, { t: 'appoint', instance }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    const advisor = state.mats[0].advisors.find(a => a.name === adm.character.name);
    assert.ok(advisor, 'советник на планшете');
    assert.equal(advisor.type, 'adm');
    assert.equal(advisor.skill, adm.character.skill);
    assert.equal(advisor.upkeep, adm.character.upkeep);
    assert.equal(state.mats[0].ducats, Math.round((before - adm.character.upkeep) * 10) / 10);
    assert.equal(state.hands[0].length, handBefore - 1, 'карта ушла из руки на планшет');
});

test('appoint: один советник каждого типа, второй того же типа отвергается', () => {
    const P = page();
    const state = party(P);
    const two = P.Data0.cards.cards.filter(c => c.character.kind === 'advisor' && c.character.type === 'mil');
    assert.ok(two.length >= 2);
    assert.equal(P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, two[0].id) }, { seat: 0 }).ok, true);
    const again = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, two[1].id) }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже служит/);
    assert.equal(state.mats[0].advisors.length, 1);
});

test('appoint: генерал платится военной властью и даёт кубики боя', () => {
    const P = page();
    const state = party(P);
    const leader = face(P, ch => ch.kind === 'leader' && ch.appoint === 2 && /\d/.test(ch.dice));
    const instance = give(state, 0, leader.id);
    const mil = state.mats[0].monarch.mil;
    const r = P.Rules.apply(state, { t: 'appoint', instance, where: 'NAVARRE' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(state.mats[0].monarch.mil, mil - 2);
    assert.equal(state.mats[0].general.name, leader.character.name);
    assert.equal(state.mats[0].general.where, 'NAVARRE');
    // §09a: the banner's dice are what the General adds, and the rule reads the
    // same number the card prints.
    const printed = Number(/^(\d+)/.exec(leader.character.dice)[1]);
    assert.equal(P.Rules.leaderDice(state.mats[0], false), printed);
});

test('appoint: лидер без цены генерала не командует', () => {
    const P = page();
    const state = party(P);
    const rulerOnly = face(P, ch => ch.kind === 'leader' && ch.appoint === null);
    const r = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, rulerOnly.id) }, { seat: 0 });
    assert.equal(r.ok, false);
    assert.match(r.reason, /нет цены генерала/);
    assert.equal(state.mats[0].general, null);
});

test('appoint: правитель бесплатно, только в междуцарствие', () => {
    const P = page();
    const state = party(P);
    const leader = face(P, ch => ch.kind === 'leader' && !!ch.skills);
    // With a Ruler on the mat a Leader may not be made Ruler (§7.2).
    assert.ok(state.mats[0].ruler, 'у Кастилии есть правитель');
    const bad = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, leader.id), as: 'ruler' }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /уже есть правитель/);

    state.mats[0].interregnum = true;
    state.mats[0].ruler = null;
    const mil = state.mats[0].monarch.mil;
    const ok = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, leader.id), as: 'ruler' }, { seat: 0 });
    assert.equal(ok.ok, true, JSON.stringify(ok));
    assert.equal(state.mats[0].monarch.mil, mil, 'правитель назначается бесплатно');
    assert.equal(state.mats[0].interregnum, false);
    assert.equal(state.mats[0].ruler.name, leader.character.name);
    assert.equal(state.mats[0].ruler.skill.adm, leader.character.skills.adm);
});

test('fireCharacter: карта уходит в сброс, навык уходит из дохода', () => {
    const P = page();
    const state = party(P);
    const adm = face(P, ch => ch.kind === 'advisor' && ch.type === 'adm');
    P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, adm.id) }, { seat: 0 });
    const withAdvisor = P.Budget.monarchPower(state.mats[0]);
    const r = P.Rules.apply(state, { t: 'fireCharacter', who: 'advisor', type: 'adm' }, { seat: 0 });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(state.mats[0].advisors.length, 0);
    const without = P.Budget.monarchPower(state.mats[0]);
    assert.equal(withAdvisor.adm - without.adm, adm.character.skill, 'навык советника ушёл из дохода');
    assert.ok(state.decks.ADM.discard.includes(adm.id), 'карта в сбросе своей колоды');
});

test('малое действие: назначение не тратит ход и недоступно после паса', () => {
    const P = page();
    const state = party(P);
    const adm = face(P, ch => ch.kind === 'advisor' && ch.type === 'dip');
    const seatBefore = state.turn.seat;
    const seqBefore = state.seq;
    const r = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, adm.id) }, { seat: 0 });
    assert.equal(r.ok, true);
    assert.equal(state.turn.seat, seatBefore, 'ход остался у того же места');
    assert.equal(state.mats[0].hasTakenTurn, false, 'действие хода не потрачено');
    assert.equal(state.seq, seqBefore + 1, 'журнал всё же пишет шаг');

    state.mats[0].hasPassed = true;
    const passed = P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, adm.id) }, { seat: 0 });
    assert.equal(passed.ok, false);
    assert.match(passed.reason, /после паса/);
});

test('бой: полководец добавляет кубики только своей стороне', () => {
    const P = page();
    const state = party(P);
    const leader = face(P, ch => ch.kind === 'leader' && ch.appoint === 1 && /cavalry/.test(ch.dice));
    assert.equal(P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, leader.id),
        where: 'NAVARRE' }, { seat: 0 }).ok, true);
    // The General of Castile adds its dice; France has none.
    assert.equal(P.Rules.leaderDice(state.mats[0], false), 2);
    assert.equal(P.Rules.leaderDice(state.mats[1], false), 0);
    // A cavalry banner adds nothing to a Naval Battle (§09a: land and naval dice differ).
    assert.equal(P.Rules.leaderDice(state.mats[0], true), 0);
});

test('вид: персонажи видны своему месту, чужой полководец — только по факту', () => {
    const P = page();
    const state = party(P);
    const leader = face(P, ch => ch.kind === 'leader' && ch.appoint === 1);
    P.Rules.apply(state, { t: 'appoint', instance: give(state, 0, leader.id), where: 'NAVARRE' }, { seat: 0 });
    const adm = face(P, ch => ch.kind === 'advisor' && ch.type === 'adm');
    give(state, 0, adm.id);

    const mine = P.View.build(state, 0).characters;
    assert.equal(mine.advisors.length, 0);
    assert.equal(mine.general.name, leader.character.name);
    assert.ok(mine.hand.some(c => c.id === adm.id && c.kind === 'advisor'),
        'своя рука показывает, кого можно назначить');
    assert.equal(mine.hand.find(c => c.id === adm.id).upkeep, adm.character.upkeep);

    const other = P.View.build(state, 1).characters;
    assert.equal(other.general, null, 'чужая рука чужих персонажей не выдаёт');
    assert.ok(!other.hand.some(c => c.instance === adm.id + '#test'), 'рука другого игрока не раскрывает чужую карту');
});

test('вид: междуцарствие и число малых действий приходят из правил', () => {
    const P = page();
    const state = party(P);
    state.mats[0].interregnum = true;
    const v = P.View.build(state, 0).characters;
    assert.equal(v.interregnum, true);
    assert.equal(v.minorPerTurn, P.Data.CHARACTERS.MINOR_PER_TURN);
});
