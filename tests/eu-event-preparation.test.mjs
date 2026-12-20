import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable } from './eu-content-support.mjs';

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
});
