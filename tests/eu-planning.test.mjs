import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Planning = require('../js/eu/EUPlanning.js');
const Game = require('../js/eu/EUGame3D.js');
globalThis.EUNet = { code: 'ROOM', n: 0, seat: 0 };

function setup() {
    const calls = { sent: [], prompts: [], notices: [], drafts: [] };
    Game.player = 'france'; Game.playerSeat = 0; Game._plan = null; Game._planOwner = null; Game._planSent = null; Game._planPrompted = false; Game._planUncertain = false; Game._planCheck = null; Game._planCheckedSeq = null;
    Game.view = { seq:1, phase:'play', turn: { phase:'action', seat: 1 }, mats:{ 0:{ id:'france' }, 1:{ id:'england' } }, battles:[] };
    Game.client = { connected:true, checkIntent() { return 100; }, send(cmd) { calls.sent.push(cmd); EUNet.n++; return true; } };
    Game.hud = { toast: m => calls.notices.push(m), setPlan: d => calls.drafts.push(d), showPlanPrompt: d => calls.prompts.push(d), closePlanPrompt() {} };
    EUNet.code='ROOM'; EUNet.n=0;
    const draft = (type, f) => Planning.describe(type, f, Planning.build(type, f));
    return { calls, draft };
}

function sync() { Game._syncPlan(Game.view); if (Game._planCheck) Game._planCheckResult({ n:Game._planCheck.n, seq:Game.view.seq, ok:true }); }

test('planning makes properly shaped one-command orders, including event and card selections', () => {
    assert.deepEqual(Planning.build('recruit', {where:'FRANCE',type:'infantry',count:'3'}), {t:'recruit',lines:[{where:'FRANCE',type:'infantry',count:3}]});
    assert.deepEqual(Planning.build('takeEvent', {event:'404-2',option:'B'}), {t:'takeEvent',event:'404-2',option:'B'});
    assert.deepEqual(Planning.build('playCard', {instance:'private-1'}), {t:'playCard',instance:'private-1'});
    assert.throws(() => Planning.build('recruit', {where:'FRANCE',type:'infantry',count:'0'}));
    assert.throws(() => Planning.build('custom', {json:'{"t":"botTurn"}'}));
    assert.deepEqual(Planning.build('custom', {json:'{"t":"useDisplay","id":"MIL-05-1","reward":"manpower"}'}), {t:'useDisplay',id:'MIL-05-1',reward:'manpower'});
});

test('draft can be replaced and cancelled while waiting without sending anything', () => {
    const {calls,draft} = setup();
    Game.planAction('save',draft('move',{from:'FRANCE',to:'BURGUNDY'}));
    Game.planAction('save',draft('research',{idea:'MIL-IDEA-01'}));
    assert.equal(Game._plan.command.t,'research'); assert.deepEqual(calls.sent,[]);
    Game.planAction('delete'); assert.equal(Game._plan,null); assert.deepEqual(calls.sent,[]);
});

test('own turn prompts once, decline sends nothing, and blocking decisions defer prompt', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('trade',{}));
    sync(); assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=0; Game.view.eventResolution={id:'event'}; sync(); assert.equal(calls.prompts.length,0);
    Game.view.eventResolution=null; sync(); sync(); assert.equal(calls.prompts.length,1);
    Game.planAction('decline'); assert.equal(Game._plan,null); assert.deepEqual(calls.sent,[]);
});

test('confirmation sends exactly once only on a live current turn and clears only on matching ack', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('colonize',{area:'NEW ENGLAND',colonists:'2'}));
    Game.planAction('confirm'); assert.equal(calls.sent.length,0);
    Game.view.turn.seat=0; sync(); Game.planAction('confirm'); Game.planAction('confirm');
    assert.deepEqual(calls.sent,[{t:'colonize',area:'NEW ENGLAND',colonists:2}]); assert.ok(Game._plan);
    Game._planAcknowledged({n:999}); assert.ok(Game._plan); Game._planAcknowledged({n:1}); assert.equal(Game._plan,null);
});

test('rejection retains draft without retry; room, seat or realm change removes it', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('trade',{})); Game.view.turn.seat=0; sync(); Game.planAction('confirm');
    Game._planRejected({n:1,message:'условия изменились'}); assert.ok(Game._plan); sync();
    assert.equal(calls.sent.length,1); assert.equal(calls.prompts.length,1);
    EUNet.code='OTHER'; sync(); assert.equal(Game._plan,null);
});

test('authoritative state and another player view do not change until confirmed intent is applied', async () => {
    const { contentTable, plain } = await import('./eu-content-support.mjs');
    const T = contentTable(['france','england']); const {draft} = setup();
    T.s.turn.seat = 1; const before = JSON.stringify(T.s), other = JSON.stringify(T.View.build(T.s, 1));
    Game.planAction('save', draft('takeLoan', {}));
    assert.equal(JSON.stringify(T.s), before); assert.equal(JSON.stringify(T.View.build(T.s, 1)), other);
    Game.planAction('save', draft('increaseStability', {})); Game.planAction('delete');
    assert.equal(JSON.stringify(T.s), before); assert.equal(JSON.stringify(T.View.build(T.s, 1)), other);
    Game.planAction('save', draft('takeLoan', {}));
    T.s.turn.seat = 0; Game.view.turn.seat = 0;
    Game.client.send = cmd => { const r = T.run(cmd); assert.equal(r.ok,true,r.reason); EUNet.n++; return true; };
    const coins = T.s.mats[0].ducats; sync(); Game.planAction('confirm');
    assert.ok(T.s.mats[0].ducats > coins); assert.ok(T.s.log.some(row => row.kind === 'loan'));
    Game._planAcknowledged({n:EUNet.n}); assert.equal(Game._plan,null);
});

test('display card draft carries the exact selected reusable effect and targets', () => {
    assert.deepEqual(Planning.build('useDisplay', {displayCard:'MIL-05-1', reward:'innovation', picks:'MIL-IDEA-01'}),
        {t:'useDisplay', id:'MIL-05-1', reward:'innovation', targets:{pick:['MIL-IDEA-01']}});
});

test('stale turn or disconnected socket never sends a confirmed draft', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('trade',{}));
    Game.view.turn.seat = 0; sync(); Game.client.connected = false; Game.planAction('confirm');
    assert.equal(calls.sent.length,0); assert.ok(Game._plan);
    Game.client.connected = true; Game.view.turn.seat = 1; Game.planAction('confirm');
    assert.equal(calls.sent.length,0); assert.ok(Game._plan);
});

test('confirmation modal prints full escaped details with two explicit decisions', async () => {
    const { loadScripts } = await import('./browser-scripts.mjs');
    const env = loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EUPresentation.js','js/eu/EUHud.js'], {document:{activeElement:null}});
    const hud = env.get('EUHud'), body = {innerHTML:''};
    const modal = {open:false, addEventListener() {}, showModal() {this.open=true;}, close() {this.open=false;}};
    hud._els = {planConfirm:modal, planConfirmBody:body};
    hud.showPlanPrompt({title:'Марш', lines:[{label:'Куда',value:'<script>опасное</script>'}]});
    assert.equal(modal.open,true); assert.match(body.innerHTML,/Вы хотите разыграть заготовленное действие/);
    assert.match(body.innerHTML,/data-plan-confirm/); assert.match(body.innerHTML,/data-plan-decline/);
    assert.doesNotMatch(body.innerHTML,/<script>/); assert.match(body.innerHTML,/&lt;script&gt;/);
    hud.closePlanPrompt(); assert.equal(modal.open,false);
});

test('draft button shows instructions and allows cancellation instead of a separate editor', async () => {
    const { loadScripts } = await import('./browser-scripts.mjs');
    const env = loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EUPresentation.js','js/eu/EUPlanning.js','js/eu/EUHud.js'], {document:{activeElement:null}});
    const hud=env.get('EUHud'), body={innerHTML:''}, dialog={open:false,showModal(){this.open=true;},close(){this.open=false;}};
    hud._els={dialog,dialogBody:body}; hud._view={phase:'play',you:{seat:0},turn:{phase:'action',seat:1}};
    hud.openPlan(); assert.equal(dialog.open,true); assert.match(body.innerHTML,/обычным способом/); assert.doesNotMatch(body.innerHTML,/data-plan-form/);
    hud._planDraft={title:'Марш',lines:[{label:'Куда',value:'Франция'}]}; hud.openPlan();
    assert.match(body.innerHTML,/Франция/); assert.match(body.innerHTML,/data-plan-delete/);
});

test('uncertain send outcome never retries on later turns without replacing the draft', () => {
    const {calls,draft}=setup(); Game.planAction('save',draft('trade',{}));
    Game._planUncertain=true; Game.view.turn.seat=0; sync(); Game.planAction('confirm');
    assert.equal(calls.sent.length,0); assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=1; sync(); Game.view.turn.seat=0; sync();
    assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=1; Game.planAction('save',draft('increaseStability',{})); assert.equal(Game._planUncertain,false);
    Game.view.turn.seat=0; sync(); assert.equal(calls.prompts.length,1);
});

test('normal commands while another player acts replace the private draft without a send', () => {
    const {calls} = setup(); globalThis.EUPlanning = Planning; Game.view.planningMode = true;
    Game._order({t:'recruit', lines:[{where:'ILE DE FRANCE',type:'infantry',count:2}]});
    assert.equal(calls.sent.length,0); assert.equal(Game._plan.command.t,'recruit');
    assert.match(Game._plan.lines[0].value,/2/);
    Game._order({t:'move',from:'ILE DE FRANCE',to:'BURGUNDY'});
    assert.equal(calls.sent.length,0); assert.equal(Game._plan.command.t,'move');
    Game._order({t:'answerEvent',event:'private',decision:'x'});
    assert.equal(calls.sent.length,0); assert.equal(Game._plan.command.t,'move');
    Game.view.planningMode=false; Game._order({t:'answerEvent',event:'private',decision:'x'});
    assert.equal(calls.sent.length,1); assert.equal(calls.sent[0].t,'answerEvent');
});

test('speculative private action sheet never mutates the authority or reveals other hands', async () => {
    const {contentTable}=await import('./eu-content-support.mjs');
    const T=contentTable(['france','england']); T.s.turn.seat=1;
    const face=T.get('EU_DATA').cards.cards.find(c=>c.deck==='MIL');
    T.s.hands[0]=[{id:face.id,instance:'OWN',paid:true}]; T.s.hands[1]=[{id:face.id,instance:'SECRET',paid:true}];
    const before=JSON.stringify(T.s), view=T.View.build(T.s,0);
    assert.equal(JSON.stringify(T.s),before); assert.ok(view.planning); assert.equal(view.planning.hand[0].instance,'OWN');
    assert.doesNotMatch(JSON.stringify(view.planning),/SECRET/); assert.equal(T.View.build(T.s,1).planning,undefined);
});

test('planning notice distinguishes temporary and permanent dismissal and follows draft state', async () => {
    const {loadScripts}=await import('./browser-scripts.mjs');
    const storage=()=>({data:new Map(), getItem(k){return this.data.get(k) ?? null;}, setItem(k,v){this.data.set(k,v);}, removeItem(k){this.data.delete(k);}});
    const persistent=storage(), session=storage();
    const makeHud=()=>loadScripts(['js/eu/EUData.js','js/eu/EUI18n.js','js/eu/EUPresentation.js','js/eu/EUHud.js'],{document:{activeElement:null},localStorage:persistent,sessionStorage:session}).get('EUHud');
    const hud=makeHud(), notice={hidden:true,innerHTML:''};
    const inline={outerHTML:'',removed:false,remove(){this.removed=true;}};
    hud._els={planNotice:notice,dialogBody:{querySelectorAll(){return [inline];}}};
    hud.setPlanningNoticeContext('room-1','play'); hud.setPlanningMode(true);
    assert.equal(notice.hidden,false); assert.match(notice.innerHTML,/Сейчас вы можете заготовить ход/);
    assert.match(notice.innerHTML,/не изменит игру/); assert.match(notice.innerHTML,/data-plan-notice-close/);
    assert.match(notice.innerHTML,/больше не показывать/);
    hud.setPlan({title:'Марш'}); assert.match(notice.innerHTML,/Ход заготовлен/); assert.match(inline.outerHTML,/Ход заготовлен/);
    hud.setPlan(null); assert.match(notice.innerHTML,/можете заготовить ход/);
    const close={dataset:{planNoticeClose:''},disabled:false};
    hud._click({target:{closest:sel=>sel==='button'?close:null}});
    assert.equal(notice.hidden,true); assert.equal(inline.removed,true);
    assert.equal(persistent.getItem('euPlanNoticeHidden'),null);
    assert.equal(session.getItem('euPlanNoticeSession:room-1'),'1');
    hud.setPlan({title:'Марш'}); hud.setPlanningMode(false); hud.setPlanningMode(true);
    assert.equal(notice.hidden,true, 'не показывать повторно в той же партии');
    const reloaded=makeHud(), second={hidden:true,innerHTML:''};
    reloaded._els={planNotice:second,dialogBody:{querySelectorAll(){return [];}}};
    reloaded.setPlanningNoticeContext('room-1','play'); reloaded.setPlanningMode(true);
    assert.equal(second.hidden,true, 'восстановление вкладки не сбрасывает закрытие');
    reloaded.setPlanningNoticeContext('room-2','play'); reloaded.setPlanningMode(true);
    assert.equal(second.hidden,false, 'в новой комнате подсказка снова доступна');
    reloaded.dismissPlanningNotice(); reloaded.setPlanningNoticeContext('room-2','lobby');
    reloaded.setPlanningNoticeContext('room-2','play'); reloaded.setPlanningMode(true);
    assert.equal(second.hidden,false, 'новая партия в той же комнате');
    reloaded.hidePlanningNotice(); assert.equal(second.hidden,true); assert.equal(persistent.getItem('euPlanNoticeHidden'),'1');
    const next=makeHud(), third={hidden:true,innerHTML:''}; next._els={planNotice:third};
    next.setPlanningNoticeContext('room-3','play'); next.setPlanningMode(true);
    assert.equal(third.hidden,true, 'постоянное отключение сохраняется в следующей партии');
});


test('draft check is private, stale results ignored and invalid drafts are not offered', () => {
    const { calls, draft } = setup(); Game.planAction('save', draft('trade', {})); Game.view.turn.seat = 0;
    Game._syncPlan(Game.view); assert.equal(calls.prompts.length, 0); assert.deepEqual(calls.sent, []);
    Game.planAction('confirm'); assert.deepEqual(calls.sent, []);
    Game._planCheckResult({ n:999, seq:1, ok:true }); assert.equal(calls.prompts.length, 0);
    Game._planCheckResult({ n:100, seq:1, ok:false });
    assert.equal(Game._plan, null); assert.equal(calls.prompts.length, 0);
    assert.ok(calls.notices.includes('Ваше заготовленное действие более недоступно'));
});

test('minimizing a checked draft preserves it without sending', () => {
    const { calls, draft } = setup(); Game.planAction('save', draft('trade', {})); Game.view.turn.seat=0; sync();
    Game.planAction('minimize'); assert.ok(Game._plan); assert.deepEqual(calls.sent, []);
    Game.planAction('restore'); assert.equal(calls.prompts.length, 2);
});

test('planned Superior Tactics preserves and explains the recruit choice', () => {
    const command = {t:'playCard',instance:'tactics',reward:'recruit',action:{t:'recruit',exhausted:2,lines:[{type:'infantry',where:'SEINE',count:2,mercenary:false}]}};
    const draft = Planning.fromCommand(command, {hand:[{instance:'tactics',id:'MIL-10-1',title:'Superior Tactics'}]});
    assert.deepEqual(draft.command, command);
    assert.match(JSON.stringify(draft.lines), /Набор войск/);
    assert.match(JSON.stringify(draft.lines), /Из истощённого резерва/);
});

test('map colonization opens payment choice and a chosen amount can be prepared', () => {
    const {calls} = setup();
    Game.view.planningMode = true;
    let opened;
    Game.hud.openColonize = (view, area) => { opened = {view, area}; };
    Game._handleInfoAction({act:'colonize',area:'ANTILLES'});
    assert.equal(opened.area,'ANTILLES'); assert.equal(opened.view,Game.view);
    assert.deepEqual(calls.sent,[]);
    Game.planAction('save', Planning.fromCommand({t:'colonize',area:'ANTILLES',colonists:2},Game.view));
    assert.equal(Game._plan.command.colonists,2);
});
