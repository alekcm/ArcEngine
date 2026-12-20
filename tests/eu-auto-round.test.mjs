import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success } from './eu-content-support.mjs';

test('automatic round procedure stops for decisions and never skips income choices', () => {
    const P=contentTable(['england','france']);
    P.s.turn.phase='peace'; P.s.turn.step='A'; P.s.turn.seat=null;
    P.s.peace={}; P.s.wars=[];
    for (const m of Object.values(P.s.mats)) { m.hasPassed=true; m.stability=0; m.armies=[]; m.units=[]; }
    P.R.autoAdvanceRound(P.s);
    assert.ok(P.s.contentEvent || P.s.turn.phase==='income', 'stops at a question or reaches income');
    for(let i=0;P.s.contentEvent && i<80;i++) {
        const q=P.s.contentEvent.question; assert.ok(q);
        const d=P.R.pendingEventView(P.s,q.seat).decision, v=d.variants[0];
        const targets=Object.fromEntries(v.choices.map(c=>[c.key,c.repeated?Array(c.count).fill(c.options[0]):c.options.slice(0,c.count)]));
        success(P.run({t:'answerEvent',event:P.s.contentEvent.id,decision:q.token,reward:v.id,targets},q.seat));
        P.R.autoAdvanceRound(P.s);
    }
    assert.equal(P.s.turn.phase,'income');
    assert.equal(P.s.round.length,0,'players retain their chance to cut costs');
    success(P.run({t:'collect'},0)); P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.phase,'income','other player must still choose');
    success(P.run({t:'collect'},1)); P.R.autoAdvanceRound(P.s);
    assert.ok(P.s.turn.phase==='cleanup' || P.s.turn.phase==='draw' || P.s.phase==='over');
});

test('automatic procedure never chooses peace for a human occupied war', () => {
    const P=contentTable(['england','france']);
    P.s.turn.phase='peace'; P.s.turn.step='D'; P.s.turn.seat=null; P.s.peace={};
    P.s.wars=[{id:'w',attacker:'england',defender:'france'}];
    const target=P.s.mats[1].towns[0]; target.occupiedBy={seat:0,realm:'england',size:target.size};
    P.s.mats[0].occupied=[{name:target.name,area:target.area,size:target.size,owner:'france'}];
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.step,'D'); assert.equal(P.s.wars.length,1);
});

test('bots collect automatically while the human may still adjust costs', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    P.s.mats[1].bot=true; P.s.mats[1].botPower=0;
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.phase,'income');
    assert.deepEqual(Array.from(P.s.round, r=>r.seat),[1]);
    success(P.run({t:'collect'},0)); P.R.autoAdvanceRound(P.s);
    assert.notEqual(P.s.turn.phase,'income');
});
