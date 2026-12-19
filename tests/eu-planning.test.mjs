import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Planning = require('../js/eu/EUPlanning.js');
const Game = require('../js/eu/EUGame3D.js');
globalThis.EUNet = { code: 'ROOM', n: 0, seat: 0 };

function setup() {
    const calls = { sent: [], prompts: [], notices: [], drafts: [] };
    Game.player = 'france'; Game.playerSeat = 0; Game._plan = null; Game._planOwner = null; Game._planSent = null; Game._planPrompted = false; Game._planUncertain = false;
    Game.view = { phase:'play', turn: { phase:'action', seat: 1 }, mats:{ 0:{ id:'france' }, 1:{ id:'england' } }, battles:[] };
    Game.client = { connected:true, send(cmd) { calls.sent.push(cmd); EUNet.n++; return true; } };
    Game.hud = { toast: m => calls.notices.push(m), setPlan: d => calls.drafts.push(d), showPlanPrompt: d => calls.prompts.push(d), closePlanPrompt() {} };
    EUNet.code='ROOM'; EUNet.n=0;
    const draft = (type, f) => Planning.describe(type, f, Planning.build(type, f));
    return { calls, draft };
}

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
    Game._syncPlan(Game.view); assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=0; Game.view.eventResolution={id:'event'}; Game._syncPlan(Game.view); assert.equal(calls.prompts.length,0);
    Game.view.eventResolution=null; Game._syncPlan(Game.view); Game._syncPlan(Game.view); assert.equal(calls.prompts.length,1);
    Game.planAction('decline'); assert.equal(Game._plan,null); assert.deepEqual(calls.sent,[]);
});

test('confirmation sends exactly once only on a live current turn and clears only on matching ack', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('colonize',{area:'NEW ENGLAND',colonists:'2'}));
    Game.planAction('confirm'); assert.equal(calls.sent.length,0);
    Game.view.turn.seat=0; Game._syncPlan(Game.view); Game.planAction('confirm'); Game.planAction('confirm');
    assert.deepEqual(calls.sent,[{t:'colonize',area:'NEW ENGLAND',colonists:2}]); assert.ok(Game._plan);
    Game._planAcknowledged({n:999}); assert.ok(Game._plan); Game._planAcknowledged({n:1}); assert.equal(Game._plan,null);
});

test('rejection retains draft without retry; room, seat or realm change removes it', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('trade',{})); Game.view.turn.seat=0; Game._syncPlan(Game.view); Game.planAction('confirm');
    Game._planRejected({n:1,message:'условия изменились'}); assert.ok(Game._plan); Game._syncPlan(Game.view);
    assert.equal(calls.sent.length,1); assert.equal(calls.prompts.length,1);
    EUNet.code='OTHER'; Game._syncPlan(Game.view); assert.equal(Game._plan,null);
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
    const coins = T.s.mats[0].ducats; Game._syncPlan(Game.view); Game.planAction('confirm');
    assert.ok(T.s.mats[0].ducats > coins); assert.ok(T.s.log.some(row => row.kind === 'loan'));
    Game._planAcknowledged({n:EUNet.n}); assert.equal(Game._plan,null);
});

test('display card draft carries the exact selected reusable effect and targets', () => {
    assert.deepEqual(Planning.build('useDisplay', {displayCard:'MIL-05-1', reward:'innovation', picks:'MIL-IDEA-01'}),
        {t:'useDisplay', id:'MIL-05-1', reward:'innovation', targets:{pick:['MIL-IDEA-01']}});
});

test('stale turn or disconnected socket never sends a confirmed draft', () => {
    const {calls,draft} = setup(); Game.planAction('save',draft('trade',{}));
    Game.view.turn.seat = 0; Game._syncPlan(Game.view); Game.client.connected = false; Game.planAction('confirm');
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

test('planner form uses the local callback and does not invoke a game command', async () => {
    const { loadScripts } = await import('./browser-scripts.mjs');
    const env = loadScripts(['js/eu/EUData.js','js/eu/EUGeography.js','js/eu/EUI18n.js','js/eu/EUPresentation.js','js/eu/EUPlanning.js','js/eu/EUHud.js'], {document:{activeElement:null}});
    const hud=env.get('EUHud'), callbacks={}, received=[];
    const fieldBox={innerHTML:'',addEventListener(){}}, select={value:'trade',addEventListener(){}}, err={textContent:''};
    const form={querySelector(s){return s==='[name="kind"]'?select:s==='[data-plan-fields]'?fieldBox:s==='[data-plan-error]'?err:null;},addEventListener(type,cb){callbacks[type]=cb;}};
    const body={innerHTML:'',querySelector(s){return s==='[data-plan-form]'?form:null;}};
    const dialog={open:false,showModal(){this.open=true;},close(){this.open=false;}};
    hud._els={dialog,dialogBody:body}; hud._view={phase:'play',you:{seat:0},turn:{phase:'action',seat:1},opts:{startYear:1444},seats:[],hand:[],ideas:{columns:{}},events:{cards:[]}};
    hud.onPlan((...args)=>received.push(args)); hud.closeDialog=()=>dialog.close();
    hud.openPlan(); assert.equal(dialog.open,true); assert.match(body.innerHTML,/не отправляется другим игрокам/);
    callbacks.submit({preventDefault(){}}); assert.equal(received.length,1); assert.equal(received[0][0],'save');
    assert.equal(received[0][1].command.t,'trade'); assert.equal(dialog.open,false); assert.equal(err.textContent,'');
});

test('uncertain send outcome never retries on later turns without replacing the draft', () => {
    const {calls,draft}=setup(); Game.planAction('save',draft('trade',{}));
    Game._planUncertain=true; Game.view.turn.seat=0; Game._syncPlan(Game.view); Game.planAction('confirm');
    assert.equal(calls.sent.length,0); assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=1; Game._syncPlan(Game.view); Game.view.turn.seat=0; Game._syncPlan(Game.view);
    assert.equal(calls.prompts.length,0);
    Game.view.turn.seat=1; Game.planAction('save',draft('increaseStability',{})); assert.equal(Game._planUncertain,false);
    Game.view.turn.seat=0; Game._syncPlan(Game.view); assert.equal(calls.prompts.length,1);
});
