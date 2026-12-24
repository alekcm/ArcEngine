// EUMap.js — immutable display geography. City anchors, sea dividing lines,
// trade nodes and coastline tiles live in EUAtlasData.js on one unified Miller
// cylindrical world projection (no separate inset boxes).
// All movement adjacency still comes from EUGeography, not the atlas polygons.
/** @satisfies {Record<string, any>} */
const EUMap = {
    WORLD_X: 12600,
    WORLD_Z: 8100,
    // Scenario-printed replacement boards (DD "Asian Continent Map", S4-03)
    // name Provinces the generated atlas never had: Yarkand and Tibet exist
    // only in `asianBoardExtra`. Their anchors sit in the gaps between the
    // printed neighbours (Samarkand/Balkh west, Chagatai east, Chengdu far
    // east). Their land pieces are cut by the same generator as every other
    // distant Area (tools/eu-distant-nodes.mjs + tools/make-eu-distant-
    // pieces.py) and stored as the `asianPieces` overlay in EU_ATLAS;
    // `build` swaps them (and the repartitioned neighbours) into a CLONED
    // atlas, so the shared EU_ATLAS is never mutated. Callers must pass the
    // game State (or a view carrying its opts) for these to appear.
    SYNTHETIC_PROVINCE_ANCHORS: {
        Yarkand: { area: 'YARKAND', x: 5030, z: 3060, labelX: 4985, labelZ: 2975, board: 'asia' },
        Tibet: { area: 'TIBET', x: 6250, z: 2450, labelX: 6205, labelZ: 2365, board: 'asia' },
    },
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
    nearestCoast(atlas, x, z, accept = null) {
        const segs = this._coastSegments(atlas);
        let best = Infinity, bx = x, bz = z;
        for (let i = 0; i < segs.length; i += 4) {
            if (accept && !accept(i >> 2)) continue;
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
    /** Water zone (upper-case Sea Zone / ocean name) next to each coast segment,
     *  read off the sea-zone raster just off the segment's water side; '' when
     *  unknown. Indexed like `_coastSegments` (one entry per segment). */
    _coastSegmentZones(atlas) {
        const cache = this._coastZoneCache = this._coastZoneCache || new WeakMap();
        if (cache.has(atlas)) return cache.get(atlas);
        const segs = this._coastSegments(atlas), out = new Array(segs.length / 4).fill('');
        const raster = this.seaZoneRaster(2048);
        if (raster) {
            const [left, , , top] = raster.frame, sx = raster.w / (raster.frame[2] - left), sz = raster.h / (top - raster.frame[1]);
            const zoneAt = (x, z) => {
                const px = Math.floor((x - left) * sx), py = Math.floor((top - z) * sz);
                if (px < 0 || py < 0 || px >= raster.w || py >= raster.h) return '';
                const v = raster.data[py * raster.w + px];
                return v ? raster.zones[v - 1] : '';
            };
            const step = (raster.frame[2] - left) / raster.w;
            for (let i = 0; i < segs.length; i += 4) {
                const ax = segs[i], az = segs[i + 1], bx = segs[i + 2], bz = segs[i + 3];
                const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az) || 1;
                const nx = -(bz - az) / len, nz = (bx - ax) / len;
                let zone = '';
                for (const k of [1.5, 3, 6]) {
                    zone = zoneAt(mx + nx * step * k, mz + nz * step * k) || zoneAt(mx - nx * step * k, mz - nz * step * k);
                    if (zone) break;
                }
                out[i >> 2] = zone;
            }
        }
        cache.set(atlas, out);
        return out;
    },
    /** Sea Zone names as the Province data spells them, without spacing/case noise. */
    _zoneKey(name) { return String(name || '').toUpperCase().replace(/[^A-Z]/g, ''); },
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
    /** A port town stands at the water of the Sea Zone(s) it opens on. Every
     *  port moves to the nearest stretch of coast washed by one of its zones,
     *  inside its own Area — straight toward the water when it can, sideways
     *  along the shore when the straight slide would leave the Area or crowd a
     *  neighbour — until its disc touches the water. A port that opens on two
     *  zones stands exactly where the printed sea border between them meets
     *  the coast. Each record remembers the coast point (`coast`) so the
     *  harbour token can face the water. Distant-board towns use their pre-cut
     *  piece as their Area. */
    _pullPortsToCoast(provinceList, atlas) {
        const radiusOf = p => {
            const nearest = Math.min(...provinceList.filter(o => o !== p).map(o => Math.hypot(p.x - o.x, p.z - o.z)));
            return Math.max(6, Math.min(p.board !== 'europe' ? 20 : p.capital ? 23 : p.size ? 20 : 16, nearest * .43));
        };
        const landRings = (atlas.land || []).flatMap(l => l.rings || []);
        const onLand = (x, z) => this._insideRings(landRings, x, z);
        const pieces = atlas.distantPieces || {};
        const segZones = this._coastSegmentZones(atlas);
        const segs = this._coastSegments(atlas);
        const borders = (atlas.seaBorders || []).filter(b => b.pair && b.pair.length === 2 && b.pts && b.pts.length >= 2);
        for (const p of provinceList) {
            if (!p.port) continue;
            const zones = (p.ports || []).map(z => this._zoneKey(z));
            const known = zones.some(z => segZones.some(sz => this._zoneKey(sz) === z));
            // Coast segments this port may stand on: those washed by one of its zones.
            const accept = known ? i => zones.includes(this._zoneKey(segZones[i])) : null;
            const radius = radiusOf(p), target = radius * .9;
            const rings = p.board === 'europe' ? atlas.areas && atlas.areas[p.area]
                : (pieces[p.area] && pieces[p.area].rings) || (atlas.areas && atlas.areas[p.area]);
            const ox = p.x, oz = p.z;
            const minGap = Math.min(2.3 * radius, ...provinceList.filter(o => o !== p).map(o => Math.hypot(ox - o.x, oz - o.z))) * .98;
            // A European town also stays on its own printed province tile.
            const tile = p.board === 'europe' && atlas.provinces && atlas.provinces[p.name] && atlas.provinces[p.name].rings;
            const okArea = (x, z) => (!rings || this._insideRings(rings, x, z)) && onLand(x, z)
                && provinceList.every(o => o === p || Math.hypot(x - o.x, z - o.z) >= minGap);
            const ok = (x, z) => okArea(x, z) && (!tile || this._insideRings(tile, x, z));
            let spot = null, coast = null;
            // A two-sea port: the end of the border dividing its two zones that
            // reaches the coast nearest the printed anchor. The town stands one
            // disc inland of that point (the province tile may give way, the
            // Area and the land may not).
            if (zones.length >= 2) {
                let best = null, bestD = 700;
                for (const b of borders) {
                    const pair = b.pair.map(z => this._zoneKey(z));
                    if (!pair.every(z => zones.includes(z))) continue;
                    for (const [end, prev] of [[b.pts[0], b.pts[1]], [b.pts[b.pts.length - 1], b.pts[b.pts.length - 2]]]) {
                        const d = Math.hypot(end[0] - ox, end[1] - oz);
                        if (d < bestD) { bestD = d; best = { end, prev }; }
                    }
                }
                if (best) {
                    const c = this.nearestCoast(atlas, best.end[0], best.end[1]);
                    const cx = c.dist <= 60 ? c.x : best.end[0], cz = c.dist <= 60 ? c.z : best.end[1];
                    // Candidate directions inland: along the border, then both coast normals.
                    const dirs = [];
                    const bl = Math.hypot(best.end[0] - best.prev[0], best.end[1] - best.prev[1]) || 1;
                    dirs.push([(best.end[0] - best.prev[0]) / bl, (best.end[1] - best.prev[1]) / bl]);
                    for (let i = 0; i < segs.length; i += 4) {
                        const ax = segs[i], az = segs[i + 1], bx = segs[i + 2], bz = segs[i + 3];
                        if (Math.hypot((ax + bx) / 2 - cx, (az + bz) / 2 - cz) > 80) continue;
                        const len = Math.hypot(bx - ax, bz - az) || 1;
                        dirs.push([-(bz - az) / len, (bx - ax) / len], [(bz - az) / len, -(bx - ax) / len]);
                    }
                    for (const [ux, uz] of dirs) {
                        for (const k of [1, 1.3, .8, 1.6, 2]) {
                            const x = cx + ux * target * k, z = cz + uz * target * k;
                            if (ok(x, z) || okArea(x, z)) { spot = [x, z]; break; }
                        }
                        if (spot) break;
                    }
                    if (spot) coast = { x: cx, z: cz };
                }
            }
            if (!spot) {
                coast = this.nearestCoast(atlas, ox, oz, accept);
                if (!Number.isFinite(coast.dist)) coast = this.nearestCoast(atlas, ox, oz);
                p.coast = { x: coast.x, z: coast.z };
                if (coast.dist <= target + .5) continue;
                // First the straight slide toward the nearest water of the right zone.
                const ux = (coast.x - ox) / coast.dist, uz = (coast.z - oz) / coast.dist;
                let shift = coast.dist - target;
                for (let i = 0; i < 10 && shift > .5 && !ok(ox + ux * shift, oz + uz * shift); i++) shift *= .7;
                if (shift > .5 && ok(ox + ux * shift, oz + uz * shift)
                    && this.nearestCoast(atlas, ox + ux * shift, oz + uz * shift, accept).dist <= target + .5) spot = [ox + ux * shift, oz + uz * shift];
                // Else the nearest shore spot inside the Area: a coast vertex pulled
                // one disc inland, the closest to the printed anchor that fits.
                if (!spot && rings) {
                    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
                    for (const ring of rings) for (const [x, z] of ring) {
                        if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
                    }
                    let bestD = Infinity;
                    for (let i = 0; i < segs.length; i += 4) {
                        if (accept && !accept(i >> 2)) continue;
                        const a = [segs[i], segs[i + 1]], b = [segs[i + 2], segs[i + 3]];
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
                if (spot) coast = null;
            }
            if (!spot) continue;
            // The strait border can snap Tangiers across the water to Iberia.
            // Keep the Moroccan ports at their geographic anchors in that case.
            if (['Tangiers', 'Ceuta'].includes(p.name) && spot[1] > oz + 10) {
                const local = this.nearestCoast(atlas, ox, oz, accept);
                p.coast = { x: local.x, z: local.z };
                continue;
            }
            p.x = Math.round(spot[0] * 10) / 10; p.z = Math.round(spot[1] * 10) / 10;
            p.printedX = ox; p.printedZ = oz;
            if (!coast) coast = this.nearestCoast(atlas, p.x, p.z, accept);
            p.coast = { x: coast.x, z: coast.z };
        }
    },
    build(stateOrYear) {
        if (typeof EU_ATLAS === 'undefined') throw new Error('EUAtlasData.js must load before EUMap.js');
        const year = EUGeography.year(stateOrYear), snap = EUGeography.snapshot(stateOrYear);
        const scenarioId = stateOrYear && typeof stateOrYear === 'object' ? String(stateOrYear.opts?.scenario || '') : '';
        const side = year === 1444 ? EU_ATLAS : EU_ATLAS.sides[String(year)];
        // Alternate board sides (1618) share the immutable physical globe layers.
        let atlas = year === 1444 ? EU_ATLAS : {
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
        // Scenario replacement Provinces (the Asian board's Yarkand/Tibet)
        // declare their setup owner on the snapshot Province; the printed
        // holdings have no entry for them. Base Provinces carry no snapshot
        // realm, so this only ever fills synthetic entries.
        for (const [name, p] of Object.entries(provs))
            if (!(name in ownerOf) && p && p.realm) ownerOf[name] = p.realm;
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
        const syntheticAreas = new Set(), syntheticProvinces = new Set();
        for (const a of areas) {
            areaByName[a.name] = { name: a.name, provinces: a.provinces.slice(), region: a.region,
                distant: !!a.distant, territory: a.territory || null, gold: !!a.gold,
                religion: a.religion || null, hre: a.hre || 'outside', elector: !!a.elector };
            const list = [];
            for (const name of a.provinces || []) {
                const p = provs[name];
                let anchor = atlas.provinces[name];
                if (!anchor && this.SYNTHETIC_PROVINCE_ANCHORS[name]) {
                    anchor = this.SYNTHETIC_PROVINCE_ANCHORS[name];
                    syntheticAreas.add(anchor.area);
                    syntheticProvinces.add(name);
                }
                if (!p || !anchor) throw new Error('Atlas is missing province ' + name);
                const rec = {
                    name, area: p.area, region: a.region,
                    x: anchor.x, z: anchor.z, board: anchor.board,
                    owner: ownerOf[name] || null, tax: Number(p.tax) || 0,
                    size: p.size === 'large' ? 1 : 0, capital: !!p.capital, gold: !!p.gold,
                    port: !!(p.ports && p.ports.length), ports: (p.ports || []).map(String), religion: p.religion || a.religion || '', hre: !!p.hre,
                    synthetic: syntheticProvinces.has(name),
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
        if (stateOrYear && typeof stateOrYear === 'object') {
            // A scenario State overlays its replacement-board edges (Yarkand,
            // Tibet, Main Flags) on the book graph; neighbours must see them.
            for (const [from, list] of Object.entries(EUGeography.adjacency(stateOrYear)))
                for (const to of list) (areaNeighbors[from] = areaNeighbors[from] || new Set()).add(to);
        } else for (const e of edges) {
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
        if (syntheticAreas.size) {
            // The shared atlas stays untouched: this map alone carries the
            // synthetic Areas' label anchors, outlines and land pieces.
            // The pieces are a real repartition of the theatre (the
            // generator's `asianPieces` overlay: the synthetic Areas plus
            // every printed neighbour whose cut the Asian roads change).
            const overlay = (typeof EU_ATLAS !== 'undefined' && EU_ATLAS.asianPieces) || {};
            const areaLabels = { ...(atlas.areaLabels || {}) }, areaRings = { ...(atlas.areas || {}) },
                pieces = { ...(atlas.distantPieces || {}) };
            for (const area of syntheticAreas) {
                const spec = Object.values(this.SYNTHETIC_PROVINCE_ANCHORS).find(s => s.area === area);
                if (!overlay[area]) throw new Error('Asian board piece missing for ' + area + ' (EUAtlasData.asianPieces)');
                areaLabels[area] = { x: spec.labelX, z: spec.labelZ, board: spec.board };
            }
            for (const [area, piece] of Object.entries(overlay)) {
                pieces[area] = piece;
                areaRings[area] = piece.rings;
            }
            atlas = { ...atlas, areaLabels, areas: areaRings, distantPieces: pieces };
        }
        return { year, scenarioId, atlas, provinces: provinceList, provinceByName, areaByName, areaPositionByName, neighborsOf, seaPositionOf,
            realms, ownerOf, tokens: [], regionAnchors, bounds: { x: this.WORLD_X, z: this.WORLD_Z } };
    },
};
if (typeof window !== 'undefined') window.EUMap = EUMap;
if (typeof module !== 'undefined') module.exports = EUMap;
