import assert from 'node:assert/strict';
import { page } from './eu-page.mjs';
export const plain = v => JSON.parse(JSON.stringify(v));
export function success(r) { assert.equal(r.ok, true, r.reason); return r; }
export function contentTable(realms = ['austria', 'france', 'castile'], scenario = '') {
    const P = page(), get = n => P.env.get(n), R = get('EURules'), players = get('EUPlayers');
    const s = P.State.create({ seed: 37, scenario });
    for (const [seat, id] of realms.entries()) {
        s.seats.push({ seat, realm: id, host: !seat, ready: true, name: id, connected: true });
        s.mats[seat] = players.mat(players.realm(id), undefined, s); s.hands[seat] = [];
        // The printed Rulers' Battle Dice would open the free Ruler-as-General offer
        // before every Battle; a test that wants a Ruler in command sets him itself.
        if (s.mats[seat].ruler) s.mats[seat].ruler.dice = '';
    }
    s.phase = 'play'; s.turn.phase = 'action'; s.turn.seat = 0; s.turn.seating = realms.map((_, i) => i);
    s.decks = Object.fromEntries(['ADM', 'DIP', 'MIL'].map(deck => [deck, { draw: get('EU_DATA').cards.cards.filter(c => c.deck === deck).map(c => c.id), discard: [] }]));
    get('ideaDisplay')(s); R.merchantTable(s);
    return { ...P, get, R, s, run: (cmd, seat = 0) => R.apply(s, cmd, { seat }) };
}
export function startScenario(id) {
    const P = page(), get = n => P.env.get(n), R = get('EURules'), s = P.State.create({ seed: 37, scenario: id });
    const sc = get('EU_DATA').scenarios.scenarios.find(sc => sc.id === id);
    for (const [seat, realm] of sc.realms.entries()) {
        s.seats.push({ seat, realm, host: !seat, ready: true, name: realm, connected: true });
        if (sc.requiredBots.includes(realm)) s.bots[seat] = { realm, level: 'normal' };
        const setup = get('EUPlayers').setupFor(get('EUPlayers').realm(realm), s, sc);
        if (setup?.provinceChoice) s.provinceChoices[seat] = 0;
        const count = Math.min(sc.missions.picks || 0, R.startingMissions(s, realm).length);
        if (count) s.missionPicks[seat] = R.startingMissions(s, realm).slice(0, count).map(m => m.id);
        if (sc.rules.extraPower) {
            const power = { adm: 0, dip: 0, mil: 0 }; let remaining = sc.rules.extraPower;
            for (const field of Object.keys(power)) { power[field] = Math.min(remaining, (sc.rules.powerCap || 10) - 3); remaining -= power[field]; }
            s.powerChoices[seat] = power;
        }
    }
    success(R.apply(s, { t: 'start' }, { seat: 0 }));
    return { ...P, get, R, s, sc, run: (cmd, seat = 0) => R.apply(s, cmd, { seat }) };
}
export function beginEvent(P, id, option, seat = 0) {
    P.s.turn.phase = 'action'; P.s.turn.seat = seat;
    P.s.eventDisplay = [{ id, faceUp: true, ducats: 0 }]; P.s.eventDeck = { age: P.s.turn.age, draw: [], discard: [] };
    return success(P.run({ t: 'takeEvent', event: id, ...(option ? { option } : {}) }, seat));
}
export function answer(P, id, targets, action, seat) {
    const q = P.s.contentEvent?.question;
    assert.ok(q, 'must have an outstanding scripted decision');
    return P.run({ t: 'answerEvent', event: P.s.contentEvent.id, decision: q.token, reward: id,
        ...(targets ? { targets } : {}), ...(action ? { action } : {}) }, seat ?? q.seat);
}
export function finishChoices(P, choose = null, max = 180) {
    for (let i = 0; P.s.contentEvent && i < max; i++) {
        const p = P.s.contentEvent, q = p.question;
        if (p.waitingBattle) { const battle = P.s.battles.find(b => b.open); success(P.run({ t: 'fight', where: battle.where }, battle.attacker)); continue; }
        if (!q && p.queue) {
            const view = P.R.pendingEventView(P.s, p.queue[0]);
            let ok = false;
            for (const v of view.decision.variants) {
                const targets = Object.fromEntries(v.choices.map(c => [c.key, c.repeated ? Array(c.count).fill(c.options[0]) : c.options.slice(0, c.count)]));
                const r = P.run({ t: 'answerEvent', event: p.id, reward: v.id, targets }, p.queue[0]);
                if (r.ok) { ok = true; break; }
            }
            assert.ok(ok, 'legacy decision must have a legal answer'); continue;
        }
        assert.ok(q, 'continuation must be waiting for a decision or a battle');
        const decision = P.R.pendingEventView(P.s, q.seat).decision;
        let variants = decision.variants.slice();
        if (choose) { const id = choose(q, decision, i); if (id) variants.sort((a, b) => Number(b.id === id) - Number(a.id === id)); }
        else variants.sort((a, b) => Number(['no', 'decline'].includes(b.id)) - Number(['no', 'decline'].includes(a.id)));
        let ok = false, errors = [];
        for (const v of variants) {
            if (v.action) continue;
            const targets = Object.fromEntries((v.choices || []).map(c => [c.key, c.optional && !c.minimum ? [] : c.repeated
                ? c.options.flatMap(id => Array(q.choices.find(x => x.id === id)?.limit ?? c.count).fill(id)).slice(0, c.count) : c.options.slice(0, c.count)]));
            const r = answer(P, v.id, targets); if (r.ok) { ok = true; break; } errors.push(r.reason);
        }
        assert.ok(ok, errors.join('\n'));
    }
    assert.equal(P.s.contentEvent, null, 'decision sequence must terminate');
}
export function reject(P, command, seat = 0) {
    const before = JSON.stringify(P.s), result = P.run(command, seat);
    assert.equal(result.ok, false, 'command should be rejected'); assert.equal(JSON.stringify(P.s), before, 'including RNG and private state'); return result;
}

// Existing command/turn tests also need to complete recipient-owned Event
// decisions; they may not pretend takeEvent is a synchronous resource grant.
export function settleContent(env, s, onCommand = null, choose = null) {
    const R = env.get('EURules');
    finishChoices({ s, R, get: n => env.get(n), run: (cmd, seat = 0) => { const r = R.apply(s, cmd, { seat }); if (r.ok && onCommand) onCommand(cmd.t); return r; } }, choose);
}

// Drive the NEW saved phase clock, rather than treating D as the entire Phase 3.
export function reachPeaceD(P) {
    for(let i=0; P.s.turn.phase==='peace'&&['A','B','C'].includes(P.s.turn.step)&&i<12; i++) {
        const stage=P.s.turn.step; success(P.run({t:'peaceStep'}));
        if(stage!=='C') finishChoices(P);
    }
    assert.equal(P.s.turn.step,'D');
}
export function finishPeacePhase(env,s,onCommand=null) {
    const R=env.get('EURules'),P={s,R,get:n=>env.get(n),run:(cmd,seat=0)=>{const r=R.apply(s,cmd,{seat});if(r.ok&&onCommand)onCommand(cmd.t);return r;}};
    for(let i=0;s.turn.phase==='peace'&&i<150;i++){
        if(s.contentEvent){finishChoices(P);continue;}
        const b=s.battles.find(b=>b.open);if(b){success(P.run({t:'fight',where:b.where},b.attacker));continue;}
        const v=env.get('EUView').build(s,0).peace;
        if(v.phaseCommand==='nextPhase'){success(P.run({t:'nextPhase'}));continue;}
        if(!s.turn.step||s.turn.step==='D'){
            const r=R.peaceResolution(s);
            if(r.canPass&&!s.mats[r.seat]?.bot){success(P.run({t:'peacePass'},r.seat));continue;}
        }
        success(P.run({t:'peaceStep'}));
    }
    assert.notEqual(s.turn.phase,'peace','Phase 3 must terminate');
}
