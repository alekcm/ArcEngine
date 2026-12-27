import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';

test('Increase Stability card pays modified price, raises stability and removes chosen unrest', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    m.stability=1; m.monarch.adm=10; m.towns[0].unrest=true;
    P.s.hands[0]=[{id:'ADM-06-1',instance:'s',paid:true}];
    const card=P.View.build(P.s,0).hand[0];
    assert.equal(card.price.power.adm,4);
    const choice=card.play.variants[0].choices[0].options[0];
    assert.equal(P.run({t:'playCard',instance:'s',reward:'resolve',targets:{unrest:[choice]}}).ok,true);
    assert.equal(m.stability,2); assert.equal(m.monarch.adm,6); assert.equal(m.towns[0].unrest,false);
    assert.equal(P.s.turn.seat,1); assert.equal(P.s.hands[0].length,0);
});

test('Mercenaries card places three mercenary infantry as minor action', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    m.ducats=30; m.monarch.mil=5;
    P.s.hands[0]=[{id:'MIL-04-1',instance:'m',paid:true}];
    const v=P.View.build(P.s,0).hand[0], area=v.play.variants[0].choices[0].options[0];
    const old=m.armies.flatMap(a=>a.units).filter(u=>u.type==='infantry' && u.mercenary).reduce((n,u)=>n+u.count,0);
    assert.equal(P.run({t:'playCard',instance:'m',reward:'resolve',targets:{area:[area]}}).ok,true);
    assert.equal(m.armies.flatMap(a=>a.units).filter(u=>u.type==='infantry' && u.mercenary).reduce((n,u)=>n+u.count,0),old+3);
    assert.equal(m.ducats,23); assert.equal(m.monarch.mil,4); assert.equal(P.s.turn.seat,0);
});

test('basic Increase Stability spends power and raises stability', () => {
    const P=contentTable(['england','france']),m=P.s.mats[0];m.stability=0;m.monarch.adm=10;
    const cost=P.R.stabilityIncreaseCost(P.s,m);
    assert.equal(P.run({t:'increaseStability'}).ok,true);
    assert.equal(m.stability,1); assert.equal(m.monarch.adm,10-cost);
});

test('Wars of the Roses applies all forced unrest automatically when there are exactly three eligible towns', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    P.s.eventDisplay=[{id:'103-1',faceUp:true,ducats:0}];
    assert.equal(P.run({t:'takeEvent',event:'103-1'}).ok,true);
    const towns=m.towns.filter(t=>t.area==='NORTHUMBRIA');
    assert.equal(towns.length,3); assert.ok(towns.every(t=>t.unrest));
    assert.equal(P.s.contentEvent.question.kind,'choice', 'next question is the event outcome, not three forced targets');
});

test('income estimate is sourced from the server budget including Bureaucracy', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    const idea=P.get('EU_DATA').ideas.ideas.find(i=>i.title==='Bureaucracy');
    m.ideas.push(idea.id);
    const budget=P.get('EUBudget').budget(m,P.s), preview=P.View.build(P.s,0).income.budget;
    const bonus=2+Math.floor(budget.tax.ducats/10);
    assert.equal(preview.total,Math.round((budget.total+bonus)*10)/10);
    assert.equal(preview.rows.find(row=>row.id==='bureaucracy').value,bonus);
});

test('Mercenaries is a reaction off turn, after passing, and not between battle rounds', () => {
    for (const phase of ['action','peace']) {
        const P=contentTable(['england','france']), m=P.s.mats[1];
        m.ducats=30; m.monarch.mil=5; m.hasPassed=true;
        P.s.turn.phase=phase; P.s.turn.seat=0;
        P.s.hands[1]=[{id:'MIL-04-1',instance:'reaction',paid:true}];
        const card=P.View.build(P.s,1).hand[0]; assert.equal(card.canPlay,true);
        const area=card.play.variants[0].choices[0].options[0];
        assert.equal(P.run({t:'playCard',instance:'reaction',reward:'resolve',targets:{area:[area]}},1).ok,true);
        assert.equal(m.monarch.mil,4); assert.equal(m.ducats,23); assert.equal(P.s.turn.seat,0);
        assert.equal(P.s.hands[1].length,0);
    }
    const P=contentTable(['england','france']), m=P.s.mats[1];
    m.ducats=30; m.monarch.mil=5; P.s.hands[1]=[{id:'MIL-04-1',instance:'reaction',paid:true}];
    P.s.battles=[{id:'b',open:true,round:2,where:'SEINE',attacker:0,defender:1,window:'retreat',retreatSeat:1}];
    const before=JSON.stringify(P.s), area=P.get('scriptAreas')(P.s,m.id)[0];
    const r=P.run({t:'playCard',instance:'reaction',reward:'resolve',targets:{area:[area]}},1);
    assert.equal(r.ok,false); assert.equal(JSON.stringify(P.s),before);
});

test('Mercenaries reaction preserves a pending event decision for its owner', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    m.ducats=30; m.monarch.mil=5; P.s.hands[0]=[{id:'MIL-04-1',instance:'reaction',paid:true}];
    P.s.eventDisplay=[{id:'103-1',faceUp:true,ducats:0}];
    assert.equal(P.run({t:'takeEvent',event:'103-1'}).ok,true);
    const before=P.s.contentEvent.question.token, card=P.View.build(P.s,0).hand[0];
    assert.equal(card.canPlay,true);
    const area=card.play.variants[0].choices[0].options[0];
    const r=P.run({t:'playCard',instance:'reaction',reward:'resolve',targets:{area:[area]}});
    assert.equal(r.ok,true,r.reason); assert.equal(P.s.contentEvent.question.token,before);
    assert.equal(P.s.hands[0].length,0); assert.equal(m.ducats,23);
});

test('Mercenaries may react before the first battle roll, but not after it', () => {
    const P=contentTable(['england','france']), m=P.s.mats[1]; m.ducats=30; m.monarch.mil=5;
    const units=[{type:'infantry',count:2}];
    for(const seat of [0,1]) { P.s.mats[seat].armies=[{where:'SEINE',units:JSON.parse(JSON.stringify(units))}]; P.s.mats[seat].units=[{...units[0],where:'SEINE'}]; }
    P.s.wars=[{id:'w',attacker:'england',defender:'france'}];
    const battle=P.get('startBattle')(P.s,'SEINE',0);
    P.s.hands[1]=[{id:'MIL-04-1',instance:'reaction',paid:true}];
    const c=P.View.build(P.s,1).hand[0]; assert.equal(c.canPlay,true);
    const area=c.play.variants[0].choices[0].options[0];
    assert.equal(P.run({t:'playCard',instance:'reaction',reward:'resolve',targets:{area:[area]}},1).ok,true);
    assert.equal(battle.round,1); assert.equal(battle.open,true); assert.equal(P.s.turn.seat,0);
});

test('Stability card requires actual stored ADM, not future ruler income', () => {
    const P=contentTable(['england','france']), m=P.s.mats[0];
    m.stability=0; m.monarch.adm=0; m.ruler.skill.adm=6; m.towns[0].unrest=true;
    P.s.hands[0]=[{id:'ADM-06-1',instance:'s',paid:true}];
    const view=P.View.build(P.s,0).hand[0], target=view.play.variants[0].choices[0].options[0];
    assert.equal(view.canPlay,false);
    const before=JSON.stringify(P.s), result=P.run({t:'playCard',instance:'s',reward:'resolve',targets:{unrest:[target]}});
    assert.equal(result.ok,false); assert.match(result.reason,/власти/); assert.equal(JSON.stringify(P.s),before);
    m.monarch.adm=3;
    const played=P.run({t:'playCard',instance:'s',reward:'resolve',targets:{unrest:[target]}});
    assert.equal(played.ok,true,played.reason); assert.equal(m.monarch.adm,0); assert.equal(m.stability,1);
});
