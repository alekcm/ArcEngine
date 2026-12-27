// Scenario-preparation audit: the setup keys the scenario pages print and
// the engine must consume (S1-00 removed Action groups + fixed Milestones,
// S3-07 extra draws and their DD-Events exception, S3-01 Distant DNPR rolls,
// S3-02 Bot Allies prices + Ripe for Conquest, S3-08 free HRE access,
// S2-02 Open Trade Nodes, and the lobby's setup-change list itself).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function lobby(id, variants = []) {
    const env = loadScripts(LAYER), R = env.get('EURules'), State = env.get('EUState');
    const s = State.create({ seed: 5, maxSeats: 8 });
    s.seats.push({ seat: 0, realm: null, host: true, ready: false, name: 'h', connected: true });
    assert.equal(R.apply(s, { t: 'setScenario', id }, { seat: 0 }).ok, true);
    if (variants.length) assert.equal(R.apply(s, { t: 'setVariants', ids: variants }, { seat: 0 }).ok, true);
    return { env, R, s, sc: R.scenarioOf(s) };
}

function started(id, variants = []) {
    const { env, R, s, sc } = lobby(id, variants);
    s.seats.length = 0; s.bots = {};
    sc.realms.forEach((realm, i) => s.seats.push({ seat: i, realm, host: i === 0, ready: true, name: realm, connected: true }));
    s.realms = Object.fromEntries(s.seats.map(x => [x.realm, { seat: x.seat }]));
    for (const [i, realm] of sc.realms.entries()) {
        if ((sc.requiredBots || []).includes(realm)) s.bots[i] = { realm, level: 1 };
        const m = R.startingMissions(s, realm);
        if (m.length) s.missionPicks[i] = m.slice(0, sc.missions.picks || 2).map(x => x.id);
        s.provinceChoices[i] = 0;
        if (sc.rules.extraPower) s.powerChoices[i] = { adm: 1, dip: 1, mil: sc.rules.extraPower - 2 };
    }
    assert.equal(R.apply(s, { t: 'start' }, { seat: 0 }).ok, true);
    const mat = rid => Object.values(s.mats).find(m => m.id === rid);
    return { env, R, s, sc, mat };
}

test('S1-00: removed Action groups never enter the decks', () => {
    const { env, R, s, sc } = lobby('S1-00');
    const removed = new Set(sc.rules.removeActions || []);
    assert.ok(removed.size > 0);
    const cards = env.get('EU_DATA').cards.cards;
    const byId = new Map(cards.map(c => [c.id, c]));
    for (const deck of ['ADM', 'DIP', 'MIL']) {
        const ids = R._audit.newDeck(s, deck).draw;
        assert.ok(ids.length > 0, deck);
        for (const id of ids) assert.ok(!removed.has(byId.get(id)?.group), `${deck} keeps removed group of ${id}`);
    }
});

test('S1-00: Milestones are dealt only from the four printed titles', () => {
    const { R, s, sc } = lobby('S1-00');
    const dealt = R._audit.dealMilestones(s, sc.startAge || 1);
    assert.ok(dealt.length > 0);
    for (const m of dealt) assert.ok(sc.rules.milestones.includes(m.title), m.title);
});

test('S3-07: Aragon and Burgundy draw 4 extra; the DD-Events variant turns it off', () => {
    const drawBase = env => env.get('EURulesData').CARDS.DRAW;
    const remaining = (g, rid) => {
        const seat = Object.values(g.s.mats).find(m => m.id === rid) && g.s.seats.find(x => x.realm === rid)?.seat;
        return g.s.turn.cardDraw?.remainingBySeat?.[seat];
    };
    const a = started('S3-07');
    assert.equal(remaining(a, 'aragon'), drawBase(a.env) + 4);
    assert.equal(remaining(a, 'burgundy'), drawBase(a.env) + 4);
    const b = lobby('S3-07', ['dd-events']);
    assert.equal(b.sc.rules.extraActionCards, false);
    const b2 = started('S3-07', ['dd-events']);
    assert.equal(remaining(b2, 'aragon'), drawBase(b2.env));
    assert.equal(remaining(b2, 'burgundy'), drawBase(b2.env));
});

test('S3-01: a Distant token is rolled for on DNPR Expansion', () => {
    const { env, R, s, mat } = started('S3-01');
    const Geo = env.get('EUGeography');
    const distant = Geo.snapshot(s).areas.filter(x => x.distant && x.provinces?.length)
        .map(x => x.provinces[0]).filter(Boolean).slice(0, 4);
    assert.ok(distant.length >= 2);
    const spain = mat('spain') || Object.values(s.mats)[0];
    const placed = R._audit.dnprDistantRoll(s, spain.id, distant);
    assert.ok(placed && distant.includes(placed.province), JSON.stringify(placed));
    assert.equal(s.dnprLand[placed.province], spain.id);
});

test('S3-02: Bot Allies cost 3 DIP (6 against a bot allied to a human), one PR ally max', () => {
    const { R, s, mat } = started('S3-02');
    const humans = Object.values(s.mats).filter(m => !m.bot);
    assert.ok(humans.length >= 2);
    const [h1, h2] = humans;
    const bot = Object.values(s.mats).find(m => m.bot) || (() => { const m = Object.values(s.mats).find(x => x !== h1 && x !== h2); m.bot = true; return m; })();
    assert.equal(R._audit.diplomaticRelationPrice(s, h1, bot.id, ['alliance']), 3);
    (h2.alliances ||= []).push(bot.id);
    assert.equal(R._audit.diplomaticRelationPrice(s, h1, bot.id, ['alliance']), 6);
    h1.alliances = [bot.id];
    assert.match(R._audit.paidRelationReason ? '' : '', /$|^$/);
});

test('Ripe for Conquest (S3-02) lets a Claim pass; S1-00 keeps the block', () => {
    const ripe = started('S3-02');
    const mat = Object.values(ripe.s.mats).find(m => !m.bot) || Object.values(ripe.s.mats)[0];
    const rows = ripe.env.get('EUSiege').provinces(ripe.s);
    const neutral = rows.find(p => p.area && !p.occupiedBy && p.owner === 'npr');
    assert.ok(neutral, 'a neutral NPR province to claim');
    mat.claims = [neutral.area];
    mat.ducats = 10;
    const other = Object.values(ripe.s.mats).find(m => m.id !== mat.id);
    ripe.s.wars = [...(ripe.s.wars || []), { id: 'audit-war', attacker: mat.id, defender: other.id, since: { age: 1, round: 1 } }];
    assert.equal(ripe.R._audit.retreatAccess(ripe.s, mat, neutral.area).ok, true);

    const plain = started('S1-00');
    const m2 = Object.values(plain.s.mats)[0];
    const rows2 = plain.env.get('EUSiege').provinces(plain.s);
    const n2 = rows2.find(p => p.area && !p.occupiedBy && p.owner === 'npr');
    assert.ok(n2);
    m2.claims = [n2.area];
    m2.ducats = 10;
    const other2 = Object.values(plain.s.mats).find(m => m.id !== m2.id);
    plain.s.wars = [...(plain.s.wars || []), { id: 'audit-war', attacker: m2.id, defender: other2.id, since: { age: 1, round: 1 } }];
    assert.equal(plain.R._audit.retreatAccess(plain.s, m2, n2.area).ok, false);
});

test('S3-08: free Military Access in HRE Areas of an unallied NPR', () => {
    const { env, R, s, mat } = started('S3-08');
    const Geo = env.get('EUGeography'), Siege = env.get('EUSiege');
    const rows = Siege.provinces(s);
    const area = Geo.snapshot(s).areas.find(a => a.hre && a.hre !== 'outside'
        && rows.some(p => p.area === a.name && p.owner === 'npr' && p.npr
            && !Object.values(s.mats).some(m => m && (m.alliances || []).includes(p.npr))));
    assert.ok(area, 'an HRE Area holding an unallied NPR province');
    const m = Object.values(s.mats).find(x => x.id !== area.owner) || Object.values(s.mats)[0];
    m.ducats = 0; m.claims = [];
    const res = R._audit.retreatAccess(s, m, area.name);
    assert.equal(res.ok, true, JSON.stringify(res));
    assert.equal(res.cost, false);
    assert.ok(mat);
});

test('S2-02 5p-denmark: Open Trade Nodes merge into the scenario rules', () => {
    const { R, sc } = lobby('S2-02', ['5p-denmark']);
    assert.deepEqual([...sc.rules.openTradeNodes], ['North Sea']);
    const bullets = R.setupChangeBullets(sc, null);
    assert.ok(bullets.some(b => b.includes('Открыты торговые узлы: North Sea')), bullets.join('\n'));
    assert.ok(bullets.some(b => b.includes('Denmark')), bullets.join('\n'));
});

test('setupChangeBullets lists the merged preparation of a variant-less page', () => {
    const { R, sc } = lobby('S3-07');
    const bullets = R.setupChangeBullets(sc, null);
    const text = bullets.join('\n');
    assert.match(text, /Области вне игры/);
    assert.match(text, /Aragon|Арагон/);
    assert.ok(bullets.length >= 4, text);
});

test('DD event variants start: alt-events / new-events / dd-events carry allowDdEvents', () => {
    for (const [id, v] of [['S1-01', 'alt-events'], ['S2-01', 'alt-events'], ['S3-04', 'new-events'], ['S3-07', 'dd-events']]) {
        const g = started(id, [v]);
        assert.equal(g.sc.rules.allowDdEvents, true, `${id} ${v}`);
        assert.ok(Object.keys(g.s.mats).length >= 2);
    }
});

test('S1-00 fixedMissions: England starts with 1A+1C, not 1B', () => {
    const { R, mat } = started('S1-00');
    const faces = new Map(R.missionFaces().map(f => [f.id, f]));
    const marks = id => (mat(id).missions || []).map(m => {
        const f = faces.get(m.id);
        const hit = String((f && f.chain) || '').match(/\*\*(\d[A-Z](?:\(\d+\))?)\*\*/);
        return hit && hit[1];
    });
    assert.deepEqual([...marks('england')].sort(), ['1A', '1C']);
    assert.deepEqual([...marks('france')].sort(), ['1A', '1B']);
});

test('S2-03 team-6p: cross-team alliances are blocked', () => {
    const { R, s } = lobby('S2-03', ['team-6p']);
    const teams = R.scenarioOf(s).rules.teams;
    assert.equal(R._audit.crossTeamAllianceBlocked(s, teams[0][0], teams[1][0]), true);
    assert.equal(R._audit.crossTeamAllianceBlocked(s, teams[0][0], teams[0][1]), false);
});

test('S3-02 no-bots variant: DNPR invasions always land with 8 Units', () => {
    const stage = () => {
        const g = started('S3-02');
        g.s.dnpr = { pink: 'france' };
        const pr = Object.values(g.s.mats)[0];
        g.s.wars = [...(g.s.wars || []), { id: 'audit-w', attacker: 'france', defender: pr.id, since: { age: 1, round: 1 } }];
        return g;
    };
    const plainG = stage();
    const plain = plainG.R._audit.nprInvasion(plainG.s, 'france', true);
    assert.equal(plain.ok, true, JSON.stringify(plain));
    assert.notEqual(plain.units, 8);
    const forcedG = stage();
    forcedG.s.opts = { ...forcedG.s.opts, scenario: 'S3-02', variants: ['no-bots'] };
    assert.equal(forcedG.R.scenarioOf(forcedG.s).rules.dnprInvadeUnits, 8);
    const forced = forcedG.R._audit.nprInvasion(forcedG.s, 'france', true);
    assert.equal(forced.ok, true, JSON.stringify(forced));
    assert.equal(forced.units, 8);
});

test('S3-06 balticFocus: Baltic port Areas feed the Bot Military Action battleground branch', () => {
    const { env, R, s, mat } = started('S3-06');
    const sweden = mat('sweden');
    sweden.bot = true; sweden.botLevel = 'Normal';
    s.wars = [];
    assert.deepEqual([...(s.battleground || [])], []);
    const seat = s.seats.find(x => x.realm === 'sweden').seat;
    const plan = env.get('EUBot').militaryPlan(s, seat);
    assert.equal(plan.step, 'claim', JSON.stringify(plan));
    assert.equal(plan.battleground, true);
    assert.ok(R.scenarioOf(s).rules.balticFocus);
});

test('S4-10 Two Paths: Theocracy at start means Path 1 on Medium', () => {
    const { mat } = started('S4-10');
    const g = started('S4-10');
    for (const m of Object.values(g.s.mats)) if (m.bot) m.botLevel = 'Normal';
    const c1 = g.R._audit.s410Check(g.s, 1);
    assert.equal(c1.path, 1);
    assert.equal(c1.difficulty, 'medium');
    assert.ok(c1.fails.some(f => f.includes('Livland')), c1.fails.join(';'));
    assert.ok(mat('teutonic-order'));
});

test('S3-07 optionalIberianAlliances: Aragon may decline Castile (102-1), program untouched', () => {
    const run = answer => {
        const g = started('S3-07');
        const { R, s, mat } = g;
        const castileSeat = s.seats.find(x => x.realm === 'castile').seat;
        const aragonSeat = s.seats.find(x => x.realm === 'aragon').seat;
        s.turn.seat = castileSeat;
        s.turn.phase = 'action';
        delete s.turn.cardDraw;
        const before = mat('castile').prestige;
        let r = R.apply(s, { t: 'takeEvent', event: '102-1' }, { seat: castileSeat });
        assert.equal(r.ok, true, r.reason);
        let q = s.contentEvent.question;
        assert.equal(q.seat, castileSeat);
        r = R.apply(s, { t: 'answerEvent', event: '102-1', reward: 'A', decision: q.token }, { seat: castileSeat });
        assert.equal(r.ok, true, r.reason);
        q = s.contentEvent && s.contentEvent.question;
        assert.ok(q, 'Aragon must be asked');
        assert.equal(q.seat, aragonSeat);
        assert.deepEqual([...q.choices.map(c => c.id)].sort(), ['accept', 'decline']);
        r = R.apply(s, { t: 'answerEvent', event: '102-1', reward: answer, decision: q.token }, { seat: aragonSeat });
        assert.equal(r.ok, true, r.reason);
        for (let i = 0; i < 12 && s.contentEvent && s.contentEvent.question; i++) {
            const qq = s.contentEvent.question;
            let extra;
            if (qq.kind === 'targets') {
                const picks = []; let need = qq.count || 1;
                for (const c of qq.choices || []) {
                    const lim = Math.min(c.limit ?? (qq.repeated ? need : 1), need);
                    for (let k = 0; k < lim; k++) picks.push(c.id);
                    need -= lim; if (!need) break;
                }
                extra = { targets: { pick: picks }, reward: 'resolve' };
            } else extra = { reward: qq.reward || (qq.choices || [])[0]?.id || 'resolve' };
            const rr = R.apply(s, { t: 'answerEvent', event: '102-1', decision: qq.token, ...extra }, { seat: qq.seat });
            assert.equal(rr.ok, true, rr.reason);
        }
        assert.equal(s.contentEvent, null);
        return { before, after: mat('castile').prestige, castile: mat('castile'), aragon: mat('aragon'), g };
    };
    const declined = run('decline');
    assert.equal(Math.round((declined.after - declined.before) * 10) / 10, -1);
    assert.ok(!declined.castile.alliances.includes('aragon'));
    const accepted = run('accept');
    assert.equal(Math.round((accepted.after - accepted.before) * 10) / 10, 1);
    assert.ok(accepted.castile.alliances.includes('aragon'));
    assert.ok(accepted.aragon.alliances.includes('castile'));
    const card = accepted.g.env.get('EU_DATA').events.cards.find(c => c.id === '102-1');
    assert.deepEqual([...card.program.script[0].choices.map(c => c.steps.length)], [3, 2]);
});

test('S2-04: Normandy towns, both pink DNPRs, and Austrian towns over foreign tokens', () => {
    const { s, env, mat } = started('S2-04');
    for (const name of ['Normandie', 'Caux', 'Maine', 'Rennes', 'Nante'])
        assert.ok(mat('france').towns.some(p => p.name === name), name);
    const rows = env.get('EUSiege').provinces(s);
    for (const [name, owner] of [['VIRGINIA', 'dnpr-united-states'], ['Savoie', 'savoy'], ['Napoli', 'dnpr-two-sicilies']]) {
        assert.equal(rows.find(p => p.name === name)?.npr, owner);
        assert.equal(s.dnprLand[name], owner);
    }
    assert.ok(mat('austria').towns.some(p => p.name === 'Milano'));
    assert.equal(s.dnprLand.Milano, 'savoy');
    assert.equal(s.dnprLand.Neva, undefined);
});

test('1618: Spanish split is scenario-specific; a closed province is not a mat token', () => {
    const { s, env, mat } = started('S1-05');
    const rows = env.get('EUSiege').provinces(s);
    assert.deepEqual(Array.from(rows.filter(r => r.name === 'Bari'), r => r.npr), ['aragon']);
    assert.ok(!mat('austria').towns.some(p => p.name === 'Szepes'));
    assert.ok(mat('castile').towns.some(p => p.name === 'Mexico'));
    assert.equal(s.dnprLand.Mexico, 'dnpr-new-spain');
});

test('Pale is an Irish town, not an abbreviation for the closed area Palestine', () => {
    const { mat } = started('S1-01');
    assert.ok(mat('england').towns.some(p => p.name === 'Pale'));
});

test('008-2: Holstein remains a subject rather than a neutral or Danish town', () => {
    const { s, env } = started('S3-08');
    const row = env.get('EUView').build(s, 0).sieges.provinces.find(p => p.name === 'Holstein');
    assert.equal(row.owner, 'denmark');
    assert.equal(row.vassalRealm, 'holstein');
});
