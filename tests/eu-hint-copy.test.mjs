import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function fixture() {
    return loadScripts(['js/eu/EUI18n.js','js/eu/EUGlossary.js','js/eu/EUContentUI.js','js/eu/EUHud.js']);
}

// Length is a regression check, not a replacement for STE vocabulary and rule review.
const words = sentence => sentence.trim().split(/\s+/u).filter(Boolean).length;
const parameters = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

test('all term hints have paired, short sentences and localized costs', () => {
    const entries = fixture().get('EUGlossary').entries;
    for (const [id,entry] of Object.entries(entries)) {
        for (const [pair,max] of [[entry.summary,20], ...(entry.rules || []).map(p => [p,25])]) {
            assert.equal(pair.length,2,id);
            for (const text of pair) {
                assert.ok(text.trim(),id);
                for (const sentence of text.split(/[.!?]+/u)) assert.ok(words(sentence)<=max,`${id}: ${sentence}`);
            }
        }
        if (entry.cost) {
            assert.equal(entry.cost.length,2,id);
            assert.doesNotMatch(entry.cost[1],/[А-Яа-яЁё]/,id);
        }
    }
});

test('instruction and notice templates keep the same arguments in both languages', () => {
    const {ru,en}=fixture().get('EUI18n').table;
    for (const k of new Set([...Object.keys(ru),...Object.keys(en)])) {
        if (!/^(notice|choice|catalog|reason|guide|prompt)\./.test(k) && !/Tip$/.test(k)) continue;
        assert.ok(ru[k] && en[k],k);
        assert.deepEqual(parameters(ru[k]),parameters(en[k]),k);
        assert.doesNotMatch(en[k],/[А-Яа-яЁё]/,k);
    }
});

test('localized refusals preserve actual costs, balance and unknown server diagnostics', () => {
    const f=fixture(), i=f.get('EUI18n'), hud=f.get('EUHud');
    const button={dataset:{disabledReason:'Дипломатическая власть: требуется 3, у вас 1.'}};
    assert.equal(hud._disabledReason(button),'Дипломатическая власть: требуется 3. У вас: 1.');
    i.set('en');
    assert.equal(hud._disabledReason(button),'Diplomatic Power required: 3. You have 1.');
    assert.equal(i.refusal('takeEvent: '+button.dataset.disabledReason,'takeEvent'),'Diplomatic Power required: 3. You have 1.');
    assert.equal(i.refusal('Unrecognized reason (cost: 17)'), 'Unrecognized reason (cost: 17)');
});

test('switching language changes the choice instructions, not the choices or the card text', () => {
    const f=fixture(), i=f.get('EUI18n'), ui=f.get('EUContentUI');
    const decision={kind:'battleCasualties',text:'Printed rule: pay 2 MIL.',variants:[{id:'keep-id',choices:[{key:'pick',count:1,options:['A','B']}]}]};
    const html=()=>ui.form(decision,'answerEvent','event');
    assert.match(html(),/Выберите один отряд/); i.set('en');
    assert.match(html(),/Select one unit for this hit/);
    assert.match(html(),/Select a target/); assert.match(html(),/data-content-variant="keep-id"/);
    assert.match(html(),/Printed rule: pay 2 MIL\./);
});

test('scripted target hints distinguish placement from removal in both languages', async () => {
    const { contentTable } = await import('./eu-content-support.mjs');
    const P=contentTable(['france']), project=P.get('scriptTargetGoal');
    const f=fixture(), i=f.get('EUI18n'), ui=f.get('EUContentUI');
    for (const [step,ru,en] of [[{op:'unrest',remove:true},'Снимите беспорядки','Remove unrest'],
        [{op:'influence',amount:-1},'Снимите жетоны влияния','Remove Influence'],
        [{op:'influence',amount:2},'Разместите жетоны влияния','Place Influence']]) {
        const c={...project({...step,selector:{areas:['$last']}},2,null,{choices:[]}),count:2,minimum:0,optional:true};
        for (const [lang,verb] of [['en',en],['ru',ru]]) {
            i.set(lang); const hint=ui._targetGuide(c);
            assert.ok(hint.startsWith(verb)); assert.match(hint,/0–2/); assert.doesNotMatch(hint,/\$last/);
        }
    }
});
