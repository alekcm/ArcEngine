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
test('a Vassal Realm dossier is not mislabeled as an NPR and explains its legal war target',()=>{
    const {hud}=fixture(); hud._els.info={innerHTML:''}; hud._els.dialog={open:false,classList:{add(){},remove(){}}}; hud._dialogKind=null;
    hud.showRealm({id:'burgundy',isPr:false,isVassal:true,cities:[{name:'Dijon',area:'BURGUNDY',capital:true}],
        badges:[],actions:[],overlord:'france',allies:[],religion:'catholic',totalTax:2,unrestCount:1,manpower:0},false);
    assert.match(hud._els.info.innerHTML,/Вассальная держава/);
    assert.doesNotMatch(hud._els.info.innerHTML,/Малая держава \(NPR\)/);
    assert.match(hud._els.info.innerHTML,/Объявляйте войну её сюзерену.*Заключайте мир с сюзереном/);
    assert.match(hud._els.info.innerHTML,/Столица: [^<]*<button[^>]*data-map-id="Dijon"/);
});

test('reserve and stability explain disabled controls and numerical effects',()=>{
    const {hud,panel,view}=fixture(); hud._renderRealmPanel(view); const html=panel.innerHTML;
    assert.match(html,/Нет уставших отрядов для восстановления/); assert.doesNotMatch(html,/Недостаточно административной власти/);
    assert.match(html,/<b>−3<\/b> — −2 дуката и −1 власть/); assert.match(html,/<b>\+2<\/b> — \+2 дуката[^<]*можно убрать 1 беспокойство/);
    assert.equal((html.match(/<li(?: class="current")?><b>[−+]?\d<\/b> —/g)||[]).length,7);
    assert.match(html,/нет непогашенных займов/i);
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
    assert.match(panel.innerHTML,/data-realm-cmd="research" data-idea="ADM-IDEA-09"[^>]* disabled>[^<]*<span/);
});


test('resource shortages stay disabled without explanatory warnings',()=>{
    const {hud,panel,view,e}=fixture();
    view.mats[0].ducats=0; view.mats[0].monarch={adm:0,dip:0,mil:0};
    view.economy.loans=1; view.army.reserve.exhausted=2; hud._renderRealmPanel(view);
    const html=panel.innerHTML;
    assert.match(html,/data-realm-cmd="increaseStability" disabled/);
    assert.match(html,/data-realm-cmd="refreshManpower"[^>]*disabled/);
    assert.match(html,/data-realm-cmd="repayLoan" disabled/);
    assert.match(html,/data-appoint-as="advisor" disabled/);
    assert.match(html,/data-appoint-as="general" disabled/);
    assert.doesNotMatch(html, /недостаточно (?:административной|военной) власти|не хватает (?:дукатов|военной власти)/i);
    const P=e.get('EUPresentation');
    assert.equal(P.hideResourceShortage('нужно 2 военной власти'),true);
    assert.equal(P.hideResourceShortage('не хватает дукатов'),true);
    assert.equal(P.hideResourceShortage('сейчас не ваш ход'),false);
});

test('one stability row is highlighted at every value from minus three to plus three',()=>{
    const {hud,panel,view}=fixture();
    for(let n=-3;n<=3;n++) {
        view.mats[0].stability=n; hud._renderRealmPanel(view);
        const part=panel.innerHTML.split('class="stability-effects"')[1].split('</ul>')[0];
        const label=n<0?'−'+Math.abs(n):n>0?'+'+n:'0';
        assert.equal((part.match(/class="current"/g)||[]).length,1);
        assert.ok(part.includes(`<li class="current"><b>${label}</b>`));
    }
});

test('the Ideas section lays the three decks out as columns',()=>{
    const {hud,panel,view}=fixture(); hud._renderRealmPanel(view); const html=panel.innerHTML;
    assert.match(html,/class="idea-columns"/, 'the three deck blocks are wrapped in a columns grid');
    const cols=html.match(/idea-columns/);
    assert.ok(cols,'idea-columns present');
    const inside=html.split('idea-columns')[1].split('</div>\n').join('');
    assert.equal((inside.match(/<details class="compact-details">/g)||[]).length,3,'one column per deck');
});
