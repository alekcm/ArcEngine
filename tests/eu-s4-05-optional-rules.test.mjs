// S4-05 "Imperial Imps" Optional Rules 17–19 (Defying Destiny, p. 11).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, finishChoices } from './eu-content-support.mjs';

function table(realms) {
    const P = contentTable(realms, 'S4-05');
    P.s.nprEmpire = { id: 'austria', name: 'Austria', npr: true, emperor: true, imperialAuthority: 3, influence: [] };
    P.s.dnpr = { green: 'austria' };
    const G = P.get('EUGeography'), capitals = { bavaria: 'München', saxony: 'Dresden', france: 'Paris', brandenburg: 'Berlin', bohemia: 'Praha', milan: 'Milano' };
    for (const m of Object.values(P.s.mats)) {
        m.religion = 'catholic';
        const name = capitals[m.id], prov = name && G.province(name, P.s);
        if (prov && !(m.towns || []).some(t => t.capital)) (m.towns ||= []).push({ name, area: prov.area, size: 'large', capital: true });
    }
    return P;
}
const openBattle = (P, seat, where, npr) => {
    P.s.turn.phase = 'action'; P.s.turn.seat = seat;
    const r = P.run({ t: 'warOnNpr', realm: npr, casus: true }, seat); assert.equal(r.ok, true, r.reason);
    P.s.turn.seat = seat; P.s.turn.startForces = [];
    P.s.mats[seat].armies = [{ id: 'army-t', where, units: [{ type: 'infantry', count: 4 }] }];
    const b = P.run({ t: 'defendNpr', where, npr }, seat); assert.equal(b.ok, true, b.reason);
    const battle = P.s.battles.find(x => x.open);
    P.get('initializeBattleSides')(P.s, battle);
    return battle;
};

test('OR18: an NPR Emperor backs HRE Member NPRs against an outside PR with 2 × Imperial Authority', () => {
    const P = table(['france', 'bavaria']);
    const npr = P.get('EUNpr'), member = npr.realms(P.s).find(r => npr.isNpr(P.s, r.id) && r.id !== 'austria'
        && P.get('realmHreMember')(P.s, r.id) && npr.provinces(P.s, r.id).length && npr.areaNames(P.s, r.id).some(a => ['RHINELAND', 'WESTPHALIA', 'BAVARIA & SWABIA'].includes(a)));
    const area = npr.areaNames(P.s, member.id).find(a => ['RHINELAND', 'WESTPHALIA', 'BAVARIA & SWABIA'].includes(a));
    const battle = openBattle(P, 0, area, member.id);
    const aid = battle.sides[1].factions.find(f => f.id === 'imperial-solidarity');
    assert.ok(aid, 'the Emperor sends Units');
    assert.equal(aid.count, 6); assert.equal(aid.realm, 'austria'); assert.ok(battle.solidarity);
    // A Member PR (Bavaria, Capital in the HRE) attacking the same Member gets no such aid.
    const Q = table(['bavaria', 'france']);
    const other = openBattle(Q, 0, area, member.id);
    assert.ok(!other.sides[1].factions.some(f => f.id === 'imperial-solidarity'));
});

test('OR18: the NPR Emperor defending against an HRE Member PR adds Imperial Authority to its Units', () => {
    const P = table(['bavaria', 'france']);
    const npr = P.get('EUNpr'), area = npr.areaNames(P.s, 'austria').find(a => /AUSTRIA|TIROL|STYRIA|CARINTHIA|AUSTRIA/.test(a)) || npr.areaNames(P.s, 'austria')[0];
    const mc = P.get('nprDefence')(P.s, 'austria', area).units;
    const battle = openBattle(P, 0, area, 'austria');
    const self = battle.sides[1].factions.find(f => f.realm === 'austria');
    assert.equal(self.count, mc + 3);
    const R = contentTable(['bavaria'], 'S4-01'); // no OR18: plain capacity
    assert.ok(!(R.get('scenarioOf')(R.s)?.rules?.optionalRules || []).includes('OR18'));
});

test('OR18: a solidarity victory raises Imperial Authority by 1', () => {
    const P = table(['france', 'bavaria']);
    const npr = P.get('EUNpr'), member = npr.realms(P.s).find(r => npr.isNpr(P.s, r.id) && r.id !== 'austria' && P.get('realmHreMember')(P.s, r.id)
        && npr.areaNames(P.s, r.id).some(a => ['RHINELAND', 'WESTPHALIA', 'BAVARIA & SWABIA'].includes(a)));
    const area = npr.areaNames(P.s, member.id).find(a => ['RHINELAND', 'WESTPHALIA', 'BAVARIA & SWABIA'].includes(a));
    const battle = openBattle(P, 0, area, member.id);
    P.s.mats[0].armies[0].units = [];   // the outsider is wiped out
    P.get('finishBattle')(P.s, battle, null, null);
    assert.equal(P.s.nprEmpire.imperialAuthority, 4);
});

test('OR18: Declaring War on an HRE Member NPR also declares on 2 Members of its Capital Area with a CB', () => {
    const P = table(['bavaria', 'france']);
    const npr = P.get('EUNpr'), cap = P.get('electionCapitalArea');
    const members = npr.realms(P.s).filter(r => npr.isNpr(P.s, r.id) && r.id !== 'austria' && npr.provinces(P.s, r.id).length && P.get('realmHreMember')(P.s, r.id));
    const byArea = {}; for (const r of members) (byArea[cap(P.s, r.id)] ||= []).push(r.id);
    const [area, ids] = Object.entries(byArea).find(([, list]) => list.length >= 3);
    const [target, ...rest] = ids;
    P.s.mats[0].casusBelli = rest.slice(0, 1);   // a CB token on one of them
    P.s.mats[0].claims = [area];                 // a Claim (Guarantee) covers the rest of the Area
    P.s.turn.phase = 'action'; P.s.turn.seat = 0;
    const r = P.run({ t: 'warOnNpr', realm: target, casus: true }, 0);
    assert.equal(r.ok, true, r.reason);
    assert.equal(r.result.log.data.solidarity.length, 2);
    assert.equal(P.s.wars.filter(w => w.attacker === 'bavaria').length, 3);
    assert.ok(P.s.wars.filter(w => w.solidarity).every(w => rest.includes(w.defender)));
    // Without any CB on the neighbours, nothing extra is declared.
    const Q = table(['bavaria', 'france']); Q.s.turn.phase = 'action'; Q.s.turn.seat = 0;
    const q = Q.run({ t: 'warOnNpr', realm: target, casus: true }, 0);
    assert.equal(q.ok, true); assert.equal(Q.s.wars.length, 1);
});

test('OR18: Phase 2 start — 3+ non-Core Provinces in an HRE Area without a Guarantee draw the NPR Emperor into War', () => {
    const P = table(['bavaria', 'france']);
    const mat = P.s.mats[1], G = P.get('EUGeography');
    const area = G.areaName('WESTPHALIA', P.s), names = G.snapshot(P.s).areas.find(a => a.name === area).provinces.slice(0, 3);
    for (const name of names) mat.towns.push({ name, area, size: 'small', capital: false });
    P.s.dnprLand = {};
    assert.equal(P.get('imperialSolidarityPhase2')(P.s).map(h => h.realm).join(), 'france');
    assert.ok(P.s.wars.some(w => w.attacker === 'austria' && w.defender === 'france' && w.npr));
    // A Claim (the Guarantee of the DD setup tables) in that Area prevents it; so does a PR Emperor's CB instead of a War.
    const Q = table(['bavaria', 'france']); const m = Q.s.mats[1];
    for (const name of names) m.towns.push({ name, area, size: 'small', capital: false });
    m.claims = [area];
    assert.equal(Q.get('imperialSolidarityPhase2')(Q.s).length, 0);
    m.claims = []; Q.s.nprEmpire = null; Q.s.mats[0].emperor = true; Q.s.mats[0].imperialAuthority = 3;
    assert.equal(Q.get('imperialSolidarityPhase2')(Q.s)[0].cb, 'bavaria');
    assert.ok(Q.s.mats[0].casusBelli.includes('france'));
    assert.equal(Q.s.wars?.length || 0, 0);
});

test('OR18: a PR Fully Annexing an HRE Member loses 1 Influence in HRE Areas per Tax gained', () => {
    const P = table(['bavaria', 'france']);
    const npr = P.get('EUNpr'), S = P.get('EUSiege'), mat = P.s.mats[0];
    const member = npr.realms(P.s).find(r => npr.isNpr(P.s, r.id) && r.id !== 'austria' && S.realmProvinces(P.s, r.id).length === 1 && P.get('realmHreMember')(P.s, r.id));
    const tax = npr.baseTax(P.s, member.id);
    mat.influence = [{ area: 'RHINELAND', value: 3 }, { area: 'SAXONY', value: 2 }, { area: 'CENTRAL ITALY', value: 1 }];
    const before = mat.influence.reduce((n, c) => n + c.value, 0);
    for (const m of Object.values(P.s.mats)) { m.alliances = []; m.marriages = []; m.activeAllies = []; m.occupied = []; }
    P.s.wars = [{ id: 'main', attacker: 'bavaria', defender: member.id, npr: true }]; P.s.warSeq = 1;
    for (const row of S.realmProvinces(P.s, member.id)) mat.occupied.push({ name: row.name, area: row.area, owner: row.owner, npr: row.npr, size: row.size });
    mat.armies = [{ where: mat.occupied[0].area, units: [{ type: 'infantry', count: 4, mercenary: false }] }];
    P.s.turn.phase = 'peace'; P.s.turn.step = 'D'; P.s.turn.seat = null;
    assert.equal(P.R.warVictory(P.s, P.s.wars[0]).kind, 'total');
    const r = P.run({ t: 'peace', realm: member.id, term: 'annexation' }, 0);
    assert.equal(r.ok, true, r.reason);
    const after = mat.influence.reduce((n, c) => n + c.value, 0);
    assert.equal(before - after, Math.min(tax, before));
    assert.equal(P.s.log.filter(l => l.kind === 'peace').at(-1).data.solidarityInfluence?.tax, tax);
});

test('OR19: an NPR Emperor at Imperial Authority 1 triggers an election decided by Elector votes', () => {
    const P = table(['bavaria', 'saxony']);
    P.s.nprEmpire.imperialAuthority = 1;
    const electors = P.get('advancedElectors')(P.s);
    assert.ok(electors.some(e => e.realm === 'saxony' && /столица/.test(e.why)), 'Saxony votes for its own Capital Area');
    // Bavaria's Capital is not an Elector Area; give it the most Influence in two Electorates.
    P.s.mats[0].influence = [{ area: 'BRANDENBURG', value: 2 }, { area: 'RHINELAND', value: 2 }];
    assert.ok(P.get('queueAdvancedElection')(P.s));
    assert.ok(!P.get('queueAdvancedElection')(P.s), 'one election per trigger per Round');
    assert.equal(P.s.hreElectionQueue[0].triggers[0], 'authority');
    const r = P.get('runQueuedImperialElections')(P.s); assert.equal(r.ok, true, r.reason);
    const votes = {};
    finishChoices(P, (q, d) => { votes[q.seat] = true; return d.variants.find(v => v.id === 'bavaria')?.id || d.variants[0].id; });
    const log = P.s.log.filter(l => l.kind === 'election').at(-1).data;
    assert.ok(log.advanced); assert.equal(log.emperor, 'bavaria');
    assert.equal(P.s.nprEmpire, null); assert.ok(P.s.mats[0].emperor);
    assert.equal(P.s.mats[0].imperialAuthority, 2, '+1 when the new Emperor starts below +3');
});

test('OR19: a tie keeps the current Emperor; Wien is checked at the start of Phase 3', () => {
    const P = table(['bavaria', 'saxony']);
    P.s.mats[0].influence = [{ area: 'BRANDENBURG', value: 2 }, { area: 'WESTPHALIA', value: 2 }];
    P.s.mats[1].influence = [{ area: 'RHINELAND', value: 2 }];   // 2 votes each: Saxony's Capital and Rhineland
    assert.ok(!P.get('queueAdvancedElection')(P.s), 'Austria holds Wien and Authority is 3');
    P.s.dnprLand = { Wien: 'bohemia' };   // Wien is no longer Austria's
    assert.ok(!P.get('queueAdvancedElection')(P.s), 'Wien is read only at the start of Phase 3');
    assert.ok(P.get('queueAdvancedElection')(P.s, 'peace'));
    assert.equal(P.get('runQueuedImperialElections')(P.s).ok, true);
    finishChoices(P, (q, d) => d.variants.find(v => v.id === (q.seat === 0 ? 'bavaria' : 'saxony'))?.id);
    const log = P.s.log.filter(l => l.kind === 'election').at(-1).data;
    assert.match(log.reason, /ничья/); assert.equal(P.s.nprEmpire.id, 'austria');
});

test('OR17: an Event Alliance between two NPRs merges them into one DNPR', () => {
    const P = table(['bavaria', 'saxony']);
    const npr = P.get('EUNpr');
    const pair = npr.realms(P.s).filter(r => npr.isNpr(P.s, r.id) && !['austria', 'france', 'denmark'].includes(r.id) && npr.provinces(P.s, r.id).length).slice(0, 2).map(r => r.id);
    const merged = P.get('mergeNprs')(P.s, pair[0], pair[1]);
    assert.ok(merged && pair.includes(merged.survivor));
    assert.equal(Object.values(P.s.dnpr).filter(id => id === merged.survivor).length, 1);
    assert.equal(npr.provinces(P.s, merged.absorbed).length, 0);
    assert.ok(merged.provinces.every(name => npr.allProvinces(P.s, merged.survivor).some(p => p.name === name)));
    // Merging with the existing green DNPR keeps the DNPR's colour.
    const Q = table(['bavaria', 'saxony']); const ulm = Q.get('EUNpr').realms(Q.s).find(r => r.id === pair[0]).id;
    const m2 = Q.get('mergeNprs')(Q.s, 'austria', ulm);
    assert.equal(m2.colour, 'green'); assert.equal(m2.survivor, 'austria');
});
