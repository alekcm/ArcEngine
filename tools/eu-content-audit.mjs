// Reproducible BASE content inventory + protocol smoke, NOT a printed-rule oracle.
// node tools/eu-content-audit.mjs [--write] [--no-smoke]
// --write refreshes EU4/review/content-coverage.json; no timestamps or RNG noise.
// A successful smoke run proves termination/privacy/replay for its fixture only.
// It deliberately declines parameterized granted Actions; focused tests and the
// real-browser harness cover those separately. Never label this as 100% coverage.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from '../tests/eu-page.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = page(), get = n => P.env.get(n), R = get('EURules'), Players = get('EUPlayers'), data = get('EU_DATA');
const base = row => !/(?:^|\/)dd-/.test(row.source || '');
const events = data.events.cards.filter(base), missions = data.ideas.missions.filter(base);
const scenarios = data.scenarios.scenarios.filter(s => /^S1-0[0-6]$|^S2-0[1-7]$/.test(s.id));
const tests = fs.readdirSync(path.join(ROOT, 'tests')).filter(n => /^eu-.*\.test\.mjs$/.test(n)).sort()
    .map(n => ({ file: 'tests/' + n, lines: fs.readFileSync(path.join(ROOT, 'tests', n), 'utf8').split('\n') }));
function references(id) {
    // Literal source references are navigation aids, NOT proof of any outcome.
    return tests.flatMap(t => {
        const lines = t.lines.flatMap((s, i) => s.includes("'" + id + "'") || s.includes('"' + id + '"') ? [i + 1] : []);
        return lines.length ? [{ file: t.file, lines }] : [];
    });
}
function choices(value, at = 'program', out = []) {
    if (!value || typeof value !== 'object') return out;
    if (value.op === 'choice') out.push({ path: at, options: value.choices.map(c => c.id) });
    if (value.variants) out.push({ path: at + '.variants', options: value.variants.map(v => v.id) });
    for (const [k, v] of Object.entries(value)) if (v && typeof v === 'object') choices(v, at + '.' + k, out);
    return out;
}
function fixture(card) {
    const realms = [...new Set([card.realm || 'austria', 'france', 'castile', 'england'])].slice(0, 3);
    const s = P.State.create({ seed: 37 });
    for (const [seat, id] of realms.entries()) {
        const realm = Players.realm(id); assert.ok(realm?.setup, id);
        s.seats.push({ seat, realm: id, host: !seat, ready: true, name: id, connected: true });
        const m = s.mats[seat] = Players.mat(realm, undefined, s);
        s.hands[seat] = []; m.ducats = 100; m.monarch = { adm: 10, dip: 10, mil: 10 }; m.manpowerAvailable = 20;
    }
    s.phase = 'play'; s.turn.phase = 'action'; s.turn.seat = 0; s.turn.age = card.age || 1; s.turn.seating = realms.map((_, i) => i);
    s.eventDisplay = [{ id: card.id, faceUp: true, ducats: 2 }]; s.eventDeck = { age: s.turn.age, draw: [], discard: [] };
    s.decks = Object.fromEntries(['ADM', 'DIP', 'MIL'].map(deck => {
        const ids = data.cards.cards.filter(c => c.deck === deck).map(c => c.id);
        return [deck, { draw: ids.slice(0, 15), discard: ids.slice(15) }];
    }));
    get('ideaDisplay')(s); get('dealMilestones')(s, s.turn.age);
    s.tradeDeck = get('newTradeDeck')(s); R.merchantTable(s, true);
    // Save files are plain JSON. Start both copies with the same serialized shape.
    return JSON.parse(JSON.stringify(s));
}
function smoke(card, option, policy) {
    const state = fixture(card), saved = P.State.fromSave(P.State.toSave(state));
    assert.ok(saved.ok, saved.why); const replay = saved.state;
    const selected = [], declinedActions = [], performedActions = [], refusals = [];
    function run(cmd, seat) {
        const before = JSON.stringify(state), result = R.apply(state, cmd, { seat });
        if (!result.ok) { assert.equal(JSON.stringify(state), before, 'refusal must be atomic'); return result; }
        const other = R.apply(replay, cmd, { seat }); assert.ok(other.ok, 'replay: ' + other.reason);
        assert.equal(JSON.stringify(state), JSON.stringify(replay), 'save/replay drift after ' + cmd.t);
        return result;
    }
    let r = run({ t: 'takeEvent', event: card.id, ...(option ? { option: option.split('-')[0] } : {}), other: 1 }, 0);
    assert.ok(r.ok, r.reason);
    for (let i = 0; state.contentEvent && i < 300; i++) {
        const p = state.contentEvent, q = p.question;
        if (p.waitingBattle) {
            const b = state.battles.find(b => b.open); assert.ok(b, 'continuation without a Battle');
            r = run({ t: 'fight', where: b.where }, b.attacker); assert.ok(r.ok, r.reason); continue;
        }
        const seat = q?.seat ?? p.queue?.[0], view = R.pendingEventView(state, seat);
        assert.ok(view?.decision, 'pending without a private decision');
        assert.equal(R.pendingEventView(state, -1)?.decision, undefined, 'spectator received a private decision');
        const variants = view.decision.variants.slice();
        if (!q && option) variants.sort((a, b) => Number(b.id === option) - Number(a.id === option));
        else if (q?.kind === 'action') {
            if (variants.some(v => v.id === 'decline')) declinedActions.push(q.task.step.action);
            variants.sort((a, b) => Number(b.id === 'decline') - Number(a.id === 'decline'));
        } else if (policy === 'decline') variants.sort((a, b) => Number(['no', 'decline'].includes(b.id)) - Number(['no', 'decline'].includes(a.id)));
        let accepted = false; const errors = [];
        for (const v of variants) {
            if (v.action && variants.some(v => v.id === 'decline')) continue;
            const action = v.action ? { t: v.action.command, ...Object.fromEntries(v.action.fields.filter(f => f.kind !== 'optionalObject').map(f => [f.name, f.kind === 'number' ? f.min : f.options?.[0]])) } : null;
            const targets = {};
            for (const c of v.choices || []) {
                const limit = id => q?.choices.find(x => x.id === id)?.limit ?? c.count;
                targets[c.key] = c.optional && policy === 'decline' && !c.minimum ? [] : c.repeated
                    ? c.options.flatMap(id => Array(limit(id)).fill(id)).slice(0, c.count) : c.options.slice(0, c.count);
            }
            const cmd = { t: 'answerEvent', event: p.id, reward: v.id, targets, ...(q ? { decision: q.token } : {}), ...(action ? { action } : {}) };
            r = run(cmd, seat);
            if (r.ok) { if (action) performedActions.push(action.t); selected.push({ op: q?.task.step.op || 'legacy', option: v.id }); accepted = true; break; }
            errors.push(v.id + ': ' + r.reason);
        }
        if (errors.length) refusals.push(...errors);
        assert.ok(accepted, errors.join(' | ') || 'no executable answer');
    }
    assert.equal(state.contentEvent, null, 'continuation did not terminate in 300 steps');
    assert.equal(state.mats[0].eventsTaken, 1, 'one picked Event, not one per recipient');
    assert.equal(state.eventDeck.discard.filter(id => id === card.id).length + Number(get('eventCharacterInPlay')(state, card.id)), 1, 'one physical card: discarded OR in play as a Character');
    return { option, policy, result: 'pass', decisions: selected.length, declinedActions: [...new Set(declinedActions)], performedActions: [...new Set(performedActions)],
        // Refused optional choices may be expected in this setup; preserve them.
        fallbackAnswers: refusals, selected };
}

const runSmoke = !process.argv.includes('--no-smoke');
const report = { schema: 1, scope: 'Base game, Scenario Books I and II; excludes Defying Destiny and optional scenario variants',
    meaning: { runtime: 'Registered executable program, not proof of all printed effects.',
        smoke: 'Seed 37, wealthy 1444 PRs, all main options with first-valid and decline-optional policies. Optional parameterized Actions declined; mandatory simple grants executed. Tests privacy, atomic refusal, termination and exact save/replay.',
        testReferences: 'Literal ID occurrences in test sources: navigation only, not exhaustive outcome coverage.',
        printedOutcomeCertification: 'Not claimed. See content-status.md for confirmed gaps and unverified branches.' },
    excluded: { events: data.events.cards.length - events.length, realmMissions: data.ideas.missions.length - missions.length,
        scenarios: data.scenarios.scenarios.filter(s => !scenarios.includes(s)).map(s => s.id) },
    events: [], realmMissions: [], scenarios: [], soloMissions: [] };
let failures = 0, runs = 0;
for (const card of events) {
    const row = { id: card.id, title: card.title, source: card.source, age: card.age, programVersion: card.program?.version || (card.program ? 1 : null),
        choices: choices(card.program), testReferences: references(card.id), smoke: [] };
    if (!card.program) failures++;
    if (runSmoke) {
        const options = card.program?.version === 2 ? card.options.length ? card.options.map(o => o.key) : [null]
            : card.program?.variants.map(v => v.id) || [null];
        for (const option of options) for (const policy of ['first', 'decline']) {
            runs++;
            try { row.smoke.push(smoke(card, option, policy)); }
            catch (error) {
                failures++; row.smoke.push({ option, policy, result: 'fail', error: error.message.slice(0, 350) });
                console.error('FAIL', card.id, option, policy, error.message.slice(0, 350));
            }
        }
    }
    report.events.push(row);
}
const starts = new Map();
function missionStart(realm) {
    const who = realm === 'kalmar' ? 'denmark' : !realm || realm === 'generic' ? 'austria' : realm;
    if (!starts.has(who)) {
        const state = P.State.create({ seed: 37 });
        for (const [seat, id] of [who, who === 'france' ? 'castile' : 'france'].entries()) {
            state.seats.push({ seat, realm: id, host: !seat, ready: true, name: id, connected: true });
            if (Players.setupFor(Players.realm(id), state)?.provinceChoice) state.provinceChoices[seat] = 0;
        }
        const result = R.apply(state, { t: 'start' }, { seat: 0 }); assert.ok(result.ok, 'Mission setup: ' + who + ': ' + result.reason);
        starts.set(who, state);
    }
    return P.State.clone(starts.get(who));
}
for (const mission of missions) {
    const state = missionStart(mission.realm);
    const verdict = R.missionMet(state, state.mats[0], mission.id);
    const conditionRecognized = typeof verdict === 'boolean'; if (!conditionRecognized || !mission.reward?.program?.length) failures++;
    report.realmMissions.push({ id: mission.id, title: mission.title, source: mission.source, conditionRecognized,
        rewardVariants: mission.reward?.program?.map(v => v.id) || [], testReferences: references(mission.id) });
}
for (const sc of scenarios) {
    report.scenarios.push({ id: sc.id, title: sc.title, source: sc.source, year: sc.startYear, age: sc.startAge,
        rounds: sc.rounds, requiredBots: sc.requiredBots, testReferences: references(sc.id) });
    for (const m of sc.tierMissions || []) report.soloMissions.push({ id: m.id, title: m.title, source: m.source,
        conditionProgram: !!m.condition, rewardScript: !!m.reward?.script, choices: choices(m.reward), testReferences: references(m.id) });
}
assert.equal(events.length, 221); assert.equal(missions.length, 151); assert.equal(scenarios.length, 14); assert.equal(report.soloMissions.length, 24);
report.summary = { eventPrograms: report.events.filter(e => e.programVersion).length, realmMissionConditions: report.realmMissions.filter(m => m.conditionRecognized).length,
    realmMissionRewards: report.realmMissions.filter(m => m.rewardVariants.length).length, scenarios: scenarios.length, soloMissions: report.soloMissions.length,
    smokeRuns: runs, failures };
if (process.argv.includes('--write')) {
    const target = path.join(ROOT, 'EU4/review/content-coverage.json');
    fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n'); console.log(path.relative(ROOT, target));
}
console.log(JSON.stringify(report.summary));
process.exitCode = failures ? 1 : 0;
