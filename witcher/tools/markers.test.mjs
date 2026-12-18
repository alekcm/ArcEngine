import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { specialLocationMarkers, markerArtwork } from '../client/markers.mjs';
import { MONSTERS } from '../shared/data/gen-data.mjs';
import { createGame } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';

test('closed tavern and face-down ruins have independent markers and artwork', () => {
    const st = createGame({ seed: 5, exp: ['legendary', 'legendary:mon:kayran'], players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }] });
    st.legend.ruins = { 5: 'RUIN-01', 7: 'RUIN-02' };
    st.closedTavern = 5;
    const view = viewFor(st, 0);
    const markers = specialLocationMarkers(view);
    assert.deepEqual(markers.map(m => [m.loc, markerArtwork(m)]), [[5, 'ruin-city'], [7, 'ruin-city'], [5, 'ruin-tavern']]);
    assert.ok(!JSON.stringify(markers).includes('RUIN-01'), 'face-down bonus stays hidden');
    for (const m of markers) assert.ok(existsSync(new URL(`../client/assets/tokens/${markerArtwork(m)}.png`, import.meta.url)));
    st.closedTavern = 9;
    const moved = specialLocationMarkers(viewFor(st, 0));
    assert.equal(moved.find(m => m.tavern).loc, 9);
    assert.ok(!moved.some(m => m.key === 'tavern-5'));
    st.closedTavern = null;
    assert.ok(!specialLocationMarkers(viewFor(st, 0)).some(m => m.tavern));
});

test('siren is not in the generated playable monster roster or new games', () => {
    assert.ok(!MONSTERS.some(m => m.id === 'MON-31'));
    for (const exp of [[], ['skellige'], ['mages', 'mages:koshchei'], ['trail', 'trail:troll']]) {
        const st = createGame({ seed: 13, exp, players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat' }] });
        assert.ok(!JSON.stringify({ slots: st.slots, stacks: st.monsterStacks, extra: st.extraStack }).includes('MON-31'));
    }
});


test('mage home crest remains at the chosen school after the player moves', () => {
    const view = { players: [{ seat: 0, mage: true, home: 3, loc: 7, school: 'alzur' }], closedTavern: null };
    const marker = specialLocationMarkers(view).find(m => m.mageHome);
    assert.equal(marker.loc, 3);
    assert.equal(markerArtwork(marker), 'alzur');
    view.players[0].home = null;
    assert.equal(specialLocationMarkers(view).length, 0);
});
