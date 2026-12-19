import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';

function fixture() {
    const e=loadScripts(['js/eu/EUData.js','js/eu/EUGeography.js','js/eu/EULocaleRu.js','js/eu/EUI18n.js','js/eu/EUGlossary.js','js/eu/EUPresentation.js','js/eu/EUHud.js']);
    const hud=e.get('EUHud'), panel={innerHTML:''};
    hud._els={realmPanel:panel}; hud.root={querySelector:()=>null}; hud._realmKey='';
    const view={phase:'play',you:{seat:0},seats:[{seat:0,you:true}],turn:{phase:'action',seat:0,age:1,round:1},mats:{0:{id:'france',ducats:10,stability:2,monarch:{adm:5,dip:3,mil:2},hasPassed:false}},economy:{stabilityCost:7,loans:0},battles:[],army:{reserve:{available:1,exhausted:0,deployed:2},recruitMP:1},characters:{advisors:[],general:null,hand:[{name:'X',instance:'1',kind:'advisor',type:'adm',skill:1,upkeep:1},{name:'Y',instance:'2',kind:'leader',skills:{adm:2,dip:1,mil:3},appoint:2}]},ideas:{mine:[],columns:{adm:[{id:'ADM-IDEA-09',title:'Scientific Revolution',cost:5}],dip:[{id:'DIP-IDEA-08',title:'Quest for the New World',basic:true,cost:3}],mil:[]}}};
    return {e,hud,panel,view};
}
test('reserve and stability explain disabled controls and numerical effects',()=>{
    const {hud,panel,view}=fixture(); hud._renderRealmPanel(view); const html=panel.innerHTML;
    assert.match(html,/Нет уставших отрядов для восстановления/); assert.match(html,/Недостаточно административной власти: требуется 7/);
    assert.match(html,/−3…−1: −2 дуката/); assert.match(html,/\+2 или \+3: в фазу мира можно убрать 1 беспокойство/);
    assert.match(html,/Нет непогашенных займов/);
});
test('court describes appointment costs and uses power icons',()=>{
    const {hud,panel,view}=fixture(); hud._renderRealmPanel(view); const html=panel.innerHTML;
    assert.match(html,/Назначение и содержание за раунд:/); assert.match(html,/Стоимость назначения:/);
    assert.match(html,/data-appoint-as="advisor"[^>]*>Назначить/); assert.match(html,/eu-tok-adm/); assert.match(html,/eu-tok-dip/); assert.match(html,/eu-tok-mil/);
    assert.doesNotMatch(html,/2\/1\/3/);
});
test('idea requirements and immediate effects have separate lines and basic label has help',()=>{
    const {hud,panel,view,e}=fixture(); hud._renderRealmPanel(view);
    assert.match(panel.innerHTML,/class="idea-requirement"/); assert.match(panel.innerHTML,/data-term="basicIdea"/);
    assert.match(panel.innerHTML,/class="idea-immediate"/); assert.match(panel.innerHTML,/data-realm-cmd="research"[^>]*>[^<]*<span/);
    const sections=e.get('EUPresentation').ideaSections({id:'MIL-IDEA-05'});
    assert.ok(sections.requirements.some(x=>x.includes('Нельзя изучить')));
    assert.ok(sections.immediate.length);
});
test('help buttons also route hover to the glossary',()=>{
    const {hud}=fixture(); let result;
    hud._showCodexTerm=(term,el,pinned)=>{result={term,pinned};};
    hud._showCodexFor({dataset:{helpTerm:'act.loans'}},false);
    assert.equal(result.term,'act.loans'); assert.equal(result.pinned,false);
});


test('unaffordable idea keeps its cost on the disabled button without redundant warning',()=>{
    const {hud,panel,view}=fixture(); view.mats[0].monarch.adm=0; hud._renderRealmPanel(view);
    assert.doesNotMatch(panel.innerHTML,/Недостаточно власти этого типа/);
    assert.match(panel.innerHTML,/data-realm-cmd="research" data-idea="ADM-IDEA-09" disabled>[^<]*<span/);
});
