// EUMap.js — turns the real EU4 board-book data into a 3D campaign-map layout.
//
// The board game (EU4: The Grand Campaign) has no pixel coordinates: it is played
// on a printed map. To render it as a real-time 3D world we derive a layout from
// the data we DO have — every Area knows its Region (a geographic cluster), every
// Province knows its Area, and the Areas know their adjacency. We anchor each
// Region to its place on a world map and relax the Area graph with a few hundred
// iterations of repulsion + adjacency springs, then scatter each Area's Provinces
// around its centre. The result is a recognizable Europa-Universalis world: Europe
// in the middle, the Americas across the Atlantic, Africa and Asia to the south
// and east.
//
// Everything here is pure data -> positions. No Babylon, no DOM. The renderer
// (EUWorld3D.js) and the game (EUGame3D.js) read the object this returns.

const EUMap = {
    // Half-extents of the world in Babylon units (x = east, z = south, y = up).
    // The scanned Deluxe 1444 board is 4096 × 2471. These half-extents preserve
    // its aspect ratio so game coordinates sit directly on the printed board.
    WORLD_X: 3400,
    WORLD_Z: 2052,

    // Region name (Russian, as printed in the book) -> normalized world anchor
    // in roughly [-1.7 .. 1.5] x, [-1 .. 1] y. Hand-placed to read as a world map.
    SEA_ANCHORS: {
        'northeastern atlantic': [-0.67, -0.30], 'north sea': [-0.23, -0.71],
        'doggerbank': [-0.31, -0.61], 'norwegian sea': [-0.16, -0.79],
        'skagerrak': [-0.04, -0.65], 'baltic sea': [0.37, -0.54],
        'gulf of bothnia': [0.32, -0.81], 'english channel': [-0.18, -0.02],
        'bay of biscay': [-0.33, 0.22], 'eastern atlantic': [-0.46, 0.60],
        'central atlantic': [-0.39, 0.35], 'western mediterranean': [-0.10, 0.59],
        'gulf of lion': [0.04, 0.54], 'central mediterranean': [0.24, 0.48],
        'adriatic sea': [0.34, 0.32], 'eastern mediterranean': [0.55, 0.63],
        'aegean sea': [0.47, 0.43], 'black sea': [0.47, 0.26],
        'northwestern atlantic': [-0.77, -0.62], 'caribbean sea': [-0.77, -0.15],
        'eastern pacific': [-0.78, 0.16], 'southeastern pacific': [-0.76, 0.55],
        'southwestern atlantic': [-0.65, 0.36], 'southeastern atlantic': [-0.38, 0.79],
        'east african coast': [0.18, 0.81], 'indian ocean': [0.60, 0.80],
        'sea of japan': [0.78, 0.17], 'east indies': [0.80, 0.62],
        'great australian bight': [0.70, 0.83], 'sea of okhotsk': [0.83, -0.48],
    },

    REGION_ANCHORS: {
        // Approximate centroids measured on the real 1444 board scan.
        'Британия и Ирландия':            { x: -0.52, y: -0.23 },
        'Скандинавия и Финляндия':        { x:  0.06, y: -0.78 },
        'Франция и Нидерланды':           { x: -0.12, y: -0.10 },
        'Иберия и Атлантические острова': { x: -0.35, y:  0.42 },
        'Германия и Альпы':               { x:  0.15, y: -0.10 },
        'Италия и острова':               { x:  0.24, y:  0.24 },
        'Польша, Литва и Прибалтика':      { x:  0.41, y: -0.15 },
        'Венгрия и Балканы':               { x:  0.41, y:  0.12 },
        'Восточная Европа и Поволжье':     { x:  0.69, y: -0.27 },
        'Кавказ':                          { x:  0.72, y:  0.19 },
        'Анатолия, Левант и Египет':       { x:  0.56, y:  0.41 },
        'Северная Африка':                 { x:  0.20, y:  0.66 },
        'Америка':                         { x: -0.77, y: -0.34 },
        'Африка — дальняя карта':          { x:  0.12, y:  0.85 },
        'Индия и Аравия':                  { x:  0.63, y:  0.63 },
        'Дальний Восток и Австралия':      { x:  0.87, y: -0.42 },
        'Северная и Центральная Азия':     { x:  0.66, y: -0.59 },
    },

    // Deterministic small PRNG so the map is the same every load.
    _rng(seed) {
        let s = seed >>> 0;
        return () => {
            s = (s * 1664525 + 1013904223) >>> 0;
            return s / 4294967296;
        };
    },

    // Stable colour per realm: HSL from a hash of the id, pleasant saturation.
    _colorFor(id) {
        let h = 0;
        for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
        const hue = h % 360;
        const sat = 0.50 + (h % 17) / 100;
        const lig = 0.46 + ((h >> 5) % 13) / 100;
        return { hue, sat, lig, hex: EUMap._hslToHex(hue, sat, lig) };
    },

    _hslToHex(h, s, l) {
        const c = (1 - Math.abs(2 * l - 1)) * s;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = l - c / 2;
        let r = 0, g = 0, b = 0;
        if (h < 60) { r = c; g = x; }
        else if (h < 120) { r = x; g = c; }
        else if (h < 180) { g = c; b = x; }
        else if (h < 240) { g = x; b = c; }
        else if (h < 300) { r = x; b = c; }
        else { r = c; b = x; }
        const to = v => ('0' + Math.round((v + m) * 255).toString(16)).slice(-2);
        return '#' + to(r) + to(g) + to(b);
    },

    /** Build the full layout. Returns a plain object safe to read from the renderer. */
    build() {
        const snap = EUGeography.snapshot(1444);
        const areas = snap.areas || [];
        const provs = snap.provinces || {};
        const edges = (EUGeography.book().edges || []).filter(e => e && e.from && e.to);
        const rng = EUMap._rng(1444);

        // --- realm metadata + 1444 ownership -------------------------------
        const realms = {};        // id -> {id,name,section,religion,color,capitalArea,provinces:[]}
        const ownerOf = {};       // provinceName -> realmId
        for (const r of (EU_DATA.realms.realms || [])) {
            const meta = {
                id: r.id,
                name: (r.name || r.id).replace('*', ''),
                section: r.section || '',
                religion: r.religion1444 || '',
                tax: Number(r.tax1444) || 0,
                capitalArea: EUGeography.areaName(r.capitalArea1444 || '', 1444) || null,
                colorHex: EUMap._colorFor(r.id).hex,
                provinces: [],
            };
            realms[r.id] = meta;
            if (r.setup && Array.isArray(r.setup.provinces)) {
                for (const p of r.setup.provinces) {
                    if (provs[p.name]) { ownerOf[p.name] = r.id; meta.provinces.push(p.name); }
                }
            }
        }

        // --- geographic display layout ------------------------------------
        // The printed scan has no machine-readable province coordinates. The
        // old all-world force layout let adjacency springs drag Scandinavia,
        // India and North Africa away from their measured map regions. Keep each
        // regional cluster centred on its measured anchor and relax only within
        // that region; cross-region edges are deliberately too weak to move a
        // continent. Province-level scatter remains a display hit target, not a
        // claim that we know its printed polygon.
        const anchorOf = a => EUMap.REGION_ANCHORS[a.region] || { x: 0, y: 0 };
        const pos = {};
        const regionOf = {};
        const areasByRegion = new Map();
        for (const a of areas) {
            regionOf[a.name] = a.region;
            if (!areasByRegion.has(a.region)) areasByRegion.set(a.region, []);
            areasByRegion.get(a.region).push(a);
        }
        for (const [region, list] of areasByRegion) {
            const anchor = EUMap.REGION_ANCHORS[region] || { x: 0, y: 0 };
            list.forEach((a, i) => {
                const angle = i * 2.399963229728653;
                const radius = 0.018 + 0.021 * Math.sqrt(i);
                pos[a.name] = { x: anchor.x + Math.cos(angle) * radius,
                    y: anchor.y + Math.sin(angle) * radius * 0.82 };
            });
        }
        const REPULSE = 0.045, SPRING = 0.025, ANCHOR = 0.12, ITER = 180;
        for (let it = 0; it < ITER; it++) {
            for (const list of areasByRegion.values()) {
                for (let i = 0; i < list.length; i++) {
                    const pi = pos[list[i].name];
                    for (let j = i + 1; j < list.length; j++) {
                        const pj = pos[list[j].name];
                        let dx = pi.x - pj.x, dy = pi.y - pj.y;
                        let d2 = dx * dx + dy * dy;
                        if (d2 < 1e-6) { dx = 0.001; dy = -0.001; d2 = dx * dx + dy * dy; }
                        const d = Math.sqrt(d2);
                        if (d < REPULSE) {
                            const f = (REPULSE - d) / d * 0.22;
                            pi.x += dx * f; pi.y += dy * f;
                            pj.x -= dx * f; pj.y -= dy * f;
                        }
                    }
                }
            }
            for (const e of edges) {
                const pa = pos[e.from], pb = pos[e.to];
                if (!pa || !pb) continue;
                const sameRegion = regionOf[e.from] === regionOf[e.to];
                const spring = sameRegion ? SPRING : SPRING * 0.16;
                const dx = pb.x - pa.x, dy = pb.y - pa.y;
                const d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
                const f = (d - spring) * (sameRegion ? 0.08 : 0.015);
                const ux = dx / d, uy = dy / d;
                pa.x += ux * f; pa.y += uy * f;
                pb.x -= ux * f; pb.y -= uy * f;
            }
            for (const a of areas) {
                const an = anchorOf(a), p = pos[a.name];
                p.x += (an.x - p.x) * ANCHOR;
                p.y += (an.y - p.y) * ANCHOR;
                p.x = Math.max(-0.98, Math.min(0.98, p.x));
                p.y = Math.max(-0.95, Math.min(0.95, p.y));
            }
        }

        // --- province positions (scattered inside their area) --------------
        const toWorld = (nx, ny) => ({ x: nx * EUMap.WORLD_X, z: ny * EUMap.WORLD_Z });
        const provinceList = [];
        const provinceByName = {};
        for (const a of areas) {
            const ap = pos[a.name];
            const list = a.provinces || [];
            const ring = 0.022 + 0.010 * list.length;
            list.forEach((pname, k) => {
                const p = provs[pname];
                if (!p) return;
                const ang = (k / Math.max(1, list.length)) * Math.PI * 2 + rng() * 0.4;
                const rad = list.length <= 1 ? 0 : ring * (0.5 + 0.5 * rng());
                const nx = ap.x + Math.cos(ang) * rad;
                const ny = ap.y + Math.sin(ang) * rad;
                const w = toWorld(nx, ny);
                const rec = {
                    name: pname,
                    area: p.area,
                    region: a.region,
                    x: w.x,
                    z: w.z,
                    owner: ownerOf[pname] || null,
                    tax: Number(p.tax) || 0,
                    size: p.size === 'large' ? 1 : 0,
                    capital: !!p.capital,
                    port: !!(p.ports && p.ports.length),
                    religion: p.religion || a.religion || '',
                    hre: !!p.hre,
                };
                provinceList.push(rec);
                provinceByName[pname] = rec;
            });
        }

        // --- province adjacency graph (same area or adjacent areas) ---------
        const areaNeighbors = {};
        for (const e of edges) {
            (areaNeighbors[e.from] = areaNeighbors[e.from] || new Set()).add(e.to);
            (areaNeighbors[e.to] = areaNeighbors[e.to] || new Set()).add(e.from);
        }
        const neighborsOf = name => {
            const p = provinceByName[name];
            if (!p) return [];
            const out = new Set([name]);
            for (const other of provinceList) {
                if (other.name === name) continue;
                if (other.area === p.area) out.add(other.name);
                else if (areaNeighbors[p.area] && areaNeighbors[p.area].has(other.area)) out.add(other.name);
            }
            out.delete(name);
            return [...out];
        };
        const areaPositionByName = {};
        for (const area of areas) {
            const ap = pos[area.name];
            const point = toWorld(ap.x, ap.y);
            areaPositionByName[area.name] = point;
        }
        const seaPositionOf = name => {
            const key = String(name || '').toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
            const anchor = EUMap.SEA_ANCHORS[key];
            if (!anchor) return null;
            const point = toWorld(anchor[0], anchor[1]);
            return { x: point.x, z: point.z };
        };

        // --- unit & capital tokens -----------------------------------------
        const tokens = [];   // {type:'army'|'navy'|'capital', realm, province, x, z}
        for (const id in realms) {
            const m = realms[id];
            if (!m.provinces.length) continue;
            // capital province: prefer one flagged capital, else a port, else first
            let cap = m.provinces.find(n => provinceByName[n] && provinceByName[n].capital)
                || m.provinces.find(n => provinceByName[n] && provinceByName[n].port)
                || m.provinces[0];
            const capProv = provinceByName[cap];
            if (capProv) tokens.push({ type: 'capital', realm: id, province: cap, x: capProv.x, z: capProv.z });
            // army at the capital, navy at the first owned port
            const portP = m.provinces.find(n => provinceByName[n] && provinceByName[n].port);
            if (capProv) tokens.push({ type: 'army', realm: id, province: cap, x: capProv.x, z: capProv.z });
            if (portP && portP !== cap) {
                const pp = provinceByName[portP];
                tokens.push({ type: 'navy', realm: id, province: portP, x: pp.x, z: pp.z });
            }
        }

        return {
            year: 1444,
            provinces: provinceList,
            provinceByName,
            areaPositionByName,
            neighborsOf,
            seaPositionOf,
            realms,
            ownerOf,
            tokens,
            regionAnchors: EUMap.REGION_ANCHORS,
            bounds: { x: EUMap.WORLD_X, z: EUMap.WORLD_Z },
        };
    },
};

// Classic-script global (no modules): reachable as window.EUMap.
if (typeof window !== 'undefined') window.EUMap = EUMap;
if (typeof module !== 'undefined') module.exports = EUMap;
