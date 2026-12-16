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
                    port: !!(p.ports && p.ports.length), religion: p.religion || a.religion || '', hre: !!p.hre,
                };
                provinceList.push(rec); provinceByName[name] = rec; list.push(rec);
            }
            if (list.length) {
                const p = list.find(item => item.capital) || list.find(item => item.size) || list[0];
                areaPositionByName[a.name] = { x: p.x, z: p.z };
            }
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
