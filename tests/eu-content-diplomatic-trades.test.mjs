// §5 Player-to-Player Diplomacy, §2 Own and §7.6 Core: agreed cash/land
// transactions share saved consent, private choices and a single Turn with
// paid Marriage/Alliance. No test relies on the event-only Prussian sale.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, answer, finishChoices, plain, success, reject } from './eu-content-support.mjs';

function table() {
    const P = contentTable();
    for (const m of Object.values(P.s.mats)) {
        for (const k of ['marriages', 'alliances', 'activeAllies', 'influence', 'ideas', 'claims', 'cores', 'rebels', 'occupied']) m[k] = [];
        Object.assign(m, { monarch: { adm: 8, dip: 8, mil: 8 }, ducats: 100, prestige: 0, emperor: false, hasPassed: false, hasTakenTurn: false });
    }
    P.s.wars = []; return P;
}
const support = (amount = 11, from = 'austria', extra = {}) => ({ t: 'diplomacy', realm: 'france', support: { from, amount }, ...extra });
const sale = (province = 'Österreich', seller = 'austria', price = 3) => ({ province, seller, price });
const deal = (provinces = [sale()], extra = {}) => ({ t: 'diplomacy', realm: 'france', provinces, ...extra });
const answerCmd = (P, reward = 'yes', extra = {}) => ({ t: 'answerEvent', event: P.s.contentEvent.id, decision: P.s.contentEvent.question.token, reward, ...extra });
const view = (P, seat) => P.get('EUView').build(P.s, seat);
const material = P => JSON.stringify({ mats: P.s.mats, hands: P.s.hands, decks: P.s.decks, wars: P.s.wars, truces: P.s.truces, rng: P.s.rng, turn: P.s.turn });
function reload(P) {
    const saved = P.State.fromSave(P.State.toSave(P.s)); success(saved);
    return { ...P, s: saved.state, run: (cmd, seat = 0) => P.R.apply(saved.state, cmd, { seat }) };
}
function claims(P) {
    P.s.mats[0].claims = ['SEINE', 'LOIRE', 'BURGUNDY'];
    P.s.mats[1].claims = ['AUSTRIA', 'TIROL', 'VENETIA', 'RHINELAND'];
}
function bot(P, seat) {
    const m = P.s.mats[seat]; m.bot = true; m.botPower = 8; m.botSpent = 0;
    P.s.bots[seat] = { realm: m.id, level: 'normal' };
}

for (const from of ['austria', 'france']) for (const amount of [1, 10, 11, 20, 21, 80])
    test(`Monetary Support ${from} ${amount}: only Active pays rounded DIP, both Treasuries conserve money`, () => {
        const P = table(), before = material(P), cost = Math.ceil(amount / 10);
        success(P.run(support(amount, from))); assert.equal(material(P), before); assert.equal(P.s.contentEvent.question.seat, 1);
        const replay = answerCmd(P); success(answer(P, 'yes')); assert.equal(P.s.contentEvent, null);
        assert.equal(P.s.mats[0].monarch.dip, 8 - cost); assert.equal(P.s.mats[1].monarch.dip, 8);
        for (const m of Object.values(P.s.mats)) { assert.equal(m.monarch.adm, 8); assert.equal(m.prestige, 0); }
        assert.equal(P.s.mats[0].ducats, 100 + (from === 'austria' ? -amount : amount));
        assert.equal(P.s.mats[1].ducats, 100 + (from === 'france' ? -amount : amount));
        assert.equal(P.s.turn.seat, 1); assert.equal(P.s.mats[0].hasTakenTurn, true); assert.equal(P.s.mats[1].hasTakenTurn, false);
        assert.equal(P.s.log.at(-1).kind, 'diplomacy'); assert.equal(P.s.log.at(-1).seat, 0);
        assert.equal(P.s.log.at(-1).data.dip, cost); reject(P, replay, 1);
    });

for (const war of ['actor', 'recipient', 'between', 'active-ally']) test('Support is allowed in ' + war + ' War, but all other transactions are not', () => {
    const P = table(); claims(P);
    if (war === 'active-ally') { P.s.mats[1].activeAllies = [{ realm: 'milan' }]; P.s.mats[1].alliances = ['milan']; }
    P.s.wars = [{ id: 'w', attacker: war === 'between' ? 'austria' : 'castile',
        defender: war === 'actor' ? 'austria' : war === 'active-ally' ? 'milan' : 'france' }];
    const wars = JSON.stringify(P.s.wars), candidate = view(P, 0).diplo.transactions.partners.find(p => p.id === 'france');
    assert.equal(candidate.peace, false); assert.equal(candidate.provinces.length, 0);
    for (const extra of [{ marriage: true }, { alliance: true }, { marriage: true, alliance: true }]) reject(P, support(1, 'austria', extra));
    reject(P, deal()); success(P.run(support(1))); success(answer(P, 'yes')); assert.equal(JSON.stringify(P.s.wars), wars);
});

for (const amount of [0, -1, 1.5, '3', null, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    test('Support rejects malformed amount ' + String(amount) + ' atomically', () => reject(table(), support(amount)));

for (const [label, command] of [
    ['third payer', support(1, 'castile')], ['self agreement', support(1, 'austria', { realm: 'austria' })],
    ['NPR partner', support(1, 'austria', { realm: 'salzburg' })], ['unsupported second partner', { ...support(1), realm2: 'castile' }],
    ['forged Power', { ...support(1), dip: 0 }], ['unknown support fields', { ...support(1), support: { from: 'austria', amount: 1, to: 'castile' } }],
    ['empty agreement', { t: 'diplomacy', realm: 'france' }], ['support with sales', support(1, 'austria', { provinces: [sale()] })],
]) test('Diplomatic payload rejects ' + label + ' without mutation', () => reject(table(), command));

test('No current money/DIP can be replaced with future income, a negative balance, or a cheaper side of a bundle', () => {
    const P = table(); P.s.mats[0].ducats = 10; reject(P, support(11));
    P.s.mats[0].ducats = 100; P.s.mats[0].monarch.dip = 1; reject(P, support(11));
    P.s.mats[0].monarch.dip = 2; reject(P, support(11, 'austria', { marriage: true }));
    P.s.mats[1].monarch.dip = 10; reject(P, support(21, 'france'));
    P.s.mats[0].monarch.dip = 8; reject(P, support(71, 'france', { marriage: true }));
});

test('Cash + both relations form one paid Action; passed recipient keeps optional private draw and pays no DIP', () => {
    const P = table(); P.s.mats[1].hasPassed = true;
    success(P.run(support(11, 'france', { marriage: true, alliance: true, deck: 'MIL' })));
    success(answer(P, 'yes')); assert.equal(P.s.turn.seat, 0);
    assert.equal(P.s.mats[0].monarch.dip, 4); assert.equal(P.s.mats[1].monarch.dip, 8);
    assert.equal(P.s.mats[0].ducats, 111); assert.equal(P.s.mats[1].ducats, 89);
    for (const field of ['marriages', 'alliances']) {
        assert.deepEqual(plain(P.s.mats[0][field]), ['france']); assert.deepEqual(plain(P.s.mats[1][field]), ['austria']);
    }
    reject(P, { t: 'withdrawDiplomacy', event: P.s.contentEvent.id });
    success(answer(P, 'no')); assert.equal(P.s.contentEvent.question.seat, 1); success(answer(P, 'yes'));
    assert.equal(P.s.hands[0].length, 0); assert.equal(P.get('cardById')(P.s.hands[1][0].id).deck, 'MIL');
    assert.equal(P.s.turn.seat, 2); assert.equal(P.s.log.filter(l => l.kind === 'diplomacy').length, 1);
});

test('Support property order is normalized; receipt uses the saved quote, not caller-selected replacement terms', () => {
    const P = table(); success(P.run({ t: 'diplomacy', realm: 'france', support: { amount: 11, from: 'austria' } }));
    reject(P, answerCmd(P, 'yes', { action: { amount: 1 } }), 1);
    const Q = reload(P); success(answer(P, 'yes')); success(answer(Q, 'yes')); assert.deepEqual(plain(Q.s), plain(P.s));
});

for (const end of ['decline', 'withdraw']) test('Private offer ' + end + ': no payment, no Turn, no leaked quote; replay cannot accept or cancel a newer offer', () => {
    const P = table(), before = material(P); success(P.run(support()));
    const old = answerCmd(P), cancel = { t: 'withdrawDiplomacy', event: P.s.contentEvent.id };
    assert.equal(view(P, 0).eventResolution.canWithdraw, true); assert.match(view(P, 0).eventResolution.summary, /11 дукатов/);
    assert.equal(view(P, 0).eventResolution.decision, undefined);
    assert.ok(view(P, 1).eventResolution.decision); assert.equal(view(P, 1).eventResolution.canWithdraw, undefined);
    for (const seat of [-1, 0, 2]) reject(P, old, seat);
    for (const seat of [-1, 1, 2]) reject(P, cancel, seat);
    for (const seat of [-1, 2]) {
        const v = view(P, seat).eventResolution; assert.equal(v.summary, undefined); assert.equal(v.decision, undefined); assert.equal(v.canWithdraw, undefined);
    }
    if (end === 'decline') success(answer(P, 'no')); else success(P.run(cancel));
    assert.equal(P.s.contentEvent, null); assert.equal(material(P), before);
    assert.equal(P.s.log.at(-1).kind, end === 'decline' ? 'diplomacyDeclined' : 'diplomacyWithdrawn');
    assert.equal(P.s.log.at(-1).data.support, undefined); assert.equal(P.s.log.at(-1).data.request, undefined);
    success(P.run(support(3))); reject(P, old, 1); reject(P, cancel); success(answer(P, 'no'));
});

for (const kind of ['support', 'sale']) test(kind + ': persisted offer accepts, declines or withdraws deterministically after reload', () => {
    for (const response of ['yes', 'no', 'withdraw']) {
        const P = table(); claims(P); success(P.run(kind === 'support' ? support() : deal())); const Q = reload(P);
        for (const T of [P, Q]) {
            if (response === 'withdraw') success(T.run({ t: 'withdrawDiplomacy', event: T.s.contentEvent.id }));
            else success(answer(T, response));
        }
        assert.deepEqual(plain(P.s), plain(Q.s));
    }
});

test('Province bundle: both directions, per-Province prices, one ADM per party, seller Core penalties and exact Town state preserved', () => {
    const P = table(); claims(P);
    const oldSmall = P.s.mats[0].towns.find(t => t.name === 'Österreich'); oldSmall.unrest = true; oldSmall.unrestTokens = 2;
    const small = plain(oldSmall), large = plain(P.s.mats[1].towns.find(t => t.name === 'Champagne'));
    const units = JSON.stringify(Object.values(P.s.mats).map(m => ({ units: m.units, armies: m.armies, manpower: m.manpower, claims: m.claims, cores: m.cores })));
    const before = material(P); success(P.run(deal([sale('Österreich', 'austria', 3), sale('Champagne', 'france', 15)])));
    assert.equal(material(P), before); assert.match(view(P, 1).eventResolution.decision.text, /3 дукатов/); assert.match(view(P, 1).eventResolution.decision.text, /15 дукатов/);
    success(answer(P, 'yes'));
    for (const seat of [0, 1]) { assert.equal(P.s.mats[seat].monarch.adm, 7); assert.equal(P.s.mats[seat].monarch.dip, 8); }
    assert.equal(P.s.mats[0].ducats, 88); assert.equal(P.s.mats[1].ducats, 112);
    assert.equal(P.s.mats[0].prestige, -2); assert.equal(P.s.mats[1].prestige, -4);
    assert.deepEqual(plain(P.s.mats[1].towns.find(t => t.name === small.name)), small);
    assert.deepEqual(plain(P.s.mats[0].towns.find(t => t.name === large.name)), large);
    assert.ok(!P.s.mats[0].towns.some(t => t.name === small.name)); assert.ok(!P.s.mats[1].towns.some(t => t.name === large.name));
    assert.equal(JSON.stringify(Object.values(P.s.mats).map(m => ({ units: m.units, armies: m.armies, manpower: m.manpower, claims: m.claims, cores: m.cores }))), units);
    assert.equal(P.get('EUSiege').province(P.s, small.name).owner, 'france'); assert.equal(P.s.turn.seat, 1);
    assert.equal(JSON.stringify(view(P, -1).log).includes('stamp'), false); assert.equal(JSON.stringify(view(P, -1).log).includes('request'), false);
});

test('Sale can be combined with Marriage+Alliance and saves between draws without repeating money, ADM or Core Prestige', () => {
    for (const stage of [0, 1, 2]) {
        const P = table(); claims(P); success(P.run(deal([sale()], { marriage: true, alliance: true, deck: 'ADM' })));
        if (stage > 0) success(answer(P, 'yes')); if (stage > 1) success(answer(P, 'yes'));
        const Q = reload(P); finishChoices(P, () => 'yes'); finishChoices(Q, () => 'yes'); assert.deepEqual(plain(P.s), plain(Q.s));
        assert.equal(P.s.mats[0].monarch.dip, 6); assert.equal(P.s.mats[0].monarch.adm, 7); assert.equal(P.s.mats[1].monarch.adm, 7);
        assert.equal(P.s.mats[0].ducats, 103); assert.equal(P.s.mats[1].ducats, 97); assert.equal(P.s.mats[0].prestige, -2);
        for (const seat of [0, 1]) { assert.equal(P.s.hands[seat].length, 1); assert.equal(P.get('cardById')(P.s.hands[seat][0].id).deck, 'ADM'); }
        assert.equal(P.s.turn.seat, 1); assert.equal(P.s.log.filter(l => l.kind === 'diplomacy').length, 1);
    }
});

for (const core of ['printed', 'foreign', 'dynamic', 'own-token', 'buyer-token']) test('Sale Prestige uses effective Core ownership: ' + core, () => {
    const P = table(); claims(P); const name = 'Österreich';
    if (core === 'foreign') {
        const row = P.s.mats[0].towns.find(t => t.name === name); P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t !== row); P.s.mats[1].towns.push(row);
        P.s.mats[0].claims.push('AUSTRIA');
    }
    if (core === 'dynamic') P.s.dnprLand[name] = 'milan';
    if (core === 'own-token') P.s.mats[0].cores = ['AUSTRIA'];
    if (core === 'buyer-token') { P.s.mats[1].cores = ['AUSTRIA']; P.s.mats[1].claims = []; }
    const seller = core === 'foreign' ? 'france' : 'austria';
    success(P.run(deal([sale(name, seller)]))); success(answer(P, 'yes'));
    assert.equal(P.s.mats[0].prestige, ['printed', 'own-token'].includes(core) ? -2 : 0); assert.equal(P.s.mats[1].prestige, 0);
    if (core === 'own-token') assert.deepEqual(plain(P.s.mats[0].cores), ['AUSTRIA']);
});

for (const price of [2, 16, 3.5, '3', 0, -1, NaN, Infinity]) test('Each Province rejects price ' + String(price) + ' rather than validating only bundle total', () => {
    const P = table(); claims(P); reject(P, deal([sale('Österreich', 'austria', price), sale('Steiermark', 'austria', 15)]));
});

test('Claims are required in every purchased Area; printed Cores alone are not Claims; actual Core tokens count', () => {
    const P = table(); P.s.mats[1].claims = ['AUSTRIA']; reject(P, deal([sale(), sale('Tirol')]));
    P.s.mats[1].cores = ['TIROL']; success(P.run(deal([sale(), sale('Tirol')]))); success(answer(P, 'yes'));
    assert.deepEqual(plain(P.s.mats[1].claims), ['AUSTRIA']); assert.deepEqual(plain(P.s.mats[1].cores), ['TIROL']);
    P.s.turn.seat = 0; reject(P, deal([sale('Österreich', 'france')])); // Austria's printed Core is not a physical Claim.
});

for (const kind of ['vassal', 'rebel', 'rebel-marker', 'occupied', 'occupier-marker', 'foreign-town', 'not-owned', 'NPR', 'capital', 'duplicate', 'third-party', 'extra-price-field', 'missing-adm-actor', 'missing-adm-partner'])
    test('Province sale refuses ' + kind + ' atomically', () => {
        const P = table(); claims(P); let rows = [sale()]; const token = P.s.mats[0].towns.find(t => t.name === 'Österreich');
        if (kind === 'vassal') P.s.mats[0].vassals.push({ ...token });
        if (kind === 'rebel') token.rebel = { size: 'small', since: 1 };
        if (kind === 'rebel-marker') P.s.mats[0].rebels.push({ name: token.name, area: token.area });
        if (kind === 'occupied') token.occupiedBy = { realm: 'castile', seat: 2 };
        if (kind === 'occupier-marker') P.s.mats[2].occupied.push({ name: token.name, owner: 'austria' });
        if (kind === 'foreign-town') P.s.mats[2].towns.push({ ...token });
        if (kind === 'not-owned') rows = [sale('Österreich', 'france')];
        if (kind === 'NPR') rows = [sale('Salzburg', 'austria')];
        if (kind === 'capital') rows = [sale('Wien')];
        if (kind === 'duplicate') rows.push(sale('ÖSTERREICH', 'austria', 15));
        if (kind === 'third-party') rows = [sale('Salamanca', 'castile')];
        if (kind === 'extra-price-field') rows[0].buyer = 'castile';
        if (kind === 'missing-adm-actor') P.s.mats[0].monarch.adm = 0;
        if (kind === 'missing-adm-partner') P.s.mats[1].monarch.adm = 0;
        reject(P, deal(rows));
    });

test('Each explicitly ordered sale needs real cash: proceeds can finance the following sale, never circular debt/net-only barter', () => {
    const P = table(); claims(P); P.s.mats[0].ducats = 0; P.s.mats[1].ducats = 3;
    const first = sale('Österreich', 'austria', 3), second = sale('Champagne', 'france', 3);
    reject(P, deal([second, first])); success(P.run(deal([first, second]))); success(answer(P, 'yes'));
    assert.equal(P.s.mats[0].ducats, 0); assert.equal(P.s.mats[1].ducats, 3);
    const Q = table(); claims(Q); Q.s.mats[0].ducats = Q.s.mats[1].ducats = 0; reject(Q, deal([first, second]));
});

for (const mode of ['colony', 'distant-town']) test('Distant ' + mode + ' sale transfers an actual owned Town intact, never a vacant Claim', () => {
    const P = table(), town = mode === 'colony' ? { area: 'VIRGINIA', type: 'small', unrest: true, unrestTokens: 2 } : { name: 'VIRGINIA', area: 'VIRGINIA', size: 'small', unrest: true, unrestTokens: 2 };
    const key = mode === 'colony' ? 'colonies' : 'towns'; P.s.mats[0][key].push(town); P.s.mats[1].claims.push('VIRGINIA');
    success(P.run(deal([sale('VIRGINIA')]))); success(answer(P, 'yes'));
    assert.deepEqual(plain(P.s.mats[1][key].find(t => (t.name || t.area) === 'VIRGINIA')), town); assert.equal(P.s.mats[0].prestige, 0);
    const Q = table(); Q.s.mats[0].claims.push('VIRGINIA'); Q.s.mats[1].claims.push('VIRGINIA'); reject(Q, deal([sale('VIRGINIA')]));
});

for (const change of ['claim', 'seller-ownership', 'occupation', 'size', 'unrest', 'core', 'cash', 'adm', 'war', 'relation-supply'])
    test('Consent revalidates stale ' + change + ' without any partial settlement; proposal can still be withdrawn', () => {
        const P = table(); claims(P); success(P.run(deal([sale()], { marriage: true })));
        const token = P.s.mats[0].towns.find(t => t.name === 'Österreich');
        if (change === 'claim') P.s.mats[1].claims = [];
        if (change === 'seller-ownership') P.s.mats[0].towns = P.s.mats[0].towns.filter(t => t !== token);
        if (change === 'occupation') token.occupiedBy = { realm: 'castile', seat: 2 };
        if (change === 'size') token.size = 'large';
        if (change === 'unrest') token.unrest = true;
        if (change === 'core') P.s.mats[2].cores.push('AUSTRIA');
        if (change === 'cash') P.s.mats[1].ducats = 0;
        if (change === 'adm') P.s.mats[1].monarch.adm = 0;
        if (change === 'war') P.s.wars = [{ attacker: 'castile', defender: 'france' }];
        if (change === 'relation-supply') P.s.mats[1].marriages = ['milan', 'bohemia', 'denmark'];
        reject(P, answerCmd(P), 1); const quote = view(P, 1).eventResolution.decision.text;
        assert.match(quote, /3 дукатов/); assert.match(quote, /Tax 1/);
        success(P.run({ t: 'withdrawDiplomacy', event: P.s.contentEvent.id })); assert.equal(P.s.turn.seat, 0); assert.equal(P.s.mats[0].hasTakenTurn, false);
    });

test('Unrelated Treasury/Prestige changes do not alter a valid quote; safe arithmetic still checks current affordability', () => {
    const P = table(); claims(P); success(P.run(deal())); P.s.mats[0].ducats += 7; P.s.mats[1].prestige = 2;
    success(answer(P, 'yes')); assert.equal(P.s.mats[0].ducats, 110); assert.equal(P.s.mats[1].prestige, 2);
});

test('Physical buyer Town supply is checked across the whole bundle; Large Town substitutes are supported', () => {
    const P = table(); claims(P); const m = P.s.mats[1];
    m.towns = [...Array.from({ length: 40 }, (_, i) => ({ name: 'small-' + i, size: 'small' })), ...Array.from({ length: 8 }, (_, i) => ({ name: 'large-' + i, size: 'large' }))];
    m.vassals = Array.from({ length: 19 }, (_, i) => ({ name: 'vassal-' + i }));
    reject(P, deal()); m.vassals.pop(); success(P.run(deal())); success(answer(P, 'yes'));
    assert.equal(P.get('townPiecesInPlay')(P.s, P.s.mats[1]).vassals, 19);
    const Q = table(); claims(Q); Q.s.mats[0].towns.push(...Array.from({ length: 7 }, (_, i) => ({ name: 'large-' + i, size: 'large' })));
    success(Q.run(deal([sale('Champagne', 'france')]))); success(answer(Q, 'yes'));
    assert.equal(Q.s.mats[0].towns.filter(t => t.size === 'large').length, 9);
    assert.equal(Q.get('townPiecesInPlay')(Q.s, Q.s.mats[0]).large, 8);
});

for (const seat of [0, 1]) test('Bots have no Treasury/Monarch pools for voluntary monetary or territorial trades: seat ' + seat, () => {
    const P = table(); claims(P); bot(P, seat); reject(P, support()); reject(P, deal());
    assert.equal(view(P, 0).diplo.transactions.partners.some(p => p.id === 'france'), false);
});

test('Phase, active seat, unresolved choices, retirement, and combined scenario restrictions cannot be bypassed', () => {
    const P = table(); reject(P, support(), 1); reject(P, support(), -1);
    P.s.turn.phase = 'peace'; reject(P, support()); P.s.turn.phase = 'action'; P.s.mats[0].hasPassed = true; reject(P, support());
    P.s.mats[0].hasPassed = false; P.s.retired = [{ realm: 'france' }]; reject(P, support()); P.s.retired = [];
    success(P.run(support())); reject(P, support(1, 'austria', { realm: 'castile' })); reject(P, { t: 'endTurn' }); success(answer(P, 'no'));
    const Q = contentTable(['france', 'aragon', 'castile'], 'S1-05');
    reject(Q, { t: 'diplomacy', realm: 'aragon', marriage: true });
    const T = contentTable(['france', 'netherlands', 'castile'], 'S1-02'); T.s.mats[1].ruler = { name: 'Estates-General' };
    reject(T, { t: 'diplomacy', realm: 'netherlands', marriage: true });
});

test('Legal projection is pure, private to active seat, filters ownership/Claims, and exposes prices to the actual shared HUD form', () => {
    const P = table(); claims(P); P.s.mats[0].towns.find(t => t.name === 'Tirol').rebel = { size: 'small' };
    const before = JSON.stringify(P.s), projected = view(P, 0); assert.equal(JSON.stringify(P.s), before);
    const partner = projected.diplo.transactions.partners.find(p => p.id === 'france');
    assert.ok(partner.provinces.some(p => p.province === 'Champagne')); assert.ok(partner.provinces.some(p => p.province === 'Österreich'));
    assert.ok(!partner.provinces.some(p => ['Wien', 'Paris', 'Tirol', 'Salamanca'].includes(p.province)));
    assert.equal(view(P, 1).diplo.transactions.partners.length, 0);
    const UI = P.get('EUContentUI'), html = UI.diplomacy(projected);
    assert.match(html, /data-diplomatic-deal/); assert.match(html, /data-deal-price/); assert.doesNotMatch(html, /data-deal-marriage/); assert.doesNotMatch(html, /data-deal-alliance/); assert.match(html, /data-deal-up/);
    assert.match(html, /data-deal-province="Österreich"/); assert.match(html, /min="3" max="15"/);
    success(P.run(support())); assert.match(UI.event(view(P, 0)), /data-withdraw-diplomacy/); assert.doesNotMatch(UI.event(view(P, 1)), /data-withdraw-diplomacy/);
});

test('Old v2 paidRelations consent saves remain valid, with the same draws and exactly-once cost', () => {
    const P = table();
    const step = { op: 'paidRelations', from: 'austria', target: 'france', types: ['marriage', 'alliance'], deck: 'DIP', seat: 0 };
    P.s.contentEvent = { version: 2, source: 'diplomacy', id: 'DIPLOMACY:legacy', title: 'Legacy agreement', actor: 0, qseq: 0, question: null,
        memory: { root: {} }, tasks: [{ who: 'france', scope: 'root', step: { op: 'choice', choices: [{ id: 'no', steps: [] }, { id: 'yes', steps: [step] }] } }], steps: [],
        offer: { from: 'austria', target: 'france', types: ['marriage', 'alliance'], deck: 'DIP', accepted: false } };
    success(P.get('scriptRun')(P.s)); const Q = reload(P);
    for (const T of [P, Q]) { success(answer(T, 'yes')); finishChoices(T, () => 'yes'); }
    assert.deepEqual(plain(P.s), plain(Q.s)); assert.equal(P.s.mats[0].monarch.dip, 6); assert.equal(P.s.turn.seat, 1);
});
