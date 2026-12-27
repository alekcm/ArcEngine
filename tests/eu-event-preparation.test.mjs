import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

test('same event group previews another player decision privately and without changing state or RNG', () => {
    const P=contentTable(['england','france','castile']);
    const choice={op:'choice',label:'Общее решение',choices:[{id:'yes',label:'Да',steps:[]},{id:'no',label:'Нет',steps:[]}]};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:2,
        tasks:[{who:'france',scope:'root/1-1',step:choice},{who:'castile',scope:'root/1-2',step:choice}],memory:{root:{}},steps:[]};
    p.question={task:{who:'england',scope:'root/1-0',step:choice},kind:'choice',seat:0,token:2,choices:choice.choices};
    const before=JSON.stringify(P.s);
    const first=P.R.pendingEventView(P.s,0), second=P.R.pendingEventView(P.s,1);
    assert.ok(first.decision); assert.equal(first.preview,undefined);
    assert.ok(second.preview); assert.equal(second.decision,undefined);
    assert.deepEqual(Array.from(second.preview.variants,x=>x.id),['yes','no']);
    assert.equal(JSON.stringify(P.s),before);
    p.tasks[0].scope='root/2-0';
    assert.equal(P.R.pendingEventView(P.s,1).preview,undefined,'unrelated event groups are not previewed');
});

test('event 452B offers every affected player a private advance choice without applying it', () => {
    const P=contentTable(['england','france','castile']);
    for(const mat of Object.values(P.s.mats)) { mat.monarch.adm=6; mat.monarch.mil=6; }
    P.s.eventDisplay=[{id:'452B',faceUp:true,ducats:0}];
    const take=P.run({t:'takeEvent',event:'452B'}); assert.equal(take.ok,true,take.reason);
    const q=P.s.contentEvent.question; assert.ok(q); assert.equal(q.seat,0);
    const before=JSON.stringify(P.s);
    const prepared=P.View.build(P.s,1).eventResolution.preview;
    for(const seat of [1,2]) {
        const v=P.View.build(P.s,seat).eventResolution;
        assert.ok(v.preview, `seat ${seat} can prepare`); assert.equal(v.decision,undefined);
        assert.deepEqual(Array.from(v.preview.variants,x=>x.id),['0','1']);
    }
    assert.equal(JSON.stringify(P.s),before);
    const answer=P.run({t:'answerEvent',event:'452B',decision:q.token,reward:'0'},0);
    assert.equal(answer.ok,true,answer.reason);
    const actual=P.View.build(P.s,1).eventResolution.decision; assert.ok(actual);
    assert.equal(actual.text,prepared.text);
    assert.deepEqual(Array.from(actual.variants,x=>x.id),Array.from(prepared.variants,x=>x.id));
});

test('event preparation UI shows confirmation only for the matching live question', () => {
    const P=contentTable(['england','france']);
    const UI=P.get('EUContentUI'), decision={token:5,text:'Общее решение',variants:[{id:'0',label:'Согласен',choices:[]},{id:'1',label:'Нет',choices:[]}]};
    const base={you:{seat:1},seats:P.s.seats,mats:P.s.mats,eventResolution:{id:'452B',title:'Событие',seat:0,actor:0,preview:decision}};
    assert.match(UI.event(base),/data-content-form="prepareEventAnswer"/);
    const draft={event:'452B',label:'Согласен',matches:false};
    assert.doesNotMatch(UI.event({...base,preparedEvent:draft}),/data-confirm-event-draft/);
    const ready={...base,eventResolution:{...base.eventResolution,preview:undefined,decision},preparedEvent:{...draft,matches:true}};
    assert.match(UI.event(ready),/data-confirm-event-draft/);
    assert.match(UI.event(ready),/Сервер повторно проверит/);
    assert.doesNotMatch(UI.event({...ready,preparedEvent:{...draft,matches:false}}),/data-confirm-event-draft/);
    const env=loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EULocaleRu.js','js/eu/EULocaleRuEvents.js','js/eu/EUGlossary.js','js/eu/EUPresentation.js','js/eu/EUContentUI.js']);
    env.get('EUI18n').set('ru');
    const rendered=env.get('EUContentUI').event({...ready,preparedEvent:{...draft,matches:true,label:'**Заплатить** 3 [Administrative Power]'}});
    assert.doesNotMatch(rendered,/\*\*|\[Administrative Power\]/);
    assert.match(rendered,/Заплатить/);
});

test('previews safe conditional and town-target decisions but not effects or dice ahead of a decision', () => {
    const P=contentTable(['england','france']);
    const choice={op:'choice',label:'Общее решение',choices:[{id:'yes',steps:[]},{id:'no',steps:[]}]};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:1,memory:{root:{}},steps:[],
        tasks:[{who:'france',scope:'root/4-1',step:{op:'if',condition:{stabilityBelow:1},steps:[choice]}}]};
    p.question={task:{who:'england',scope:'root/4-0',step:choice},kind:'choice',seat:0,token:1,choices:choice.choices};
    P.s.mats[1].stability=0;
    assert.ok(P.R.pendingEventView(P.s,1).preview);
    P.s.mats[1].stability=2;
    assert.equal(P.R.pendingEventView(P.s,1).preview,undefined);
    p.tasks=[{who:'france',scope:'root/4-1',step:{op:'unrest',selector:{kind:'towns',owner:'self'},count:1}}];
    const targets=P.R.pendingEventView(P.s,1).preview;
    assert.ok(targets); assert.ok(targets.variants[0].choices[0].options.length>1);
    p.tasks.unshift({who:'france',scope:'root/4-1',step:{op:'draw',deck:'adm',count:1}});
    assert.equal(P.R.pendingEventView(P.s,1).preview,undefined,'future draws cannot be guessed');
});

test('safe numeric resource gains are simulated privately before an advance decision', () => {
    const P=contentTable(['england','france']); P.s.mats[1].monarch.adm=0;
    const choice={op:'choice',label:'Выбор после награды',choices:[{id:'pay',label:'Заплатить',steps:[{op:'pay',values:{adm:3}}]},{id:'no',label:'Отказаться',steps:[]}]};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:1,memory:{root:{}},steps:[],
        tasks:[{who:'france',scope:'root/8-1',step:{op:'gain',values:{adm:3}}},{who:'france',scope:'root/8-1',step:choice}]};
    p.question={task:{who:'england',scope:'root/8-0',step:choice},kind:'choice',seat:0,token:1,choices:choice.choices};
    const before=JSON.stringify(P.s), preview=P.R.pendingEventView(P.s,1).preview;
    assert.ok(preview); assert.ok(preview.variants.some(v=>v.id==='pay'));
    assert.equal(P.s.mats[1].monarch.adm,0); assert.equal(JSON.stringify(P.s),before);
});

test('legacy collective events also expose only each waiting player own preview', () => {
    const P=contentTable(['austria','france','castile']);
    P.s.eventDisplay=[{id:'151B',faceUp:true,ducats:0}];
    P.s.eventDeck={age:1,draw:[],discard:[]};
    const r=P.run({t:'takeEvent',event:'151B'}); assert.equal(r.ok,true,r.reason);
    const pending=P.s.contentEvent;
    assert.notEqual(pending.version,P.get('EURulesData').EVENT.SCRIPT_VERSION);
    assert.ok(pending.queue.length>1);
    const [first,second]=pending.queue, before=JSON.stringify(P.s);
    const firstView=P.R.pendingEventView(P.s,first), secondView=P.R.pendingEventView(P.s,second);
    assert.ok(firstView.decision); assert.ok(secondView.preview); assert.equal(secondView.decision,undefined);
    assert.equal(JSON.stringify(P.s),before);
    const pick=firstView.decision.variants.find(v=>!v.choices.length) || firstView.decision.variants[0];
    const targets=Object.fromEntries(pick.choices.map(c=>[c.key,c.options.slice(0,c.count)]));
    const answer=P.run({t:'answerEvent',event:'151B',reward:pick.id,targets},first);
    assert.equal(answer.ok,true,answer.reason);
    const actual=P.R.pendingEventView(P.s,second).decision;
    assert.equal(actual.group,secondView.preview.group); assert.equal(actual.text,secondView.preview.text);
});

test('a forced public target is remembered before privately previewing the next choice', () => {
    const P=contentTable(['england','france']);
    const choice={op:'choice',label:'Решение после цели',choices:[{id:'yes',steps:[]},{id:'no',steps:[]}]};
    const select={op:'select',key:'area',selector:{kind:'areas',names:['SEINE']},count:1};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:1,memory:{root:{}},steps:[],
        tasks:[{who:'france',scope:'root/4-1',step:select},{who:'france',scope:'root/4-1',step:{op:'if',condition:{flag:'area'},steps:[choice]}}]};
    p.question={task:{who:'england',scope:'root/4-0',step:choice},kind:'choice',seat:0,token:1,choices:choice.choices};
    const before=JSON.stringify(P.s), view=P.R.pendingEventView(P.s,1);
    assert.ok(view.preview); assert.deepEqual(Array.from(view.preview.variants,v=>v.id),['yes','no']);
    assert.equal(JSON.stringify(P.s),before);
});

test('an offered action can be privately prepared without executing its effects', () => {
    const P=contentTable(['england','france']);
    const choice={op:'choice',choices:[{id:'yes',steps:[]},{id:'no',steps:[]}]};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:1,memory:{root:{}},steps:[],
        tasks:[{who:'france',scope:'root/9-1',step:{op:'action',action:'trade'}}]};
    p.question={task:{who:'england',scope:'root/9-0',step:choice},kind:'choice',seat:0,token:1,choices:choice.choices};
    const before=JSON.stringify(P.s), preview=P.R.pendingEventView(P.s,1).preview;
    assert.ok(preview); assert.deepEqual(Array.from(preview.variants,v=>v.id),['yes','no']);
    assert.equal(JSON.stringify(P.s),before);
});

test('a nested decision still permits another recipient of the same outer group to prepare', () => {
    const P=contentTable(['england','france']);
    const choice={op:'choice',label:'Решение',choices:[{id:'yes',steps:[]},{id:'no',steps:[]}]};
    const p=P.s.contentEvent={version:P.get('EURulesData').EVENT.SCRIPT_VERSION,source:'event',id:'103-1',actor:0,qseq:1,memory:{root:{}},steps:[],
        tasks:[{who:'france',scope:'root/3-1',step:choice}]};
    p.question={task:{who:'england',scope:'root/3-0/4-0',step:choice},kind:'choice',seat:0,token:1,choices:choice.choices};
    const before=JSON.stringify(P.s), preview=P.R.pendingEventView(P.s,1).preview;
    assert.ok(preview); assert.deepEqual(Array.from(preview.variants,v=>v.id),['yes','no']); assert.equal(JSON.stringify(P.s),before);
    p.tasks[0].scope='root/30-1'; assert.equal(P.R.pendingEventView(P.s,1).preview,undefined);
});

test('anonymous collective choices explain costs and effects instead of raw operation names', () => {
    const P=contentTable(['england','france']);
    for (const m of Object.values(P.s.mats)) {m.monarch.adm=6;m.monarch.mil=6;}
    P.s.eventDisplay=[{id:'452B',faceUp:true,ducats:0}]; assert.equal(P.run({t:'takeEvent',event:'452B'}).ok,true);
    const labels=P.R.pendingEventView(P.s,1).preview.variants.map(v=>v.label);
    assert.match(labels[0],/Заплатить 3 ADM, 2 MIL/); assert.match(labels[1],/-1 стабильности/); assert.match(labels[1],/беспорядки/);
    assert.ok(labels.every(label=>!/^pay$|^gain; unrest$/.test(label)));
});
