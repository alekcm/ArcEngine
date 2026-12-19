// Dumps the distant nodes (province-bearing Areas and Territories off the
// European board), the printed roads between them and a radius per node, for
// tools/make-eu-distant-pieces.py. There a node's piece grows from the node and
// from its half of every road out of it, so two settled neighbours always meet
// at the road's midpoint while a lone node stays local.
import { loadScripts } from '../tests/browser-scripts.mjs';
import { writeFileSync } from 'node:fs';
const env = loadScripts(['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EUAtlasData.js']);
const A = env.get('EU_ATLAS'), G = env.get('EUGeography');
const edges = (G.book().edges || []).filter(e => e && e.from && e.to);
const out = {};
for (const [side, atlas] of [['1444', A], ['1618', A.sides['1618']]]) {
    const nodes = [];
    for (const [area, p] of Object.entries(atlas.areaLabels || {})) {
        if (!p || !p.board || p.board === 'europe') continue;
        nodes.push({ key: area, kind: 'area', x: p.x, z: p.z, board: p.board, r: 0 });
    }
    for (const t of atlas.territories || A.territories || []) nodes.push({ key: t.name, kind: 'territory', x: t.x, z: t.z, board: t.board, r: 0 });
    const byKey = new Map(nodes.map(n => [n.key, n]));
    for (const e of edges) {
        const a = byKey.get(e.from), b = byKey.get(e.to);
        if (!a || !b) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z) * .58;
        a.r = Math.max(a.r, d); b.r = Math.max(b.r, d);
    }
    for (const n of nodes) n.r = Math.round(Math.max(n.r, 260));
    const roads = edges.filter(e => byKey.has(e.from) && byKey.has(e.to)).map(e => [e.from, e.to]);
    out[side] = { nodes, roads, europeAreas: Object.keys(atlas.areaLabels).filter(a => !atlas.areaLabels[a].board || atlas.areaLabels[a].board === 'europe') };
}
writeFileSync(process.argv[2] || '/tmp/eu-distant-nodes.json', JSON.stringify(out));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.nodes.length} nodes`).join(', '));
