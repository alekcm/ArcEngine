import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
const files = ['EUData','EUGeography','EURulesData','EUPlayers','EUBudget','EUTrade','EUEffects','EURebels','EUNpr','EUSiege','EUState','EUBot','EUColonies','EURules','EUView'].map(x => `js/eu/${x}.js`);
function setup() {
    const e = loadScripts(files), S = e.get('EUState'), R = e.get('EURules');
    const s = S.create({seed:21});
    for (let i=0;i<2;i++) s.seats.push({seat:i,name:`P${i}`,realm:null,ready:false,host:i===0,connected:true});
    for (const [seat,realm] of [[0,'castile'],[1,'france']]) { R.apply(s,{t:'pickRealm',realm},{seat}); R.apply(s,{t:'setReady',ready:true},{seat}); }
    assert.equal(R.apply(s,{t:'start'},{seat:0}).ok,true);
    return {s,R,View:e.get('EUView')};
}
test('initial draw choices, privacy and free settlement', () => {
    const {s,R,View}=setup(), act=(seat,cmd)=>R.apply(s,cmd,{seat});
    const first=s.turn.cardDraw.order[0], second=s.turn.cardDraw.order[1];
    assert.equal(s.hands[first].length,3);
    assert.equal(s.hands[second].length,3);
    assert.equal(View.build(s,second).draw.flow.canChoose,true);
    assert.equal(act(second,{t:'drawCards',deck:'DIP'}).ok,true);
    for (const deck of ['ADM','ADM','MIL']) assert.equal(act(first,{t:'drawCards',deck}).ok,true);
    assert.equal(s.hands[first].length,6);
    assert.equal(s.hands[second].length,4);
    assert.equal(View.build(s,first).draw.flow.canKeep,true);
    assert.equal(act(first,{t:'keepCard',instance:s.hands[first][0].instance,keep:true}).ok,true);
    assert.equal(act(first,{t:'drawCards',deck:'ADM'}).ok,false);
    assert.equal(s.turn.cardDraw.stage,'choose');
    for (const deck of ['MIL','DIP']) assert.equal(act(second,{t:'drawCards',deck}).ok,true);
    assert.equal(s.turn.cardDraw.stage,'settle');
    assert.equal(act(0,{t:'nextPhase'}).ok,false);
    const before=s.mats[first].ducats;
    for (const c of s.hands[first].slice(1,4)) assert.equal(act(first,{t:'keepCard',instance:c.instance,keep:true}).ok,true);
    assert.equal(s.mats[first].ducats,before);
    assert.equal(act(first,{t:'keepCard',instance:s.hands[first][4].instance,keep:true}).ok,false);
    for (const seat of [first,second]) for (const c of s.hands[seat].slice().filter(c=>!c.paid)) assert.equal(act(seat,{t:'keepCard',instance:c.instance,keep:false}).ok,true);
    assert.equal(s.turn.phase,'action');
});

function choose(R,s) {
    while (s.turn.cardDraw && ['choose','bonus'].includes(s.turn.cardDraw.stage)) {
        const f=s.turn.cardDraw, seat=f.order[f.index];
        const cmd=f.stage==='bonus' || f.bonusBySeat?.[seat] ? {t:'drawCards',skipBonus:true} : {t:'drawCards',deck:'DIP'};
        const r=R.apply(s,cmd,{seat}); assert.equal(r.ok,true,r.reason);
    }
}
function discard(R,s) {
    for (const seat of s.turn.cardDraw.order.slice()) for (const c of s.hands[seat].filter(c=>!c.paid).slice()) {
        const r=R.apply(s,{t:'keepCard',instance:c.instance,keep:false},{seat}); assert.equal(r.ok,true,r.reason);
    }
}
test('regular round: chosen decks, paid keeps and explicit optional mission decisions', () => {
    const {s,R,View}=setup(); choose(R,s); discard(R,s);
    assert.equal(s.turn.phase,'action'); s.turn.round++; s.turn.phase='draw';
    const e=loadScripts(files); // the helper uses the same rules and content as the table
    e.get('beginCardDraw')(s,false);
    assert.equal(s.hands[0].length,0);
    choose(R,s);
    assert.deepEqual([...s.hands[0].map(c=>c.id.slice(0,3))],['DIP','DIP','DIP']);
    const card=s.hands[0][0], before=s.mats[0].ducats;
    assert.equal(R.apply(s,{t:'keepCard',instance:card.instance,keep:true},{seat:0}).ok,true);
    assert.equal(s.mats[0].ducats,before-2); discard(R,s);
    assert.equal(s.turn.cardDraw.stage,'missions');
    const f=s.turn.cardDraw, seats=f.order.filter(n=>!f.ready.includes(n)); assert.ok(seats.length);
    assert.equal(R.apply(s,{t:'nextPhase'},{seat:0}).ok,false);
    for (const seat of seats) {
        assert.equal(View.build(s,seat).draw.flow.canFinishMissions,true);
        const r=R.apply(s,{t:'finishMissionChoice'},{seat}); assert.equal(r.ok,true,r.reason);
    }
    assert.equal(s.turn.phase,'action');
});

test('empty decks, bots, serialization and reshuffle do not block the phase', () => {
    const {s,R}=setup(), e=loadScripts(files);
    s.turn.phase='draw'; s.mats[1].bot=true; s.hands[0]=[]; s.hands[1]=[];
    for (const k of ['ADM','DIP','MIL']) s.decks[k]={draw:[],discard:[]};
    e.get('beginCardDraw')(s,false);
    assert.ok(s.turn.phase==='action' || s.turn.cardDraw.stage==='missions');
    if (s.turn.cardDraw) {
        assert.deepEqual([...s.turn.cardDraw.order],[0]);
        const copy=JSON.parse(JSON.stringify(s));
        for (const seat of copy.turn.cardDraw.order.filter(n=>!copy.turn.cardDraw.ready.includes(n))) assert.equal(R.apply(copy,{t:'finishMissionChoice'},{seat}).ok,true);
        assert.equal(copy.turn.phase,'action');
    }
});

test('initial appointment consumes an unkept character card and applies its hiring cost', () => {
    const {s,R,View}=setup(); choose(R,s);
    const seat=0, card=View.build(s,seat).hand.find(c=>{
        const ch=c.character; return ch?.kind==='advisor' && !(s.mats[seat].advisors||[]).some(a=>a.type===ch.type);
    });
    assert.ok(card, 'a usable advisor is present');
    const ch=card.character; s.mats[seat].ducats=20;
    const result=R.apply(s,{t:'appoint',instance:card.instance,as:'advisor'},{seat});
    assert.equal(result.ok,true,result.reason); assert.equal(s.mats[seat].ducats,20-(ch.upkeep||0));
    assert.ok(!s.hands[seat].some(c=>c.instance===card.instance));
});

test('Theocracy and Adaptability apply to ordinary draws, including a declined bonus', () => {
    const {s,R}=setup(); choose(R,s); discard(R,s);
    const e=loadScripts(files), ideas=e.get('EU_DATA').ideas, m=s.mats[0];
    m.ideas.push(ideas.governmentForms.find(i=>i.title==='Theocracy').id,ideas.ddIdeas.find(i=>i.title==='Adaptability').id);
    m.stability=1; m.monarch.adm=3; s.turn.phase='draw'; s.turn.round++;
    e.get('beginCardDraw')(s,false);
    assert.equal(s.hands[0].length,1); assert.match(s.hands[0][0].id,/^ADM/);
    for (let i=0;i<3;i++) assert.equal(R.apply(s,{t:'drawCards',deck:'MIL'},{seat:0}).ok,true);
    assert.equal(s.turn.cardDraw.bonusBySeat[0],true);
    assert.equal(R.apply(s,{t:'drawCards',deck:'DIP'},{seat:0}).ok,true);
    assert.equal(m.monarch.adm,2); assert.equal(s.hands[0].length,5);
    choose(R,s); discard(R,s);
    assert.equal(s.turn.cardDraw.stage,'missions');
});

test('draw waits for unresolved decisions and survives a JSON save without dealing twice', () => {
    const {s,R}=setup(), e=loadScripts(files);
    s.hands[0]=[]; s.hands[1]=[]; s.turn.phase='draw';
    s.contentEvent={source:'test'}; e.get('beginCardDraw')(s,true);
    assert.equal(s.turn.cardDraw.stage,'waiting'); assert.equal(s.hands[0].length,0);
    s.contentEvent=null;
    const result=R.apply(s,{t:'say',text:'продолжаем'},{seat:0}); assert.equal(result.ok,true,result.reason);
    assert.equal(s.hands[0].length,3);
    assert.equal(R.apply(s,{t:'drawCards',deck:'ADM'},{seat:0}).ok,true);
    const restored=JSON.parse(JSON.stringify(s)); assert.equal(restored.hands[0].length,4);
    assert.equal(R.apply(restored,{t:'drawCards',deck:'DIP'},{seat:0}).ok,true);
    assert.equal(restored.hands[0].length,5); assert.equal(restored.turn.cardDraw.remainingBySeat[0],1);
});

test('returned missions cannot be immediately redrawn; a finished player cannot change them', () => {
    const {s,R,View}=setup(), e=loadScripts(files); choose(R,s); discard(R,s);
    s.turn.phase='draw'; s.turn.round++; e.get('beginCardDraw')(s,false); choose(R,s); discard(R,s);
    const seat=s.turn.cardDraw.order.find(n=>!s.turn.cardDraw.ready.includes(n)); assert.notEqual(seat,undefined);
    const view=View.build(s,seat), old=view.missions.hand[0], replacement=view.missions.candidates[0];
    assert.ok(old && replacement);
    let res=R.apply(s,{t:'swapMission',id:old.id,replacement:replacement.id},{seat}); assert.equal(res.ok,true,res.reason);
    assert.ok(!View.build(s,seat).missions.candidates.some(m=>m.id===old.id));
    res=R.apply(s,{t:'finishMissionChoice'},{seat}); assert.equal(res.ok,true,res.reason);
    res=R.apply(s,{t:'swapMission',id:replacement.id,replacement:old.id},{seat}); assert.equal(res.ok,false);
});

test('parallel setup preserves private hands, supports reload and exhausted piles', () => {
    const {s,R,View}=setup(), other=1;
    const seen=View.build(s,0);
    assert.ok(!JSON.stringify(seen.log).includes(s.hands[other][0].id));
    assert.equal(R.apply(s,{t:'drawCards',deck:'ADM'},{seat:other}).ok,true);
    const restored=JSON.parse(JSON.stringify(s));
    assert.equal(View.build(restored,other).draw.flow.remaining,2);
    assert.equal(View.build(restored,0).draw.flow.remaining,3);
    for (const k of ['ADM','DIP','MIL']) restored.decks[k]={draw:[],discard:[]};
    // The normal phase progress path observes depletion on the last available draw;
    // explicitly simulate it here through the same synchronization helper.
    loadScripts(files).get('syncParallelCardDraw')(restored);
    assert.equal(restored.turn.cardDraw.stage,'settle');
    for (const seat of [0,1]) for (const c of restored.hands[seat].slice())
        assert.equal(R.apply(restored,{t:'keepCard',instance:c.instance,keep:false},{seat}).ok,true);
    assert.equal(restored.turn.phase,'action');
});

test('ordinary draw choices and settlement are independent, including Adaptability', () => {
    const {s,R,View}=setup(), e=loadScripts(files); choose(R,s); discard(R,s);
    s.turn.round++; s.turn.phase='draw';
    const ideas=e.get('EU_DATA').ideas;
    s.mats[1].ideas.push(ideas.ddIdeas.find(i=>i.title==='Adaptability').id);
    s.mats[1].monarch.adm=4;
    e.get('beginCardDraw')(s,false);
    assert.equal(View.build(s,0).draw.flow.canChoose,true);
    assert.equal(View.build(s,1).draw.flow.canChoose,true);
    for(const deck of ['MIL','DIP','MIL']) assert.equal(R.apply(s,{t:'drawCards',deck},{seat:1}).ok,true);
    assert.equal(View.build(s,1).draw.flow.stage,'bonus');
    assert.equal(View.build(s,0).draw.flow.remaining,3);
    assert.equal(R.apply(s,{t:'keepCard',instance:s.hands[1][0].instance,keep:false},{seat:1}).ok,false);
    assert.equal(R.apply(s,{t:'drawCards',skipBonus:true},{seat:1}).ok,true);
    assert.equal(View.build(s,1).draw.flow.canKeep,true);
    assert.equal(R.apply(s,{t:'keepCard',instance:s.hands[1][0].instance,keep:false},{seat:1}).ok,true);
    assert.equal(s.turn.cardDraw.stage,'choose');
    const saved=JSON.parse(JSON.stringify(s));
    assert.equal(View.build(saved,0).draw.flow.remaining,3);
    for(const deck of ['ADM','DIP','MIL']) assert.equal(R.apply(saved,{t:'drawCards',deck},{seat:0}).ok,true);
    for(const seat of [0,1]) for(const c of saved.hands[seat].filter(x=>!x.paid).slice()) assert.equal(R.apply(saved,{t:'keepCard',instance:c.instance,keep:false},{seat}).ok,true);
    assert.ok(saved.turn.phase==='action' || saved.turn.cardDraw.stage==='missions');
});
