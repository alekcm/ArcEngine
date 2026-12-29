// Rules 2.0 §§9b, 10, 13, 18: connected procedures, real outcomes and replay.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, answer, success, reject, finishChoices, plain } from './eu-content-support.mjs';

function army(P, seat, where, count, type='infantry') {
    const m=P.s.mats[seat];m.armies=[];m.units=[];P.get('addUnits')(m,where,type,count,false);
}
function war(P,a,b){const w={id:'war-'+(++P.s.warSeq),attacker:a,defender:b};P.s.wars.push(w);return w;}
function occupy(P,seat,name){const row=P.get('EUSiege').provinces(P.s).find(r=>r.name===name);assert.ok(row,name);
    (P.s.mats[seat].occupied||=[]).push({name,owner:row.owner,npr:row.npr,size:row.size});
    for(const m of Object.values(P.s.mats))for(const t of [...m.towns,...m.vassals])if(t.name===name)t.occupiedBy={seat,realm:P.s.mats[seat].id,size:row.size};
    return row;
}
function loaded(P){const r=P.State.fromSave(P.State.toSave(P.s));success(r);return {...P,s:r.state,run:(cmd,seat=0)=>P.R.apply(r.state,cmd,{seat})};}
function peaceTable(){const P=contentTable(['france','england','castile']);
    for(const m of Object.values(P.s.mats)){m.monarch={adm:5,dip:8,mil:6};m.ducats=50;m.alliances=[];m.marriages=[];m.claims=[];m.hasPassed=true;}
    army(P,0,'SEINE',8);army(P,1,'EAST ANGLIA',6);army(P,2,'CASTILE',2);
    const w=war(P,'france','england');occupy(P,0,'Oxford');P.s.turn.phase='peace';P.s.turn.step='D';P.s.turn.seat=null;
    P.get('ensurePeaceResolution')(P.s);return {P,w};
}
function negotiated(P,extra={}){return P.run({t:'peace',realm:'england',term:'board',negotiated:true,plan:{returns:[{province:'Oxford',price:0}]},...extra});}

for(const payer of ['france','england'])test('One negotiated consent includes paid Support, Marriage and Cut Ties; saved acceptance: '+payer,()=>{
    const {P}=peaceTable(),a=P.s.mats[0],b=P.s.mats[1];a.alliances=['venice'];a.influence=[{area:'VENETIA',value:3}];
    war(P,'france','castile'); // Negotiated Actions explicitly waive other Wars, not their costs.
    const before=plain([a.ducats,b.ducats,a.monarch.dip,a.prestige]),turn=plain(P.s.turn);
    success(negotiated(P,{extras:{actor:'france',cutTies:{alliances:['venice']},diplomacy:{marriage:true,alliance:true,deck:'MIL',support:{from:payer,amount:11}}}}));
    assert.equal(P.s.contentEvent.question.seat,1);assert.deepEqual(plain([a.ducats,b.ducats,a.monarch.dip,a.prestige]),before);
    assert.ok(a.alliances.includes('venice'));assert.equal(P.View.build(P.s,2).eventResolution.decision,undefined);
    const q=P.s.contentEvent.question,command={t:'answerEvent',event:P.s.contentEvent.id,decision:q.token,reward:'yes'};reject(P,command,0);
    const Q=loaded(P);for(const R of [P,Q]){success(R.run(command,1));finishChoices(R);}
    assert.equal(JSON.stringify(P.s),JSON.stringify(Q.s));
    assert.equal(a.monarch.dip,before[2]-4);assert.equal(a.ducats,before[0]+(payer==='france'?-11:11));
    assert.equal(b.ducats,before[1]+(payer==='france'?11:-11));assert.ok(a.alliances.includes('england'));assert.ok(!a.alliances.includes('venice'));
    assert.equal(a.influence.length,0);assert.ok(a.marriages.includes('england'));assert.ok(b.marriages.includes('france'));
    assert.ok(P.get('warBetween')(P.s,'france','castile'));assert.equal(P.get('warBetween')(P.s,'france','england'),null);
    assert.equal(P.s.turn.seat,turn.seat);assert.equal(P.s.turn.phase,'peace');reject(P,command,1);
});

test('Declining the combined contract preserves the War, money, tokens and does not publish private proposal',()=>{
    const {P}=peaceTable(),before=plain(P.s.mats),wars=plain(P.s.wars);
    success(negotiated(P,{extras:{diplomacy:{support:{from:'france',amount:17}}}}));success(answer(P,'no'));
    assert.deepEqual(plain(P.s.mats),before);assert.deepEqual(plain(P.s.wars),wars);
    assert.ok(!JSON.stringify(P.s.log.at(-1)).includes('17'));assert.equal(P.s.contentEvent,null);
});

test('Acceptance revalidates Treasury/Power and rejects stale bundled agreements atomically',()=>{
    const {P}=peaceTable();success(negotiated(P,{extras:{diplomacy:{support:{from:'france',amount:31}}}}));
    P.s.mats[0].ducats=30;
    const q=P.s.contentEvent.question;reject(P,{t:'answerEvent',event:P.s.contentEvent.id,decision:q.token,reward:'yes'},1);
    assert.ok(P.get('warBetween')(P.s,'france','england'));assert.ok(P.s.mats[1].towns.find(t=>t.name==='Oxford').occupiedBy);
});

for(const extras of [{actor:'castile',diplomacy:{marriage:true}}, {diplomacy:{realm:'castile',marriage:true}}, {diplomacy:{free:true,marriage:true}}, {cutTies:{alliances:['venice'],payments:{forged:[]}}}])test('Negotiated Actions reject a forged actor, third party, price waiver or payment key: '+JSON.stringify(extras),()=>{
    const {P}=peaceTable();reject(P,{t:'peace',realm:'england',term:'board',negotiated:true,extras});
});

test('Bundled sale executes after Peace and ignores other Wars, not Claims, ADM or Core Prestige',()=>{
    const {P}=peaceTable(),a=P.s.mats[0],b=P.s.mats[1];war(P,'france','castile');b.claims=['SEINE'];
    const row=a.towns.find(t=>t.name==='Champagne');row.unrest=true;
    success(negotiated(P,{extras:{actor:'england',diplomacy:{provinces:[{province:'Champagne',seller:'france',price:7}]}}}));
    success(answer(P,'yes'));finishChoices(P);
    assert.ok(b.towns.some(t=>t.name==='Champagne'&&t.unrest));assert.ok(!a.towns.some(t=>t.name==='Champagne'));
    assert.equal(a.ducats,57);assert.equal(b.ducats,43);assert.equal(a.monarch.adm,4);assert.equal(b.monarch.adm,4);
    assert.equal(a.prestige,-4);assert.ok(P.get('warBetween')(P.s,'france','castile'));
});

test('Negotiated Cut Ties asks its owner for exact penalty cubes before either War or relations mutate',()=>{
    const {P}=peaceTable(),m=P.s.mats[1];m.alliances=['venice'];m.influence=[{area:'VENETIA',value:4},{area:'LOMBARDY',value:3}];
    success(negotiated(P,{extras:{actor:'england',cutTies:{alliances:['venice']}}}));
    assert.equal(P.s.contentEvent.source,'peacePackage');assert.equal(P.s.contentEvent.question.seat,1);
    assert.ok(m.alliances.includes('venice'));assert.equal(P.s.wars.length,1);
    success(answer(P,'resolve',{pick:['LOMBARDY','LOMBARDY','LOMBARDY','VENETIA','VENETIA']}));
    assert.equal(P.s.contentEvent.source,'peaceOffer');assert.equal(m.influence[0].value,4);
    success(answer(P,'yes'));finishChoices(P);assert.deepEqual(plain(m.influence),[{area:'VENETIA',value:2}]);
});

test('Primary Peace package planner supplies a serializable numeric Action form, with one combined acceptance',()=>{
    const {P}=peaceTable();success(negotiated(P,{configureExtras:true}));
    success(answer(P,'france'));const v=P.View.build(P.s,0).eventResolution.decision;
    assert.equal(v.variants[0].action.command,'peaceExtras');
    const Q=loaded(P);for(const R of [P,Q]){
        success(answer(R,'submit',null,{t:'peaceExtras',diplomacy:{support:{from:'france',amount:5},marriage:true,deck:'ADM'}}));
        assert.equal(R.s.contentEvent.source,'peaceOffer');success(answer(R,'yes'));finishChoices(R);
    }
    assert.equal(JSON.stringify(P.s),JSON.stringify(Q.s));assert.equal(P.s.mats[0].monarch.dip,6);
});

test('Keep Board planner accepts an agreed return price (not hardcoded 3/Tax); no named Victor is allowed',()=>{
    const {P}=peaceTable();success(P.run({t:'peace',realm:'england',term:'board',negotiated:true,victor:'none',configure:true}));
    success(answer(P,JSON.stringify(['return','Oxford'])));
    assert.equal(P.s.contentEvent.question.kind,'action');
    success(answer(P,'price',null,{t:'peaceReturnPrice',price:19}));success(answer(P,'done'));
    assert.equal(P.s.contentEvent.offer.noVictor,true);assert.match(P.View.build(P.s,1).eventResolution.decision.text,/без названного/);
    success(answer(P,'yes'));finishChoices(P);assert.equal(P.s.mats[0].ducats,69);assert.equal(P.s.mats[1].ducats,31);
});

test('Unilateral humiliation still needs a named Victor and occupied Capital under Negotiated Peace',()=>{
    const {P}=peaceTable();reject(P,{t:'peace',realm:'england',term:'humiliation',negotiated:true,victor:'none'});
    reject(P,{t:'peace',realm:'england',term:'humiliation',negotiated:true,victor:'france'});
});

test('Required Capital ransom uses compulsory Loans instead of leaving negative Treasury',()=>{
    const {P}=peaceTable();occupy(P,0,'London');P.s.mats[1].ducats=1;
    success(negotiated(P));success(answer(P,'yes'));finishChoices(P);
    assert.equal(P.s.mats[1].interest.length,2);assert.equal(P.s.mats[1].ducats,1);assert.equal(P.s.mats[0].ducats,60);
});

function neutralMovement(){
    const P=contentTable(['austria','france','england']);for(const m of Object.values(P.s.mats)){m.monarch.mil=6;m.ducats=20;m.influence=[];m.claims=[];m.alliances=[];m.hasPassed=false;}
    army(P,0,'AUSTRIA',3);army(P,1,'SEINE',2);army(P,2,'EAST ANGLIA',2);war(P,'austria','france');return P;
}
function allTo(P,area,seat){for(const row of P.get('EUSiege').provinces(P.s).filter(r=>r.area===area))P.get('scriptGrantProvince')(P.s,P.s.mats[seat].id,row,{kind:'town',replace:true});}

test('Ordinary movement into wholly neutral NPR Area chooses 1 Influence or 3 Ducats, paid once after save',()=>{
    const P=neutralMovement(),m=P.s.mats[0];m.influence=[{area:'BOHEMIA',value:2}];
    success(P.run({t:'move',from:'AUSTRIA',to:'BOHEMIA'}));assert.equal(P.s.contentEvent.source,'movement');
    assert.equal(m.monarch.mil,6);assert.equal(m.armies[0].where,'AUSTRIA');
    const Q=loaded(P);for(const R of [P,Q])success(answer(R,'ducats'));
    assert.equal(JSON.stringify(P.s),JSON.stringify(Q.s));assert.equal(m.monarch.mil,5);assert.equal(m.ducats,17);assert.equal(m.influence[0].value,2);assert.equal(m.armies[0].where,'BOHEMIA');assert.equal(P.s.turn.seat,1);
});

for(const condition of ['peace','claim','poverty'])test('Neutral Military Access rejects without required War/resources or with Claim: '+condition,()=>{
    const P=neutralMovement();if(condition==='peace')P.s.wars=[];if(condition==='claim')P.s.mats[0].claims=['BOHEMIA'];if(condition==='poverty')P.s.mats[0].ducats=2;
    reject(P,{t:'move',from:'AUSTRIA',to:'BOHEMIA'});
});

for(const accept of [false,true])test('All-PR-owned neutral Area requires a saved owner consent, even after owner Pass: '+accept,()=>{
    const P=neutralMovement(),m=P.s.mats[0];allTo(P,'BOHEMIA',2);P.s.mats[2].hasPassed=true;
    success(P.run({t:'move',from:'AUSTRIA',to:'BOHEMIA'}));assert.equal(P.s.contentEvent.question.seat,2);
    assert.equal(P.View.build(P.s,0).eventResolution.decision,undefined);
    const Q=loaded(P);for(const R of [P,Q])success(answer(R,accept?'yes':'no'));
    assert.equal(JSON.stringify(P.s),JSON.stringify(Q.s));
    assert.equal(m.armies[0].where,accept?'BOHEMIA':'AUSTRIA');assert.equal(m.ducats,accept?17:20);assert.equal(m.monarch.mil,accept?5:6);
    assert.equal(P.s.turn.seat,accept?1:0);assert.equal(P.s.turn.access,undefined,'no reusable player-forged permission');
});

for(const accept of [false,true])test('Event-granted off-Turn movement keeps parent and cost credit across PR consent: '+accept,()=>{
    const P=neutralMovement(),m=P.s.mats[0];allTo(P,'BOHEMIA',2);P.s.turn.seat=1;m.monarch.mil=0;
    P.s.contentEvent={version:2,source:'scenario',id:'MOVE-GRANT',actor:1,title:'Granted activation',qseq:0,question:null,memory:{root:{}},steps:[],tasks:[
        {who:'austria',scope:'root',step:{op:'action',action:'activate'}},{who:'austria',scope:'root',step:{op:'gain',values:{ducats:2}}}]};
    success(P.get('scriptRun')(P.s));success(answer(P,'yes'));success(answer(P,'perform',null,{t:'move',from:'AUSTRIA',to:'BOHEMIA'}));
    assert.equal(P.s.contentEvent.id,'MOVE-GRANT');assert.equal(P.s.contentEvent.question.seat,2);assert.equal(m.ducats,20);
    const Q=loaded(P);for(const R of [P,Q]){success(answer(R,accept?'yes':'no'));finishChoices(R);}
    assert.equal(JSON.stringify(P.s),JSON.stringify(Q.s));assert.equal(m.monarch.mil,0);assert.equal(m.ducats,accept?19:22);
    assert.equal(P.s.turn.seat,1);assert.equal(m.armies[0].where,accept?'BOHEMIA':'AUSTRIA');
});

test('Land Activation can use two steps through Friendly Area, never through a Hostile/Neutral intermediate Area',()=>{
    const P=contentTable(['france','england']);P.s.mats[0].monarch.mil=10;army(P,0,'SEINE',3);
    success(P.run({t:'move',from:'SEINE',via:'LOIRE',to:'AQUITAINE'}));assert.equal(P.s.mats[0].monarch.mil,9);assert.equal(P.s.mats[0].armies[0].where,'AQUITAINE');
    const Q=contentTable(['france','england']);army(Q,0,'SEINE',3);Q.s.mats[0].monarch.mil=10;allTo(Q,'LOIRE',1);war(Q,'france','england');
    reject(Q,{t:'move',from:'SEINE',via:'LOIRE',to:'AQUITAINE'});
});

test('Mountain border charges 1 extra MIL per additional three Units; insufficient funds reject whole activation',()=>{
    const P=neutralMovement(),m=P.s.mats[0],edges=P.get('EUGeography').book().edges;
    const border=edges.find(e=>e.kind==='mountain'&&P.get('EUGeography').area(e.to,P.s).provinces.length);assert.ok(border);
    army(P,0,border.from,7);allTo(P,border.to,1);m.monarch.mil=2;reject(P,{t:'move',from:border.from,to:border.to});
    m.monarch.mil=3;success(P.run({t:'move',from:border.from,to:border.to}));assert.equal(m.monarch.mil,0);
});

test('Allied Naval Bridge is not a hostile fleet; hostile landing counts only Ships of Allies at War with landing Enemy',()=>{
    const P=contentTable(['england','castile','france']),a=P.s.mats[0],ally=P.s.mats[1];a.alliances=['castile'];ally.alliances=['england'];war(P,'england','france');
    for(const m of Object.values(P.s.mats)){m.armies=[];m.units=[];}
    const zones=P.get('EUGeography').book().seas.zones;for(const z of zones)P.get('addUnits')(ally,z.name,'lightShip',1,false);
    assert.equal(P.get('navalBridge')(P.s,0,a,'EAST ANGLIA','AQUITAINE'),null);
    war(P,'castile','france');const bridge=P.get('navalBridge')(P.s,0,a,'EAST ANGLIA','AQUITAINE');assert.ok(bridge);assert.equal(bridge.capacity,3);
    assert.equal(P.get('hostileZone')(P.s,0,bridge.zones[0]),false);
});

test('Primary movement projection is pure and gives only server-validated destinations, including a two-step route',()=>{
    const P=contentTable(['france','england']);army(P,0,'SEINE',3);P.s.mats[0].monarch.mil=6;
    const before=JSON.stringify(P.s),v=P.View.build(P.s,0);assert.equal(JSON.stringify(P.s),before);
    assert.ok(v.movement.some(r=>r.from==='SEINE'&&r.to==='AQUITAINE'&&r.via==='LOIRE'));
    assert.deepEqual(plain(P.View.build(P.s,1).movement),[]);
});

for(const year of [1444,1618])test('Inactive Port metadata is year-specific and NPR NC activates only with a real token: '+year,()=>{
    const P=contentTable(['france','england']);P.s.opts.startYear=year;
    const map=P.get('EUGeography').snapshot(P.s),N=P.get('EUNpr');assert.equal(Object.values(map.ports).filter(p=>p.inactive).length,year===1444?36:17);
    assert.equal(map.ports.Mali.inactive,true);const id=N.provinces(P.s,'mali').length?'mali':'fulo';
    assert.equal(N.nc(P.s,id,'SOUTHEASTERN ATLANTIC').nc,0);
    P.s.dnprLand={...(P.s.dnprLand||{}),Mali:id};assert.ok(N.nc(P.s,id,'SOUTHEASTERN ATLANTIC').nc>0);
    assert.equal(!!map.ports[year===1444?'FLORIDA':'Florida'].inactive,year===1444);
});

function empire(){const P=contentTable(['austria','france','england']);const e=P.s.mats[0];e.emperor=true;e.imperialAuthority=3;e.emperorDefence=true;e.imperialAggressors=['france','england'];e.imperialManpower=5;
    army(P,0,'AUSTRIA',10);army(P,1,'SEINE',4);army(P,2,'EAST ANGLIA',4);war(P,'france','austria');war(P,'england','austria');return P;}

test('Defending HRE forbids separate NPR Subject Peace without victory over Emperor; protected Subjects join Emperor group',()=>{
    const P=empire();const subject=war(P,'france','bohemia');P.s.turn.phase='peace';P.s.turn.step='D';
    assert.match(P.get('hreSubjectPeaceReason')(P.s,'france','bohemia'),/император/);
    assert.ok(P.get('alliedPeaceSides')(P.s,P.get('warBetween')(P.s,'france','austria')).some(g=>g.includes('austria')&&g.includes('bohemia')));
    reject(P,{t:'peace',realm:'bohemia',term:'white'},1);
    army(P,1,'SEINE',24);assert.equal(P.get('hreSubjectPeaceReason')(P.s,'france','bohemia'),null);
    assert.equal(P.get('warVictory')(P.s,subject).winner,'france');
});

test('HRE Authority is per settled War; tag clears after last external War but Imperial pool waits for Cleanup',()=>{
    const P=empire(),e=P.s.mats[0];occupy(P,0,'Oxford');occupy(P,0,'Berry');
    for(const enemy of ['france','england']){const w=P.get('warBetween')(P.s,'austria',enemy);success(P.get('resolvePeaceTerms')(P.s,w,e,enemy,'board',{plan:{returns:[{province:enemy==='france'?'Berry':'Oxford',price:3}]}}));finishChoices(P);}
    assert.equal(e.imperialAuthority,5);assert.equal(e.emperorDefence,false);assert.equal(e.imperialManpower,5);
    P.get('runCleanup')(P.s);assert.equal(e.imperialManpower,0);
});

test('Imperial Infantry is separate during Battle; survivors return to pool, Regular casualties alone exhaust Manpower',()=>{
    const P=empire(),e=P.s.mats[0];army(P,0,'AUSTRIA',2);army(P,1,'AUSTRIA',1);e.imperialManpower=4;e.manpowerExhausted=0;
    const b=P.get('startBattle')(P.s,'AUSTRIA',0,null);P.env.get("rollDie=()=> 'infantry'");success(P.run({t:'fight',where:'AUSTRIA'}));
    finishChoices(P,q=>q.task?.step?.stage==='imperial'?'yes':q.choices?.some(c=>c.id==='no')?'no':null);
    assert.equal(b.open,false);assert.equal(e.imperialManpower,4);assert.equal(e.manpowerExhausted,1);assert.equal(P.get('unitsIn')(P.s,0,'AUSTRIA',false),1);
});

test('Multifaction HUD includes secondary PRs without giving them the Main Defender Battle Action window',()=>{
    const P=contentTable(['france','england','castile']);army(P,0,'SEINE',5);army(P,1,'SEINE',4);army(P,2,'SEINE',2);war(P,'france','england');war(P,'france','castile');
    const b=P.get('startBattle')(P.s,'SEINE',0,null),view=P.View.build(P.s,2).battles[0];assert.equal(b.defender,1);assert.equal(view.mine,true);assert.equal(view.canFight,false);
    assert.equal(view.forces[1].units,6);assert.equal(view.forces[1].factions.length,2);assert.deepEqual(plain(view.retreatOptions),[]);
    const markup=P.get('EUContentUI').battles(P.View.build(P.s,2));assert.match(markup,/castile/);assert.match(markup,/england/);
});

test('march preview counts the NPR defence on arrival without committing the battle or drawing its leader', () => {
    const P=contentTable(['muscovy']);
    const route=()=>P.R.moveOptions(P.s,0).find(r=>r.to==='SARATOV');
    assert.ok(!route()?.opposition);
    P.s.wars=[{id:'horde',attacker:'muscovy',defender:'great-horde',npr:true}];
    const before=JSON.stringify(P.s), r=route();
    assert.equal(JSON.stringify(P.s),before);
    assert.deepEqual(plain(r.opposition),{marching:3,total:10,possibleLeader:true,forces:[{realm:'great-horde',units:10,npr:true}]});
    success(P.run({t:'move',from:r.from,to:r.to}));
    const battle=P.s.battles.at(-1);
    assert.equal(battle.strength[battle.defender],r.opposition.total);
});

test('naval preview does not draw the NPR leader or spend its capacity and both sides are visible before rolling', () => {
    const P=contentTable(['ottomans']), m=P.s.mats[0]; war(P,'ottomans','venice');
    m.armies=[{where:'CENTRAL MEDITERRANEAN',units:[{type:'lightShip',count:2}]}];
    const before=JSON.stringify(P.s), route=P.R.navalTargets(P.s,0).find(r=>r.to==='ADRIATIC SEA');
    assert.equal(JSON.stringify(P.s),before); assert.equal(route.opposition.total,5);
    success(P.run({t:'naval',to:route.to,lines:[{from:route.from,type:'lightShip',count:2}]}));
    const sides=P.View.build(P.s,0).battles.at(-1).forces;
    assert.deepEqual(plain(sides.map(s=>s.units)),[2,route.opposition.total]);
});

test('conversion preview distinguishes the single new marker from existing unrest and matches the roll', () => {
    for (const blocked of [null, 'unrest', 'occupiedBy', 'rebel']) {
        const P=contentTable(['lithuania']), m=P.s.mats[0], area='LITHUANIA';
        m.religion='protestant'; m.towns=[{name:'Kaunas',area,unrest:true}];
        m.vassals=[{name:'Vilnius',area,...(blocked ? {[blocked]:blocked==='occupiedBy'?{realm:'poland'}:true} : {})}];
        const forecast=P.View.build(P.s,0).religion.areas.find(a=>a.area===area).unrest;
        assert.equal(forecast.target,blocked ? null : 'Vilnius');
        assert.deepEqual(plain(forecast.dice),['Kaunas',...(!blocked || blocked==='unrest'?['Vilnius']:[])]);
        success(P.run({t:'convertArea',area}));
        const result=P.s.log.find(r=>r.kind==='religion').data;
        assert.deepEqual(plain(result.unrest),forecast.target ? [forecast.target] : []);
        assert.deepEqual(plain(result.rebel.rolls.map(r=>r.province).sort()),plain(forecast.dice).sort());
    }
});
