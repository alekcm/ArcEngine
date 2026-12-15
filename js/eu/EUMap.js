// EUMap.js — immutable display geography. City anchors and coastline tiles are
// authored in EUAtlasData.js, never force-scattered over an unrelated scan.
// All movement adjacency still comes from EUGeography, not the atlas polygons.
/** @satisfies {Record<string, any>} */
const EUMap = {
    WORLD_X: 3400,
    WORLD_Z: 2052,
    // Longitude / latitude. North is +Z, matching the north-up camera.
    SEA_COORDS: {
        'northeastern atlantic': [-9, 57], 'north sea': [4, 57], 'doggerbank': [2, 55],
        'norwegian sea': [2, 66], 'skagerrak': [9.5, 58.1], 'baltic sea': [20, 57],
        'gulf of bothnia': [20.5, 63.2], 'english channel': [-1.6, 50], 'bay of biscay': [-5, 45],
        'eastern atlantic': [-11, 42], 'central atlantic': [-11, 37],
        'western mediterranean': [4, 38], 'gulf of lion': [5, 42], 'central mediterranean': [16, 36],
        'adriatic sea': [16, 43], 'eastern mediterranean': [29, 34], 'aegean sea': [25, 38],
        'black sea': [33.5, 43],
    },
    DISTANT_SEAS: {
        'northwestern atlantic': ['america', -55, 28], 'caribbean sea': ['america', -74, 19],
        'eastern pacific': ['america', -98, 0], 'southeastern pacific': ['america', -85, -25],
        'southwestern atlantic': ['america', -48, -25], 'southeastern atlantic': ['africa', 3, -20],
        'east african coast': ['africa', 47, -9], 'indian ocean': ['india', 70, 10],
        'sea of japan': ['asia', 135, 42], 'east indies': ['asia', 124, 0],
        'great australian bight': ['asia', 138, -10], 'sea of okhotsk': ['asia', 143, 46],
    },
    _colorFor(id) {
        return { hex: typeof EUPresentation !== 'undefined' ? EUPresentation.color(id) : '#9ca18b' };
    },
    project(lon, lat) {
        const [west, east, south, north] = EU_ATLAS.projection.bounds;
        const [left, bottom, right, top] = EU_ATLAS.projection.frame;
        return { x: left + (lon - west) / (east - west) * (right - left),
            z: bottom + (lat - south) / (north - south) * (top - bottom) };
    },
    build(stateOrYear) {
        if (typeof EU_ATLAS === 'undefined') throw new Error('EUAtlasData.js must load before EUMap.js');
        const year = EUGeography.year(stateOrYear), snap = EUGeography.snapshot(year);
        const atlas = year === 1444 ? EU_ATLAS : EU_ATLAS.sides[String(year)];
        const areas = snap.areas || [];
        const provs = snap.provinces || {};
        const edges = (EUGeography.book().edges || []).filter(e => e && e.from && e.to);
        const realms = {};
        // The public setup ledger includes NPR realms too. Player setup cards
        // alone omit most of Europe and create false ownership-change markers.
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
                // Put an army on a real city anchor, never an average in the sea.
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
            const inset = EU_ATLAS.insets.find(item => item.id === other[0]);
            if (!inset) return null;
            const [w, e, s, n] = inset.bounds, [l, b, r, t] = inset.frame;
            return { x: l + (Number(other[1]) - w) / (e - w) * (r - l), z: b + (Number(other[2]) - s) / (n - s) * (t - b) };
        };
        return { year, atlas, provinces: provinceList, provinceByName, areaByName, areaPositionByName, neighborsOf, seaPositionOf,
            realms, ownerOf, tokens: [], regionAnchors, bounds: { x: this.WORLD_X, z: this.WORLD_Z } };
    },
};
if (typeof window !== 'undefined') window.EUMap = EUMap;
if (typeof module !== 'undefined') module.exports = EUMap;
