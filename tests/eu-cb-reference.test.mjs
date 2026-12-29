import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentTable, plain } from './eu-content-support.mjs';

test('CB reference keeps simultaneous causes, uses the viewer and current target, and is read-only', () => {
    const P = contentTable(['castile','france','england']), {s} = P, V = P.get('EUView');
    const m = s.mats[0], area = s.mats[1].towns[0].area;
    m.claims = [area]; m.cores = [area]; m.casusBelli = ['france']; s.excommunicated = 'france';
    s.mats[2].marriages = [{realm:'france',disputed:true}];
    const rows = [{owner:'france',area,occupiedBy:{realm:'england'}}];
    const before = JSON.stringify(s);
    const read = () => plain(V.cbReference(s,0,rows));
    assert.deepEqual(read().france.sort(), ['claim','core','excommunication','succession','token']);
    assert.deepEqual(read().england.sort(), ['claim','core']); assert.equal(JSON.stringify(s),before);
    m.religion = 'orthodox'; m.casusBelli = []; m.claims = []; m.cores = [];
    assert.deepEqual(read().france,['succession']); assert.equal(read().england,undefined);
    s.contentEvent = {source:'event',question:{seat:0,kind:'action',task:{who:m.id,step:{}},form:{command:'declareWar',fields:[{name:'realm',options:['england']}]}}};
    assert.deepEqual(read().england,['event']); s.contentEvent.question.seat = 1; assert.equal(read().england,undefined);
});

test('crusade, imperial liberation and CTA checks are scoped to faith, geography and recipient', () => {
    const P = contentTable(['austria','france','ottomans']), {s} = P, m = s.mats[0];
    m.emperor = true; m.religion = 'counter-reformed'; m.alliances = ['france'];
    s.curia = {crusade:{area:'THRACE'}};
    s.wars = [{id:'w',attacker:'ottomans',defender:'france'}];
    s.pendingWar = {war:'w',of:'france',ally:'austria'};
    const rows = [{name:'Paris', owner:'france', capital:true}, {name:'Wien',owner:'austria',occupiedBy:{realm:'france'}},
        {name:'Constantinople',area:'THRACE',owner:'ottomans'}];
    const read = () => plain(P.get('EUView').cbReference(s,0,rows));
    assert.ok(read().france.includes('imperial'));
    assert.deepEqual(read().ottomans.sort(),['call','crusade']);
    m.emperor = false; m.religion = 'orthodox'; s.pendingWar = null;
    assert.ok(!read().france?.includes('imperial')); assert.equal(read().ottomans,undefined);
});
