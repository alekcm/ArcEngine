// EUMap.js — immutable display geography. City anchors, sea dividing lines,
// trade nodes and coastline tiles live in EUAtlasData.js on one unified Miller
// cylindrical world projection (no separate inset boxes).
// All movement adjacency still comes from EUGeography, not the atlas polygons.
/** @satisfies {Record<string, any>} */
const EUMap = {
    WORLD_X: 12600,
    WORLD_Z: 8100,
    // Longitude / latitude. North is +Z, matching the north-up camera.
    SEA_COORDS: {
        'northeastern atlantic': [-11.5, 56.5], 'north sea': [4, 57], 'doggerbank': [-0.2, 55.2],
        'norwegian sea': [1.5, 64.5], 'skagerrak': [10.6, 57.6], 'baltic sea': [19.4, 56.8],
        'gulf of bothnia': [19.8, 62.6], 'english channel': [-2.2, 49.9], 'bay of biscay': [-5.5, 45.2],
        'eastern atlantic': [-17.0, 47.0], 'central atlantic': [-16.0, 37.5],
        'western mediterranean': [3.0, 38.0], 'gulf of lion': [5.2, 42.1], 'central mediterranean': [15.8, 35.6],
        'adriatic sea': [15.8, 42.9], 'eastern mediterranean': [27.5, 32.8], 'aegean sea': [25.3, 38.6],
        'black sea': [34.5, 43.1],
    },
    // Distant sea zones share the exact same unified world projection; the first
    // tuple element keeps the board region tag for callers that inspect it.
    DISTANT_SEAS: {
        'northwestern atlantic': ['america', -56, 40], 'caribbean sea': ['america', -70, 20],
        'eastern pacific': ['america', -112, 16], 'southeastern pacific': ['america', -92, -26],
        'southwestern atlantic': ['america', -34, -28], 'southeastern atlantic': ['africa', -2, -16],
        'east african coast': ['africa', 46, -12], 'indian ocean': ['india', 72, 6],
        'sea of japan': ['asia', 135, 39], 'east indies': ['asia', 115, -10],
        'great australian bight': ['asia', 132, -37], 'sea of okhotsk': ['steppe', 148, 54],
    },
    _colorFor(id) {
        return { hex: typeof EUPresentation !== 'undefined' ? EUPresentation.color(id) : '#9ca18b' };
    },
    _millerY(lat) {
        return 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * lat * Math.PI / 180));
    },
    project(lon, lat) {
        const proj = EU_ATLAS.projection;
        const [west, east, south, north] = proj.bounds;
        const [left, bottom, right, top] = proj.frame;
        const x = left + (lon - west) / (east - west) * (right - left);
        if (proj.id === 'miller') {
            const clamped = Math.max(south, Math.min(north, lat));
            const ms = this._millerY(south), mn = this._millerY(north);
            return { x, z: bottom + (this._millerY(clamped) - ms) / (mn - ms) * (top - bottom) };
        }
        return { x, z: bottom + (lat - south) / (north - south) * (top - bottom) };
    },
    /**
     * Which printed Sea Zone every point of the water belongs to, as a coarse
     * raster over the atlas frame. The printed zone dividers and the coastlines
     * are walls; each zone grows from its label position until it meets a wall
     * or another zone. `data[y * w + x]` is 0 for land/unreached water, else
     * `1 + index into zones`. Built once and cached per resolution.
     */
    seaZoneRaster(w = 1024) {
        const atlas = typeof EU_ATLAS !== 'undefined' ? EU_ATLAS : null;
        if (!atlas) return null;
        this._zoneRasters = this._zoneRasters || {};
        if (this._zoneRasters[w]) return this._zoneRasters[w];
        const [left, bottom, right, top] = atlas.projection.frame;
        const h = Math.round(w * (top - bottom) / (right - left));
        const sx = w / (right - left), sz = h / (top - bottom);
        const toX = x => Math.min(w - 1, Math.max(0, Math.floor((x - left) * sx)));
        const toY = z => Math.min(h - 1, Math.max(0, Math.floor((top - z) * sz)));
        const data = new Uint8Array(w * h);
        const WALL = 255;
        const line = (x0, y0, x1, y1) => {
            const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), stepX = x0 < x1 ? 1 : -1, stepY = y0 < y1 ? 1 : -1;
            let err = dx + dy, x = x0, y = y0;
            for (;;) {
                data[y * w + x] = WALL;
                if (x === x1 && y === y1) break;
                const e2 = 2 * err;
                if (e2 >= dy) { err += dy; x += stepX; }
                if (e2 <= dx) { err += dx; y += stepY; }
            }
        };
        const polyline = (pts, closed) => {
            for (let i = 0; i + 1 < pts.length; i++) line(toX(pts[i][0]), toY(pts[i][1]), toX(pts[i + 1][0]), toY(pts[i + 1][1]));
            if (closed && pts.length > 2) line(toX(pts[pts.length - 1][0]), toY(pts[pts.length - 1][1]), toX(pts[0][0]), toY(pts[0][1]));
        };
        for (const b of atlas.seaBorders || []) if (b.pts && b.pts.length > 1) polyline(b.pts, false);
        // Land is filled solid (even-odd scanline over the printed outlines) so
        // that only water is ever flooded, and enclosed waters a coast pinches
        // off at raster scale (Marmara, Azov, lagoons) can be claimed afterwards.
        const LAND = 254;
        for (const land of atlas.land || []) for (const ring of land.rings || []) {
            if (!ring || ring.length < 3) continue;
            let minY = Infinity, maxY = -Infinity;
            for (const [, z] of ring) { const y = toY(z); if (y < minY) minY = y; if (y > maxY) maxY = y; }
            for (let y = minY; y <= maxY; y++) {
                const zc = top - (y + .5) / sz, xs = [];
                for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                    const [xi, zi] = ring[i], [xj, zj] = ring[j];
                    if ((zi > zc) !== (zj > zc)) xs.push((xj - xi) * (zc - zi) / (zj - zi) + xi);
                }
                xs.sort((a, b) => a - b);
                for (let k = 0; k + 1 < xs.length; k += 2) {
                    const x0 = toX(xs[k]), x1 = toX(xs[k + 1]);
                    for (let x = x0; x <= x1; x++) { const i = y * w + x; data[i] = data[i] === LAND ? 0 : LAND; }
                }
            }
        }
        for (const land of atlas.land || []) for (const ring of land.rings || []) polyline(ring, true);
        // Seeds: the European sea labels and the distant oceans.
        const zones = [], queue = [];
        const seed = (name, pos) => {
            if (!pos) return;
            const cx = toX(pos.x), cy = toY(pos.z);
            // A label printed on a divider or coast: step to the nearest free water cell.
            for (let r = 0; r <= 8; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const x = cx + dx, y = cy + dy;
                if (x < 0 || y < 0 || x >= w || y >= h) continue;
                const i = y * w + x;
                if (data[i]) continue;
                zones.push(name); data[i] = zones.length; queue.push(i);
                return;
            }
        };
        for (const key of Object.keys(this.SEA_COORDS)) seed(key.toUpperCase(), this.project(...this.SEA_COORDS[key]));
        for (const [key, v] of Object.entries(this.DISTANT_SEAS)) seed(key.toUpperCase(), this.project(Number(v[1]), Number(v[2])));
        // Breadth-first growth: the first zone to reach a cell keeps it.
        let head = 0;
        while (head < queue.length) {
            const i = queue[head++], id = data[i], x = i % w;
            if (x > 0 && !data[i - 1]) { data[i - 1] = id; queue.push(i - 1); }
            if (x < w - 1 && !data[i + 1]) { data[i + 1] = id; queue.push(i + 1); }
            if (i >= w && !data[i - w]) { data[i - w] = id; queue.push(i - w); }
            if (i + w < data.length && !data[i + w]) { data[i + w] = id; queue.push(i + w); }
        }
        // Walls melt into whichever zone lies next to them so dividers leave no seam.
        const zoneOf = v => (v && v !== WALL && v !== LAND) ? v : 0;
        for (let i = 0; i < data.length; i++) if (data[i] === WALL) {
            const x = i % w;
            data[i] = (x > 0 && zoneOf(data[i - 1])) || (x < w - 1 && zoneOf(data[i + 1]))
                || (i >= w && zoneOf(data[i - w])) || (i + w < data.length && zoneOf(data[i + w])) || 0;
        }
        // Water the first flood never reached (pinched-off bays) joins the nearest zone.
        queue.length = 0; head = 0;
        for (let i = 0; i < data.length; i++) if (zoneOf(data[i])) queue.push(i);
        while (head < queue.length) {
            const i = queue[head++], id = data[i], x = i % w;
            if (x > 0 && !data[i - 1]) { data[i - 1] = id; queue.push(i - 1); }
            if (x < w - 1 && !data[i + 1]) { data[i + 1] = id; queue.push(i + 1); }
            if (i >= w && !data[i - w]) { data[i - w] = id; queue.push(i - w); }
            if (i + w < data.length && !data[i + w]) { data[i + w] = id; queue.push(i + w); }
        }
        for (let i = 0; i < data.length; i++) if (data[i] === LAND) data[i] = 0;
        return (this._zoneRasters[w] = { w, h, zones, data, frame: [left, bottom, right, top] });
    },
    /** Nearest point of the printed coastline (continent and island outlines) to (x, z). */
    nearestCoast(atlas, x, z) {
        const segs = this._coastSegments(atlas);
        let best = Infinity, bx = x, bz = z;
        for (let i = 0; i < segs.length; i += 4) {
            const ax = segs[i], az = segs[i + 1], dx = segs[i + 2] - ax, dz = segs[i + 3] - az;
            const len = dx * dx + dz * dz;
            let t = len ? ((x - ax) * dx + (z - az) * dz) / len : 0;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const px = ax + dx * t, pz = az + dz * t, d = (px - x) * (px - x) + (pz - z) * (pz - z);
            if (d < best) { best = d; bx = px; bz = pz; }
        }
        return { x: bx, z: bz, dist: Math.sqrt(best) };
    },
    _coastSegments(atlas) {
        const cache = this._coastCache = this._coastCache || new WeakMap();
        if (cache.has(atlas)) return cache.get(atlas);
        const out = [];
        for (const land of atlas.land || []) for (const ring of land.rings || []) {
            for (let i = 0; i < ring.length; i++) {
                const a = ring[i], b = ring[(i + 1) % ring.length];
                out.push(a[0], a[1], b[0], b[1]);
            }
        }
        const arr = Float64Array.from(out);
        cache.set(atlas, arr);
        return arr;
    },
    _insideRings(rings, x, z) {
        let hit = false;
        for (const ring of rings || []) {
            for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                const [xi, zi] = ring[i], [xj, zj] = ring[j];
                if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) hit = !hit;
            }
        }
        return hit;
    },
    /** A port town stands at the water: every port whose printed anchor sits
     *  inland moves to the nearest stretch of coast inside its own Area — straight
     *  toward the water when it can, sideways along the shore when the straight
     *  slide would leave the Area or crowd a neighbour — until its disc touches
     *  the water. Each record remembers the coast point (`coast`) so the harbour
     *  token can face the water. Distant-board towns use their pre-cut piece as
     *  their Area. */
    _pullPortsToCoast(provinceList, atlas) {
        const radiusOf = p => {
            const nearest = Math.min(...provinceList.filter(o => o !== p).map(o => Math.hypot(p.x - o.x, p.z - o.z)));
            return Math.max(6, Math.min(p.board !== 'europe' ? 20 : p.capital ? 23 : p.size ? 20 : 16, nearest * .43));
        };
        const landRings = (atlas.land || []).flatMap(l => l.rings || []);
        const onLand = (x, z) => this._insideRings(landRings, x, z);
        const pieces = atlas.distantPieces || {};
        for (const p of provinceList) {
            if (!p.port) continue;
            let coast = this.nearestCoast(atlas, p.x, p.z);
            p.coast = { x: coast.x, z: coast.z };
            const radius = radiusOf(p), target = radius * .9;
            if (coast.dist <= target + .5) continue;
            const rings = p.board === 'europe' ? atlas.areas && atlas.areas[p.area]
                : (pieces[p.area] && pieces[p.area].rings) || (atlas.areas && atlas.areas[p.area]);
            const ox = p.x, oz = p.z;
            const minGap = Math.min(2.3 * radius, ...provinceList.filter(o => o !== p).map(o => Math.hypot(ox - o.x, oz - o.z))) * .98;
            // A European town also stays on its own printed province tile.
            const tile = p.board === 'europe' && atlas.provinces && atlas.provinces[p.name] && atlas.provinces[p.name].rings;
            const ok = (x, z) => (!rings || this._insideRings(rings, x, z)) && (!tile || this._insideRings(tile, x, z)) && onLand(x, z)
                && provinceList.every(o => o === p || Math.hypot(x - o.x, z - o.z) >= minGap);
            let spot = null;
            // First the straight slide toward the nearest water.
            const ux = (coast.x - ox) / coast.dist, uz = (coast.z - oz) / coast.dist;
            let shift = coast.dist - target;
            for (let i = 0; i < 10 && shift > .5 && !ok(ox + ux * shift, oz + uz * shift); i++) shift *= .7;
            if (shift > .5 && ok(ox + ux * shift, oz + uz * shift)
                && this.nearestCoast(atlas, ox + ux * shift, oz + uz * shift).dist <= target + .5) spot = [ox + ux * shift, oz + uz * shift];
            // Else the nearest shore spot inside the Area: a coast vertex pulled
            // one disc inland, the closest to the printed anchor that fits.
            if (!spot && rings) {
                let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
                for (const ring of rings) for (const [x, z] of ring) {
                    if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
                }
                let bestD = Infinity;
                for (const ring of landRings) for (let i = 0; i < ring.length; i++) {
                    const a = ring[i], b = ring[(i + 1) % ring.length];
                    for (const t of [0, .5]) {
                        const cx = a[0] + (b[0] - a[0]) * t, cz = a[1] + (b[1] - a[1]) * t;
                        if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) continue;
                        const d = Math.hypot(cx - ox, cz - oz);
                        if (d >= bestD) continue;
                        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
                        const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
                        for (const sgn of [1, -1]) {
                            const x = cx + nx * sgn * target, z = cz + nz * sgn * target;
                            if (!ok(x, z)) continue;
                            // Prefer solid ground over a thin spit (water again two discs in).
                            const score = onLand(cx + nx * sgn * target * 3, cz + nz * sgn * target * 3) ? d : d + target * 6;
                            if (score < bestD) { bestD = score; spot = [x, z]; }
                            break;
                        }
                    }
                }
            }
            if (!spot) continue;
            p.x = Math.round(spot[0] * 10) / 10; p.z = Math.round(spot[1] * 10) / 10;
            p.printedX = ox; p.printedZ = oz;
            coast = this.nearestCoast(atlas, p.x, p.z);
            p.coast = { x: coast.x, z: coast.z };
        }
    },
    build(stateOrYear) {
        if (typeof EU_ATLAS === 'undefined') throw new Error('EUAtlasData.js must load before EUMap.js');
        const year = EUGeography.year(stateOrYear), snap = EUGeography.snapshot(year);
        const side = year === 1444 ? EU_ATLAS : EU_ATLAS.sides[String(year)];
        // Alternate board sides (1618) share the immutable physical globe layers.
        const atlas = year === 1444 ? EU_ATLAS : {
            ...side,
            land: side.land || EU_ATLAS.land,
            coast: side.coast || EU_ATLAS.coast,
            europeFrame: side.europeFrame || EU_ATLAS.europeFrame,
            seaBorders: side.seaBorders || EU_ATLAS.seaBorders,
            seaLinks: side.seaLinks || EU_ATLAS.seaLinks,
            islandBorders: side.islandBorders || EU_ATLAS.islandBorders,
            tradeNodes: side.tradeNodes || EU_ATLAS.tradeNodes,
            seaSlots: side.seaSlots || EU_ATLAS.seaSlots,
        };
        const areas = snap.areas || [];
        const provs = snap.provinces || {};
        const edges = (EUGeography.book().edges || []).filter(e => e && e.from && e.to);
        const realms = {};
        const ownerOf = { ...(EU_DATA['holdings' + year] && EU_DATA['holdings' + year].provinces || {}) };
        for (const r of EU_DATA.realms.realms || []) {
            realms[r.id] = {
                id: r.id,
                name: typeof EUPresentation !== 'undefined' ? EUPresentation.realm(r.id) : (r.name || r.id).replace('*', ''),
                section: r.section || '', religion: r['religion' + year] || '', tax: Number(r['tax' + year]) || 0,
                capitalArea: EUGeography.areaName(r['capitalArea' + year] || '', year) || null,
                colorHex: EUMap._colorFor(r.id).hex,
                provinces: Object.keys(ownerOf).filter(name => ownerOf[name] === r.id),
            };
        }
        const provinceList = [], provinceByName = {}, areaByName = {}, areaPositionByName = {}, regionAnchors = {};
        for (const a of areas) {
            areaByName[a.name] = { name: a.name, provinces: a.provinces.slice(), region: a.region,
                distant: !!a.distant, territory: a.territory || null, gold: !!a.gold,
                religion: a.religion || null, hre: a.hre || 'outside', elector: !!a.elector };
            const list = [];
            for (const name of a.provinces || []) {
                const p = provs[name], anchor = atlas.provinces[name];
                if (!p || !anchor) throw new Error('Atlas is missing province ' + name);
                const rec = {
                    name, area: p.area, region: a.region,
                    x: anchor.x, z: anchor.z, board: anchor.board,
                    owner: ownerOf[name] || null, tax: Number(p.tax) || 0,
                    size: p.size === 'large' ? 1 : 0, capital: !!p.capital,
                    port: !!(p.ports && p.ports.length), ports: (p.ports || []).map(String), religion: p.religion || a.religion || '', hre: !!p.hre,
                };
                provinceList.push(rec); provinceByName[name] = rec; list.push(rec);
            }
            if (list.length) {
                const p = list.find(item => item.capital) || list.find(item => item.size) || list[0];
                areaPositionByName[a.name] = { x: p.x, z: p.z };
            }
        }
        this._pullPortsToCoast(provinceList, atlas);
        for (const a of areas) {
            const list = (a.provinces || []).map(n => provinceByName[n]).filter(Boolean);
            if (!list.length) continue;
            const p = list.find(item => item.capital) || list.find(item => item.size) || list[0];
            areaPositionByName[a.name] = { x: p.x, z: p.z };
        }
        for (const region of new Set(provinceList.map(p => p.region))) {
            const list = provinceList.filter(p => p.region === region);
            regionAnchors[region] = { x: list.reduce((s, p) => s + p.x, 0) / list.length / this.WORLD_X,
                y: list.reduce((s, p) => s + p.z, 0) / list.length / this.WORLD_Z };
        }
        const areaNeighbors = {};
        for (const e of edges) {
            (areaNeighbors[e.from] = areaNeighbors[e.from] || new Set()).add(e.to);
            (areaNeighbors[e.to] = areaNeighbors[e.to] || new Set()).add(e.from);
        }
        const neighborsOf = name => {
            const p = provinceByName[name];
            if (!p) return [];
            return provinceList.filter(other => other.name !== name && (other.area === p.area
                || (areaNeighbors[p.area] && areaNeighbors[p.area].has(other.area)))).map(other => other.name);
        };
        const seaPositionOf = name => {
            const key = String(name || '').toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
            if (this.SEA_COORDS[key]) return this.project(...this.SEA_COORDS[key]);
            const other = this.DISTANT_SEAS[key];
            if (!other) return null;
            return this.project(Number(other[1]), Number(other[2]));
        };
        return { year, atlas, provinces: provinceList, provinceByName, areaByName, areaPositionByName, neighborsOf, seaPositionOf,
            realms, ownerOf, tokens: [], regionAnchors, bounds: { x: this.WORLD_X, z: this.WORLD_Z } };
    },
};
if (typeof window !== 'undefined') window.EUMap = EUMap;
if (typeof module !== 'undefined') module.exports = EUMap;
