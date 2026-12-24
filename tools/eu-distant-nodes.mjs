// Dumps the distant nodes (province-bearing Areas and Territories off the
// European board), the printed roads between them and a radius per node, for
// tools/make-eu-distant-pieces.py. There a node's piece grows from the node and
// from its half of every road out of it; the partition covers anchored land
// and nearby islands while remote islands and European Areas are excluded.
// The 1444 dump also carries the Asian Continent board's replacement Areas
// (Yarkand/Tibet, marked `synthetic`) and their road set (`asianRoads`: the
// book edges with the scenario's addEdges/removeEdges applied), so the cutter
// can repartition that theatre into an `asianPieces` overlay. The printed
// atlas keeps the baseline cut untouched.
import { loadScripts } from '../tests/browser-scripts.mjs';
import { writeFileSync } from 'node:fs';
const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js', 'js/eu/EUMap.js']);
const A = env.get('EU_ATLAS'), G = env.get('EUGeography'), M = env.get('EUMap'), DATA = env.get('EU_DATA');
const edges = (G.book().edges || []).filter(e => e && e.from && e.to);
// The replacement-board edges live on the scenarios that print the Asian
// board; every copy must agree (S4-03 base rules and the S2-02 variant).
const asianCopies = [];
for (const sc of DATA.scenarios?.scenarios || []) {
    if (sc.rules?.asianBoardExtra) asianCopies.push(sc.rules.asianBoardExtra);
    for (const v of sc.variants || []) if (v.rules?.asianBoardExtra) asianCopies.push(v.rules.asianBoardExtra);
}
let asianExtra = null;
for (const copy of asianCopies) {
    const key = JSON.stringify([copy.addEdges || [], copy.removeEdges || []]);
    if (!asianExtra) asianExtra = copy;
    else if (key !== JSON.stringify([asianExtra.addEdges || [], asianExtra.removeEdges || []]))
        throw new Error('asianBoardExtra edge copies disagree: ' + key);
}
const out = {};
for (const [side, atlas] of [['1444', A], ['1618', A.sides['1618']]]) {
    const nodes = [];
    for (const [area, p] of Object.entries(atlas.areaLabels || {})) {
        if (!p || !p.board || p.board === 'europe') continue;
        nodes.push({ key: area, kind: 'area', x: p.x, z: p.z, board: p.board, r: 0 });
    }
    for (const t of atlas.territories || A.territories || []) nodes.push({ key: t.name, kind: 'territory', x: t.x, z: t.z, board: t.board, r: 0 });
    if (side === '1444' && asianExtra) for (const spec of Object.values(M.SYNTHETIC_PROVINCE_ANCHORS))
        nodes.push({ key: spec.area, kind: 'area', x: spec.x, z: spec.z, board: spec.board, synthetic: true, r: 0 });
    const byKey = new Map(nodes.map(n => [n.key, n]));
    // European Areas a road leads to are anchors: they take part in the cut
    // to guide the adjoining road; European anchors themselves get no piece.
    const europeAreas = Object.keys(atlas.areaLabels).filter(a => !atlas.areaLabels[a].board || atlas.areaLabels[a].board === 'europe');
    const anchors = [];
    for (const e of edges) {
        for (const [here, there] of [[e.from, e.to], [e.to, e.from]]) {
            if (!byKey.has(here) || byKey.has(there) || !europeAreas.includes(there) || byKey.has(there)) continue;
            const p = atlas.areaLabels[there];
            const anchor = { key: there, kind: 'anchor', x: p.x, z: p.z, board: 'europe', r: 0 };
            byKey.set(there, anchor); anchors.push(anchor);
        }
    }
    for (const e of edges) {
        const a = byKey.get(e.from), b = byKey.get(e.to);
        if (!a || !b) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z) * .58;
        a.r = Math.max(a.r, d); b.r = Math.max(b.r, d);
    }
    for (const n of nodes) n.r = Math.round(Math.max(n.r, 260));
    const roads = edges.filter(e => byKey.has(e.from) && byKey.has(e.to)).map(e => [e.from, e.to]);
    out[side] = { nodes, anchors, roads, europeAreas };
    if (side === '1444' && asianExtra) {
        // The same road set the game plays with on the Asian board: book
        // edges minus the scenario's removeEdges plus its addEdges (the
        // synthetic nodes included), both ends distant nodes only.
        const pairKey = (a, b) => [a, b].sort().join('|');
        const asian = new Map(roads.map(r => [pairKey(r[0], r[1]), r]));
        for (const [a, b] of asianExtra.removeEdges || []) asian.delete(pairKey(a, b));
        for (const [a, b] of asianExtra.addEdges || []) asian.set(pairKey(a, b), [a, b]);
        out[side].asianRoads = [...asian.values()].filter(([a, b]) => byKey.has(a) && byKey.has(b));
    }
}
writeFileSync(process.argv[2] || '/tmp/eu-distant-nodes.json', JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.nodes.length} nodes`).join(', '));
