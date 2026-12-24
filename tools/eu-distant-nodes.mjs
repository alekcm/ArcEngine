// Dumps the distant nodes (province-bearing Areas and Territories off the
// European board), the printed roads between them and a radius per node, for
// tools/make-eu-distant-pieces.py. There a node's piece grows from the node and
// from its half of every road out of it; the partition covers anchored land
// and nearby islands while remote islands and European Areas are excluded.
// One dump per printed side: the 1444 base, the 1618 side and the Asian
// Continent board (`eastern-asia`) — a third start map whose Yarkand/Tibet
// Areas and own road set are ordinary side data in EUAtlasData and
// geography.json, cut exactly like every other side.
import { loadScripts } from '../tests/browser-scripts.mjs';
import { writeFileSync } from 'node:fs';
const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js', 'js/eu/EUMap.js']);
const A = env.get('EU_ATLAS'), G = env.get('EUGeography');
const edges = (G.book().edges || []).filter(e => e && e.from && e.to);
const asiaEdges = ((G.book().boards || {})['eastern-asia']?.edges || []).filter(e => e && e.from && e.to);
const out = {};
for (const [side, atlas] of [['1444', A], ['1618', A.sides['1618']], ['eastern-asia', A.sides['eastern-asia']]]) {
    const sideEdges = side === 'eastern-asia' ? asiaEdges : edges;
    const nodes = [];
    for (const [area, p] of Object.entries(atlas.areaLabels || {})) {
        if (!p || !p.board || p.board === 'europe') continue;
        nodes.push({ key: area, kind: 'area', x: p.x, z: p.z, board: p.board, r: 0 });
    }
    for (const t of atlas.territories || A.territories || []) nodes.push({ key: t.name, kind: 'territory', x: t.x, z: t.z, board: t.board, r: 0 });
    const byKey = new Map(nodes.map(n => [n.key, n]));
    // European Areas a road leads to are anchors: they take part in the cut
    // to guide the adjoining road; European anchors themselves get no piece.
    const europeAreas = Object.keys(atlas.areaLabels).filter(a => !atlas.areaLabels[a].board || atlas.areaLabels[a].board === 'europe');
    const anchors = [];
    for (const e of sideEdges) {
        for (const [here, there] of [[e.from, e.to], [e.to, e.from]]) {
            if (!byKey.has(here) || byKey.has(there) || !europeAreas.includes(there) || byKey.has(there)) continue;
            const p = atlas.areaLabels[there];
            const anchor = { key: there, kind: 'anchor', x: p.x, z: p.z, board: 'europe', r: 0 };
            byKey.set(there, anchor); anchors.push(anchor);
        }
    }
    for (const e of sideEdges) {
        const a = byKey.get(e.from), b = byKey.get(e.to);
        if (!a || !b) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z) * .58;
        a.r = Math.max(a.r, d); b.r = Math.max(b.r, d);
    }
    for (const n of nodes) n.r = Math.round(Math.max(n.r, 260));
    const roads = sideEdges.filter(e => byKey.has(e.from) && byKey.has(e.to)).map(e => [e.from, e.to]);
    out[side] = { nodes, anchors, roads, europeAreas };
}
writeFileSync(process.argv[2] || '/tmp/eu-distant-nodes.json', JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.nodes.length} nodes`).join(', '));
