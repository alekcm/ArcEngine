// EU4: Territories, the Colonist Pool, Explore and Colonize (rules/05 p. 12 and p. 14,
// Cleanup A5 in rules/04 p. 10). The land graph comes from the same EUState as
// the server. Sea data exists; maritime supply is not implemented here yet.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

const MAP = fakePage().State.create().adjacency;

function page() {
    const fake = fakePage();
    return {
        ...fake,
        R: fake.env.get('EURules'),
        State: fake.env.get('EUState'),
        K: fake.env.get('EUColonies'),
        C: fake.env.get('EURulesData').COLONIES,
    };
}

/** Castile (seat 0) and France (seat 1) started; Castile to act in the action phase. */
function party(P, seed = 3) {
    const state = P.State.create({ seed });
    state.seats.push({ seat: 0, name: 'A', realm: null, ready: false, host: true, connected: true });
    state.seats.push({ seat: 1, name: 'B', realm: null, ready: false, host: false, connected: true });
    P.R.apply(state, { t: 'pickRealm', realm: 'castile' }, { seat: 0 });
    P.R.apply(state, { t: 'pickRealm', realm: 'france' }, { seat: 1 });
    P.R.apply(state, { t: 'setReady', ready: true }, { seat: 0 });
    P.R.apply(state, { t: 'setReady', ready: true }, { seat: 1 });
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].monarch = { adm: 6, dip: 6, mil: 6 };
    return state;
}

/** The face the next Exploration roll will show, read on a copy so the state is untouched. */
function nextFace(P, state) {
    const probe = { seed: state.seed, rng: state.rng };
    return P.K.DIE_FACES[P.State.pick(probe, P.K.DIE_FACES.length)];
}

/** Breadth-first path over the land graph, or null. */
function pathBetween(from, to) {
    const prev = new Map([[from, null]]);
    const queue = [from];
    while (queue.length) {
        const here = queue.shift();
        if (here === to) break;
        for (const next of MAP[here] || []) {
            if (prev.has(next)) continue;
            prev.set(next, here);
            queue.push(next);
        }
    }
    if (!prev.has(to)) return null;
    const out = [];
    for (let at = to; at !== null; at = prev.get(at)) out.unshift(at);
    return out;
}

/** The first Territory of a number with a land neighbour and that neighbour, for a test to stand on. */
function territoryWith(P, number) {
    for (const [name, n] of P.K.territories()) {
        if (n !== number) continue;
        const neighbour = (MAP[name] || [])[0];
        if (neighbour) return { territory: name, neighbour };
    }
    return null;
}

test('территории: круг с числом читается из данных, провинция — нет', () => {
    const P = page();
    assert.equal(P.K.territoryNumber('ANTILLES'), 1);
    assert.equal(P.K.territoryNumber('GOLD COAST'), 2);
    assert.equal(P.K.territoryNumber('MALI'), null, 'Mali — провинция, не территория');
    assert.ok(P.K.territories().length >= 30, 'территорий на доске больше тридцати');
});

test('колонисты: Cleanup добавляет по одному на каждый колониальный щит, не больше четырёх', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.claims = ['ANTILLES', 'GOLD COAST', 'PERNAMBUCO', 'CANADA', 'VIRGINIA'];
    assert.equal(P.K.colonialClaims(state, mat).length, 5);
    assert.equal(P.K.colonistGain(state, mat), P.C.CLEANUP_MAX, 'пять щитов дают максимум четыре');
    // A Territory another Realm settled is not vacant: its Claim is ordinary.
    state.mats[1].colonies = [{ area: 'ANTILLES', type: 'small' }];
    assert.equal(P.K.colonialClaims(state, mat).some(c => c === 'ANTILLES'), false);
    assert.equal(P.K.colonistGain(state, mat), 4);
    // The Cleanup Phase is where the pool grows.
    mat.claims = ['GOLD COAST'];
    mat.colonists = 1;
    state.turn.phase = 'cleanup';
    state.turn.step = '';
    assert.equal(P.R.apply(state, { t: 'nextPhase' }, { seat: 0 }).ok, true);
    assert.equal(state.mats[0].colonists, 2, 'был 1, добавлен 1 за щит');
});

test('Explore: совпавшая территория рядом с державой получает щит', () => {
    const P = page();
    const state = party(P);
    state.milestones = [{id: 'MS1-r01c07', title: 'Discover New Continents', scored: []}];
    const face = nextFace(P, state);
    const pick = territoryWith(P, face.n);
    assert.ok(pick, 'есть территория нужного числа с соседом по суше');
    state.mats[0].towns.push({ name: 'own', area: pick.neighbour });
    const res = P.R.apply(state, { t: 'explore', area: pick.territory, rerolls: 0 }, { seat: 0 });
    if (face.hazard) {
        // A hazard face also needs the extra Diplomatic Power (rules/05 step 2).
        assert.equal(res.ok, true, res.reason);
        assert.equal(state.mats[0].monarch.dip, 6 - P.C.EXPLORE_DIP - P.C.HAZARD_DIP);
    } else {
        assert.equal(res.ok, true, res.reason);
        assert.equal(state.mats[0].monarch.dip, 6 - P.C.EXPLORE_DIP);
    }
    assert.equal(state.mats[0].monarch.mil, 6 - P.C.EXPLORE_MIL);
    assert.deepEqual([...state.milestones[0].scored], [0], 'успешный Explore закрывает веху этим же ходом');
    assert.ok(state.mats[0].claims.includes(pick.territory), 'щит на открытой территории');
});

test('Explore: число на кубике не совпало — отказ, и бросок не сдвигает RNG', () => {
    const P = page();
    const state = party(P);
    state.milestones = [{id: 'MS1-r01c07', title: 'Discover New Continents', scored: []}];
    const face = nextFace(P, state);
    const pick = territoryWith(P, face.n === 1 ? 2 : 1);
    state.mats[0].towns.push({ name: 'own', area: pick.neighbour });
    const before = state.rng;
    const res = P.R.apply(state, { t: 'explore', area: pick.territory, rerolls: 0 }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.deepEqual([...state.milestones[0].scored], []);
    assert.match(res.reason, /выпало/);
    assert.equal(state.rng, before, 'отказ не сдвигает бросок');
    assert.equal(state.mats[0].monarch.dip, 6, 'платы нет');
});

test('Explore: при опасности нужна ещё одна дипломатия, иначе отказ без оплаты', () => {
    const P = page();
    // Find a seed whose first roll shows a hazard face, so the check is real.
    let state = null;
    for (let seed = 1; seed < 200 && !state; seed++) {
        const s = party(P, seed);
        if (nextFace(P, s).hazard) state = s;
    }
    assert.ok(state, 'есть зерно с опасностью на первом броске');
    const face = nextFace(P, state);
    const pick = territoryWith(P, face.n);
    state.mats[0].towns.push({ name: 'own', area: pick.neighbour });
    state.mats[0].monarch.dip = P.C.EXPLORE_DIP; // enough for the Action, not for the hazard
    const before = state.rng;
    const res = P.R.apply(state, { t: 'explore', area: pick.territory, rerolls: 0 }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /опасност/);
    assert.equal(state.rng, before);
    assert.equal(state.mats[0].monarch.dip, P.C.EXPLORE_DIP, 'ничего не заплачено');
});

test('Colonize: связная цепь городов до столицы, колониальный щит становится Малым городом', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const capital = 'CASTILE';
    let found = null;
    for (const [name] of P.K.territories()) {
        const nbrs = MAP[name] || [];
        for (const n of nbrs) {
            const path = pathBetween(capital, n);
            if (path) { found = { territory: name, path }; break; }
        }
        if (found) break;
    }
    assert.ok(found, 'есть территория, связанная с Кастилией по суше');
    // The chain: the capital, then a Town on every Area after it, up to the neighbour.
    for (const area of found.path.slice(1)) mat.towns.push({ name: area, area });
    mat.claims = [found.territory];
    const res = P.R.apply(state, { t: 'colonize', area: found.territory }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.claims.includes(found.territory), false, 'щит заменён городом');
    assert.equal(mat.colonies[0].area, found.territory);
    assert.equal(mat.monarch.adm, 6 - P.C.COLONIZE_COST, '4 административной власти');
});

test('Colonize: без связи с столицей — отказ, колонисты не тратятся', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.colonists = 4;
    mat.claims = ['ANTILLES'];
    const res = P.R.apply(state, { t: 'colonize', area: 'ANTILLES', colonists: 4 }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /связан/);
    assert.equal(mat.colonists, 4, 'отказ не тратит колонистов');
    assert.equal(mat.monarch.adm, 6);
});

test('Colonize: колонисты идут первыми, остаток — административной властью', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const capital = 'CASTILE';
    let found = null;
    for (const [name] of P.K.territories()) {
        for (const n of MAP[name] || []) {
            const path = pathBetween(capital, n);
            if (path) { found = { territory: name, path }; break; }
        }
        if (found) break;
    }
    for (const area of found.path.slice(1)) mat.towns.push({ name: area, area });
    mat.claims = [found.territory];
    mat.colonists = 3;
    const res = P.R.apply(state, { t: 'colonize', area: found.territory, colonists: 3 }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.colonists, 0, 'три колониста потрачены');
    assert.equal(mat.monarch.adm, 6 - 1, 'недостающая единица — административная власть');
});

test('colonization price projection includes Colonization Policy and matches the server', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    assert.equal(P.View.build(state,0).economy.colonizeCost,4);
    mat.ideas.push('ADM-IDEA-04');
    assert.equal(P.R.colonizeCostOf(mat),3);
    assert.equal(P.View.build(state,0).economy.colonizeCost,3);
});

test('Explore: одна подходящая территория открывается сама, из нескольких выбирает игрок', () => {
    const P = page();
    let one = 0, many = 0;
    for (let seed = 1; seed < 60 && (!one || !many); seed++) for (const wide of [false, true]) {
        const state = party(P, seed), mat = state.mats[0];
        const all = P.K.territories(state).filter(([, n]) => n === nextFace(P, state).n).map(([name]) => name);
        // Towns beside every Territory of the number, or beside the first one only.
        for (const name of wide ? all : all.slice(0, 1)) mat.towns.push({ name: 'own', area: [...P.K.near(state, name)][0] });
        const face = nextFace(P, state), options = P.K.discoverable(state, mat, face.n, face.hazard);
        if (!options.length) continue;
        const res = P.R.apply(state, { t: 'explore' }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        if (options.length === 1) {
            one++;
            assert.equal(state.explore, undefined, 'единственный вариант не спрашивают');
            assert.ok(mat.claims.includes(options[0]));
        } else if (options.length > 1) {
            many++;
            assert.deepEqual([...P.R.exploreOptions(state, 0)], [...options]);
            assert.equal(P.R.apply(state, { t: 'pass' }, { seat: 0 }).ok, false);
            assert.equal(P.R.apply(state, { t: 'explore', area: options[1] }, { seat: 0 }).ok, true);
            assert.ok(mat.claims.includes(options[1]));
        }
    }
    assert.ok(one && many, `проверены оба случая: ${one}/${many}`);
});

test('Explore: своя колония больше не предлагается для открытия', () => {
    const P = page(), state = party(P), mat = state.mats[0];
    const pick = territoryWith(P, 1);
    mat.towns.push({ name: 'own', area: pick.neighbour });
    assert.ok(P.K.discoverable(state, mat, 1, false).includes(pick.territory));
    mat.colonies = [{ area: pick.territory, type: 'small' }];
    assert.ok(!P.K.discoverable(state, mat, 1, false).includes(pick.territory));
});
