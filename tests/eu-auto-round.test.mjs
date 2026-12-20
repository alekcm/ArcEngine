import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, success } from './eu-content-support.mjs';

test('automatic round procedure stops for decisions and never skips income choices', () => {
    const P=contentTable(['england','france']);
    P.s.turn.phase='peace'; P.s.turn.step='A'; P.s.turn.seat=null;
    P.s.peace={}; P.s.wars=[];
    for (const m of Object.values(P.s.mats)) { m.hasPassed=true; m.stability=0; m.armies=[]; m.units=[]; m.autoIncome=false; }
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
    P.s.mats[0].autoIncome=false; P.s.mats[1].bot=true; P.s.mats[1].botPower=0;
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.phase,'income');
    assert.deepEqual(Array.from(P.s.round, r=>r.seat),[1]);
    success(P.run({t:'collect'},0)); P.R.autoAdvanceRound(P.s);
    assert.notEqual(P.s.turn.phase,'income');
});


test('human income is collected once by default; players can choose manual income', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    assert.equal(P.run({t:'setAutoIncome',enabled:false},1).ok,true);
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.phase,'income'); assert.deepEqual(Array.from(P.s.round,r=>r.seat),[0]);
    assert.equal(P.R.apply(P.s,{t:'collect'},{seat:0}).ok,false,'never collect the same income twice');
    assert.equal(P.run({t:'setAutoIncome',enabled:true},1).ok,true);
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.round.filter(r=>r.seat===1).length,1);
    assert.notEqual(P.s.turn.phase,'income');
});

test('manual-income preference is per-seat and survives save and reload', () => {
    const P=contentTable(['england','france']);
    assert.equal(P.run({t:'setAutoIncome',enabled:false},1).ok,true);
    assert.equal(P.s.mats[0].autoIncome,undefined); assert.equal(P.s.mats[1].autoIncome,false);
    const restored=P.State.fromSave(P.State.toSave(P.s)); assert.equal(restored.ok,true,restored.reason);
    assert.equal(restored.state.mats[1].autoIncome,false);
    assert.equal(P.R.apply(restored.state,{t:'setAutoIncome',enabled:'false'},{seat:1}).ok,false);
});

test('extreme stability requires each player to allocate income power, without blocking others', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    const m=P.s.mats[0]; m.stability=3; m.monarch={adm:0,dip:0,mil:0}; m.ruler.skill={adm:1,dip:1,mil:1}; m.advisors=[];
    P.R.autoAdvanceRound(P.s);
    assert.equal(P.s.turn.phase,'income'); assert.deepEqual(Array.from(P.s.round,r=>r.seat),[1]);
    const before=JSON.stringify(P.s); assert.equal(P.run({t:'collect'},0).ok,false); assert.equal(JSON.stringify(P.s),before);
    assert.equal(P.run({t:'collect',powerChoice:['adm','invalid']},0).ok,false); assert.equal(JSON.stringify(P.s),before);
    success(P.run({t:'collect',powerChoice:['adm','mil']},0));
    assert.equal(m.monarch.adm,2); assert.equal(m.monarch.dip,1); assert.equal(m.monarch.mil,2);
    P.R.autoAdvanceRound(P.s); assert.notEqual(P.s.turn.phase,'income');
});

test('negative extreme stability reduces selected income, not saved power', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    const m=P.s.mats[0]; m.stability=-3; m.monarch={adm:2,dip:0,mil:0}; m.ruler.skill={adm:2,dip:1,mil:1}; m.advisors=[];
    success(P.run({t:'collect',powerChoice:['adm']},0));
    assert.equal(m.monarch.adm,3); assert.equal(m.monarch.dip,1); assert.equal(m.monarch.mil,1);
});

test('bankruptcy projects the resulting stability and dismissed advisors before income is collected', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    const m=P.s.mats[0]; m.stability=0; m.ducats=0; m.interest=Array.from({length:5},()=>({from:1}));
    m.monarch={adm:0,dip:0,mil:0}; m.ruler.skill={adm:2,dip:2,mil:2}; m.advisors=[{type:'adm',skill:3,upkeep:1}];
    m.units=[{type:'infantry',count:100}]; m.armies=[];
    const view=P.View.build(P.s,0); assert.equal(view.income.power.bonus,-1); assert.equal(view.income.power.adm,2);
    P.R.autoAdvanceRound(P.s); assert.equal(P.s.turn.phase,'income'); assert.deepEqual(Array.from(P.s.round,r=>r.seat),[1]);
    const before=JSON.stringify(P.s); assert.equal(P.run({t:'collect'}).ok,false); assert.equal(JSON.stringify(P.s),before);
    success(P.run({t:'collect',powerChoice:['adm']}));
    assert.equal(m.stability,-3); assert.equal(m.advisors.length,0); assert.equal(m.monarch.adm,1); assert.equal(m.monarch.dip,2);
});

test('negative extreme stability can collect when every power income is zero', () => {
    const P=contentTable(['england','france']); P.s.turn.phase='income'; P.s.turn.step='open';
    const m=P.s.mats[0]; m.stability=-3; m.monarch={adm:0,dip:0,mil:0}; m.ruler.skill={adm:0,dip:0,mil:0}; m.advisors=[];
    const power=P.R.incomePowerPreview(P.s,0); assert.equal(power.bonus,-1);
    assert.deepEqual([power.adm,power.dip,power.mil],[0,0,0]);
    success(P.run({t:'collect',powerChoice:['adm']},0));
    assert.deepEqual([m.monarch.adm,m.monarch.dip,m.monarch.mil],[0,0,0]);
});
