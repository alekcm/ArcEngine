// EUWorld3D.js — a north-up atlas with one world map and readable screen-space
// standards. Like the Nemesis scene, the board is the main actor; the renderer
// consumes server snapshots and never resolves a game rule.
// Atlas numbers live in Constants.js; the fallbacks keep the headless tests (which
// load this file alone) working.
const COLONIAL_X = typeof ATLAS_COLONIAL_X !== 'undefined' ? ATLAS_COLONIAL_X : -2400;
const WORLD_RADIUS = typeof CAMERA_WORLD_RADIUS !== 'undefined' ? CAMERA_WORLD_RADIUS : 24000;
const SCHEMATIC_RADIUS = typeof CAMERA_SCHEMATIC_RADIUS !== 'undefined' ? CAMERA_SCHEMATIC_RADIUS : 5400;
const ROAD_WIDTH = typeof ATLAS_ROAD_WIDTH !== 'undefined' ? ATLAS_ROAD_WIDTH : 3.6;
const ISLAND_RADIUS = typeof ATLAS_ISLAND_RADIUS !== 'undefined' ? ATLAS_ISLAND_RADIUS : 26;
const SEA_BOUNDARY_WIDTH = typeof ATLAS_SEA_BOUNDARY_WIDTH !== 'undefined' ? ATLAS_SEA_BOUNDARY_WIDTH : .72;
const TRADE_MARKER = typeof ATLAS_TRADE_MARKER !== 'undefined' ? ATLAS_TRADE_MARKER : 46;
const TRADE_GUARD = typeof ATLAS_TRADE_GUARD !== 'undefined' ? ATLAS_TRADE_GUARD : 22;
const TRADE_SEA_COLOR = '#5a9cb5';
const TRADE_LAND_COLOR = '#cbb276';
const TRADE_SLOT_COLOR = '#8fc3d4';
const CLOSED_LAND_COLOR = '#58665e';
// Lift closed tiles a fraction above neighbouring coplanar geometry.
const CLOSED_LAND_LIFT = .25;
const DISTANT_CITY_OVERVIEW_SCALE = 7;
const DISTANT_UNIT_OVERVIEW_SCALE = 3;
/** @satisfies {Record<string, any>} */
const EUWorld3D = {
    engine: null, scene: null, camera: null, shadow: null, sun: null,
    _map: null, _atlas: null, _tiles: {}, _areaTiles: {}, _cityRadii: {}, _cityTemplates: {}, _offLimits: new Set(), _tokens: [], _moving: [], _materials: {},
    _colonial: new Set(), _colonyTowns: new Map(), _colonialMarkers: new Map(), _roads: [], _seaBoundaries: [], _seaBoundaryMat: null, _seaBoundaryLine: null, _seaTicks: null,
    _tradeRoot: null, _tradeMerchantsRoot: null, _tradeShipsRoot: null, _tradeNodes: new Map(), _tradeSlots: new Map(), _tradeTokenKey: '', _tradeLabels: [],
    _worldMode: false, _schematic: false, _cityParts: [], _townHouseMeshes: [], _portTokens: {},
    _modelTemplates: {}, _modelLoads: {}, _ownerRows: new Map(),
    _selectCb: null, _hoverCb: null, _selectRing: null, _hoverRing: null, _highlight: null,
    _selection: null, _selectionArea: null, _hoverName: null, _hoverTimer: null, _hoverPending: null, _hoverShownKey: null, _hoverAnchor: null, _moveMarks: [], _moveNames: new Set(), _movePreview: false,
    _navalMarks: [], _navalLabels: [], _pulseMeshes: [], _selectedTokenKey: null, _canAct: false, _canvas: null,
    _focusTween: null, _homeView: null, _homeInitialized: false, _labelRoot: null, _labels: [],
    _occupationMarks: new Map(), _siegeLadders: new Map(), _resourceTokens: new Map(), _landTexture: null, _distantOverviewCities: {},
    _political: true, _layer: 'political', _view: null, _hreRoot: null, _hreFills: {}, _labelsOn: true, _time: 0, _lastPose: '', _lobby: true,
    _reducedMotion: false,

    init(canvas) {
        if (typeof BABYLON === 'undefined') return false;
        try {
            this.engine = new BABYLON.Engine(canvas, true, { stencil: true, antialias: true,
                preserveDrawingBuffer: false, powerPreference: 'high-performance' });
            const baseScale = 1 / Math.min(window.devicePixelRatio || 1, 1.5);
            this.engine.setHardwareScalingLevel(baseScale);
            this._quality = { level: 0, baseScale, started: null, lastNow: null, lastPose: null,
                lastMotion: 0, sampleMs: 0, frames: 0, slow: 0, lastChange: 0, lastLabels: 0 };
        } catch (e) { console.error('EUWorld3D: WebGL недоступен', e); return false; }
        this._reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const scene = this.scene = new BABYLON.Scene(this.engine);
        scene.clearColor = BABYLON.Color4.FromHexString('#132b32ff');
        scene.ambientColor = new BABYLON.Color3(.2, .22, .2);
        scene.skipPointerMovePicking = true;
        const hemi = new BABYLON.HemisphericLight('atlasSky', new BABYLON.Vector3(0, 1, 0), scene);
        hemi.intensity = .55;
        hemi.diffuse = BABYLON.Color3.FromHexString('#dbe7de');
        hemi.groundColor = BABYLON.Color3.FromHexString('#475855');
        const sun = this.sun = new BABYLON.DirectionalLight('atlasSun', new BABYLON.Vector3(-.55, -1, .35), scene);
        sun.position.set(2200, 5000, 1800);
        sun.intensity = .65;
        sun.diffuse = BABYLON.Color3.FromHexString('#fff0ce');
        const shadow = this.shadow = new BABYLON.ShadowGenerator(2048, sun);
        shadow.usePercentageCloserFiltering = true;
        shadow.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;
        shadow.bias = .002;
        shadow.normalBias = 1.5;
        shadow.darkness = .32;
        const cam = this.camera = new BABYLON.ArcRotateCamera('atlasCamera', -Math.PI / 2, .50,
            5200, new BABYLON.Vector3(980, 25, 3670), scene);
        cam.fov = .68;
        cam.lowerRadiusLimit = 700; cam.upperRadiusLimit = 29000;
        cam.lowerBetaLimit = .08; cam.upperBetaLimit = 1.02;
        cam.minZ = 20; cam.maxZ = 75000;
        cam.wheelDeltaPercentage = .075;
        cam.panningSensibility = .65; cam.panningInertia = .75; cam.inertia = .75;
        cam.panningAxis = new BABYLON.Vector3(1, 0, 1);
        cam.angularSensibilityX = 1800; cam.angularSensibilityY = 2200;
        cam.attachControl(true);
        this._configureInputs(cam);
        this._homeView = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius, target: cam.target.clone() };
        this._labelRoot = document.createElement('div');
        this._labelRoot.id = 'eu-map-labels';
        document.body.appendChild(this._labelRoot);
        this._canvas = canvas;
        let down = null;
        canvas.addEventListener('pointerdown', event => {
            down = { x: event.clientX, y: event.clientY, button: event.button };
            this._cancelHoverDwell(true);
            this._focusTween = null;
            canvas.classList.add('dragging');
        });
        const stopDrag = () => canvas.classList.remove('dragging');
        canvas.addEventListener('pointerup', stopDrag);
        canvas.addEventListener('pointercancel', stopDrag);
        canvas.addEventListener('pointerleave', () => { stopDrag(); canvas.classList.remove('pointer'); this._hoverLeave(); });
        canvas.addEventListener('wheel', () => { this._focusTween = null; }, { passive: true });
        canvas.addEventListener('contextmenu', event => event.preventDefault());
        scene.onPointerObservable.add(info => {
            if (info.type === BABYLON.PointerEventTypes.POINTERMOVE) {
                if (info.event.buttons) return;
                // Hover picking raycasts the whole board, merged label batches
                // included. Throttle it: a few px / tens of ms of hover lag is
                // invisible; a full pick per mousemove event stutters the camera.
                const now = Date.now(), px = scene.pointerX, py = scene.pointerY;
                if (this._hoverPickAt && now - this._hoverPickAt < 45
                    && Math.hypot(px - (this._hoverPickX || 0), py - (this._hoverPickY || 0)) < 6) return;
                this._hoverPickAt = now; this._hoverPickX = px; this._hoverPickY = py;
                const hit = scene.pick(scene.pointerX, scene.pointerY, mesh => !!(mesh.metadata && mesh.metadata.kind));
                const meta = this._pickMapMetadata(hit);
                canvas.classList.toggle('pointer', !!(meta && meta.kind));
                this._hover(meta, info.event);
            }
            if (info.type !== BABYLON.PointerEventTypes.POINTERUP || !down) return;
            const event = info.event;
            // A short right click (no drag: dragging rotates the camera) cancels
            // the current order or selection, like Escape.
            if (down.button === 2) {
                if (Math.hypot(event.clientX - down.x, event.clientY - down.y) <= 6 && this._cancelCb) this._cancelCb();
                return;
            }
            if (down.button !== 0) return;
            if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
            const hit = scene.pick(scene.pointerX, scene.pointerY, mesh => !!(mesh.metadata && mesh.metadata.kind));
            if (this._selectCb) {
                const meta = this._pickMapMetadata(hit);
                this._selectCb(meta || { kind: 'empty' });
            }
        });
        return true;
    },

    _distantCityForArea(area) {
        return area && this._distantAreaCities && this._distantAreaCities.get(String(area).toUpperCase()) || null;
    },
    _resolveDistantArea(meta) {
        if (!meta || meta.kind !== 'area') return meta;
        const city = this._distantCityForArea(meta.name);
        return city ? { kind: 'province', name: city.name, area: city.area } : meta;
    },
    _pickMapMetadata(hit) {
        const ray = this.scene.createPickingRay(this.scene.pointerX, this.scene.pointerY, BABYLON.Matrix.Identity(), this.camera);
        const plaque = typeof EUBoardLabels !== 'undefined' && EUBoardLabels.pickCityPlaque(ray, hit && hit.hit ? hit.distance : Infinity);
        return this._resolveDistantArea(plaque ? plaque.meta : this._pickMetadata(hit));
    },
    _pickMetadata(hit) {
        if (!hit || !hit.hit || !hit.pickedMesh) return null;
        const meta = hit.pickedMesh.metadata;
        return meta && meta.kind === 'boardLabelBatch' ? meta.faces[hit.faceId] || null : meta;
    },

    _configureInputs(camera) {
        // Babylon 9 uses a first-match input map. Changing only the legacy
        // panning button leaves its left-button rotate binding ahead of pan.
        camera.movement.input.setInteraction('pointer', { button: 0 }, 'pan');
        camera.movement.input.setInteraction('pointer', { button: 2 }, 'rotate');
    },
    _stopInertia() {
        this.camera.movement.resetRotationVelocity();
        this.camera.movement.resetPanVelocity();
        this.camera.movement.resetZoomVelocity();
    },

    _mat(key, color, unlit = false) {
        if (this._materials[key]) return this._materials[key];
        const mat = new BABYLON.StandardMaterial(key, this.scene);
        mat.diffuseColor = BABYLON.Color3.FromHexString(color);
        mat.specularColor = new BABYLON.Color3(.025, .025, .025);
        if (unlit) { mat.disableLighting = true; mat.emissiveColor = mat.diffuseColor; }
        this._materials[key] = mat;
        return mat;
    },

    _surface(name, data, y, material, sides = false) {
        if (!data.v.length || !data.i.length) return null;
        const positions = [], normals = [], uv = [], indices = data.i.slice();
        for (let i = 0; i < data.v.length; i += 2) {
            const x = data.v[i], z = data.v[i + 1];
            positions.push(x, y, z); normals.push(0, 1, 0); uv.push((x + 12600) / 6800, (z + 8100) / 4104);
        }
        if (sides) for (const ring of data.rings) {
            for (let i = 0; i < ring.length; i++) {
                const a = ring[i], b = ring[(i + 1) % ring.length], at = positions.length / 3;
                const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz) || 1;
                positions.push(a[0], 0, a[1], b[0], 0, b[1], a[0], y, a[1], b[0], y, b[1]);
                for (let n = 0; n < 4; n++) { normals.push(dz / d, 0, -dx / d); uv.push(0, 0); }
                indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
            }
        }
        const mesh = new BABYLON.Mesh(name, this.scene), vd = new BABYLON.VertexData();
        vd.positions = positions; vd.indices = indices; vd.normals = normals; vd.uvs = uv;
        vd.applyToMesh(mesh);
        mesh.material = material; mesh.isPickable = false; mesh.receiveShadows = true;
        return mesh;
    },

    _lines(name, rings, y, color, alpha = 1, closed = true) {
        const lines = rings.filter(ring => ring.length > 1).map(ring => (closed ? [...ring, ring[0]] : ring).map(p => new BABYLON.Vector3(p[0], y, p[1])));
        if (!lines.length) return null;
        const mesh = BABYLON.MeshBuilder.CreateLineSystem(name, { lines, useVertexAlpha: true }, this.scene);
        mesh.color = BABYLON.Color3.FromHexString(color); mesh.alpha = alpha;
        mesh.isPickable = false;
        return mesh;
    },

    /** A dashed line system: one mesh per ring, because CreateDashedLines takes a single polyline. */
    _dashed(name, rings, y, color, alpha = 1, dash = 11, gap = 7, closed = true) {
        const out = [];
        rings.forEach((ring, i) => {
            const pts = (ring || []).filter(p => p && Number.isFinite(p[0]) && Number.isFinite(p[1]));
            if (pts.length < 2) return;
            const path = closed ? [...pts, pts[0]] : pts;
            const mesh = BABYLON.MeshBuilder.CreateDashedLines(name + ':' + i, {
                points: path.map(p => new BABYLON.Vector3(p[0], y, p[1])),
                dashSize: dash, gapSize: gap, useVertexAlpha: true,
            }, this.scene);
            mesh.color = BABYLON.Color3.FromHexString(color); mesh.alpha = alpha; mesh.isPickable = false;
            out.push(mesh);
        });
        return out;
    },

    /** A solid thick line along a polyline (mountain ranges, distant roads, sea dividers). */
    _tube(name, path, radius, y, color, materialKey, unlit = false) {
        if (!path || path.length < 2) return null;
        const tube = BABYLON.MeshBuilder.CreateTube(name, {
            path: path.map(p => new BABYLON.Vector3(p[0], y, p[1])),
            radius, tessellation: 6, cap: 1,
        }, this.scene);
        tube.material = this._mat(materialKey, color, unlit); tube.isPickable = false;
        return tube;
    },

    /** Find the nearest border vertex of a European Area to a distant target point. */
    _borderPoint(area, target) {
        const rings = this._atlas && this._atlas.areas && this._atlas.areas[area];
        let best = null, bestD = Infinity;
        for (const ring of rings || []) for (const pt of ring) {
            const d = Math.hypot(pt[0] - target.x, pt[1] - target.z);
            if (d < bestD) { bestD = d; best = { x: pt[0], z: pt[1] }; }
        }
        if (!best) return null;
        // Start the road visibly inside its European Area, rather than on a
        // shared vertex where two neighbouring Areas appear to share one exit.
        for (const radius of [120, 80, 50, 25, 10]) {
            let inside = null, nearest = Infinity;
            for (let i = 0; i < 64; i++) {
                const angle = i * Math.PI * 2 / 64;
                const x = best.x + Math.cos(angle) * radius, z = best.z + Math.sin(angle) * radius;
                if (!this._insideArea(area, x, z, Math.min(15, radius / 4))) continue;
                const distance = Math.hypot(x - target.x, z - target.z);
                if (distance < nearest) { nearest = distance; inside = { x, z }; }
            }
            if (inside) return inside;
        }
        return null;
    },

    /** Position of any distant Area: province-bearing Areas use their city anchor;
     *  uncolonised Territories use their printed atlas node. */
    _distantPosition(area) {
        if (this._map && this._map.areaPositionByName && this._map.areaPositionByName[area]) {
            return this._map.areaPositionByName[area];
        }
        const terr = (this._atlas && this._atlas.territories || []).find(t => t.name === area);
        if (terr) return { x: terr.x, z: terr.z };
        return this._atlas && this._atlas.areaLabels && this._atlas.areaLabels[area] || null;
    },

    /** Areas on distant continents get no enclosed subdivision: station discs for
     *  province-bearing Areas, circled-number tokens for Territories, plus road links. */
    _buildColonialMarkers() {
        const disc = this._mat('colonialStation', '#c5b284');
        for (const area of this._colonial) {
            const pos = this._distantPosition(area);
            if (!pos) continue;
            const station = BABYLON.MeshBuilder.CreateCylinder('station:' + area,
                { diameter: 54, height: 4, tessellation: 20 }, this.scene);
            station.position.set(pos.x, 32.6, pos.z); station.material = disc; station.isPickable = false;
            const ringPts = Array.from({ length: 24 }, (_, i) =>
                [pos.x + Math.cos(i / 24 * Math.PI * 2) * 38, pos.z + Math.sin(i / 24 * Math.PI * 2) * 38]);
            const ring = this._lines('stationRing:' + area, [ringPts], 33.8, '#5c4e32', .78);
            this._colonialMarkers.set(area, { station, ring });
        }
        const terrMat = this._mat('territoryDisc', '#ddd4bc');
        const goldMat = this._mat('territoryGoldDisc', '#e8d08e');
        for (const t of this._atlas && this._atlas.territories || []) {
            const pad = BABYLON.MeshBuilder.CreateCylinder('territory:' + t.name,
                { diameter: 70, height: 4.2, tessellation: 24 }, this.scene);
            pad.position.set(t.x, 32.8, t.z); pad.material = t.gold ? goldMat : terrMat; pad.isPickable = false;
            const ringPts = Array.from({ length: 24 }, (_, i) =>
                [t.x + Math.cos(i / 24 * Math.PI * 2) * 44, t.z + Math.sin(i / 24 * Math.PI * 2) * 44]);
            const ring = this._lines('territoryRing:' + t.name, [ringPts], 34.0, t.gold ? '#a87d22' : '#4a5750', .85);
            const info = this._portInfo(t.name);
            let port = null;
            if (info && info.seas.length) {
                const sea = this._map.seaPositionOf && this._map.seaPositionOf(info.seas[0]);
                const dx = sea ? sea.x - t.x : 1, dz = sea ? sea.z - t.z : 0;
                const length = Math.hypot(dx, dz) || 1;
                const faceUV = [new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, 1, 1)];
                port = BABYLON.MeshBuilder.CreateCylinder('territoryPort:' + t.name,
                    { diameter: 58, height: 3, tessellation: 24, faceUV }, this.scene);
                port.position.set(t.x + dx / length * 58, 38, t.z + dz / length * 58);
                port.rotation.y = Math.atan2(dx, dz) + Math.PI;
                port.material = this._portMat(info.island); port.isPickable = true;
                port.metadata = { kind: 'area', name: t.name };
            }
            const marker = { station: pad, ring, port };
            this._colonialMarkers.set('territory:' + t.name, marker);
            this._scaleTerritoryPort(marker);
            // The printed Territory is named on the board even before anyone
            // colonises it: "Siberia 2", not a bare number.
            const areaText = typeof EUPresentation.area === 'function' ? EUPresentation.area(t.name) : t.name;
            const rec = this._label(areaText, t.x, t.z, 'territory-label' + (t.gold ? ' gold' : ''),
                { territoryLabel: true, territory: t.territory, area: t.name, gold: !!t.gold, port: !!(info && info.seas.length), y: 40 });
            if (rec.el) {
                rec.el.title = `${areaText} · ${this._t('info.territory', 'Территория')} ${t.territory}`;
                if (typeof rec.el.querySelector === 'function') rec.el.innerHTML = this._territoryLabelHtml(rec, areaText);
            }
        }
    },

    _scaleTerritoryPort(marker) {
        if (!marker || !marker.port) return;
        marker.port.scaling.setAll(this._schematic ? 2 : 1);
    },
    _territoryLabelHtml(label, name) {
        const port = label.port ? `<span class="territory-port" title="${EUPresentation.esc(this._t('info.port', 'порт'))}">${EUPresentation.icon('anchor')}</span>` : '';
        return `<span class="territory-name">${EUPresentation.esc(name)}</span>${port}${label.gold ? this._goldMarkerHtml() : ''}<b class="territory-no">${label.territory}</b>`;
    },

    _goldMarkerHtml() {
        const P = EUPresentation, label = this._t('info.goldProvince', 'Золотая провинция');
        return `<span class="map-gold-marker" data-map-hint="goldProvince" data-term="goldProvince" tabindex="0" role="button" aria-label="${P.esc(label)}">${P.icon('goldBar')}</span>`;
    },

    /** Road-like connectors drawn from the printed land adjacency graph
     *  (distant-to-distant routes plus cross-map exits from Europe's rim). */
    _buildColonialRoads() {
        const territories = new Set((this._atlas && this._atlas.territories || []).map(t => t.name));
        const isDistant = name => this._colonial.has(name) || territories.has(name);
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const edges = G && typeof G.book === 'function' ? (G.book().edges || []) : [];
        const links = [];
        const seen = new Set();
        for (const e of edges) {
            if (!e || !e.from || !e.to) continue;
            const aDist = isDistant(e.from), bDist = isDistant(e.to);
            if (!aDist && !bDist) continue;
            const pairKey = e.from < e.to ? e.from + '|' + e.to : e.to + '|' + e.from;
            if (seen.has(pairKey)) continue;
            seen.add(pairKey);
            let a = aDist ? this._distantPosition(e.from) : null;
            let b = bDist ? this._distantPosition(e.to) : null;
            if (aDist && !bDist && a) b = this._borderPoint(e.to, a);
            else if (!aDist && bDist && b) a = this._borderPoint(e.from, b);
            if (a && b && Math.hypot(a.x - b.x, a.z - b.z) > 12) links.push([a, b]);
        }
        if (!links.length) return;
        const tubes = [];
        links.forEach(([a, b], i) => {
            const tube = this._tube('road:' + i, [[a.x, a.z], [b.x, b.z]], ROAD_WIDTH, 32.9, '#e6dab8', 'colonialRoad', true);
            if (tube) tubes.push(tube);
        });
        let merged = false;
        if (tubes.length) {
            try {
                const mesh = BABYLON.Mesh.MergeMeshes(tubes, true, true);
                if (mesh) { mesh.name = 'colonialRoads'; mesh.isPickable = false; merged = true; }
            } catch (e) { /* individual tubes stay */ }
        }
        // A merged mesh owns the tubes; otherwise keep the individual ones.
        this._roads = merged ? [] : tubes;
    },

    /** The printed sea borders that actually divide waters. A branch with a
     *  loose end out in open water — touching neither a coast nor another
     *  border — divides nothing and is left off the water (the Trade Node that
     *  stands at its tip stays where it is). */
    _dividingSeaBorders() {
        const borders = (this._atlas && this._atlas.seaBorders || []).filter(b => b.pts && b.pts.length >= 2);
        const M = typeof EUMap !== 'undefined' ? EUMap : null;
        if (!M || !M.nearestCoast || !this._atlas) return borders;
        const SNAP = 30;
        const segDist = (p, a, b) => {
            const dx = b[0] - a[0], dz = b[1] - a[1], len = dx * dx + dz * dz;
            let t = len ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len : 0;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t));
        };
        const [left, bottom, right, top] = this._atlas.projection && this._atlas.projection.frame || [-Infinity, -Infinity, Infinity, Infinity];
        const attached = (p, self) => {
            if (Math.min(p[0] - left, right - p[0], p[1] - bottom, top - p[1]) <= SNAP) return true;
            if (M.nearestCoast(this._atlas, p[0], p[1]).dist <= SNAP) return true;
            for (const other of borders) {
                if (other === self) continue;
                const pts = other.pts;
                for (let i = 0; i + 1 < pts.length; i++) if (segDist(p, pts[i], pts[i + 1]) <= SNAP) return true;
            }
            return false;
        };
        return borders.filter(b => {
            const pts = b.pts, head = attached(pts[0], b), tail = attached(pts[pts.length - 1], b);
            // One end attached, the other loose, and short: a branch. A line loose at
            // both ends is a fragment of a chain drawn through islands and stays.
            if (head === tail) return true;
            let len = 0;
            for (let i = 0; i + 1 < pts.length; i++) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
            return len >= 1500;
        });
    },
    /** Engraved dividing lines between Sea Zones and oceans matching the printed board,
     *  plus blue dashed loops around island Areas and paid cross-edge passages. */
    // Point-in-ring (even-odd ray cast) against a border ring.
    _ringContains(ring, x, z) {
        let hit = false;
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [xi, zi] = ring[i], [xj, zj] = ring[j];
            if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit;
        }
        return hit;
    },
    /** True when a dashed island ring encloses cities of an Area that also
     *  owns provinces on NO island outline — an island of a mainland Area. */
    _islandRingOfMixedArea(ring) {
        if (!ring || ring.length < 3 || !this._map || !Array.isArray(this._map.provinces)) return false;
        const rings = this._atlas.islandBorders || [];
        const onAnyIsland = p => rings.some(r => r && r.length >= 3 && this._ringContains(r, p.x, p.z));
        const areas = new Map();
        for (const p of this._map.provinces) {
            if (!p.area || !this._ringContains(ring, p.x, p.z)) continue;
            areas.set(p.area, true);
        }
        for (const area of areas.keys()) {
            const members = this._map.provinces.filter(p => p.area === area);
            const islanders = members.filter(onAnyIsland);
            if (islanders.length && islanders.length < members.length) return true;
        }
        return false;
    },
    _buildSeaBoundaries() {
        const borders = this._dividingSeaBorders();
        if (!borders || !borders.length) return;
        const segments = borders.map(b => b.pts).filter(pts => pts && pts.length >= 2);
        if (!segments.length) return;
        const line = this._lines('seaBoundaries', segments, 3.6, '#d2eaf0', SEA_BOUNDARY_WIDTH, false);
        this._seaBoundaryLine = line;
        // Thin flat-shaded ribbons keep ocean borders legible even in full-world view.
        const ribbons = [];
        const ribbonMat = this._mat('seaBoundaryRibbon', '#7eb0bf', true);
        ribbonMat.alpha = .55;
        this._seaBoundaryMat = ribbonMat;
        borders.forEach((b, i) => {
            if (!b.pts || b.pts.length < 2) return;
            const r = b.tier === 'ocean' ? 11.5 : 4.2;
            const tube = BABYLON.MeshBuilder.CreateTube('seaRibbon:' + i, {
                path: b.pts.map(p => new BABYLON.Vector3(p[0], 2.2, p[1])),
                radius: r, tessellation: 4, cap: 0,
            }, this.scene);
            tube.material = ribbonMat; tube.isPickable = false;
            ribbons.push(tube);
        });
        let mergedRibbon = null;
        if (ribbons.length) {
            try {
                mergedRibbon = BABYLON.Mesh.MergeMeshes(ribbons, true, true);
                if (mergedRibbon) { mergedRibbon.name = 'seaBoundaryRibbons'; mergedRibbon.isPickable = false; }
            } catch (e) { /* individual ribbons stay */ }
        }
        // A dashed island outline is the «separate Area» look (Corsica & Sardinia,
        // Sicily, Cyprus). An island city that belongs to a MAINLAND Area —
        // Baleares→Aragon, Gotland→Götaland & Skåne — must read as part of that
        // Area instead: its dashed ring is skipped, and the Area's own parchment
        // border wraps it (the atlas Area rings already cover the island).
        const islandRings = (this._atlas.islandBorders || []).filter(ring => !this._islandRingOfMixedArea(ring));
        const islandMeshes = islandRings.length
            ? this._dashed('islandBorders', islandRings, 3.8, '#7cc6de', .68, 28, 18, true) : [];
        // Only the paid G/H/I crossings need badges; ordinary sea boundaries
        // have no extra marker on the printed map. Routing data is unchanged.
        const linkDiscs = [];
        const linkFill = this._mat('seaLinkDisc', '#18343d', true);
        const linkRingPts = [];
        for (const [i, lk] of (this._atlas.seaLinks || []).entries()) {
            if (!(Number(lk.extra) > 0)) continue;
            const disc = BABYLON.MeshBuilder.CreateCylinder('seaLink:' + lk.letter + ':' + i,
                { diameter: 148, height: 3, tessellation: 20 }, this.scene);
            disc.position.set(lk.x, 2.8, lk.z); disc.material = linkFill; disc.isPickable = false;
            linkDiscs.push(disc);
            linkRingPts.push(Array.from({ length: 24 }, (_, k) => [
                lk.x + Math.cos(k / 24 * Math.PI * 2) * 78,
                lk.z + Math.sin(k / 24 * Math.PI * 2) * 78]));
            // The badge names where the passage leads instead of printing its
            // letter: the Sea Zone at the far end of every printed edge with this
            // letter (the near end is the zone the badge sits in).
            const dest = this._seaLinkDestinations(lk);
            const text = dest.length ? `${this._t('map.seaLink.to', 'Путь в')}: ${dest.join(', ')}` : '';
            if (!text) continue;
            const rec = this._label(lk.extra ? `${text} · +${lk.extra}` : text, lk.x, lk.z, 'sea-link-label' + (lk.extra ? ' extra' : ''),
                { seaLinkLabel: true, letter: lk.letter, extra: lk.extra, y: 18, text: lk.extra ? `${text} · +${lk.extra}` : text });
            if (rec.el && lk.extra) {
                rec.el.title = this._t('map.seaLink.extra', 'Переход через край карты (+1 очко монарха)');
                rec.el.innerHTML = `${EUPresentation.esc(text)} <b class="sea-link-cost">+${lk.extra} ${EUPresentation.icon('crown')}</b>`;
            }
        }
        const linkRings = linkRingPts.length ? this._lines('seaLinkRings', linkRingPts, 4.6, '#d8bc7b', .9) : null;
        this._seaBoundaries = [line, mergedRibbon, ...islandMeshes, ...linkDiscs, linkRings].filter(Boolean);
        this._seaTicks = linkRings;
    },

    /** Build a crisp procedural board-game medallion texture for a Trade Node (maritime or inland). */
    _tradeMedallionMat(maritime) {
        const key = maritime ? 'tradeMedallionSea' : 'tradeMedallionLand';
        if (this._materials[key]) return this._materials[key];
        const mat = this._mat(key, maritime ? TRADE_SEA_COLOR : TRADE_LAND_COLOR, true);
        if (typeof BABYLON === 'undefined' || !BABYLON.DynamicTexture) return mat;
        try {
            const tex = new BABYLON.DynamicTexture(key + 'Tex', { width: 256, height: 256 }, this.scene, true);
            const ctx = tex.getContext && tex.getContext();
            if (!ctx) return mat;
            ctx.fillStyle = maritime ? '#5a9cb5' : '#cbb276';
            ctx.fillRect(0, 0, 256, 256);
            // Outer engraved double border
            ctx.strokeStyle = maritime ? '#162f38' : '#4a3a1e';
            ctx.lineWidth = 14;
            ctx.beginPath(); ctx.arc(128, 128, 114, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = maritime ? '#cfe9f2' : '#f3e5bf';
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(128, 128, 102, 0, Math.PI * 2); ctx.stroke();
            // Subtle compass ticks
            ctx.strokeStyle = maritime ? 'rgba(22,47,56,.45)' : 'rgba(74,58,30,.45)';
            ctx.lineWidth = 3;
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                ctx.beginPath();
                ctx.moveTo(128 + Math.cos(a) * 86, 128 + Math.sin(a) * 86);
                ctx.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
                ctx.stroke();
            }
            // Small trade goods / waves emblem in the lower half of the medallion
            ctx.fillStyle = maritime ? '#1b3b47' : '#534021';
            ctx.fillRect(92, 146, 30, 24);
            ctx.fillRect(126, 146, 38, 24);
            ctx.fillRect(108, 122, 34, 22);
            ctx.strokeStyle = maritime ? '#d8eff6' : '#f6ebd0';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(92, 146, 30, 24);
            ctx.strokeRect(126, 146, 38, 24);
            ctx.strokeRect(108, 122, 34, 22);
            if (maritime) {
                // Stylized anchor / wave arcs at the bottom
                ctx.strokeStyle = '#e5f5fa'; ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(104, 184, 10, 0.15 * Math.PI, 0.85 * Math.PI);
                ctx.arc(128, 184, 10, 0.15 * Math.PI, 0.85 * Math.PI);
                ctx.arc(152, 184, 10, 0.15 * Math.PI, 0.85 * Math.PI);
                ctx.stroke();
            }
            tex.update();
            mat.emissiveTexture = tex;
            mat.emissiveColor = BABYLON.Color3.Black();
        } catch (e) { /* headless NullEngine without canvas keeps flat enamel */ }
        return mat;
    },

    /** Build a crisp recessed light-ship silhouette texture for a Trade Protection slot. */
    _tradeSlotMat() {
        const key = 'tradeSlotPad';
        if (this._materials[key]) return this._materials[key];
        const mat = this._mat(key, '#1c3c47', true);
        if (typeof BABYLON === 'undefined' || !BABYLON.DynamicTexture) return mat;
        try {
            const tex = new BABYLON.DynamicTexture(key + 'Tex', { width: 128, height: 128 }, this.scene, true);
            const ctx = tex.getContext && tex.getContext();
            if (!ctx) return mat;
            ctx.fillStyle = '#1b3a44';
            ctx.fillRect(0, 0, 128, 128);
            ctx.strokeStyle = '#9ad0e0';
            ctx.lineWidth = 6;
            ctx.strokeRect(8, 8, 112, 112);
            // Tiny light-ship sail + hull silhouette
            ctx.fillStyle = 'rgba(182, 224, 236, .52)';
            ctx.beginPath(); ctx.moveTo(28, 84); ctx.lineTo(100, 84); ctx.lineTo(86, 98); ctx.lineTo(42, 98); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(64, 28); ctx.lineTo(90, 76); ctx.lineTo(64, 76); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(59, 40); ctx.lineTo(40, 76); ctx.lineTo(59, 76); ctx.closePath(); ctx.fill();
            tex.update();
            mat.emissiveTexture = tex;
            mat.emissiveColor = BABYLON.Color3.Black();
        } catch (e) { /* headless fallback */ }
        return mat;
    },

    /** Trade layer matching the printed board: 16 maritime (pale-blue) and 10 inland
     *  (parchment-tan) circular medallions, links to Sea Zones, Trade Protection ship
     *  slots, and dynamic containers for Merchants, Light Ships, and Pirates. */
    _buildTradeLayer() {
        const data = typeof EU_DATA !== 'undefined' && EU_DATA.trade;
        const cards = data && data.cards;
        if (!cards || !cards.length || !this._map) return;
        const root = new BABYLON.TransformNode('tradeLayer', this.scene);
        this._tradeRoot = root;
        this._tradeMerchantsRoot = new BABYLON.TransformNode('tradeMerchants', this.scene);
        this._tradeMerchantsRoot.parent = root;
        this._tradeShipsRoot = new BABYLON.TransformNode('tradeShips', this.scene);
        this._tradeShipsRoot.parent = root;
        this._tradeNodes = new Map();
        this._tradeSlots = new Map();
        this._tradeTokenKey = '';
        root.setEnabled(this._layer === 'trade');

        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const tradeZones = G && typeof G.book === 'function' ? (G.book().seas.tradeZones || {}) : {};
        const atlasNodes = (this._atlas && this._atlas.tradeNodes) || {};
        const atlasSlots = (this._atlas && this._atlas.seaSlots) || {};

        // Collect all unique trade nodes across cards, keeping the richest province list.
        const catalog = new Map();
        for (const card of cards) for (const entry of card.nodes || []) {
            for (const node of [entry, entry.secondary].filter(Boolean)) {
                const key = node && (node.id || node.name);
                if (!key) continue;
                const provs = (node.provinces || []).map(p => typeof p === 'string' ? p : p && p.name).filter(Boolean);
                const prev = catalog.get(key);
                if (!prev) catalog.set(key, { id: key, name: node.name || key, maritime: !!node.maritime, provinces: provs, raw: node });
                else {
                    if (node.maritime) prev.maritime = true;
                    if (provs.length > prev.provinces.length) prev.provinces = provs;
                }
            }
        }

        const seaRimMat = this._mat('tradeRimSea', '#17323c', true);
        const landRimMat = this._mat('tradeRimLand', '#4b3b1e', true);
        const expandedMat = this._mat('tradeExpandedRing', '#f0ca62', true);
        const slotMat = this._tradeSlotMat();

        for (const [key, node] of catalog) {
            const maritime = node.maritime;
            const zones = maritime ? (tradeZones[key] || []) : [];
            const authored = atlasNodes[key];
            const distant = !!(authored && authored.distant);
            const radius = maritime ? (distant ? TRADE_MARKER * 2.4 : TRADE_MARKER * 1.12) : TRADE_MARKER * .92;
            const baseY = maritime ? 5.2 : 34.4;
            // A maritime node stands where the printed board puts it: at the
            // meeting point of its Sea Zones (a strait, a cape), with no lines
            // leading away to the zones' slot boxes.
            const anchor = authored || (zones.length && this._map.seaPositionOf(zones[0])) || this._tradeAnchor(node.raw);
            if (!anchor) continue;

            const marker = BABYLON.MeshBuilder.CreateCylinder('trade:' + key,
                { diameter: radius * 2, height: 6, tessellation: 32 }, this.scene);
            marker.position.set(anchor.x, baseY + 3, anchor.z);
            marker.material = this._tradeMedallionMat(maritime);
            marker.isPickable = true;
            marker.metadata = {
                kind: 'tradeNode', id: key, name: node.name, maritime, distant,
                zones, provinces: node.provinces, x: anchor.x, z: anchor.z,
            };
            marker.parent = root;

            const rim = BABYLON.MeshBuilder.CreateTorus('tradeRim:' + key,
                { diameter: radius * 2 + 6, thickness: distant ? 10 : 5.5, tessellation: 32 }, this.scene);
            rim.position.set(anchor.x, baseY + 6.2, anchor.z);
            rim.material = maritime ? seaRimMat : landRimMat;
            rim.isPickable = false; rim.parent = root;

            const expandedRing = BABYLON.MeshBuilder.CreateTorus('tradeExpanded:' + key,
                { diameter: radius * 2 + (distant ? 40 : 20), thickness: distant ? 12 : 6, tessellation: 32 }, this.scene);
            expandedRing.position.set(anchor.x, baseY + 6.8, anchor.z);
            expandedRing.material = expandedMat;
            expandedRing.isPickable = false; expandedRing.parent = root;
            expandedRing.setEnabled(false);

            const nodeDisplay = typeof EUPresentation !== 'undefined' ? (EUPresentation.tradeNode(key) || EUPresentation.tradeNode(node.name) || node.name) : node.name;
            const labelRec = this._label(nodeDisplay, anchor.x, anchor.z,
                'trade-label' + (maritime ? ' maritime' : ' inland') + (distant ? ' distant' : ''),
                { tradeLabel: true, nodeId: key, nodeName: node.name, maritime, distant, hasMerchants: false, hasPirates: false, y: baseY + 14 });
            if (labelRec.el) {
                labelRec.el.dataset.tradeNode = key;
                labelRec.el.innerHTML = `<span class="node-kind-dot"></span><span class="node-name">${typeof EUPresentation !== 'undefined' ? EUPresentation.esc(nodeDisplay) : nodeDisplay}</span>`;
                labelRec.el.addEventListener('click', event => {
                    event.stopPropagation();
                    if (this._selectCb) this._selectCb(marker.metadata);
                });
                labelRec.el.addEventListener('mouseenter', event => this._hover(marker.metadata, event));
                labelRec.el.addEventListener('mouseleave', () => this._hoverLeave());
            }
            this._tradeNodes.set(key, {
                id: key, name: node.name, maritime, distant,
                x: anchor.x, z: anchor.z, baseY, radius, zones, provinces: node.provinces,
                mesh: marker, expandedRing, labelRec, meta: marker.metadata,
            });

            if (maritime) {
                for (const zoneName of zones) {
                    const slotPos = atlasSlots[zoneName] || this._map.seaPositionOf(zoneName);
                    if (!slotPos) continue;
                    if (this._tradeSlots.has(zoneName)) continue;
                    const seaMeta = G && typeof G.sea === 'function' ? G.sea(zoneName) : null;
                    const slots = Number(seaMeta && seaMeta.slots) || 0;
                    if (slots <= 0) continue;
                    const { scale, cell, gap, totalW, halfW, halfH } = this._slotBox(zoneName, slots);
                    const boxRing = [
                        [slotPos.x - halfW, slotPos.z - halfH],
                        [slotPos.x + halfW, slotPos.z - halfH],
                        [slotPos.x + halfW, slotPos.z + halfH],
                        [slotPos.x - halfW, slotPos.z + halfH],
                    ];
                    // Guard frame MUST be parented to root so toggling off trade mode hides it.
                    const guard = this._lines('tradeGuard:' + key + ':' + zoneName, [boxRing], 5.0, TRADE_SLOT_COLOR, .92);
                    if (guard) guard.parent = root;

                    const centers = [];
                    for (let i = 0; i < slots; i++) {
                        const sx = slotPos.x - totalW / 2 + cell / 2 + i * (cell + gap);
                        const sz = slotPos.z;
                        centers.push({ x: sx, z: sz });
                        const pad = BABYLON.MeshBuilder.CreateBox('tradeSlot:' + zoneName + ':' + i,
                            { width: cell, depth: cell, height: 2.2 }, this.scene);
                        pad.position.set(sx, 4.1, sz);
                        pad.material = slotMat; pad.isPickable = false; pad.parent = root;
                    }
                    this._tradeSlots.set(zoneName, { x: slotPos.x, z: slotPos.z, slots, scale, centers });
                }
            }
        }
        if (this._view) this._refreshTradeTokens();
    },

    /** Populate the trade layer with all seated realms' Merchant pawns (upright = ready,
     *  laid on side = used this round), Light Ships in Trade Protection slots, Pirates,
     *  and Expanded-node halos. Skips rebuilding when the trade state fingerprint matches. */
    /** A crest material for a Realm's token: the Realm's enamel, a black rim and
     *  the coat of arms drawn on the top face (the SVG shield is rasterised once
     *  the browser has decoded it; a headless engine keeps the flat enamel). */
    _crestMat(realm) {
        const key = 'crest:' + (realm || 'neutral');
        if (this._materials[key]) return this._materials[key];
        const color = this.colorForRealm(realm);
        const mat = this._mat(key, color);
        if (typeof BABYLON === 'undefined' || !BABYLON.DynamicTexture) return mat;
        try {
            const size = 128;
            const tex = new BABYLON.DynamicTexture(key + 'Tex', { width: size, height: size }, this.scene, true);
            const ctx = tex.getContext && tex.getContext();
            if (!ctx) return mat;
            const paint = img => {
                ctx.clearRect(0, 0, size, size);
                ctx.fillStyle = color; ctx.fillRect(0, 0, size, size);
                ctx.strokeStyle = '#302c27'; ctx.lineWidth = 6;
                ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 5, 0, Math.PI * 2); ctx.stroke();
                ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(size / 2, size / 2, size / 2 - 11, 0, Math.PI * 2); ctx.stroke();
                if (img) ctx.drawImage(img, size * .27, size * .22, size * .46, size * .53);
                tex.update();
            };
            paint(null);
            const P = EUPresentation;
            if (realm && typeof P.shield === 'function' && typeof Image !== 'undefined') {
                const svg = P.shield(realm).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
                const img = new Image();
                img.onload = () => { try { paint(img); } catch (e) { /* keep the enamel */ } };
                img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            }
            mat.diffuseTexture = tex;
            mat.emissiveColor = new BABYLON.Color3(.12, .1, .08);
        } catch (e) { /* headless NullEngine without canvas keeps flat enamel */ }
        return mat;
    },
    /** A token face in the Realm's enamel with its arms, cut out of a
     *  transparent square: `shape` 'shield' (flat top north, point south) for
     *  Core tokens, 'star' (a six-pointed star) for Claims. */
    _claimMat(realm, mine, shape = 'shield') {
        const key = 'claim:' + (realm || 'neutral') + (mine ? ':mine' : '') + ':' + shape;
        if (this._materials[key]) return this._materials[key];
        const color = this.colorForRealm(realm);
        const mat = this._mat(key, color);
        mat.backFaceCulling = false;
        if (typeof BABYLON === 'undefined' || !BABYLON.DynamicTexture) return mat;
        try {
            const size = 128;
            const tex = new BABYLON.DynamicTexture(key + 'Tex', { width: size, height: size }, this.scene, true);
            const ctx = tex.getContext && tex.getContext();
            if (!ctx) return mat;
            // The shield reads flat-top (north) to point (south); a claim
            // is a six-pointed star. Core and claim keep separate silhouettes.
            const outline = () => {
                ctx.beginPath();
                if (shape === 'star') {
                    for (let i = 0; i < 12; i++) {
                        const r = i % 2 ? 27 : 56, a = (-90 + i * 30) * Math.PI / 180;
                        const x = 64 + r * Math.cos(a), y = 64 + r * Math.sin(a);
                        if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
                    }
                } else {
                    // Top edge, straight sides to mid-height, then two arcs to the point.
                    ctx.moveTo(18, 14); ctx.lineTo(110, 14); ctx.lineTo(110, 62);
                    ctx.bezierCurveTo(110, 92, 86, 110, 64, 120);
                    ctx.bezierCurveTo(42, 110, 18, 92, 18, 62);
                }
                ctx.closePath();
            };
            const paint = img => {
                ctx.clearRect(0, 0, size, size);
                outline(); ctx.fillStyle = color; ctx.fill();
                outline(); ctx.strokeStyle = mine ? '#e2c15a' : '#302c27'; ctx.lineWidth = 6; ctx.stroke();
                outline(); ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2; ctx.stroke();
                if (shape === 'star') {
                    if (img) ctx.drawImage(img, size * .33, size * .33, size * .34, size * .34);
                } else {
                    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(24, 14, 86, 12);
                    if (img) ctx.drawImage(img, size * .31, size * .25, size * .38, size * .46);
                }
                tex.update();
            };
            paint(null);
            tex.hasAlpha = true;
            const P = EUPresentation;
            if (realm && typeof P.shield === 'function' && typeof Image !== 'undefined') {
                const svg = P.shield(realm).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
                const img = new Image();
                img.onload = () => { try { paint(img); } catch (e) { /* keep the enamel */ } };
                img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
            }
            mat.diffuseTexture = tex;
            mat.useAlphaFromDiffuseTexture = true;
            mat.emissiveColor = new BABYLON.Color3(.12, .1, .08);
        } catch (e) { /* headless NullEngine without canvas keeps flat enamel */ }
        return mat;
    },
    /** The influence discs and the claim shields on the Area itself, laid side by
     *  side next to the printed Area name: one disc per token (grouped by Realm,
     *  never stacked), each with the owner's coat of arms and a dark rim. Shown on
     *  the Realms layer only.
     *  @this {any}
     */
    _refreshInfluenceTokens(infByArea, claimsByArea = new Map(), coresByArea = this._areaCores || new Map()) {
        if (!this._atlas || !this._atlas.areaLabels || typeof BABYLON === 'undefined' || !BABYLON.MeshBuilder) return;
        const territories = new Map((this._atlas.territories || []).map(t => [t.name.toUpperCase(), t]));
        const occupied = up => this._ownerRows.has(up);
        const territoryState = [...claimsByArea.keys()].filter(up => territories.has(up)).map(up => [up, !!occupied(up), this._offLimits.has(up)]);
        const key = JSON.stringify([!!this._schematic, territoryState, [...infByArea].map(([a, arr]) => [a, arr.map(i => i.realm + ':' + i.value + (i.mine ? '*' : ''))]),
            [...claimsByArea].map(([a, arr]) => [a, arr.map(c => c.realm + (c.mine ? '*' : ''))]),
            [...coresByArea].map(([a, arr]) => [a, arr.map(c => c.realm + (c.mine ? '*' : ''))])]);
        if (key === this._influenceKey) return;
        this._influenceKey = key;
        this._areaTokenObstacles = [];
        if (typeof EUBoardLabels !== 'undefined') EUBoardLabels.dirty = true;
        this._lastPose = '';
        if (this._influenceRoot) this._influenceRoot.dispose();
        this._territoryClaimGroups = [];
        this._influenceRoot = new BABYLON.TransformNode('influenceTokens', this.scene);
        this._influenceRoot.setEnabled(this._layer === 'political');
        if (!infByArea.size && !claimsByArea.size && !coresByArea.size) return;
        const labels = {};
        for (const [area, p] of Object.entries(this._atlas.areaLabels)) labels[String(area).toUpperCase()] = p;
        const rim = this._mat('influenceRim', '#302c27');
        const gold = this._mat('influenceMine', '#e2c15a');
        // Cylinder faces: bottom, side, top — the crest texture goes on the top
        // cap only; the side reads a plain-enamel corner of the same canvas.
        const faceUV = [new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, 1, 1)];
        const areas = new Set([...infByArea.keys(), ...claimsByArea.keys(), ...coresByArea.keys()]);
        for (const up of areas) {
            // Vacant colonial territories have a numbered atlas node, not an areaLabel.
            const territory = territories.get(up);
            if (territory) {
                const claims = claimsByArea.get(up) || [];
                if (!claims.length || this._offLimits.has(up)) continue;
                const root = new BABYLON.TransformNode('territoryClaims:' + up, this.scene);
                root.parent = this._influenceRoot; root.position.set(territory.x, 39, territory.z);
                this._territoryClaimGroups.push(root);
                const scale = Math.pow(DISTANT_CITY_OVERVIEW_SCALE, this._overviewZoomT());
                root.scaling.set(scale, scale, scale);
                const d = 40; // near diameter of a distant city (radius 20)
                claims.forEach((c, i) => this._drawClaim(up, territory.name, c, root,
                    (i - (claims.length - 1) / 2) * d * 1.1, occupied(up) ? -d * 1.2 : 0, 0, d, 3, gold, rim));
                continue;
            }
            const p = labels[up]; if (!p) continue;
            const distant = !!(p.board && p.board !== 'europe');
            const d = distant ? (this._schematic ? 150 : 60) : 30, h = distant ? 7 : 4, baseY = (distant ? 33.6 : 34.5);
            const name = this._atlasAreaName ? this._atlasAreaName(up) : up;
            // Row 1: influence discs, grouped by Realm, side by side.
            const discs = [];
            for (const inf of infByArea.get(up) || []) for (let n = 0; n < Math.min(5, inf.value); n++) discs.push(inf);
            const gap = d * 1.12;
            const claims = claimsByArea.get(up) || [];
            const cores = coresByArea.get(up) || [];
            // Prefer the Area outline, but never stack tokens in cramped Areas.
            const spots = this._fitTokensInArea(up, p, d, discs.length, claims.length + cores.length, this._areaTokenObstacles);
            for (const spot of spots) this._areaTokenObstacles.push({x:spot.x, z:spot.z, r:d*.59, area:up});
            discs.forEach((inf, idx) => {
                const { x, z } = spots[idx];
                const disc = BABYLON.MeshBuilder.CreateCylinder('influence:' + up + ':' + inf.realm + ':' + idx,
                    { diameter: d, height: h, tessellation: 24, faceUV }, this.scene);
                disc.position.set(x, baseY + h * .5, z);
                disc.material = this._crestMat(inf.realm); disc.parent = this._influenceRoot;
                disc.isPickable = true;
                disc.metadata = { kind: 'area', name, influence: { realm: inf.realm, value: inf.value } };
                const edge = BABYLON.MeshBuilder.CreateCylinder('influenceRim:' + up + ':' + idx,
                    { diameter: d * 1.08, height: h * .8, tessellation: 24 }, this.scene);
                edge.position.set(x, baseY + h * .4, z); edge.material = inf.mine ? gold : rim; edge.parent = this._influenceRoot; edge.isPickable = false;
            });
            // Shield tokens: the same heraldic-shield body as the claim chits
            // once had — gold rim, shield-cutout face with the Realm's arms.
            cores.forEach((c, idx) => {
                const { x, z } = spots[discs.length + claims.length + idx];
                const body = this._shieldBody('coreBody:' + up + ':' + c.realm, d * 1.18, h);
                body.position.set(x, baseY + h * .5, z);
                body.material = gold; body.parent = this._influenceRoot; body.isPickable = false;
                const face = BABYLON.MeshBuilder.CreateGround('core:' + up + ':' + c.realm, { width: d * 1.1, height: d * 1.1 }, this.scene);
                face.position.set(x, baseY + h + .3, z);
                face.material = this._claimMat(c.realm, c.mine, 'shield'); face.parent = this._influenceRoot; face.isPickable = true;
                face.metadata = { kind: 'area', name, core: { realm: c.realm } };
            });
            // Row 2: claim chits — six-pointed stars with the claimant's
            // arms on the face, beside the discs and shield cores.
            claims.forEach((c, idx) => {
                const { x, z } = spots[discs.length + idx];
                this._drawClaim(up, name, c, this._influenceRoot, x, z, baseY, d, h, gold, rim);
            });
        }
    },
    _drawClaim(up, name, c, parent, x, z, y, d, h, gold, rim) {
        const body = this._starBody('claimBody:' + up + ':' + c.realm, d * 1.18, h);
        body.position.set(x, y + h * .5, z);
        body.material = c.mine ? gold : rim; body.parent = parent; body.isPickable = false;
        const chit = BABYLON.MeshBuilder.CreateGround('claim:' + up + ':' + c.realm, { width: d * 1.1, height: d * 1.1 }, this.scene);
        chit.position.set(x, y + h + .3, z);
        chit.material = this._claimMat(c.realm, c.mine, 'star'); chit.parent = parent; chit.isPickable = true;
        chit.metadata = { kind: 'area', name, claim: { realm: c.realm } };
    },
    /** A solid heraldic-shield prism (the same outline as the painted claim face,
     *  `size` across, `height` thick), centred on the origin, top at +height/2. */
    _shieldBody(name, size, height) {
        // Outline in texture space (128 px), matching `_claimMat`; the chit face
        // maps canvas y to -z; mirror the body to match the painted face.
        const pts = [[18, 14], [110, 14], [110, 62]];
        const bez = (p0, p1, p2, p3, n) => { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t;
            pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
                u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } };
        bez([110, 62], [110, 92], [86, 110], [64, 120], 8);
        bez([64, 120], [42, 110], [18, 92], [18, 62], 8);
        pts.pop();
        const k = size / 128;
        return this._prismFromRing(name, pts.map(([u, v]) => [(u - 64) * k, (64 - v) * k]), height);
    },
    /** A six-pointed star claim prism — the same texture-space mapping as
     *  `_shieldBody`; the cap fans from the centroid (a vertex fan would fold
     *  across the star's valleys). */
    _starBody(name, size, height) {
        const k = size / 128;
        const pts = [];
        for (let i = 0; i < 12; i++) {
            const r = i % 2 ? 27 : 56, a = (-90 + i * 30) * Math.PI / 180;
            pts.push([64 + r * Math.cos(a), 64 + r * Math.sin(a)]);
        }
        return this._prismFromRing(name, pts.map(([u, v]) => [(u - 64) * k, (64 - v) * k]), height, true);
    },
    /** Extrude a closed ring into a flat prism (top at +height/2). `centerFan`
     *  for star-shaped (non-convex) rings: the cap fans from the centroid. */
    _prismFromRing(name, ring, height, centerFan = false) {
        const h2 = height / 2;
                const n = ring.length, positions = [], normals = [], indices = [];
        // Top cap: its own vertices with straight-up normals. Babylon's front
        // face is the one whose (b−a)×(c−a) points against the normal
        // (the same winding CreateGround uses), so the mirrored fan runs 0, i+1, i.
        if (centerFan) {
            positions.push(0, h2, 0); normals.push(0, 1, 0);
            for (const [x, z] of ring) { positions.push(x, h2, z); normals.push(0, 1, 0); }
            for (let i = 0; i < n; i++) indices.push(0, 1 + ((i + 1) % n), 1 + i);
        } else {
            for (const [x, z] of ring) { positions.push(x, h2, z); normals.push(0, 1, 0); }
            for (let i = 1; i < n - 1; i++) indices.push(0, i + 1, i);
        }
        // Side wall: one quad per edge with its own flat outward normal.
        for (let i = 0; i < n; i++) {
            const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % n];
            const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
            // Outward = the edge direction rotated to point away from the
            // centroid (the outline is convex around the origin).
            let nx = dz / len, nz = -dx / len;
            if (nx * (ax + bx) + nz * (az + bz) < 0) { nx = -nx; nz = -nz; }
            const base = positions.length / 3;
            positions.push(ax, h2, az, bx, h2, bz, ax, -h2, az, bx, -h2, bz);
            for (let q = 0; q < 4; q++) normals.push(nx, 0, nz);
            // Two triangles, wound so that (b−a)×(c−a) points inward (against the normal).
            const tri = (a, b, c) => {
                const A = positions.slice(a * 3, a * 3 + 3), Bv = positions.slice(b * 3, b * 3 + 3), C = positions.slice(c * 3, c * 3 + 3);
                const ab = [Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], ac = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
                const cx = ab[1] * ac[2] - ab[2] * ac[1], cz = ab[0] * ac[1] - ab[1] * ac[0];
                if (cx * nx + cz * nz < 0) indices.push(a, b, c); else indices.push(a, c, b);
            };
            tri(base, base + 1, base + 2); tri(base + 1, base + 3, base + 2);
        }
        const mesh = new BABYLON.Mesh(name, this.scene);
        const data = new BABYLON.VertexData();
        data.positions = positions; data.indices = indices; data.normals = normals;
        data.applyToMesh(mesh);
        return mesh;
    },
    /** Point-in-polygon against the printed outline rings of an Area (upper-cased key). */
    _insideArea(up, x, z, margin = 0) {
        const rings = this._atlas && this._atlas.areas && (this._atlas.areas[up] || this._atlas.areas[this._atlasAreaName ? this._atlasAreaName(up) : up]);
        if (!rings || !rings.length) return true;
        const inside = (px, pz) => {
            let hit = false;
            for (const ring of rings) {
                for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
                    const [xi, zi] = ring[i], [xj, zj] = ring[j];
                    if (((zi > pz) !== (zj > pz)) && (px < (xj - xi) * (pz - zi) / (zj - zi) + xi)) hit = !hit;
                }
            }
            return hit;
        };
        if (!inside(x, z)) return false;
        if (!margin) return true;
        return inside(x + margin, z) && inside(x - margin, z) && inside(x, z + margin) && inside(x, z - margin);
    },
    /** Lay out the influence discs (above the Area name) and claim chits (below).
     *  Tokens never shrink or overlap:
     *  rows wrap, then the whole cluster slides to the nearest spot inside the
     *  outline; cramped Areas fall back to nearby free space instead of stacking. */
    _fitTokensInArea(up, p, d, nDiscs, nClaims, reserved = []) {
        const gap = d * 1.2, margin = d * .6, total = nDiscs + nClaims;
        const layout = (cx, cz, cols) => {
            const rows = [], spots = [];
            for (let i = 0; i < nDiscs; i += cols) rows.push({ kind: 'disc', items: Math.min(cols, nDiscs - i) });
            for (let i = 0; i < nClaims; i += cols) rows.push({ kind: 'claim', items: Math.min(cols, nClaims - i) });
            const discRows = rows.filter(r => r.kind === 'disc').length;
            // Discs stack upward from the name, claims downward; with the rows
            // centred on (cx, cz) the first disc row sits just above the name.
            rows.forEach((r, ri) => {
                const dz = r.kind === 'disc' ? d * 1.1 + (discRows - 1 - rows.indexOf(r)) * gap : -d * 1.1 - (ri - discRows) * gap;
                for (let i = 0; i < r.items; i++) spots.push({ x: cx + (i - (r.items - 1) / 2) * gap, z: cz + dz });
            });
            return spots;
        };
        // Town discs (and their harbour tokens) are obstacles: a token must not cover a city.
        const towns = (this._map && this._map.provinces || []).filter(t => Math.hypot(t.x - p.x, t.z - p.z) < Math.max(900, d * 20))
            .map(t => {
                const overview = this._schematic && this._distantOverviewCities && this._distantOverviewCities[t.name];
                return { x: t.x, z: t.z, r: (overview ? overview.radius * 1.5 : (this._cityRadii[t.name] || 16) * 1.3) + d * .59 + 2 };
            });
        const clear = s => towns.every(t => Math.hypot(t.x - s.x, t.z - s.z) >= t.r)
            && reserved.every(t => Math.hypot(t.x-s.x, t.z-s.z) >= t.r + d*.59 + 2);
        const fits = spots => spots.every(s => this._insideArea(up, s.x, s.z, margin) && clear(s));
        if (!total) return [];
        const colsOptions = [...new Set([Math.max(nDiscs, nClaims, 1), 3, 2].filter(c => c >= 1))];
        // Candidate cluster centres: the printed name first, then a widening
        // ring of spots around it (nearest first).
        const centres = [[p.x, p.z]];
        for (let r = 1; r <= 6; r++) for (let a = 0; a < 16; a++) {
            const ang = a / 16 * Math.PI * 2 + (r % 2) * Math.PI / 16;
            centres.push([p.x + Math.cos(ang) * r * d * .6, p.z + Math.sin(ang) * r * d * .6]);
        }
        for (const cols of colsOptions) for (const [cx, cz] of centres) {
            const spots = layout(cx, cz, cols);
            if (fits(spots)) return spots;
        }
        // Nothing fits whole: place the tokens one by one on the nearest free
        // spot around the name (on the Area, off the towns, apart from each
        // other); only an Area with no room at all lets a token sit on a town.
        const placed = [];
        const candidates = [];
        for (let r = 0; r <= 14; r++) for (let a = 0; a < Math.max(1, r * 6); a++) {
            const ang = a / Math.max(1, r * 6) * Math.PI * 2;
            candidates.push({ x: p.x + Math.cos(ang) * r * d * .55, z: p.z + Math.sin(ang) * r * d * .55 });
        }
        for (let i = 0; i < total; i++) {
            const free = s => placed.every(q => Math.hypot(q.x - s.x, q.z - s.z) >= gap);
            // Prefer a spot where the whole token fits inside, then a spot whose
            // centre at least stays on the Area; only a cramped Area with no room
            // at all lets a marker sit outside its outline — never on a town.
            let pick = candidates.find(s => this._insideArea(up, s.x, s.z, margin) && clear(s) && free(s))
                || candidates.find(s => this._insideArea(up, s.x, s.z, 0) && clear(s) && free(s))
                || candidates.find(s => clear(s) && free(s));
            if (!pick) {
                for (let r=15; !pick; r++) for (let a=0; a<r*6; a++) {
                    const angle=2*Math.PI*a/(r*6), s={x:p.x+Math.cos(angle)*r*d*.55,z:p.z+Math.sin(angle)*r*d*.55};
                    if (clear(s) && free(s)) { pick=s; break; }
                }
            }
            placed.push(pick);
        }
        return placed;
    },
    /** The Sea Zones a lettered passage badge leads to, by the printed edges. */
    _seaLinkDestinations(lk) {
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        if (!G || !G.book || !this._map || typeof this._map.seaPositionOf !== 'function') return [];
        const edges = (G.book().seas.edges || []).filter(e => (e.letters || []).includes(lk.letter));
        const dist = name => { const p = this._map.seaPositionOf(name); return p ? Math.hypot(p.x - lk.x, p.z - lk.z) : Infinity; };
        const out = [];
        for (const e of edges) {
            const far = dist(e.from) >= dist(e.to) ? e.from : e.to;
            const label = this.seaLabel ? this.seaLabel(far) : far;
            if (!out.includes(label)) out.push(label);
        }
        return out;
    },
    _atlasAreaName(up) {
        for (const area of Object.keys(this._atlas.areaLabels)) if (String(area).toUpperCase() === up) return area;
        return up;
    },
    _refreshTradeTokens() {
        if (!this._tradeRoot || !this._tradeNodes || !this._tradeNodes.size) return;
        const trade = (this._view && this._view.trade) || {};
        const merchants = Array.isArray(trade.allMerchants) ? trade.allMerchants : [];
        const protection = (this._view && this._view.protection) || {};
        const pirates = trade.pirates || {};
        const expanded = Array.isArray(trade.expanded) ? trade.expanded : [];
        const fingerprint = JSON.stringify([merchants, protection, pirates, expanded]);
        if (fingerprint === this._tradeTokenKey) return;
        this._tradeTokenKey = fingerprint;

        for (const holder of [this._tradeMerchantsRoot, this._tradeShipsRoot]) {
            if (!holder) continue;
            for (const child of holder.getChildren(null, false).slice()) child.dispose();
        }

        const byNode = new Map();
        for (const m of merchants) {
            if (!m || !m.nodeId) continue;
            if (!byNode.has(m.nodeId)) byNode.set(m.nodeId, []);
            byNode.get(m.nodeId).push(m);
        }

        const ivory = this._mat('merchantIvory', '#f2e2c0');
        const dark = this._mat('merchantBaseDark', '#1c2c30');
        const mineGold = this._mat('merchantBaseMine', '#f0d27a', true);
        const pirateHull = this._mat('pirateHull', '#1a1a1c');
        const pirateSail = this._mat('pirateSail', '#b93b32', true);

        for (const [nodeId, info] of this._tradeNodes) {
            const list = byNode.get(nodeId) || [];
            const pCount = Math.max(0, Number(pirates[nodeId] || 0));
            const isExpanded = expanded.includes(nodeId);
            if (info.expandedRing) info.expandedRing.setEnabled(isExpanded);

            const s = info.distant ? 86 : 42;
            const ringR = list.length === 1 ? 0 : info.radius * .52;
            list.forEach((m, idx) => {
                const angle = list.length === 1 ? 0 : (idx / list.length) * Math.PI * 2 - Math.PI / 2;
                const mx = info.x + Math.cos(angle) * ringR;
                const mz = info.z + Math.sin(angle) * ringR;
                const pawn = new BABYLON.TransformNode('tradeMerchant:' + m.id, this.scene);
                pawn.parent = this._tradeMerchantsRoot;
                pawn.position.set(mx, info.baseY + (m.used ? s * .42 : 6.2), mz);
                // §12.4: a Merchant used this round is laid on its side.
                if (m.used) pawn.rotation.z = Math.PI * .46;
                pawn.metadata = { kind: 'merchant', merchant: m, nodeId, used: !!m.used, seat: m.seat, realm: m.realm };

                const enamel = this._mat('enamel:' + (m.realm || 'neutral'), this.colorForRealm(m.realm));
                const base = BABYLON.MeshBuilder.CreateCylinder('merchantBase:' + m.id,
                    { diameter: s * .92, height: s * .18, tessellation: 18 }, this.scene);
                base.position.y = s * .09; base.material = m.mine ? mineGold : dark;
                base.metadata = info.meta; base.parent = pawn;

                const body = BABYLON.MeshBuilder.CreateCylinder('merchantBody:' + m.id,
                    { diameterTop: s * .42, diameterBottom: s * .84, height: s * .96, tessellation: 16 }, this.scene);
                body.position.y = s * .64; body.material = enamel;
                body.metadata = info.meta; body.parent = pawn;

                const head = BABYLON.MeshBuilder.CreateSphere('merchantHead:' + m.id,
                    { diameter: s * .46, segments: 12 }, this.scene);
                head.position.y = s * 1.30; head.material = ivory;
                head.metadata = info.meta; head.parent = pawn;

                const hat = BABYLON.MeshBuilder.CreateCylinder('merchantHat:' + m.id,
                    { diameter: s * .66, height: s * .18, tessellation: 16 }, this.scene);
                hat.position.y = s * 1.54; hat.material = enamel;
                hat.metadata = info.meta; hat.parent = pawn;
                // The Realm's flag: a crested plate on a short staff beside the pawn.
                const staff = BABYLON.MeshBuilder.CreateCylinder('merchantStaff:' + m.id,
                    { diameter: s * .06, height: s * 2.1, tessellation: 6 }, this.scene);
                staff.position.set(s * .5, s * 1.05, 0); staff.material = dark; staff.metadata = info.meta; staff.parent = pawn;
                const flag = BABYLON.MeshBuilder.CreateBox('merchantFlag:' + m.id,
                    { width: s * .7, height: s * .7, depth: s * .05, faceUV: [new BABYLON.Vector4(0, 0, 1, 1), new BABYLON.Vector4(0, 0, 1, 1), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02)] }, this.scene);
                flag.position.set(s * .88, s * 1.75, 0); flag.material = this._crestMat(m.realm); flag.metadata = info.meta; flag.parent = pawn;
                flag.billboardMode = BABYLON.Mesh.BILLBOARDMODE_Y;
            });

            // Pirate tokens flanking the right edge of the node.
            for (let i = 0; i < Math.min(4, pCount); i++) {
                const a = (i - (Math.min(4, pCount) - 1) / 2) * .48;
                const px = info.x + Math.cos(a) * (info.radius + s * .55);
                const pz = info.z + Math.sin(a) * (info.radius + s * .55);
                const ship = new BABYLON.TransformNode('tradePirate:' + nodeId + ':' + i, this.scene);
                ship.parent = this._tradeMerchantsRoot;
                ship.position.set(px, info.baseY + 5, pz);
                const hull = BABYLON.MeshBuilder.CreateBox('pirateHull:' + nodeId + ':' + i,
                    { width: s * .8, depth: s * .34, height: s * .24 }, this.scene);
                hull.position.y = s * .12; hull.material = pirateHull; hull.metadata = info.meta; hull.parent = ship;
                const sail = BABYLON.MeshBuilder.CreateCylinder('pirateSail:' + nodeId + ':' + i,
                    { diameterTop: 0, diameterBottom: s * .55, height: s * .85, tessellation: 3 }, this.scene);
                sail.position.y = s * .62; sail.material = pirateSail; sail.metadata = info.meta; sail.parent = ship;
            }

            // Refresh DOM label pill with live merchant chips, pirate counter, and expanded flag.
            info.labelRec.hasMerchants = list.length > 0;
            info.labelRec.hasPirates = pCount > 0;
            info.labelRec.merchantCount = list.length;
            if (info.labelRec.el) {
                const el = info.labelRec.el;
                el.classList.toggle('has-merchants', list.length > 0);
                el.classList.toggle('expanded', isExpanded);
                const chips = list.map(m => {
                    const col = this.colorForRealm(m.realm);
                    const title = `${EUPresentation.realm(m.realm)} (${m.used
                        ? this._t('trade.used', 'использован') : this._t('trade.ready', 'готов')})`;
                    const coat = typeof EUPresentation.shield === 'function' ? EUPresentation.shield(m.realm, 'merchant-coat') : '';
                    return `<span class="merchant-chip${m.used ? ' used' : ''}${m.mine ? ' mine' : ''}" `
                        + `style="--faction:${col}" title="${title}">${coat}</span>`;
                }).join('');
                const pirateHtml = pCount > 0 ? `<span class="pirate-chip">×${pCount}</span>` : '';
                const expHtml = isExpanded ? '<span class="expanded-chip">★</span>' : '';
                const kindDot = `<span class="node-kind-dot"></span>`;
                const displayName = (EUPresentation.tradeNode(nodeId) !== nodeId ? EUPresentation.tradeNode(nodeId) : EUPresentation.tradeNode(info.name)) || info.name;
                el.innerHTML = `${kindDot}<span class="node-name">${EUPresentation.esc(displayName)}</span>${expHtml}${chips}${pirateHtml}`;
            }
        }

        // Fill Trade Protection ship slots with miniature realm-colored Light Ships.
        const wood = this._mat('lightShipWood', '#4e3720');
        const seatRealm = {};
        for (const s of (this._view && this._view.seats) || []) seatRealm[String(s.seat)] = s.realm;
        for (const [k, mat] of Object.entries((this._view && this._view.mats) || {})) if (mat && mat.id) seatRealm[k] = mat.id;

        for (const [zoneName, slotInfo] of this._tradeSlots || []) {
            const row = protection[zoneName] || {};
            const ships = [];
            for (const seatKey of Object.keys(row).sort((a, b) => Number(a) - Number(b))) {
                const count = Math.max(0, Number(row[seatKey] || 0));
                const realm = seatRealm[seatKey] || '';
                for (let k = 0; k < count && ships.length < slotInfo.slots; k++) ships.push({ seat: seatKey, realm });
            }
            const sc = slotInfo.scale;
            ships.forEach((sh, idx) => {
                const c = slotInfo.centers[idx];
                if (!c) return;
                const holder = new BABYLON.TransformNode('tradeShip:' + zoneName + ':' + idx, this.scene);
                holder.parent = this._tradeShipsRoot;
                holder.position.set(c.x, 5.4, c.z);
                holder.metadata = { kind: 'protectionShip', zone: zoneName, realm: sh.realm, seat: sh.seat };
                const enamel = this._mat('enamel:' + (sh.realm || 'neutral'), this.colorForRealm(sh.realm));
                const hull = BABYLON.MeshBuilder.CreateBox('guardHull:' + zoneName + ':' + idx,
                    { width: 22 * sc, depth: 10 * sc, height: 6 * sc }, this.scene);
                hull.position.y = 3 * sc; hull.material = wood; hull.isPickable = false; hull.parent = holder;
                const trim = BABYLON.MeshBuilder.CreateBox('guardTrim:' + zoneName + ':' + idx,
                    { width: 24 * sc, depth: 11 * sc, height: 2.5 * sc }, this.scene);
                trim.position.y = 6.5 * sc; trim.material = enamel; trim.isPickable = false; trim.parent = holder;
                const sail = BABYLON.MeshBuilder.CreateCylinder('guardSail:' + zoneName + ':' + idx,
                    { diameterTop: 2 * sc, diameterBottom: 16 * sc, height: 26 * sc, tessellation: 3 }, this.scene);
                sail.position.y = 19 * sc; sail.material = enamel; sail.isPickable = false; sail.parent = holder;
            });
        }
        this._lastPose = '';
    },

    /** A trade node's marker sits on its printed province; a node without a province
     *  in this board (a secondary card face, an overseas area) falls back to its
     *  Area's first province, its Area's printed label, or its region's centre. */
    /** Geometry of a Sea Zone's slot box (the Trade Protection pads). */
    _slotBox(zoneName, slots) {
        const zoneDistant = !!(typeof EUMap !== 'undefined' && EUMap.DISTANT_SEAS
            && EUMap.DISTANT_SEAS[zoneName.toLowerCase()]);
        const scale = zoneDistant ? 2.25 : 1.0;
        const cell = TRADE_GUARD * 1.45 * scale;
        const gap = cell * .22;
        const totalW = slots * cell + (slots - 1) * gap;
        return { scale, cell, gap, totalW, halfW: totalW / 2 + 8 * scale, halfH: cell / 2 + 7 * scale };
    },
    /** Even-odd test against the printed land outlines (holes included). */
    _onLand(x, z) {
        if (!this._atlas || typeof EUMap === 'undefined' || !EUMap._insideRings) return false;
        let inside = 0;
        for (const land of this._atlas.land || []) for (const ring of land.rings || [])
            if (EUMap._insideRings([ring], x, z)) inside++;
        return inside % 2 === 1;
    },
    _tradeAnchor(node) {
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const anchorOf = name => this._map.provinceByName[name];
        const provinces = (node.provinces || []).map(entry => typeof entry === 'string' ? entry : entry && entry.name);
        for (const name of provinces) {
            const province = anchorOf(name);
            if (province) return province;
        }
        if (!G || typeof G.areaName !== 'function') return null;
        for (const name of provinces) {
            const areaName = G.areaName(name, this._map.year);
            const area = areaName && this._map.areaByName[areaName];
            if (!area) continue;
            for (const province of area.provinces || []) {
                const anchor = anchorOf(province);
                if (anchor) return anchor;
            }
            const centre = this._map.regionAnchors && this._map.regionAnchors[area.region];
            if (centre) return { x: centre.x * (this._map.bounds ? this._map.bounds.x : 12600), z: centre.y * (this._map.bounds ? this._map.bounds.z : 8100) };
        }
        // A card face may print the Area name itself (Novgorod, Astrakhan);
        // the atlas keys those labels in capitals.
        const labels = this._atlas && this._atlas.areaLabels;
        if (labels) {
            const wanted = String(node.name || '').toLowerCase();
            for (const [name, label] of Object.entries(labels)) {
                if (name.toLowerCase() === wanted) return { x: label.x, z: label.z };
            }
        }
        // A secondary face with neither a province nor an Area label (Aleppo's
        // card face) has no factual anchor; pinning it to a neighbouring Area
        // would draw a marker in the wrong country.
        return null;
    },

    /** How far the camera is between "close" (0) and the schematic threshold
     *  (1), on a log-radius scale so the ease matches zooming. Distant overview
     *  cities are built enlarged (up to DISTANT_CITY_OVERVIEW_SCALE× their
     *  normal radius); as the camera closes in they shrink geometrically back
     *  to normal city size — the size a European city of the same province
     *  has at that zoom. */
    _overviewZoomT() {
        const r = this.camera ? this.camera.radius : SCHEMATIC_RADIUS;
        const far = SCHEMATIC_RADIUS, near = 1500;
        if (r >= far) return 1;
        if (r <= near) return 0;
        return Math.log(r / near) / Math.log(far / near);
    },
    /** The zoom position quantized to a few steps. The medallion meshes ease
     *  continuously (a matrix write per city is free), but label batches are
     *  merged static geometry: rebuilding them from the continuous scale
     *  hitched every frame of a zoom. Labels follow the step value instead,
     *  so a batch rebuilds only on a step boundary — at most a handful of
     *  times per zoom sweep — and never because the camera drifted. */
    _overviewZoomLevel() {
        return Math.round(this._overviewZoomT() * 4) / 4;
    },
    _applyOverviewCityScale() {
        if (!this._distantOverviewCities) return;
        // Cache the record list per cities object: the per-frame path must not
        // allocate (Object.values) while the camera is being dragged.
        if (this._overviewCityCacheFor !== this._distantOverviewCities) {
            this._overviewCityCacheFor = this._distantOverviewCities;
            this._overviewCityList = Object.values(this._distantOverviewCities);
        }
        const t = this._overviewZoomT();
        if (this._overviewScaleApplied != null && Math.abs(t - this._overviewScaleApplied) < .002) return;
        this._overviewScaleApplied = t;
        const claimScale = Math.pow(DISTANT_CITY_OVERVIEW_SCALE, t);
        for (const town of this._colonyTowns.values()) town.root.scaling.setAll(claimScale);
        for (const group of this._territoryClaimGroups || []) group.scaling.set(claimScale, claimScale, claimScale);
        for (const rec of this._overviewCityList) {
            if (!rec.root || !rec.root.scaling) continue;
            const f = rec.zoomFactor || 1;
            const s = f > 1 ? Math.pow(f, t - 1) : 1;
            rec.root.scaling.set(s, s, s);
        }
    },

    /** Hide the town miniatures (and their labels) while the camera shows the schema. */
    _applySchematic() {
        for (const [name, mesh] of Object.entries(this._tiles)) if (mesh) {
            const prov = this._map && this._map.provinceByName && this._map.provinceByName[name];
            mesh.setEnabled(!this._schematic && !(prov && prov.board && prov.board !== 'europe'));
        }
        for (const mesh of this._cityParts) mesh.setEnabled(!this._schematic);
        for (const [key, mesh] of this._resourceTokens) {
            const prov = this._map && this._map.provinceByName && this._map.provinceByName[key.split('|')[0]];
            mesh.setEnabled(!this._schematic || !!(prov && prov.board && prov.board !== 'europe'));
        }
        for (const rec of Object.values(this._distantOverviewCities || {})) rec.root.setEnabled(rec.visible);
        for (const marker of (this._colonialMarkers || new Map()).values()) this._scaleTerritoryPort(marker);
        for (const rec of this._tokens || []) this._scaleUnitForOverview(rec);
        this._refreshInfluenceTokens(this._areaInfluence || new Map(), this._areaClaims || new Map());
        this._refreshDistantPaint();
        for (const label of this._labels) {
            if (!label.province || !label.el) continue;
            label.el.classList.toggle('schematic', this._schematic);
            // No town labels over the schematic: Areas and armies stay, individual
            // cities do not. The class rule below is the fallback for re-rendered DOM.
            label.el.style.display = this._schematic ? 'none' : '';
        }
        this._lastPose = '';
    },

    buildMap(map) {
        this._map = map; this._atlas = map.atlas || (typeof EU_ATLAS !== 'undefined' ? EU_ATLAS : null);
        // Unified full-world globe: distant Areas sit at their real geographic
        // coordinates (no separate inset boxes) and are identified by board tag.
        this._colonial = new Set(Object.keys(this._atlas.areaLabels || {}).filter(area => {
            const p = this._atlas.areaLabels[area];
            if (!p) return false;
            return p.board ? p.board !== 'europe' : (Number.isFinite(p.x) && p.x < COLONIAL_X);
        }));
        this._distantAreaCities = new Map();
        for (const city of map.provinces || []) {
            if (city.area && ((city.board && city.board !== 'europe') || this._colonial.has(city.area) || this._atlas.distantPieces?.[city.area])) {
                this._distantAreaCities.set(String(city.area).toUpperCase(), city);
            }
        }
        const wx = map.bounds ? map.bounds.x : 12600, wz = map.bounds ? map.bounds.z : 8100;
        if (this.camera && this._atlas.europeFrame && !this._homeInitialized) {
            const [ex0, ez0, ex1, ez1] = this._atlas.europeFrame;
            this.camera.target.set((ex0 + ex1) * .5 - 320, 25, (ez0 + ez1) * .5 + 80);
            this._homeView = { alpha: this.camera.alpha, beta: this.camera.beta, radius: this.camera.radius, target: this.camera.target.clone() };
            this._homeInitialized = true;
        }
        const sea = BABYLON.MeshBuilder.CreateGround('atlasSea', { width: wx * 4.6, height: wz * 4.6 }, this.scene);
        const seaMat = this._mat('sea', '#203c43', true);
        sea.material = seaMat;
        const texture = new BABYLON.DynamicTexture('oceanEngraving', { width: 2048, height: 2048 }, this.scene, false);
        const ctx = texture.getContext();
        ctx.fillStyle = '#203b42'; ctx.fillRect(0, 0, 2048, 2048);
        ctx.strokeStyle = '#365158'; ctx.lineWidth = 1;
        for (let n = 0; n < 2048; n += 128) {
            ctx.beginPath(); ctx.moveTo(n, 0); ctx.lineTo(n, 2048); ctx.moveTo(0, n); ctx.lineTo(2048, n); ctx.stroke();
        }
        // Fine deterministic stippling is baked once, not a per-frame shader.
        let seed = 1444;
        for (let i = 0; i < 17000; i++) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const x = seed % 2048; seed = (seed * 1664525 + 1013904223) >>> 0;
            ctx.fillStyle = i % 2 ? '#29454c' : '#1c363e'; ctx.fillRect(x, seed % 2048, 1, 1);
        }
        texture.update();
        texture.uScale = 10; texture.vScale = 8;
        // Unlit textures must be emissive; diffuse-only would render black.
        seaMat.emissiveTexture = texture;
        seaMat.emissiveColor = BABYLON.Color3.Black();
        sea.isPickable = false; sea.position.y = -5;
        // Subtle 15-degree projected Miller graticule, Equator, and outer double frame.
        const proj = this._atlas.projection;
        const [gw, ge, gs, gn] = proj && proj.bounds ? proj.bounds : [-180, 180, -80, 84];
        const [fl, fb, fr, ft] = proj && proj.frame ? proj.frame : [-wx, -wz, wx, wz];
        const grid = [];
        if (typeof EUMap !== 'undefined' && typeof EUMap.project === 'function' && proj) {
            for (let lon = -180; lon <= 180; lon += 15) {
                const a = EUMap.project(lon, gs), b = EUMap.project(lon, gn);
                grid.push([new BABYLON.Vector3(a.x, -4, a.z), new BABYLON.Vector3(b.x, -4, b.z)]);
            }
            for (let lat = -75; lat <= 75; lat += 15) {
                if (lat < gs || lat > gn) continue;
                const a = EUMap.project(gw, lat), b = EUMap.project(ge, lat);
                grid.push([new BABYLON.Vector3(a.x, -4, a.z), new BABYLON.Vector3(b.x, -4, b.z)]);
            }
            const eqL = EUMap.project(gw, 0), eqR = EUMap.project(ge, 0);
            this._lines('seaEquator', [[[eqL.x, eqL.z], [eqR.x, eqR.z]]], -3.4, '#b8d3da', .22, false);
        }
        if (grid.length) {
            const graticule = BABYLON.MeshBuilder.CreateLineSystem('seaGraticule', { lines: grid, useVertexAlpha: true }, this.scene);
            graticule.color = BABYLON.Color3.FromHexString('#b5c2ab'); graticule.alpha = .09; graticule.isPickable = false;
        }
        this._lines('worldFrame', [
            [[fl, fb], [fr, fb], [fr, ft], [fl, ft]],
            [[fl + 55, fb + 55], [fr - 55, fb + 55], [fr - 55, ft - 55], [fl + 55, ft - 55]],
        ], 2.8, '#c9d2c0', .52, true);
        const grain = this._landTexture = new BABYLON.DynamicTexture('paperGrain', { width: 256, height: 256 }, this.scene, true);
        const paper = grain.getContext(), pixels = paper.getImageData(0, 0, 256, 256);
        for (let i = 0; i < pixels.data.length; i += 4) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const value = 229 + seed % 25;
            pixels.data[i] = value; pixels.data[i + 1] = value; pixels.data[i + 2] = value; pixels.data[i + 3] = 255;
        }
        paper.putImageData(pixels, 0, 0); grain.update(); grain.uScale = 22; grain.vScale = 14;
        const shelfMat = this._mat('coastalShelf', '#53757a');
        const continentMat = this._mat('landRelief', '#939d82');
        continentMat.diffuseTexture = this._landTexture;
        const antarcticaMat = this._mat('landAntarctica', '#c3ccd0');
        antarcticaMat.diffuseTexture = this._landTexture;
        this._atlas.coast.forEach((data, i) => this._surface('coastalShelf' + i, data, 3, shelfMat));
        this._atlas.land.forEach((data, i) => this._surface('landRelief' + i, data, 28, i === 1 ? antarcticaMat : continentMat, true));
        // A province is a town marker, not a bounded patch of land (§2).
        // One uninterrupted surface per printed Area, including mixed realms.
        for (const [area, data] of Object.entries(this._atlas.areaTiles)) {
            // Distant Areas are nodes, not outlined patches: their land is painted
            // by `_refreshDistantPaint` (pieces around the nodes), never as discs.
            if (this._colonial.has(area)) continue;
            const mesh = this._surface('area:' + area, data, 32, this._mat('area:' + area, '#a3a58c'));
            if (!mesh) continue;
            mesh.isPickable = true; mesh.metadata = { kind: 'area', name: area };
            this._areaTiles[area] = mesh;
            this._refreshArea(area);
        }
        this._buildDistantPieces();
        this._buildColonialMarkers();
        this._buildColonialRoads();
        this._sharedBorders = new BABYLON.TransformNode('sharedReligionSlotBorders', this.scene);
        this._sharedBorders.setEnabled(this._layer !== 'religion');
        this._buildAreaBorders();
        this._lines('coastline', this._atlas.land.flatMap(l => l.rings), 33, '#ddcf9f', .65);
        this._buildSeaBoundaries();
        this._buildTradeLayer();
        this._buildHreLayer();
        this._buildCities();
        this._buildDistantOverviewCities();
        this._buildMountains();
        if (typeof EUBoardLabels !== 'undefined') EUBoardLabels.init(this);
        this._addAtlasLabels();
        if (typeof EUBoardLabels !== 'undefined') EUBoardLabels.finish();
        this._buildCompass();
        this._applySchematic();
    },

    _religionSlot(area) { return this._map.areaByName[area]?.religionFrom || area; },

    _buildAreaBorders() {
        // The two atlas sides store shared edges with identical end points,
        // sometimes in reverse order. Compare within a printed slot only.
        const holders = new Set(Object.values(this._map.areaByName).map(a => a.religionFrom).filter(Boolean));
        const groups = new Map(), permanent = [], internal = [];
        for (const [area,rings] of Object.entries(this._atlas.areas)) {
            if (this._colonial.has(area)) continue;
            const slot = this._religionSlot(area);
            for (const ring of rings) {
                if (!holders.has(slot)) { permanent.push([...ring,ring[0]]); continue; }
                if (!groups.has(slot)) groups.set(slot,new Map());
                const edges = groups.get(slot);
                ring.forEach((p,i) => {
                    const q = ring[(i+1) % ring.length], key = [p.join(','),q.join(',')].sort().join('|');
                    const edge = edges.get(key);
                    if (edge) edge.shared ||= edge.area !== area;
                    else edges.set(key,{area, path:[p,q], shared:false});
                });
            }
        }
        for (const edges of groups.values()) for (const edge of edges.values()) {
            (edge.shared ? internal : permanent).push(edge.path);
        }
        this._lines('areaBorders', permanent, 33.2, '#f0e5bf', .75, false);
        const seams = this._lines('sharedSlotEdges', internal, 33.2, '#f0e5bf', .75, false);
        if (seams) seams.parent = this._sharedBorders;
    },

    setMap(map) {
        if (this._map?.year === map.year) { this._map = map; return; }
        for (const mesh of this.scene.meshes.slice()) mesh.dispose();
        for (const node of this.scene.transformNodes.slice()) node.dispose();
        for (const material of this.scene.materials.slice()) material.dispose();
        // The sun's shadow map is a render target owned by the ShadowGenerator,
        // not by the board. Disposing it with the atlas textures leaves every
        // shadow-receiving material (all land, every Area tile) unready forever,
        // so a 1618-side game rendered only sea, lines and towns.
        for (const texture of this.scene.textures.slice()) if (!texture.isRenderTarget) texture.dispose();
        const shadowMap = this.shadow && this.shadow.getShadowMap && this.shadow.getShadowMap();
        if (shadowMap) shadowMap.renderList = [];
        this._materials = {}; this._tiles = {}; this._areaTiles = {}; this._cityRadii = {}; this._cityTemplates = {};
        this._hreFills = {}; this._hreRoot = null; this._occupationMarks = new Map();
        for (const root of this._siegeLadders.values()) root.dispose(false, false);
        this._siegeLadders.clear();
        this._colonial = new Set(); this._colonyTowns.clear(); this._colonialMarkers = new Map(); this._roads = []; this._seaBoundaries = [];
        this._seaBoundaryMat = null; this._seaBoundaryLine = null; this._seaTicks = null;
        this._cityParts = []; this._portTokens = {}; this._distantOverviewCities = {}; this._resourceTokens = new Map();
        this._areaInfluence = new Map(); this._areaClaims = new Map(); this._areaCores = new Map(); this._areaTokenObstacles = []; this._territoryClaimGroups = []; this._influenceKey = '';
        this._tradeRoot = null; this._tradeMerchantsRoot = null; this._tradeShipsRoot = null;
        this._tradeNodes = new Map(); this._tradeSlots = new Map(); this._tradeTokenKey = ''; this._tradeLabels = [];
        this._worldMode = false; this._schematic = false;
        this._syncPanSpeed();
        this._tokens = []; this._moving = []; this._labels = []; this.clearHighlight();
        this._closedSeasKey = ''; this._closedLandKey = ''; this._distantPieces = {};
        for (const p of Object.values(this._hatchPlanes || {})) { p.texture.dispose(); p.mesh.material.dispose(); p.mesh.dispose(); } this._hatchPlanes = {};
        this._ownerRows = new Map(); this._offLimits = new Set();
        this._labelRoot.replaceChildren(); this._lastPose = '';
        this.buildMap(map);
    },

    _refreshArea(area) {
        const mesh = this._areaTiles[area]; if (!mesh) return;
        const mat = mesh.material;
        const members = this._map.provinces.filter(p => p.area === area);
        // The wash is only an atlas tint. Individual city medallions and the
        // inspector show the actual owner, even in a shared Area.
        let color = BABYLON.Color3.Black(), weight = 0;
        for (const p of members) {
            const owner = this._displayOwnerOf(p.name, this._ownerRows.has(p.name) ? EUPresentation.owner(this._ownerRows.get(p.name)) : p.owner);
            const n = p.size ? 2 : 1;
            color.addInPlace(BABYLON.Color3.FromHexString(this.colorForRealm(owner)).scale(n)); weight += n;
        }
        const printed = this._map.areaByName[area];
        const faith = EUPresentation.areaFaith(area, this._view, printed && printed.religion);
        mat.diffuseColor = this._offLimits.has(area) ? BABYLON.Color3.FromHexString(CLOSED_LAND_COLOR)
            : this._layer === 'religion' ? BABYLON.Color3.FromHexString(EUPresentation.religion(faith).color)
            : this._layer === 'hre' ? BABYLON.Color3.FromHexString(EUPresentation.empireColors.outside)
            : this._layer === 'political' && weight ? color.scale(1 / weight) : BABYLON.Color3.FromHexString('#a3a58c');
        mat.diffuseTexture = this._landTexture;
        mesh.metadata.offLimits = this._offLimits.has(area);
        mesh.position.y = mesh.metadata.offLimits ? CLOSED_LAND_LIFT : 0;
    },
    _buildHreLayer() {
        const data = this._atlas.hre;
        if (!data || data.year !== this._map.year) return;
        const root = this._hreRoot = new BABYLON.TransformNode('imperialOverlay', this.scene);
        for (const [area, shape] of Object.entries(data.areas)) {
            const fill = this._surface('imperialLand:' + area, shape, 32.5, this._mat('imperial:inside', EUPresentation.empireColors.inside));
            if (fill) { fill.parent = root; this._hreFills[area] = fill; }
        }
        for (const [part, color] of [['outerBorder', 'outerBorder'], ['innerBorder', 'border']]) {
            const mesh = this._surface('imperial:' + part, data[part], 34.1,
                this._mat('imperial:' + part, EUPresentation.empireColors[color], true));
            if (mesh) mesh.parent = root;
        }
        this._refreshHre(); root.setEnabled(this._layer === 'hre');
    },
    _refreshHre() {
        for (const [area, mesh] of Object.entries(this._hreFills)) {
            const key = this._offLimits.has(area) ? 'closed' : EUPresentation.leftHre(area, this._view) ? 'left'
                : this._map.areaByName[area]?.elector ? 'elector' : 'inside';
            const mat = this._mat('imperial:' + key, EUPresentation.empireColors[key]);
            mat.diffuseTexture = this._landTexture;
            mesh.material = mat;
        }
    },
    colorForRealm(id) { if (id === 'rebels') return '#49403a'; return id === 'inactive' ? '#8b9388' : EUPresentation.color(id); },
    /** Lobby preview of the chosen Scenario: Realms not at the table are
     *  inactive (grey), their towns are plain, and the preview's closed Areas
     *  join the server's. `null` clears it. */
    setScenarioPreview(preview) {
        const key = preview ? JSON.stringify([[...preview.realms || []], preview.offLimits || [], preview.seats || {}, preview.offLimitsSeas || [], preview.holdings || {}]) : '';
        if (key === this._previewKey) return;
        this._previewKey = key;
        this._preview = preview ? { realms: new Set(preview.realms || []), offLimits: new Set(preview.offLimits || []), seats: preview.seats || {}, offLimitsSeas: new Set(preview.offLimitsSeas || []), holdings: preview.holdings || {}, dnprs: preview.dnprs || [] } : null;
        if (this._preview) this._preview.capitals = this._previewCapitals(this._preview);
        this._syncSeatLabels();
        this._previewDirty = true;
        if (typeof EUBoardLabels !== 'undefined') EUBoardLabels.dirty = true;
        this._lastPose = '';
    },
    /** One named town per Realm at the table: the printed capital when the board
     *  has one, else the large town of its capital Area, else any town of that
     *  Area, else its largest holding. Realms without a capital symbol on the
     *  board (Poland, Brandenburg, Netherlands…) are named all the same. */
    _previewCapitals(preview) {
        const out = new Set();
        preview.capitalOf = preview.capitalOf || {};
        if (!this._map || !Array.isArray(this._map.provinces)) return out;
        const hold = preview.holdings || {};
        for (const id of [...preview.realms, ...(preview.dnprs || []).filter(d => !preview.realms.has(d))]) {
            const realm = this._map.realms && this._map.realms[id];
            const capitalArea = realm && realm.capitalArea || null;
            const own = this._map.provinces.filter(p => (hold[p.name] || p.owner) === id && p.board === 'europe' && !preview.offLimits.has(p.area));
            // A Realm whose lands are all out of play (S4-04's Ottomans) has no
            // capital on this board — never crown a closed-Area city.
            const all = own.length ? own : this._map.provinces.filter(p => (hold[p.name] || p.owner) === id && !preview.offLimits.has(p.area));
            const pick = all.find(p => p.capital)
                || all.find(p => capitalArea && p.area === capitalArea && p.size)
                || all.find(p => capitalArea && p.area === capitalArea)
                || all.find(p => p.size) || all[0];
            if (pick) { out.add(pick.name); preview.capitalOf[id] = pick.name; }
        }
        return out;
    },
    /** Lobby-only HTML signatures of who holds each capital: the player's
     *  name, a bot tag, or the minor-power tag for a DNPR. Screen-space text
     *  (not a 3D quad), so it stays readable at the schematic lobby zoom
     *  where the city name labels are hidden. */
    _syncSeatLabels() {
        const root = this._labelRoot;
        if (!root || typeof document === 'undefined') return;
        this._seatLabels = this._seatLabels || new Map();
        const want = new Map();
        const pv = this._preview;
        if (pv && this._lobby) for (const [id, seat] of Object.entries(pv.seats || {})) {
            const prov = pv.capitalOf && pv.capitalOf[id];
            const p = prov && this._map && this._map.provinceByName && this._map.provinceByName[prov];
            if (p && seat && seat.name) want.set(id, { seat, p });
        }
        for (const [id, rec] of [...this._seatLabels]) {
            if (want.has(id)) continue;
            if (rec.el.remove) rec.el.remove(); else if (rec.el.parentNode) rec.el.parentNode.removeChild(rec.el);
            this._seatLabels.delete(id);
        }
        for (const [id, { seat, p }] of want) {
            let rec = this._seatLabels.get(id);
            if (!rec) {
                const el = document.createElement('div');
                el.className = 'seat-sig';
                root.appendChild(el);
                rec = { el };
                this._seatLabels.set(id, rec);
                // Clicking the plaque is clicking the capital itself: the
                // lobby pick (or DNPR toggle) routes through the province.
                el.addEventListener('click', ev => {
                    if (ev && ev.stopPropagation) ev.stopPropagation();
                    if (this._selectCb && rec.p) this._selectCb({ kind: 'province', name: rec.p.name });
                });
            }
            rec.p = p;
            const cls = 'seat-sig' + (seat.bot ? ' bot' : '') + (seat.minor ? ' minor' : '');
            if (rec.el.className !== cls) rec.el.className = cls;
            if (rec.el.textContent !== String(seat.name)) rec.el.textContent = String(seat.name);
            rec.el.style.display = 'none';
        }
    },
    /** Sea Zones the Scenario closes: their names fade and a dark wash marks the
     *  water, so a fleet is never sent toward a sea that is out of the game. */
    _refreshClosedSeas(names) {
        const want = new Set((names || []).map(n => String(n).toUpperCase()));
        const key = [...want].sort().join('|');
        if (key === this._closedSeasKey) return;
        this._closedSeasKey = key;
        for (const label of this._labels || []) {
            if (!label.seaLabel || !label.el || !label.el.classList) continue;
            const closed = want.has(String(label.seaName).toUpperCase());
            label.el.classList.toggle('closed', closed);
            label.el.title = closed ? (typeof EUI18n !== 'undefined' && EUI18n.t ? EUI18n.t('map.seaClosed') : 'Вне игры по сценарию') : '';
        }
        if (typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels) {
            for (const label of EUBoardLabels.labels) if (label.seaLabel) label.closed = want.has(String(label.seaName).toUpperCase());
            EUBoardLabels.paintAll();
            EUBoardLabels.dirty = true;
            this._lastPose = '';
        }
        this._paintClosedSeas(want);
    },
    /** Shared out-of-play hatch (dark tint + diagonal stripes), the board's own shaded-region idiom. */
    _hatchPlane(name, y) {
        if (typeof BABYLON === 'undefined' || !this.scene || typeof EU_ATLAS === 'undefined' || !BABYLON.DynamicTexture) return null;
        this._hatchPlanes = this._hatchPlanes || {};
        if (this._hatchPlanes[name]) return this._hatchPlanes[name];
        const [left, bottom, right, top] = EU_ATLAS.projection.frame;
        const w = 3072, h = Math.round(w * (top - bottom) / (right - left));
        let texture;
        try {
            texture = new BABYLON.DynamicTexture(name + ':tex', { width: w, height: h }, this.scene, false, BABYLON.Texture.BILINEAR_SAMPLINGMODE, undefined, false);
        } catch (e) { return null; }
        texture.hasAlpha = true;
        const mat = new BABYLON.StandardMaterial(name + ':mat', this.scene);
        mat.diffuseTexture = texture; mat.emissiveTexture = texture; mat.useAlphaFromDiffuseTexture = true;
        mat.disableLighting = true; mat.emissiveColor = BABYLON.Color3.White(); mat.specularColor = BABYLON.Color3.Black();
        mat.backFaceCulling = false; mat.zOffset = -1;
        const mesh = new BABYLON.Mesh(name, this.scene), vd = new BABYLON.VertexData();
        // v grows with texture rows (top of the frame = row 0): invertY is off above.
        vd.positions = [left, y, bottom, right, y, bottom, right, y, top, left, y, top];
        vd.indices = [0, 1, 2, 0, 2, 3]; vd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
        vd.uvs = [0, 1, 1, 1, 1, 0, 0, 0];
        vd.applyToMesh(mesh); mesh.material = mat; mesh.isPickable = false; mesh.setEnabled(false);
        return (this._hatchPlanes[name] = { mesh, texture, w, h, frame: [left, bottom, right, top] });
    },
    /** Closed Sea Zones: the zone's whole water (from the atlas zone raster) under the shade. */
    _paintClosedSeas(want) {
        const plane = this._hatchPlane('closedSeaHatch', 1.6);
        if (!plane) return;
        if (!want.size) { plane.mesh.setEnabled(false); return; }
        const raster = typeof EUMap !== 'undefined' && EUMap.seaZoneRaster ? EUMap.seaZoneRaster(plane.w) : null;
        if (!raster || raster.h !== plane.h) { plane.mesh.setEnabled(false); return; }
        const ctx = plane.texture.getContext();
        const img = ctx.createImageData(plane.w, plane.h), px = img.data, w = plane.w;
        const closed = new Uint8Array(raster.zones.length + 1);
        raster.zones.forEach((z, i) => { if (want.has(z)) closed[i + 1] = 1; });
        for (let i = 0; i < raster.data.length; i++) {
            if (!closed[raster.data[i]]) continue;
            const o = i * 4;
            px[o] = 14; px[o + 1] = 18; px[o + 2] = 22; px[o + 3] = 64;
        }
        ctx.putImageData(img, 0, 0); plane.texture.update(false);
        plane.mesh.setEnabled(true);
    },
    /** One pre-cut land piece per distant Area or Territory. Closed seas are
     *  shaded separately by their actual sea-zone raster, never by a board mask. */
    _buildDistantPieces() {
        this._distantPieces = {};
        const pieces = this._atlas && this._atlas.distantPieces || {};
        for (const [key, data] of Object.entries(pieces)) {
            const mesh = this._surface('piece:' + key, data, 32, this._mat('piece:none', '#a3a58c'));
            if (!mesh) continue;
            mesh.isPickable = true; mesh.metadata = { kind: 'area', name: key };
            mesh.setEnabled(false);
            // Neutral territory is pickable but has no visible political boundary.
            const border = this._lines('pieceBorder:' + key, data.rings || [], 33.25, '#101416', .85);
            if (border) border.setEnabled(false);
            mesh._areaBorder = border;
            this._distantPieces[key] = mesh;
        }
    },
    /** Owner of a distant node as the board shows it (colonies are rows keyed by their Area). */
    _distantOwner(key) {
        const row = this._ownerRows.get(key);
        if (row) return this._displayOwnerOf(key, EUPresentation.owner(row));
        const towns = (this._map && this._map.provinces || []).filter(p => p.area === key);
        for (const p of towns) {
            const owner = this._displayOwnerOf(p.name, this._ownerRows.has(p.name) ? EUPresentation.owner(this._ownerRows.get(p.name)) : p.owner);
            if (owner) return owner;
        }
        return null;
    },
    _refreshDistantPaint() {
        if (!this._distantPieces) return;
        const political = this._layer === 'political' || this._layer === 'trade';
        for (const [key, mesh] of Object.entries(this._distantPieces)) {
            const closed = this._offLimits.has(key);
            const actualOwner = this._distantOwner(key);
            const owner = !closed && political ? actualOwner : null;
            const mat = this._mat('piece:' + (closed ? 'closed' : owner || 'neutral'),
                closed ? CLOSED_LAND_COLOR : owner ? this.colorForRealm(owner) : '#a3a58c');
            mat.diffuseTexture = this._landTexture;
            mesh.material = mat; mesh.setEnabled(true);
            if (mesh._areaBorder) mesh._areaBorder.setEnabled(!!actualOwner);
            mesh.metadata.offLimits = closed;
            mesh.position.y = closed ? CLOSED_LAND_LIFT : 0;
        }
    },
    /** Closed land: Europe's Areas take the grey wash in `_refreshArea`; the
     *  distant boards are handled by `_refreshDistantPaint`. */
    _refreshClosedLand() {
        this._tintClosedMarkers();
        this._refreshDistantPaint();
        for (const name of Object.keys(this._distantOverviewCities || {})) {
            const row = this._ownerRows.get(name), p = this._map.provinceByName[name];
            this._syncDistantOverviewCity(name, row ? EUPresentation.owner(row) : p.owner);
        }
    },
    /** Station discs, Territory pads and their rings of closed distant Areas go quiet. */
    _tintClosedMarkers() {
        if (!this._colonialMarkers || typeof BABYLON === 'undefined') return;
        const quiet = this._mat('closedStation', '#7d8378');
        for (const [key, m] of this._colonialMarkers) {
            const area = key.startsWith('territory:') ? key.slice('territory:'.length) : key;
            const off = this._offLimits.has(area);
            if (!m.station) continue;
            if (!m._mat) m._mat = m.station.material;
            m.station.material = off ? quiet : m._mat;
            if (m.ring) { if (m._alpha == null) m._alpha = m.ring.alpha; m.ring.alpha = off ? .25 : m._alpha; }
        }
    },
    _displayOwner(owner) {
        if (!owner || !this._lobby || !this._preview) return owner;
        return this._preview.realms.has(owner) ? owner : 'inactive';
    },
    /** The owner of a named Province as the lobby board shows it: the setup card
     *  of a Realm at the table wins over the atlas owner (Persia's Tabriz, 1618
     *  Castile's Madrid), the rest follows `_displayOwner`. */
    _displayOwnerOf(name, owner) {
        if (this._lobby && this._preview) {
            // A Province in an Area the Scenario closes is out of play: it is
            // shown as nobody's land, whatever a setup card or the atlas says.
            const p = this._map && this._map.provinceByName && this._map.provinceByName[name];
            if (p && this._preview.offLimits && this._preview.offLimits.has(p.area)) return 'inactive';
            if (this._preview.holdings && this._preview.holdings[name]) return this._preview.holdings[name];
        }
        return this._displayOwner(owner);
    },

    _buildCities() {
        const rim = this._mat('cityRim', '#e2cf9f'), rims = [];
        for (const p of this._map.provinces) {
            const nearest = Math.min(...this._map.provinces.filter(other => other !== p)
                .map(other => Math.hypot(p.x - other.x, p.z - other.z)));
            // Close pairs (Berlin/Potsdam, Venezia/Treviso) keep separate pads
            // without shifting their canonical city anchors.
            const radius = Math.max(6, Math.min(p.board !== 'europe' ? 20 : p.capital ? 23 : p.size ? 20 : 16, nearest * .43));
            this._cityRadii[p.name] = radius;
            // An island city stands on water: a lagoon disc, a sand island and
            // a ring of shallows make the city read as an island at any zoom.
            const island = p.name === 'Venezia' || (typeof EUGeography !== 'undefined' && typeof EUGeography.port === 'function'
                && (EUGeography.port(p.name, this._map.year) || {}).island === true);
            // Distant cities always use the large overview marker (see
            // _buildDistantOverviewCities); the small merged town models,
            // island pads and owner tile stay off for them at every zoom.
            if (p.board && p.board !== 'europe') {
                this.setProvinceOwner(p.name, p.owner);
                this._buildPortToken(p, radius, island);
                continue;
            }
            if (island) {
                const lagoon = BABYLON.MeshBuilder.CreateCylinder('lagoon:' + p.name,
                    { diameter: radius * 4.4, height: 2, tessellation: 32 }, this.scene);
                lagoon.position.set(p.x, 30.6, p.z);
                lagoon.material = this._mat('lagoon', '#2b4a56'); lagoon.isPickable = false;
                this._cityParts.push(lagoon);
                const pad = BABYLON.MeshBuilder.CreateCylinder('island:' + p.name,
                    { diameter: radius * 2.6, height: 2.8, tessellation: 32 }, this.scene);
                pad.position.set(p.x, 33, p.z);
                pad.material = this._mat('islandSand', '#cdb992'); pad.isPickable = false;
                this._cityParts.push(pad);
                const ring = Array.from({ length: 40 }, (_, i) => [
                    p.x + Math.cos(i / 39 * Math.PI * 2) * radius * 2.35,
                    p.z + Math.sin(i / 39 * Math.PI * 2) * radius * 2.35]);
                const shallow = this._lines('islandRing:' + p.name, [ring], 33.6, '#7ea9a4', .9);
                if (shallow) this._cityParts.push(shallow);
            }
            const base = BABYLON.MeshBuilder.CreateCylinder('cityRim:' + p.name,
                { diameter: radius * 2, height: 3, tessellation: 24 }, this.scene);
            base.position.set(p.x, 34, p.z); base.material = rim; rims.push(base);
            this.setProvinceOwner(p.name, p.owner);
            this._buildPortToken(p, radius, island);
        }
        for (const [name, list] of Object.entries({ townRims: rims })) {
            if (!list.length) continue;
            const merged = BABYLON.Mesh.MergeMeshes(list, true, true);
            if (merged) { merged.name = name; merged.isPickable = false; merged.receiveShadows = true; this._cityParts.push(merged); }
        }
        // The houses are their own rebuildable group: the annex marks the LARGE
        // town, and the table can grow or shrink a town mid-game (Develop
        // actions, events) — see _syncTownModels.
        this._buildTownHouses(null);
    },

    /** The house miniatures (tower, roofs, annex) as two merged meshes. The
     *  annex beside the tower — with its own roof — is what makes a LARGE town
     *  read as large at a glance (València, Lisboa: large, never a capital).
     *  `liveSizes` (name → 'large'|'small') comes from the live table when the
     *  view is in; at board build the printed atlas sizes stand. */
    _buildTownHouses(liveSizes) {
        const stone = this._mat('cityStone', '#f2e4c0'), roof = this._mat('cityRoof', '#465b51');
        const walls = [], roofs = [];
        const sizes = new Map();
        for (const p of this._map.provinces) {
            if (p.board && p.board !== 'europe') continue;
            const radius = this._cityRadii[p.name] || 16;
            const isLarge = liveSizes ? liveSizes.get(p.name) === 'large' : !!p.size;
            sizes.set(p.name, isLarge ? 'large' : 'small');
            // A capital keeps a slight scale bonus, but the ANNEX — not the
            // capital crown — is what now says «large town».
            const size = radius * (isLarge ? (p.capital ? .7 : .68) : p.capital ? .65 : .62);
            const tower = BABYLON.MeshBuilder.CreateBox('cityTower', { width: size, depth: size * .8, height: size * 1.3 }, this.scene);
            tower.position.set(p.x, 37 + size * .65, p.z); tower.material = stone; walls.push(tower);
            const top = BABYLON.MeshBuilder.CreateCylinder('cityRoof', { diameterTop: 0, diameterBottom: size * 1.45, height: size * .8, tessellation: 4 }, this.scene);
            top.rotation.y = Math.PI / 4; top.position.set(p.x, 37 + size * 1.7, p.z); top.material = roof; roofs.push(top);
            if (isLarge) {
                // The annex: a lower second house hugging the tower, roofed like
                // the tower so the silhouette says «city», not «hut».
                const annexW = size * .62, annexH = size * .72;
                const annex = BABYLON.MeshBuilder.CreateBox('cityAnnex', { width: annexW, depth: size * .85, height: annexH }, this.scene);
                annex.position.set(p.x + size * .68, 37 + annexH * .5, p.z + size * .18);
                annex.material = stone; walls.push(annex);
                const annexRoof = BABYLON.MeshBuilder.CreateCylinder('cityAnnexRoof', { diameterTop: 0, diameterBottom: annexW * 1.5, height: size * .5, tessellation: 4 }, this.scene);
                annexRoof.rotation.y = Math.PI / 4;
                annexRoof.position.set(p.x + size * .68, 37 + annexH + size * .25, p.z + size * .18);
                annexRoof.material = roof; roofs.push(annexRoof);
            }
        }
        for (const mesh of this._townHouseMeshes || []) {
            mesh.dispose();
            const i = this._cityParts.indexOf(mesh);
            if (i >= 0) this._cityParts.splice(i, 1);
        }
        this._townHouseMeshes = [];
        for (const [name, list] of Object.entries({ townWalls: walls, townRoofs: roofs })) {
            if (!list.length) continue;
            const merged = BABYLON.Mesh.MergeMeshes(list, true, true);
            if (merged) {
                merged.name = name; merged.isPickable = false; merged.receiveShadows = true;
                merged.setEnabled(!this._schematic);
                this._cityParts.push(merged); this._townHouseMeshes.push(merged);
            }
        }
        this._townHouseSize = sizes;
    },

    /** Keep the miniatures on the live table: a Develop action grows a town,
     *  an event shrinks it. Only a real change rebuilds the merged meshes. */
    _syncTownModels() {
        if (!this._map || !this._map.provinces) return;
        const live = new Map();
        for (const p of this._map.provinces) {
            if (p.board && p.board !== 'europe') continue;
            const row = this._ownerRows && this._ownerRows.get(p.name);
            const large = row ? row.size === 'large' : !!p.size;
            live.set(p.name, large ? 'large' : 'small');
        }
        if (!this._townHouseSize) { this._buildTownHouses(live); return; }
        let changed = false;
        for (const [name, s] of live) if (this._townHouseSize.get(name) !== s) { changed = true; break; }
        if (changed) this._buildTownHouses(live);
    },

    /** Shared miniature for printed distant towns and towns founded during play. */
    _distantTownModel(p, radius, meta) {
        const root = new BABYLON.TransformNode('overviewCity:' + p.name, this.scene);
        root.position.set(p.x, 39, p.z);
        const rim = BABYLON.MeshBuilder.CreateCylinder('overviewCityRim:' + p.name,
            { diameter: radius * 2, height: 4, tessellation: 32 }, this.scene);
        rim.parent = root; rim.position.y = 2; rim.material = this._mat('cityRim', '#e2cf9f');
        const face = BABYLON.MeshBuilder.CreateCylinder('overviewCityFace:' + p.name,
            { diameter: radius * 1.72, height: 4, tessellation: 32 }, this.scene);
        face.parent = root; face.position.y = 5;
        for (const mesh of [rim, face]) { mesh.isPickable = true; mesh.metadata = meta; }
        // Recreate the town miniature at the enlarged marker's scale.  The
        // regular buildings are merged and hidden in schematic mode, so they
        // cannot be scaled independently for each distant city.
        const size = radius * (p.capital ? .7 : p.size ? .67 : .62);
        const tower = BABYLON.MeshBuilder.CreateBox('overviewCityTower:' + p.name,
            { width: size, depth: size * .8, height: size * 1.3 }, this.scene);
        tower.parent = root; tower.position.y = 7 + size * .65;
        tower.material = this._mat('cityStone', '#f2e4c0');
        const roof = BABYLON.MeshBuilder.CreateCylinder('overviewCityRoof:' + p.name,
            { diameterTop: 0, diameterBottom: size * 1.45, height: size * .8, tessellation: 4 }, this.scene);
        roof.parent = root; roof.rotation.y = Math.PI / 4; roof.position.y = 7 + size * 1.7;
        roof.material = this._mat('cityRoof', '#465b51');
        const buildings = [tower, roof];
        // Same visual language as the Europe board: the roofed annex marks
        // the LARGE town (not just a capital).
        if (p.capital || p.size) {
            const annexW = size * .62, annexH = size * .72;
            const annex = BABYLON.MeshBuilder.CreateBox('overviewCityAnnex:' + p.name,
                { width: annexW, depth: size * .85, height: annexH }, this.scene);
            annex.parent = root; annex.position.set(size * .68, 7 + annexH * .5, size * .18);
            annex.material = tower.material;
            const annexRoof = BABYLON.MeshBuilder.CreateCylinder('overviewCityAnnexRoof:' + p.name,
                { diameterTop: 0, diameterBottom: annexW * 1.5, height: size * .5, tessellation: 4 }, this.scene);
            annexRoof.parent = root; annexRoof.rotation.y = Math.PI / 4;
            annexRoof.position.set(size * .68, 7 + annexH + size * .25, size * .18);
            annexRoof.material = roof.material;
            buildings.push(annex, annexRoof);
        }
        for (const mesh of buildings) {
            mesh.isPickable = true; mesh.metadata = meta;
            mesh.receiveShadows = true;
        }
        return {root, face, rim, buildings};
    },
    /** Numbered territories have coordinates but no printed province. Reconcile
     * their pieces from the same public ownership rows used for political paint. */
    _syncColonyTowns() {
        for (const t of this._atlas?.territories || []) {
            const row = this._ownerRows.get(t.name);
            const realm = !this._lobby && !this._offLimits.has(t.name) && EUPresentation.owner(row);
            const old = this._colonyTowns.get(t.name);
            if (!realm) {
                if (old) { old.root.dispose(); this._colonyTowns.delete(t.name); }
                continue;
            }
            if (old?.realm === realm && old.size === row.size) continue;
            old?.root.dispose();
            const meta = {kind:'area', name:t.name};
            const {root, face} = this._distantTownModel({...t, size:row.size === 'large'}, 20, meta);
            face.material = this._mat('cityOwner:' + realm, this.colorForRealm(realm), true);
            const shield = BABYLON.MeshBuilder.CreatePlane('colonyShield:' + t.name, {size:30}, this.scene);
            shield.parent = root; shield.position.set(-16, 33, 0);
            shield.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
            if (typeof EUBoardLabels !== 'undefined') {
                const coat = EUBoardLabels.coatMaterial(realm), [u0,v0,u1,v1] = coat.uv;
                shield.setVerticesData(BABYLON.VertexBuffer.UVKind, [u0,v0,u1,v0,u1,v1,u0,v1]);
                shield.material = coat.mat;
            } else shield.material = this._claimMat(realm, false, 'shield');
            shield.metadata = meta;
            this._colonyTowns.set(t.name, {root, realm, size:row.size});
            root.scaling.setAll(Math.pow(DISTANT_CITY_OVERVIEW_SCALE, this._overviewZoomT()));
        }
    },
    /** Larger city and harbour markers with matching 3D buildings for the overview.
     *  The regular town models come back on zoom-in. */
    _buildDistantOverviewCities() {
        this._distantOverviewCities = {};
        const cities = this._map.provinces.filter(p => p.board && p.board !== 'europe');
        for (const p of cities) {
            const nearest = Math.min(...cities.filter(q => q !== p).map(q => Math.hypot(p.x - q.x, p.z - q.z)));
            // Reserve room for the projecting harbour as well as the city disc.
            const radius = Math.min((this._cityRadii[p.name] || 20) * DISTANT_CITY_OVERVIEW_SCALE, nearest * .30);
            const {root, face, rim, buildings} = this._distantTownModel(p, radius, {kind:'province', name:p.name});
            let port = null;
            const detailPort = this._portTokens[p.name], info = this._portInfo(p.name);
            if (detailPort && info) {
                const dx = detailPort.position.x - p.x, dz = detailPort.position.z - p.z;
                const len = Math.hypot(dx, dz) || 1;
                const faceUV = [new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, 1, 1)];
                port = BABYLON.MeshBuilder.CreateCylinder('overviewPort:' + p.name,
                    { diameter: radius * 1.16, height: 5, tessellation: 24, faceUV }, this.scene);
                port.parent = root; port.position.set(dx / len * radius * .88, 10, dz / len * radius * .88);
                port.rotation.y = detailPort.rotation.y; port.material = this._portMat(info.island);
                port.isPickable = true; port.metadata = { kind: 'province', name: p.name };
            }
            this._distantOverviewCities[p.name] = { root, face, rim, port, buildings, radius, visible: true,
                zoomFactor: Math.max(1, radius / (this._cityRadii[p.name] || 20)) };
            const row = this._ownerRows.get(p.name);
            this._syncDistantOverviewCity(p.name, row ? EUPresentation.owner(row) : p.owner);
        }
        // Fresh cities start at their built (enlarged) size; the next frame
        // re-applies the current zoom from this clean slate.
        this._overviewScaleApplied = null;
        this._overviewCityCacheFor = null;
    },
    _syncDistantOverviewCity(name, owner) {
        const rec = this._distantOverviewCities && this._distantOverviewCities[name];
        if (!rec) return;
        const p = this._map.provinceByName[name], realm = this._displayOwnerOf(name, owner);
        const closed = this._offLimits.has(p.area);
        const key = closed ? 'closed' : realm || 'neutral';
        rec.face.material = this._mat('cityOwner:' + key, closed ? '#69756a' : this.colorForRealm(realm), true);
        // A city in a closed Area carries no medallion: the Scenario takes it
        // out of play, in the lobby (where its Realm reads inactive) and in the
        // game alike. The land piece below stays — grey, lifted, as the marker
        // of closed ground — but the town on it is gone.
        rec.visible = !closed && !(this._lobby && this._preview && (realm === 'inactive' || !realm));
        rec.root.setEnabled(rec.visible);
    },

    /** The harbour of a port town: a small anchor token set into the edge of the
     *  town's disc, on the side facing the water and jutting out past the rim,
     *  so it reads as that town's port rather than as an interface icon. */
    /** Keep siege ladders as scene geometry, not screen-space badges. */
    _syncSiegeLadders(view, atWar) {
        if (!this._siegeLadders) this._siegeLadders = new Map();
        const besieged = new Set();
        for (const army of view.sieges?.armies || []) {
            const area = String(army.where || '').toLowerCase();
            for (const row of view.sieges?.provinces || []) {
                if (String(row.area || '').toLowerCase() !== area || !row.owner || row.owner === army.realm) continue;
                if (!atWar.has([army.realm, row.owner].sort().join('|'))) continue;
                besieged.add(row.name);
            }
        }
        for (const name of besieged) {
            if (this._siegeLadders.has(name)) continue;
            const p = this._map?.provinceByName?.[name];
            if (!p || typeof BABYLON === 'undefined' || !this.scene) continue;
            const root = new BABYLON.TransformNode('siegeLadder:' + name, this.scene);
            const radius = this._cityRadii[name] || 16;
            root.position.set(p.x + radius * .72, 38, p.z - radius * .2);
            root.rotation.y = -.55;
            const wood = this._mat('siegeLadderWood', '#714322');
            const rung = this._mat('siegeLadderRung', '#b8874e');
            for (const side of [-1, 1]) {
                const rail = BABYLON.MeshBuilder.CreateBox('siegeLadderRail:' + name + ':' + side, { width: 1.5, height: 25, depth: 1.6 }, this.scene);
                rail.parent = root; rail.position.set(side * 3.2, 12, 0); rail.rotation.z = -.23; rail.material = wood; rail.isPickable = false;
            }
            for (let i = 0; i < 8; i++) {
                const step = BABYLON.MeshBuilder.CreateBox('siegeLadderStep:' + name + ':' + i, { width: 7.2, height: 1.25, depth: 1.6 }, this.scene);
                step.parent = root; step.position.set(0, 3 + i * 2.65, -i * .62); step.rotation.z = -.23; step.material = rung; step.isPickable = false;
            }
            root.setEnabled(!this._schematic);
            this._siegeLadders.set(name, root);
        }
        for (const [name, root] of this._siegeLadders) if (!besieged.has(name)) { root.dispose(false, false); this._siegeLadders.delete(name); }
    },
    _resourceTokenMaterial(kind, glyph) {
        const key = 'cityResource:' + kind + ':' + glyph;
        if (this._materials[key]) return this._materials[key];
        const mat = this._mat(key, kind === 'gold' ? '#d7a52e' : '#bb7522');
        if (typeof BABYLON.DynamicTexture !== 'undefined') {
            const texture = new BABYLON.DynamicTexture(key + ':face', { width: 128, height: 128 }, this.scene, false);
            const ctx = texture.getContext();
            // The cylinder's top and sides sample this texture right to its
            // edges. Transparent corners become black when sampled on the rim.
            ctx.fillStyle = kind === 'gold' ? '#d7a52e' : '#bc4b28';
            ctx.fillRect(0, 0, 128, 128);
            ctx.fillStyle = kind === 'gold' ? '#fff0a3' : '#fff1da'; ctx.font = 'bold 58px serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, 64, 66);
            texture.update(); mat.diffuseTexture = texture; mat.diffuseColor = BABYLON.Color3.White(); mat.emissiveColor = BABYLON.Color3.FromHexString(kind === 'gold' ? '#4c3510' : '#35150d');
            mat.backFaceCulling = false;
        }
        return mat;
    },
    /** Place the heraldry and resource markers around the town's disc. The
     * harbour keeps its coast-facing position; every other marker uses a
     * distinct slot on the same disc, never the floating name plaque. */
    _cityDiscLayout(label) {
        const p = this._map && this._map.provinceByName[label.province];
        if (!p) return null;
        const ov = this._distantOverviewCities && this._distantOverviewCities[p.name];
        const radius = ov && ov.visible ? ov.radius : (this._cityRadii[p.name] || 16);
        const status = label.status || {};
        const entries = [];
        // The vassal mark: the vassal realm's coat in a round medallion on the
        // disc (never a small rectangular shield hanging under the banner).
        const pair = typeof EUPresentation.shieldPair === 'function'
            ? EUPresentation.shieldPair(label.owner || (status && (status.overlord || status.vassalRealm)) || null, status)
            : null;
        if (pair && pair.small) entries.push({ kind: 'vassal', realm: pair.small });
        if (status.ally) entries.push({ kind: status.allyKind === 'marriage' ? 'marriage' : 'ally', realm: status.ally });
        if (p.gold) entries.push({ kind: 'gold' });
        if (status.nprManpower) entries.push({ kind: 'manpower' });
        const port = this._portTokens && this._portTokens[p.name];
        const portAngle = port ? Math.atan2(port.position.z - p.z, port.position.x - p.x) : -Math.PI / 2;
        const count = entries.length + (port ? 1 : 0);
        const diameter = Math.min(radius * .64, count > 1 ? radius * 1.15 * Math.sin(Math.PI / count) : radius * .64);
        entries.forEach((entry, i) => {
            const angle = portAngle + 2 * Math.PI * (i + (port ? 1 : 0)) / Math.max(1, count);
            entry.x = p.x + Math.cos(angle) * radius * .65;
            entry.z = p.z + Math.sin(angle) * radius * .65;
            entry.diameter = diameter;
        });
        return entries;
    },
    _syncCityResourceTokens(view) {
        if (typeof BABYLON === 'undefined' || !this.scene) return;
        if (!this._resourceTokens) this._resourceTokens = new Map();
        const desired = new Map();
        for (const label of (typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels || [])) {
            if (!label.province) continue;
            for (const slot of this._cityDiscLayout(label) || []) {
                if (slot.kind !== 'gold' && slot.kind !== 'manpower') continue;
                const count = Math.max(0, Number(view?.nprManpower?.[label.province]) || 0);
                if (slot.kind === 'manpower' && !count) continue;
                desired.set(label.province + '|' + slot.kind, { label, slot, glyph: slot.kind === 'gold' ? '¤' : '+' + count });
            }
        }
        const faceUV = [new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, 1, 1)];
        for (const [key, item] of desired) {
            let coin = this._resourceTokens.get(key);
            if (!coin) {
                coin = BABYLON.MeshBuilder.CreateCylinder('cityResource:' + key, { diameter: 1, height: 2.6, tessellation: 24, faceUV }, this.scene);
                coin.isPickable = true; coin.metadata = { kind: 'province', name: item.label.province };
                coin.receiveShadows = true;
                this._resourceTokens.set(key, coin);
            }
            coin.material = this._resourceTokenMaterial(item.slot.kind, item.glyph);
            const coinProv = this._map && this._map.provinceByName[item.label.province];
            const distantCoin = !!(coinProv && coinProv.board && coinProv.board !== 'europe');
            const coinY = distantCoin ? 46.6 : 38.3;
            const cityRoot = distantCoin && this._distantOverviewCities && this._distantOverviewCities[item.label.province];
            if (cityRoot && cityRoot.root) {
                // Set into the town's overview disc: riding its root makes the
                // coin shrink (and re-seat) with the city as the camera closes
                // in — the scaling _applyOverviewCityScale applies to the root
                // carries it, with no per-frame work of its own.
                coin.parent = cityRoot.root;
                coin.position.set(item.slot.x - coinProv.x, coinY - cityRoot.root.position.y, item.slot.z - coinProv.z);
            } else {
                coin.parent = null;
                coin.position.set(item.slot.x, coinY, item.slot.z);
            }
            coin.scaling.set(item.slot.diameter, 1, item.slot.diameter);
            coin.isVisible = !!(this._tiles[item.label.province] && this._tiles[item.label.province].isVisible);
            coin.setEnabled(!this._schematic);
        }
        for (const [key, mesh] of this._resourceTokens) if (!desired.has(key)) { mesh.dispose(false, false); this._resourceTokens.delete(key); }
    },
    _buildPortToken(p, radius, island) {
        const info = this._portInfo(p.name);
        if (!info) return;
        // The token hangs on the town's disc by its ring (the top of the anchor)
        // and juts out past the rim on the side facing the water, flukes to sea:
        // toward the nearest point of the coastline (EUMap.nearestCoast), not
        // toward the Sea Zone's name far offshore.
        let dx = -.72, dz = -.7;
        const coast = p.coast || (typeof EUMap !== 'undefined' && EUMap.nearestCoast && this._atlas ? EUMap.nearestCoast(this._atlas, p.x, p.z) : null);
        const toward = coast && Number.isFinite(coast.x) ? coast : (typeof this._map.seaPositionOf === 'function' && info.seas.length ? this._map.seaPositionOf(info.seas[0]) : null);
        if (toward && Number.isFinite(toward.x)) {
            const len = Math.hypot(toward.x - p.x, toward.z - p.z);
            if (len > .5) { dx = (toward.x - p.x) / len; dz = (toward.z - p.z) / len; }
        }
        const d = radius * .92, off = radius * .8, x = p.x + dx * off, z = p.z + dz * off;
        const faceUV = [new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, .02, .02), new BABYLON.Vector4(0, 0, 1, 1)];
        const token = BABYLON.MeshBuilder.CreateCylinder('port:' + p.name, { diameter: d, height: 2.6, tessellation: 20, faceUV }, this.scene);
        token.position.set(x, 37.4, z);
        token.rotation.y = Math.atan2(dx, dz) + Math.PI;
        token.material = this._portMat(!!info.island);
        token.isPickable = true; token.metadata = { kind: 'province', name: p.name };
        token.receiveShadows = true;
        const distantPort = p.board && p.board !== 'europe';
        if (distantPort) token.setEnabled(false); else this._cityParts.push(token);
        this._portTokens[p.name] = token;
        token.isVisible = !distantPort && (this._tiles[p.name] ? this._tiles[p.name].isVisible : true);
    },
    /** Port token enamel: a black anchor on a pale disc (light blue for an island harbour). */
    _portMat(island) {
        const key = island ? 'portIsland' : 'port';
        if (this._materials[key]) return this._materials[key];
        // Both tokens carry the same black anchor; an island harbour sits on a light-blue disc.
        const bg = island ? '#9fd0ea' : '#f6f1e4', ink = '#1d2b30';
        const mat = this._mat(key, bg);
        if (typeof BABYLON === 'undefined' || !BABYLON.DynamicTexture) return mat;
        try {
            const size = 96;
            const tex = new BABYLON.DynamicTexture(key + 'Tex', { width: size, height: size }, this.scene, true);
            const ctx = tex.getContext && tex.getContext();
            if (!ctx) return mat;
            ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
            ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.arc(48, 46, 39, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.stroke();
            ctx.lineWidth = 7;
            // Anchor: ring, shaft, stock and the two curved flukes.
            ctx.beginPath(); ctx.arc(48, 22, 7, 0, Math.PI * 2); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(48, 29); ctx.lineTo(48, 76); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(32, 40); ctx.lineTo(64, 40); ctx.stroke();
            ctx.beginPath(); ctx.arc(48, 56, 20, Math.PI * .15, Math.PI * .85); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(24, 64); ctx.lineTo(30, 56); ctx.moveTo(72, 64); ctx.lineTo(66, 56); ctx.stroke();
            tex.update();
            mat.diffuseTexture = tex;
            mat.emissiveColor = new BABYLON.Color3(.1, .1, .1);
        } catch (e) { /* headless engine keeps the plain disc */ }
        return mat;
    },

    _buildMountains() {
        // Mountain ranges are line graphics, not physical miniatures: a thick
        // line follows the printed ridge, and a dashed hairline runs under it for
        // the same edge read at any zoom.
        // A few Norwegian ridges trace the entire shared-slot seam.
        const shared = r => this._religionSlot(r.from) === this._religionSlot(r.to);
        this._buildMountainGroup(this._atlas.mountains.filter(r => !shared(r)));
        this._buildMountainGroup(this._atlas.mountains.filter(shared), this._sharedBorders, 'Shared');
    },
    _buildMountainGroup(ridges, parent = null, suffix = '') {
        const paths = ridges.flatMap(r => r.paths);
        const line = this._lines('mountainBorders'+suffix, paths, 33.8, '#415447', .5, false);
        if (line) line.parent = parent;
        for (const mesh of this._dashed('mountainHairline'+suffix, paths, 33.6, '#2f3d34', .5, 10, 8, false)) mesh.parent = parent;
        const tubes = [];
        for (const ridge of ridges) for (const path of ridge.paths) {
            const tube = this._tube('mountain:' + ridge.from + ':' + ridge.to, path, 1.9, 33.9, '#415447', 'mountainLine');
            if (tube) { tube.parent = parent; tubes.push(tube); }
        }
        if (tubes.length) {
            try {
                const merged = BABYLON.Mesh.MergeMeshes(tubes, true, true);
                if (merged) { merged.parent = parent; merged.name = 'borderMountains'+suffix; merged.isPickable = false; merged.receiveShadows = false; }
            } catch (e) { /* individual tubes stay visible */ }
        }
    },

    _buildCompass() {
        const draw = (name, cx, cz, scale, farMin) => {
            const points = [];
            for (let i = 0; i < 16; i++) {
                const a = i * Math.PI / 8, r = (i % 2 ? 36 : i % 4 ? 90 : 145) * scale;
                points.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r]);
            }
            this._lines(name, [points], 1.5, '#b5ad8c', .52);
            const circle = Array.from({ length: 65 }, (_, i) => [cx + Math.sin(i / 64 * Math.PI * 2) * 105 * scale, cz + Math.cos(i / 64 * Math.PI * 2) * 105 * scale]);
            this._lines(name + 'Circle', [circle], 1.5, '#b5ad8c', .34);
            this._label('N', cx, cz + 183 * scale, 'compass-label', { far: true, farMin });
        };
        const atl = typeof EUMap !== 'undefined' && EUMap.project ? EUMap.project(-23.5, 33.5) : { x: -1645, z: 2220 };
        draw('windrose', atl.x, atl.z, 1.15, 2500);
        const pac = typeof EUMap !== 'undefined' && EUMap.project ? EUMap.project(-140, -32) : { x: -9800, z: -2100 };
        draw('windroseWorld', pac.x, pac.z, 3.4, 8000);
    },

    _label(text, x, z, cls, extra = {}) {
        if (typeof document === 'undefined' || !this._labelRoot || typeof this._labelRoot.appendChild !== 'function') {
            return { el: null, x, z, y: 38, ...extra };
        }
        const el = document.createElement(extra.province ? 'button' : 'div');
        el.className = 'atlas-label ' + cls; el.textContent = text;
        if (extra.province) {
            el.setAttribute('type', 'button'); el.setAttribute('aria-label', 'Город: ' + text);
            el.dataset.province = extra.province;
            el.addEventListener('click', event => {
                const target = /** @type {HTMLElement | null} */ (event.target);
                const flag = target && target.closest ? /** @type {HTMLElement | null} */ (target.closest('[data-city-realm]')) : null;
                event.stopPropagation();
                if (!this._selectCb) return;
                if (flag) this._selectCb({ kind: 'realm', id: flag.dataset.cityRealm });
                else this._selectCb({ kind: 'province', name: extra.province });
            });
            el.addEventListener('keydown', event => {
                const target = /** @type {HTMLElement | null} */ (event.target);
                const flag = target && target.closest ? /** @type {HTMLElement | null} */ (target.closest('[data-city-realm]')) : null;
                const key = /** @type {KeyboardEvent} */ (event).key;
                if (!flag || (key !== 'Enter' && key !== ' ')) return;
                event.preventDefault(); event.stopPropagation();
                if (this._selectCb) this._selectCb({ kind: 'realm', id: flag.dataset.cityRealm });
            });
        }
        this._labelRoot.appendChild(el);
        const rec = { el, x, z, y: 38, ...extra }; this._labels.push(rec); return rec;
    },
    _t(key, fallback) {
        if (typeof EUI18n !== 'undefined' && EUI18n.t) {
            const value = EUI18n.t(key);
            if (value && value !== key) return value;
        }
        return fallback;
    },
    _seaLabel(zoneName) {
        const slug = String(zoneName || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        return this._t('map.sea.' + slug, zoneName);
    },
    _addAtlasLabels() {
        // The browser page loads EUBoardLabels.js before this file; headless
        // tests build the same map without it and must still get their meshes.
        if (typeof EUBoardLabels === 'undefined') return;
        for (const [key, fallback, lon, lat] of [
            ['map.realm.england', 'АНГЛИЯ', -2.3, 53.6], ['map.realm.france', 'ФРАНЦИЯ', 2.2, 46.2],
            ['map.realm.castile', 'КАСТИЛИЯ', -4.4, 40.2], ['map.realm.portugal', 'ПОРТУГАЛИЯ', -8.1, 39.5],
            ['map.realm.hre', 'СВЯЩЕННАЯ РИМСКАЯ ИМПЕРИЯ', 10.4, 51.1], ['map.realm.poland', 'ПОЛЬША', 19.4, 52.3],
            ['map.realm.lithuania', 'ЛИТВА', 27, 54.3], ['map.realm.muscovy', 'МОСКОВИЯ', 39, 57.8],
            ['map.realm.ottomans', 'ОСМАНЫ', 30.2, 39.2], ['map.realm.hungary', 'ВЕНГРИЯ', 20.8, 47.6],
            ['map.realm.sweden', 'ШВЕЦИЯ', 16.7, 61.4], ['map.realm.norway', 'НОРВЕГИЯ', 8, 63.5],
            ['map.realm.morocco', 'МАРОККО', -6.8, 32.5], ['map.realm.mamluks', 'МАМЛЮКИ', 32.2, 31.4],
        ]) {
            const p = EUMap.project(lon, lat);
            this._label(this._t(key, fallback), p.x, p.z, 'realm-label', { far: true, realmLabel: true, i18nKey: key, i18nFallback: fallback });
        }
        for (const [key, fallback, lon, lat] of [
            ['map.continent.north_america', 'СЕВЕРНАЯ АМЕРИКА', -104, 48],
            ['map.continent.south_america', 'ЮЖНАЯ АМЕРИКА', -59, -15],
            ['map.continent.europe', 'ЕВРОПА', 16, 52],
            ['map.continent.africa', 'АФРИКА', 19, 10],
            ['map.continent.asia', 'АЗИЯ', 94, 50],
            ['map.continent.australia', 'АВСТРАЛИЯ', 134, -24],
            ['map.continent.antarctica', 'АНТАРКТИДА', 12, -73],
        ]) {
            const p = EUMap.project(lon, lat);
            this._label(this._t(key, fallback), p.x, p.z, 'continent-label', { far: true, continentLabel: true, i18nKey: key, i18nFallback: fallback, y: 44 });
        }
        // Label all 30 printed Sea Zones (18 European, 12 distant oceans).
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const seaZones = G && typeof G.book === 'function' && G.book().seas && G.book().seas.zones || [];
        if (seaZones.length && this._map && typeof this._map.seaPositionOf === 'function') {
            for (const zone of seaZones) {
                const pos = this._map.seaPositionOf(zone.name);
                if (!pos) continue;
                const distant = !!(typeof EUMap !== 'undefined' && EUMap.DISTANT_SEAS && EUMap.DISTANT_SEAS[zone.name.toLowerCase()]);
                EUBoardLabels.add(this._seaLabel(zone.name), pos.x, pos.z,
                    { seaLabel: true, seaName: zone.name, distant });
            }
        }
        // Distant lands carry no Area inscriptions at all — whether or not the
        // name matches a town (VOLGA keeps just its Волга plaque). The town
        // plaque is the only toponym there.
        for (const [area, p] of Object.entries(this._atlas.areaLabels)) {
            if (p.board && p.board !== 'europe') continue;
            const areaText = typeof EUPresentation.area === 'function' ? EUPresentation.area(area) : area;
            EUBoardLabels.add(areaText, p.x, p.z, { area, areaLabel: true, distant: false });
        }
        for (const p of this._map.provinces) {
            const label = EUBoardLabels.add(EUPresentation.city(p.name), p.x, p.z,
                { province: p.name, area: p.area, capital: !!p.capital, major: !!p.size, gold: !!p.gold });
            EUBoardLabels.setCity(label, p.owner, null);
        }
    },

    /** Printed harbour of a Province: { island, seas[] } or null. */
    _portInfo(name) {
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        if (!G || typeof G.port !== 'function') return null;
        const p = G.port(name, this._map && this._map.year);
        return p ? { island: !!p.island, seas: p.seas || [] } : null;
    },
    _syncCityLabel(label, owner, status) {
        const el = label && label.el;
        if (!el || typeof el.querySelector !== 'function') return;
        const P = EUPresentation;
        const name = P.city(label.province);
        const badges = status ? [
            status.nprManpower ? 'M:' + status.nprManpower : '',
            status.war ? 'W' : '',
            status.occupiedBy ? 'O:' + status.occupiedBy : '',
            status.rebel ? 'R' : status.unrest ? 'U' : '',
            status.overlord || status.vassalRealm ? 'V:' + (status.overlord || '') + ':' + (status.vassalRealm || '') : '',
            status.ally ? 'A:' + status.ally + (status.allyMine ? '*' : '') : '',
        ].filter(Boolean).join('|') : '';
        const key = `${name}#${owner || ''}#${badges}#${!!label.gold}`;
        if (label._cityKey === key) return;
        label._cityKey = key;
        const parts = [];
        // Every badge carries a glossary term: the codex tooltip (1 s hover
        // dwell, the game's own popup — never a native title) explains what the
        // mark means, and data-codex-title names the realm in question.
        if (status) {
            if (status.nprManpower) {
                const tip = this._t('info.nprManpowerToken', 'Жетон +1 к военной мощи малой державы');
                parts.push(`<i class="cb cb-npr-manpower" data-term="npr" data-codex-title="${P.esc(tip)}" title="${P.esc(tip)}" aria-label="${P.esc(tip)}">+${P.esc(status.nprManpower)}${P.icon('reserve')}</i>`);
            }
            if (status.war) parts.push(`<i class="cb cb-war" data-term="act.declareWar" data-codex-title="${P.esc(this._t('info.atWar', 'Война'))}" title="${P.esc(this._t('info.atWar', 'Война'))}">⚔</i>`);
            if (status.occupiedBy) parts.push(`<i class="cb cb-occ" style="--bc:${P.esc(this.colorForRealm(status.occupiedBy))}" data-term="occupation" data-codex-title="${P.esc(this._t('info.occupied', 'Оккупация'))}: ${P.esc(P.realm(status.occupiedBy))}" title="${P.esc(this._t('info.occupied', 'Оккупация'))}: ${P.esc(P.realm(status.occupiedBy))}">⚑</i>`);
            if (status.rebel) parts.push(`<i class="cb cb-unrest" aria-hidden="true" data-term="rebels" data-codex-title="${P.esc(this._t('info.rebel', 'Мятежники'))}" title="${P.esc(this._t('info.rebel', 'Мятежники'))}">${P.icon('fist')}</i>`);
            else if (status.unrest) parts.push(`<i class="cb cb-unrest cb-fire" aria-hidden="true" data-term="unrest" data-codex-title="${P.esc(this._t('info.unrest', 'Беспорядки'))}" title="${P.esc(this._t('info.unrest', 'Беспорядки'))}">${P.icon('flame')}</i>`);
            if (status.overlord) parts.push(`<i class="cb cb-vassal" style="--bc:${P.esc(this.colorForRealm(status.overlord))}" data-term="vassal" data-codex-title="${P.esc(this._t('info.overlord', 'Сюзерен'))}: ${P.esc(P.realm(status.overlord))}" title="${P.esc(this._t('info.overlord', 'Сюзерен'))}: ${P.esc(P.realm(status.overlord))}">♛</i>`);
            if (status.ally) parts.push(`<i class="cb cb-ally${status.allyMine ? ' mine' : ''}" aria-hidden="true" data-no-pick="1" style="--bc:${P.esc(this.colorForRealm(status.ally))}" data-term="${status.allyKind === 'marriage' ? 'marriage' : 'alliance'}" data-codex-title="${P.esc(this._t('info.allies', 'Союзник'))}: ${P.esc(P.realm(status.ally))}" title="${P.esc(this._t('info.allies', 'Союзник'))}: ${P.esc(P.realm(status.ally))}">★</i>`);
        }
        // A vassal town: the suzerain's coat is the 3D banner over the city, so
        // the label carries just the vassal's round medallion badge.
        const pair = typeof P.shieldPair === 'function' ? P.shieldPair(owner, status) : { big: owner, small: null };
        const vassalBadge = pair.big && pair.small
            ? `<span class="city-vassal" data-city-realm="${P.esc(pair.small)}" role="button" tabindex="0" aria-label="${P.esc(P.realm(pair.small))}" data-term="vassal" data-codex-title="${P.esc(this._t('info.vassal', 'Вассал'))}: ${P.esc(P.realm(pair.small))}">${P.shield(pair.small, 'city-vassal-shield')}</span>` : '';
        const coat = !vassalBadge && owner && typeof P.shield === 'function' ? `<span class="city-coat" data-city-realm="${P.esc(owner)}" role="button" tabindex="0" aria-label="${P.esc(P.realm(owner))}" data-map-kind="realm" data-map-id="${P.esc(owner)}" data-map-label="${P.esc(P.realm(owner))}">${P.shield(owner, 'city-shield')}</span>` : '';
        // The harbour is a token set into the town disc on the board (see
        // _buildPortToken); the label carries no port icon.
        el.innerHTML = `${vassalBadge || coat}<span class="city-name">${P.esc(name)}</span>${parts.length ? `<span class="city-badges">${parts.join('')}</span>` : ''}`;
        const hasCoat = !!(coat || vassalBadge);
        if (label._hasCoat !== hasCoat && el.classList && typeof el.classList.toggle === 'function') {
            el.classList.toggle('has-coat', hasCoat);
            label._hasCoat = hasCoat;
        }
    },

    _syncAreaLabel(label, items) {
        const el = label && label.el;
        if (!el || typeof el.querySelector !== 'function') return;
        const P = EUPresentation;
        const name = typeof P.area === 'function' ? P.area(label.area) : label.area;
        // The influence itself is on the board as discs with coats of arms; the
        // plaque names the Area only.
        const list = [];
        const key = `${name}#`;
        if (label._areaKey === key) return;
        label._areaKey = key;
        if (!list.length) {
            el.textContent = name;
            if (label._hasInf && el.classList && typeof el.classList.toggle === 'function') {
                el.classList.toggle('has-inf', false);
                label._hasInf = false;
            }
            return;
        }
        const strip = list.map(i => `<span class="inf-pip${i.mine ? ' mine' : ''}" style="--faction:${P.esc(this.colorForRealm(i.realm))}" title="${P.esc(P.realm(i.realm))}: ${i.value}"><i></i>${i.value}</span>`).join('');
        el.innerHTML = `<span class="area-name">${P.esc(name)}</span><span class="area-inf-strip">${strip}</span>`;
        if (!label._hasInf && el.classList && typeof el.classList.toggle === 'function') {
            el.classList.toggle('has-inf', true);
            label._hasInf = true;
        }
    },

    /** Re-localize every floating 3D map label after an EUI18n language switch. */
    refreshLabels() {
        if (typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels) EUBoardLabels.refreshLanguage();
        this._syncSeatLabels();
        for (const label of this._labels || []) {
            if (!label.el) continue;
            if (label.i18nKey) {
                label.el.textContent = this._t(label.i18nKey, label.i18nFallback || label.el.textContent);
            } else if (label.seaLabel && label.seaName) {
                label.el.textContent = this._seaLabel(label.seaName);
            } else if (label.areaLabel && label.area) {
                label._areaKey = '';
                const areaText = typeof EUPresentation.area === 'function' ? EUPresentation.area(label.area) : label.area;
                if (typeof label.el.querySelector === 'function') this._syncAreaLabel(label, this._areaInfluence && this._areaInfluence.get(String(label.area).toUpperCase()));
                else label.el.textContent = areaText;
            } else if (label.province) {
                label._cityKey = '';
                if (typeof label.el.querySelector === 'function') {
                    const row = this._ownerRows && this._ownerRows.get(label.province);
                    const mp = this._map && this._map.provinceByName && this._map.provinceByName[label.province];
                    const owner = row ? EUPresentation.owner(row) : (mp && mp.owner);
                    this._syncCityLabel(label, owner, this._cityStatus && this._cityStatus.get(label.province));
                } else {
                    label.el.textContent = EUPresentation.city(label.province);
                }
            } else if (label.territoryLabel && label.area) {
                const areaText = typeof EUPresentation.area === 'function' ? EUPresentation.area(label.area) : label.area;
                if (typeof label.el.querySelector === 'function') label.el.innerHTML = this._territoryLabelHtml(label, areaText);
                else label.el.textContent = areaText;
            } else if (label.tradeLabel) {
                const nameEl = label.el.querySelector && label.el.querySelector('.node-name');
                const txt = (typeof EUPresentation.tradeNode === 'function'
                    && (EUPresentation.tradeNode(label.nodeId) || EUPresentation.tradeNode(label.nodeName)))
                    || label.nodeName || '';
                if (nameEl) nameEl.textContent = txt;
                else label.el.textContent = txt;
            }
        }
        if (this._view && typeof this.setTradeState === 'function' && this._tradeNodes && this._tradeNodes.size) {
            this.setTradeState(this._view.trade, this._view.protection, this._view);
        }
        this._lastPose = '';
    },

    /** Assemble live hover/inspector details for a picked Trade Node. */
    tradeNodeInfo(id) {
        const info = this._tradeNodes && this._tradeNodes.get(id);
        if (!info) return null;
        const trade = (this._view && this._view.trade) || {};
        const merchants = (trade.allMerchants || []).filter(m => m.nodeId === id);
        const protection = (this._view && this._view.protection) || {};
        const G = typeof EUGeography !== 'undefined' ? EUGeography : null;
        const zoneRows = (info.zones || []).map(z => {
            const slots = Number(G && G.sea && G.sea(z)?.slots) || 0;
            const row = protection[z] || {};
            const ships = Object.values(row).reduce((s, n) => s + Math.max(0, Number(n || 0)), 0);
            return { zone: z, label: this._seaLabel(z), ships, slots };
        });
        return {
            kind: 'tradeNode', layer: this._layer, id: info.id, name: info.name,
            maritime: info.maritime, distant: info.distant,
            x: info.x, z: info.z, zones: zoneRows, provinces: info.provinces || [],
            merchants, pirates: Number((trade.pirates || {})[id] || 0),
            expanded: (trade.expanded || []).includes(id),
        };
    },

    /** Distant Areas have no selection or hover outline. */
    _areaOutline(area) {
        if (!area || !this._atlas) return null;
        if ((this._colonial && this._colonial.has(area)) || this._atlas.distantPieces?.[area]) return null;
        return this._atlas.areas?.[area] || null;
    },

    _hoverKeyOf(meta) {
        if (!meta) return null;
        meta = this._resolveDistantArea(meta);
        if (!meta) return null;
        if (meta.cityBadge) return `badge:${meta.cityBadge}:${meta.name || ''}`;
        if (meta.kind === 'tradeNode') return 'trade:' + meta.id;
        if (meta.kind === 'navalTarget') return 'naval:' + meta.to;
        if (meta.kind === 'token' && meta.token) { const t = meta.token; return `token:${t.type}:${t.realm}:${t.area}`; }
        const name = typeof meta === 'string' ? meta : meta.kind === 'province' ? meta.name : meta.token && meta.token.province;
        const city = name && this._map && this._map.provinceByName[name];
        return name || (city ? city.area : meta.kind === 'area' ? meta.name : null);
    },
    _cancelHoverDwell(hideShown = false) {
        if (this._hoverTimer) { clearTimeout(this._hoverTimer); this._hoverTimer = null; }
        this._hoverPending = null; this._hoverAnchor = null;
        if (hideShown && this._hoverShownKey) { this._hoverShownKey = null; this._emitHover(null, null); }
    },
    _hoverLeave() { this._cancelHoverDwell(false); },
    // Hover info appears only after the cursor rests ~1s on one target; the box
    // then stays put (sticky) and hides as soon as the cursor moves off again.
    // Sweeping the cursor therefore never rebuilds the info DOM or the ring.
    _hover(meta, event) {
        if (!meta) { this._cancelHoverDwell(true); return; }
        const key = this._hoverKeyOf(meta);
        if (!key) { this._cancelHoverDwell(true); return; }
        const pos = event && Number.isFinite(event.clientX) ? { x: event.clientX, y: event.clientY } : null;
        const a = this._hoverAnchor;
        const near = a && pos && Math.hypot(pos.x - a.x, pos.y - a.y) <= 6;
        if (near && ((this._hoverPending && this._hoverPending.key === key) || this._hoverShownKey === key)) {
            if (this._hoverPending) this._hoverPending.event = event || this._hoverPending.event;
            return;
        }
        // A shown window is sticky: it stays until the HUD watchdog sees the
        // cursor leave its rect (or a fresh dwell replaces it), so the reader
        // can move into the window without losing it.
        this._cancelHoverDwell(false);
        this._hoverPending = { meta, event, key };
        this._hoverAnchor = pos;
        this._hoverTimer = setTimeout(() => {
            this._hoverTimer = null;
            const pending = this._hoverPending; if (!pending) return;
            this._hoverShownKey = pending.key;
            this._emitHover(pending.meta, pending.event);
        }, 1000);
    },
    _emitHover(meta, event) {
        meta = this._resolveDistantArea(meta);
        // A city status badge explains itself: the built-in popup names the
        // mark (and the occupier, for occupation), like every other token.
        if (meta && meta.cityBadge) {
            if (this._hoverCb) this._hoverCb({ kind: 'cityBadge', badge: meta.cityBadge, province: meta.name,
                occupier: meta.badgeRealm || null }, event ? { x: event.clientX, y: event.clientY } : null, null);
            return;
        }
        if (meta && meta.kind === 'tradeNode') {
            const key = 'trade:' + meta.id;
            if (key !== this._hoverName) {
                this._hoverName = key;
                if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
            }
            if (this._hoverCb) this._hoverCb(this.tradeNodeInfo(meta.id), event ? { x: event.clientX, y: event.clientY } : null, null);
            return;
        }
        if (meta && meta.kind === 'navalTarget') {
            const key = 'naval:' + meta.to;
            if (key !== this._hoverName) {
                this._hoverName = key;
                if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
            }
            if (this._hoverCb) this._hoverCb({
                kind: 'navalTarget', to: meta.to, label: this.seaLabel(meta.to),
                slots: meta.slots || 0, battle: !!meta.battle, layer: this._layer,
            }, event ? { x: event.clientX, y: event.clientY } : null, null);
            return;
        }
        if (meta && meta.kind === 'token' && meta.token) {
            const t = meta.token;
            const key = `token:${t.type}:${t.realm}:${t.area}`;
            if (key !== this._hoverName) {
                this._hoverName = key;
                if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
                if (t.type === 'army' && t.area && t.area !== this._selectionArea && this._areaOutline(t.area)) {
                    this._hoverRing = this._lines('hoverArea', this._areaOutline(t.area), 34.7, '#fff1c7', .9);
                }
            }
            if (this._hoverCb) this._hoverCb({
                kind: 'token', token: t,
                areaLabel: t.type === 'navy' ? this.seaLabel(t.area)
                    : (typeof EUPresentation.area === 'function' ? EUPresentation.area(t.area) : t.area),
                layer: this._layer,
            }, event ? { x: event.clientX, y: event.clientY } : null, t.province && this._ownerRows.get(t.province));
            return;
        }
        const name = typeof meta === 'string' ? meta : meta && (meta.kind === 'province' ? meta.name : meta.token && meta.token.province);
        const city = name && this._map.provinceByName[name];
        const area = city ? city.area : meta && meta.kind === 'area' ? meta.name : null;
        const key = name || area || null;
        if (key !== this._hoverName) {
            const prevHover = this._hoverName;
            this._hoverName = key;
            if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
            if (area && area !== this._selectionArea && this._areaOutline(area)) {
                this._hoverRing = this._lines('hoverArea', this._areaOutline(area), 34.7, '#fff1c7', .9);
            }
            if ((key && this._map.provinceByName[key]) || (prevHover && this._map.provinceByName[prevHover])) {
                this._lastPose = '';
            }
        }
        const printed = area && this._map.areaByName[area];
        const info = city ? { ...city, layer: this._layer,
            religion: EUPresentation.areaFaith(area, this._view, city.religion), hreLeft: EUPresentation.leftHre(area, this._view) }
            : area && { kind: 'area', name: area, layer: this._layer, hre: printed?.hre,
                religion: EUPresentation.areaFaith(area, this._view, printed?.religion), hreLeft: EUPresentation.leftHre(area, this._view),
                cities: printed?.provinces || [], offLimits: this._offLimits.has(area) };
        if (this._hoverCb) this._hoverCb(info || null,
            event ? { x: event.clientX, y: event.clientY } : null, name && this._ownerRows.get(name));
    },
    onHover(cb) { this._hoverCb = cb; },
    onSelect(cb) { this._selectCb = cb; },
    selectArea(area, city = null) {
        this._selection = city;
        this._selectionArea = area || null;
        if (this._selectRing) this._selectRing.dispose(); this._selectRing = null;
        if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
        this._hoverName = null;
        this._cancelHoverDwell(true);
        this._lastPose = '';
        const outline = this._areaOutline(area);
        if (!outline) return;
        this._selectRing = this._lines('selectedArea', outline, 35.5, '#ffe5a1');
        const p = city && this._map.provinceByName[city];
        // Distant lands have no selection outline or city medallion.
        const distantCity = p && (this._colonial.has(p.area) || (p.board && p.board !== 'europe'));
        if (p && !distantCity) {
            const ring = BABYLON.MeshBuilder.CreateTorus('selectionMedallion',
                { diameter: (this._cityRadii[city] || 16) * 2 + 12, thickness: 2.5, tessellation: 40 }, this.scene);
            ring.position.set(p.x, 36, p.z); ring.material = this._mat('selectionGold', '#ffe0a0', true); ring.isPickable = false;
            ring.parent = this._selectRing;
        }
    },
    select(name) { this.selectArea(name && this._map.provinceByName[name]?.area, name || null); },

    clearHighlight() {
        const hl = this._highlight;
        if (!hl) return;
        this._highlight = null;
        for (const m of hl.meshes) if (m && !m.isDisposed()) m.dispose();
        for (const mat of hl.mats) if (mat && typeof mat.dispose === 'function') mat.dispose();
        for (const rec of hl.labels) {
            if (rec && rec.el && rec.el.classList) rec.el.classList.remove('flash-highlight');
        }
        this._lastPose = '';
    },

    _makeHighlightMat(name, hex, alpha) {
        const mat = new BABYLON.StandardMaterial(name, this.scene);
        const c = BABYLON.Color3.FromHexString(hex);
        mat.diffuseColor = c; mat.emissiveColor = c;
        mat.specularColor = BABYLON.Color3.Black();
        mat.disableLighting = true;
        mat.alpha = alpha;
        mat.backFaceCulling = false;
        return mat;
    },

    _resolveHighlightTarget(kind, id) {
        if (!this._map || !id) return null;
        const norm = s => String(s || '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
        const key = String(id).trim(), low = key.toLowerCase(), nKey = norm(key);
        const ownerOf = p => {
            const row = this._ownerRows && this._ownerRows.get(p.name);
            if (row && typeof EUPresentation !== 'undefined') return EUPresentation.owner(row);
            return p.owner;
        };
        if (kind === 'realm') {
            const owned = this._map.provinces.filter(p => {
                const o = ownerOf(p);
                return o === key || (o && (o.toLowerCase() === low || norm(o) === nKey));
            });
            const list = owned.length ? owned : this._map.provinces.filter(p => p.owner && (p.owner === key || p.owner.toLowerCase() === low || norm(p.owner) === nKey));
            if (!list.length) return null;
            const areas = new Map();
            for (const p of list) {
                const cur = areas.get(p.area) || { owned: 0, total: 0 };
                cur.owned++; areas.set(p.area, cur);
            }
            for (const p of this._map.provinces) {
                if (areas.has(p.area)) areas.get(p.area).total++;
            }
            return { kind: 'realm', id: key, provinces: list, areas, points: list };
        }
        if (kind === 'area') {
            let areaKey = this._map.areaByName && this._map.areaByName[key] ? key : null;
            if (!areaKey && this._map.areaByName) {
                areaKey = Object.keys(this._map.areaByName).find(k => k.toLowerCase() === low || norm(k) === nKey) || null;
            }
            if (!areaKey && this._atlas && this._atlas.areas) {
                areaKey = Object.keys(this._atlas.areas).find(k => k.toLowerCase() === low || norm(k) === nKey) || null;
            }
            if (!areaKey) return null;
            const provs = this._map.provinces.filter(p => p.area === areaKey);
            const areas = new Map([[areaKey, { owned: provs.length || 1, total: provs.length || 1 }]]);
            const lbl = this._atlas && this._atlas.areaLabels && this._atlas.areaLabels[areaKey];
            const points = provs.length ? provs : (lbl ? [{ x: lbl.x ?? lbl[0], z: lbl.z ?? lbl[1] }] : []);
            return points.length || (this._atlas && this._atlas.areas[areaKey]) ? { kind: 'area', id: areaKey, provinces: provs, areas, points } : null;
        }
        if (kind === 'city') {
            let p = this._map.provinceByName && this._map.provinceByName[key];
            if (!p && this._map.provinces) {
                p = this._map.provinces.find(x => x.name.toLowerCase() === low || norm(x.name) === nKey) || null;
            }
            if (!p) return null;
            return { kind: 'city', id: p.name, provinces: [p], areas: new Map(), softArea: p.area, points: [p] };
        }
        if (kind === 'tradeNode' && this._tradeNodes) {
            let node = this._tradeNodes.get(key) || this._tradeNodes.get(low);
            if (!node) {
                for (const rec of this._tradeNodes.values()) {
                    if (rec.id.toLowerCase() === low || norm(rec.id) === nKey || norm(rec.name) === nKey) { node = rec; break; }
                }
            }
            if (!node) return null;
            return { kind: 'tradeNode', id: node.id, node, provinces: [], areas: new Map(), points: [{ x: node.x, z: node.z }] };
        }
        if (kind === 'sea' && this._map.seaPositionOf) {
            let pos = this._map.seaPositionOf(key);
            if (!pos && this._map.seaPositions) {
                const hit = Object.keys(this._map.seaPositions).find(k => k.toLowerCase() === low || norm(k) === nKey);
                if (hit) pos = this._map.seaPositions[hit];
            }
            if (!pos && this._labels) {
                const l = (typeof EUBoardLabels !== 'undefined' ? EUBoardLabels.labels : []).find(r => r.seaLabel && (norm(r.seaName) === nKey || norm(r.text) === nKey));
                if (l) pos = { x: l.x, z: l.z };
            }
            if (!pos) return null;
            return { kind: 'sea', id: key, sea: pos, provinces: [], areas: new Map(), points: [pos] };
        }
        return null;
    },

    /** Pan the camera to a realm/area/city/tradeNode/sea and visually highlight it for ~3 seconds. */
    highlightEntity(spec) {
        if (!spec || !this.scene || !this._map) return false;
        const candidates = [{ kind: spec.kind, id: spec.id }];
        if (Array.isArray(spec.alt)) candidates.push(...spec.alt);
        else if (typeof spec.alt === 'string' && spec.alt) {
            for (const pair of spec.alt.split('|')) {
                const sep = pair.indexOf(':');
                if (sep > 0) candidates.push({ kind: pair.slice(0, sep), id: pair.slice(sep + 1) });
            }
        }
        let target = null;
        for (const c of candidates) { target = this._resolveHighlightTarget(c.kind, c.id); if (target) break; }
        if (!target) return false;

        this.clearHighlight();
        const meshes = [], mats = [], washes = [], lines = [], rings = [], labels = [];
        const atlasAreas = (this._atlas && this._atlas.areas) || {};
        const atlasTiles = (this._atlas && this._atlas.areaTiles) || {};

        for (const [area, counts] of target.areas) {
            const full = counts.owned >= counts.total;
            const tileData = atlasTiles[area];
            if (tileData && typeof this._surface === 'function') {
                const baseAlpha = full ? 0.38 : 0.22;
                const mat = this._makeHighlightMat('hlWashMat:' + area, '#ffd966', baseAlpha);
                const wash = this._surface('hlWash:' + area, tileData, 34.6, mat);
                if (wash) { wash.isPickable = false; meshes.push(wash); mats.push(mat); washes.push({ mat, base: baseAlpha }); }
                else mat.dispose();
            }
            if (atlasAreas[area]) {
                const border = this._lines('hlBorder:' + area, atlasAreas[area], 37.8, '#fff0a6', 1);
                const glow = this._lines('hlGlow:' + area, atlasAreas[area], 39.6, '#f6b93b', 0.85);
                if (border) { border.isPickable = false; meshes.push(border); lines.push(border); }
                if (glow) { glow.isPickable = false; meshes.push(glow); lines.push(glow); }
            }
        }
        if (target.softArea && atlasAreas[target.softArea]) {
            const soft = this._lines('hlSoft:' + target.softArea, atlasAreas[target.softArea], 36.8, '#ffe082', 0.65);
            if (soft) { soft.isPickable = false; meshes.push(soft); lines.push(soft); }
        }
        if (target.provinces && target.provinces.length) {
            const ringMat = this._makeHighlightMat('hlRingMat', '#ffe680', 0.95);
            mats.push(ringMat);
            const isSingle = target.kind === 'city';
            for (const p of target.provinces) {
                const r = (this._cityRadii && this._cityRadii[p.name]) || 16;
                const ring = BABYLON.MeshBuilder.CreateTorus('hlCity:' + p.name,
                    { diameter: r * 2 + (isSingle ? 38 : 26), thickness: isSingle ? 6.5 : 4.8, tessellation: 36 }, this.scene);
                ring.position.set(p.x, 38.5, p.z); ring.material = ringMat; ring.isPickable = false;
                meshes.push(ring); rings.push({ mesh: ring, baseScale: 1 });
                if (isSingle) {
                    const outer = BABYLON.MeshBuilder.CreateTorus('hlCityOuter:' + p.name,
                        { diameter: r * 2 + 86, thickness: 4, tessellation: 40 }, this.scene);
                    outer.position.set(p.x, 39.5, p.z); outer.material = ringMat; outer.isPickable = false;
                    meshes.push(outer); rings.push({ mesh: outer, baseScale: 1, outer: true });
                }
            }
        }
        if (target.node || target.sea) {
            const pt = target.node || target.sea;
            const distant = !!(target.node && target.node.distant) || Math.abs(pt.x) > 3800 || Math.abs(pt.z) > 2700;
            const diam = target.node ? ((target.node.radius || 50) * 2.5 + 36) : (distant ? 520 : 280);
            const y = target.node ? ((target.node.baseY || 12) + 8) : 14;
            const ringMat = this._makeHighlightMat('hlNodeMat', '#ffe680', 0.95);
            mats.push(ringMat);
            const inner = BABYLON.MeshBuilder.CreateTorus('hlSpot', { diameter: diam, thickness: distant ? 16 : 9, tessellation: 44 }, this.scene);
            inner.position.set(pt.x, y, pt.z); inner.material = ringMat; inner.isPickable = false;
            const outer = BABYLON.MeshBuilder.CreateTorus('hlSpotOuter', { diameter: diam * 1.48, thickness: distant ? 10 : 5.5, tessellation: 44 }, this.scene);
            outer.position.set(pt.x, y + 1, pt.z); outer.material = ringMat; outer.isPickable = false;
            meshes.push(inner, outer);
            rings.push({ mesh: inner, baseScale: 1 }, { mesh: outer, baseScale: 1, outer: true });
        }

        // Glow matching floating labels while highlight is active.
        const provSet = new Set((target.provinces || []).map(p => p.name));
        for (const rec of [...(this._labels || []), ...(typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels || [])]) {
            if (!rec) continue;
            const match = (rec.province && provSet.has(rec.province))
                || (rec.areaLabel && target.areas.has(rec.area))
                || (rec.tradeLabel && target.node && rec === target.node.labelRec);
            if (match) { if (rec.el && rec.el.classList) rec.el.classList.add('flash-highlight'); labels.push(rec); }
        }

        // Compute bounding frame and focus camera smoothly.
        const pts = target.points && target.points.length ? target.points : [];
        if (pts.length && typeof this.focus === 'function') {
            let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
            for (const p of pts) {
                if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
                if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
            }
            const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
            const span = Math.max(maxX - minX, maxZ - minZ);
            const minR = target.kind === 'city' ? 2100 : target.kind === 'area' ? 2600 : 2800;
            const radius = Math.max(minR, Math.min(9200, span * 1.55 + 1500));
            this.focus(cx, cz, radius);
        }
        this._highlight = { t: 0, duration: Number(spec.duration) || 3.2, meshes, mats, washes, lines, rings, labels, labelSet: new Set(labels), kind: target.kind, id: target.id };
        this._lastPose = '';
        return true;
    },

    seaLabel(name) {
        const s = String(name || '');
        if (/^port:/i.test(s)) {
            const city = typeof EUPresentation !== 'undefined' ? EUPresentation.city(s.slice(5)) : s.slice(5);
            return `${city} (${this._t('info.port', 'порт')})`;
        }
        return this._seaLabel(s);
    },
    tradeNodesList() {
        return this._tradeNodes ? [...this._tradeNodes.values()] : [];
    },
    setTargetCursor(kind) {
        if (this._canvas) {
            this._canvas.classList.toggle('targeting', !!kind);
            this._canvas.classList.toggle('targeting-naval', kind === 'naval');
        }
        if (this._labelRoot && this._labelRoot.classList) {
            this._labelRoot.classList.toggle('targeting-naval', kind === 'naval');
            this._labelRoot.classList.toggle('targeting-march', kind === 'march');
        }
    },
    setCanAct(on) {
        this._canAct = !!on;
        for (const rec of this._tokens || []) this._refreshStandard(rec);
    },
    selectToken(area, type = 'army') {
        this._selectedTokenKey = area ? `${type}:${area}` : null;
        for (const rec of this._tokens || []) this._refreshStandard(rec);
    },

    showMoveTargets(names, source, opts = {}) {
        (this._moveMarks || []).forEach(mesh => mesh.dispose()); this._moveMarks = [];
        this._pulseMeshes = (this._pulseMeshes || []).filter(m => !m.isDisposed());
        this._movePreview = !!opts.preview;
        this._moveNames = new Set(names || []);
        this._lastPose = '';
        const preview = this._movePreview;
        const paths = [], color = preview ? '#e2cf98' : '#ffe07a';
        const seenAreas = new Set();
        for (const name of names || []) {
            // A Territory has no printed Province: its own disc is the mark.
            const spot = this._map.provinceByName[name] ? null : this._distantPosition(name);
            const p = this._map.provinceByName[name] || (spot && { name, area: name, x: spot.x, z: spot.z });
            if (!p) continue;
            if (!seenAreas.has(p.area)) {
                seenAreas.add(p.area);
                const outline = this._lines('march:' + name, this._atlas.areas[p.area] || [], 36.2, color, preview ? .58 : .98);
                if (outline) this._moveMarks.push(outline);
            }
            const ring = BABYLON.MeshBuilder.CreateTorus('marchDestination', { diameter: preview ? 54 : 74, thickness: preview ? 2.5 : 4.8, tessellation: 32 }, this.scene);
            ring.position.set(p.x, 36.5, p.z);
            ring.material = this._mat(preview ? 'marchGoldPreview' : 'marchGold', color, true);
            ring.material.alpha = preview ? .55 : .95;
            ring.isPickable = !preview;
            if (!preview) {
                ring.metadata = opts.provinceTargets && !spot ? { kind: 'eventProvince', name: p.name } : { kind: 'area', name: p.area };
                this._pulseMeshes.push(ring);
            }
            this._moveMarks.push(ring);
            if (source) {
                const midX = (source.x + p.x) * .5, midZ = (source.z + p.z) * .5;
                paths.push([
                    new BABYLON.Vector3(source.x, 45, source.z),
                    new BABYLON.Vector3(midX, preview ? 58 : 76, midZ),
                    new BABYLON.Vector3(p.x, 45, p.z),
                ]);
            }
        }
        if (paths.length) {
            const lines = BABYLON.MeshBuilder.CreateLineSystem('marchRoutes', { lines: paths, useVertexAlpha: true }, this.scene);
            lines.color = BABYLON.Color3.FromHexString(color); lines.alpha = preview ? .38 : .85; lines.isPickable = false;
            this._moveMarks.push(lines);
        }
        this._lastPose = '';
    },

    /** Places the player has already picked for a pending target: a green ring
     * on a city, a green Area outline. Independent of the highlight set, so the
     * picks stay visible while the rest of the targets still pulse. */
    setPickedMarks(items = []) {
        (this._pickedMarks || []).forEach(mesh => mesh.dispose()); this._pickedMarks = [];
        if (!this.scene || !this._map) return;
        const color = '#6fdc8a', seen = new Set();
        for (const item of items || []) {
            const key = item.kind + ':' + item.name;
            if (!item.name || seen.has(key)) continue;
            seen.add(key);
            if (item.kind === 'area') {
                const outline = this._lines('picked:' + key, this._atlas.areas[item.name] || [], 37.5, color, .95);
                if (outline) this._pickedMarks.push(outline);
                continue;
            }
            const p = this._map.provinceByName[item.name];
            if (!p) continue;
            const ring = BABYLON.MeshBuilder.CreateTorus('pickedTarget', { diameter: 92, thickness: 6, tessellation: 32 }, this.scene);
            ring.position.set(p.x, 37.5, p.z);
            ring.material = this._mat('pickedGreen', color, true);
            ring.material.alpha = .95;
            ring.isPickable = false;
            this._pickedMarks.push(ring);
        }
    },

    showNavalTargets(targets, source, opts = {}) {
        (this._navalMarks || []).forEach(mesh => mesh.dispose()); this._navalMarks = [];
        for (const lbl of this._navalLabels || []) if (lbl.el && lbl.el.remove) lbl.el.remove();
        this._navalLabels = [];
        this._pulseMeshes = (this._pulseMeshes || []).filter(m => !m.isDisposed());
        const list = Array.isArray(targets) ? targets : [];
        if (!list.length || !this.scene || !this._map) { this._lastPose = ''; return; }
        const preview = !!opts.preview;
        const color = preview ? '#7ec3d6' : '#7ae8ff';
        const paths = [];
        const srcPos = source && Number.isFinite(source.x) ? source
            : source && typeof source === 'string' ? this._navalPointOf(source) : null;
        for (const item of list) {
            const to = item.to || item;
            const pos = this._navalPointOf(to);
            if (!pos) continue;
            const isPort = /^port:/i.test(String(to));
            const y = isPort ? 37 : 12;
            const ring = BABYLON.MeshBuilder.CreateTorus('navalDest:' + to, {
                diameter: preview ? (isPort ? 50 : 95) : (isPort ? 66 : 132),
                thickness: preview ? 3 : 5.5, tessellation: 32,
            }, this.scene);
            ring.position.set(pos.x, y, pos.z);
            ring.material = this._mat(item.battle ? 'navalBattle' : preview ? 'navalPreview' : 'navalActive', item.battle ? '#f08a6c' : color, true);
            ring.material.alpha = preview ? .5 : .95;
            ring.isPickable = !preview;
            if (!preview) {
                ring.metadata = { kind: 'navalTarget', to, slots: item.slots || 0, battle: !!item.battle };
                const disc = BABYLON.MeshBuilder.CreateCylinder('navalHit:' + to, { diameter: isPort ? 78 : 160, height: 3, tessellation: 20 }, this.scene);
                disc.position.set(pos.x, y, pos.z); disc.isVisible = false; disc.isPickable = true;
                disc.metadata = ring.metadata;
                this._navalMarks.push(disc);
                this._pulseMeshes.push(ring);
                if (typeof document !== 'undefined' && this._labelRoot && typeof this._labelRoot.appendChild === 'function') {
                    const el = document.createElement('button');
                    el.type = 'button';
                    el.className = 'atlas-label naval-target-label' + (item.battle ? ' battle' : '');
                    el.textContent = this.seaLabel(to) + (item.slots > 0 ? ' · ⚓' : '') + (item.battle ? ' ⚔' : '');
                    el.addEventListener('click', ev => { ev.stopPropagation(); if (this._selectCb) this._selectCb({ kind: 'navalTarget', to, slots: item.slots || 0, battle: !!item.battle }); });
                    this._labelRoot.appendChild(el);
                    this._navalLabels.push({ el, x: pos.x, z: pos.z, y: y + 14 });
                }
            }
            this._navalMarks.push(ring);
            if (srcPos) {
                paths.push([
                    new BABYLON.Vector3(srcPos.x, 20, srcPos.z),
                    new BABYLON.Vector3((srcPos.x + pos.x) * .5, preview ? 42 : 68, (srcPos.z + pos.z) * .5),
                    new BABYLON.Vector3(pos.x, y + 6, pos.z),
                ]);
            }
        }
        if (paths.length) {
            const lines = BABYLON.MeshBuilder.CreateLineSystem('navalRoutes', { lines: paths, useVertexAlpha: true }, this.scene);
            lines.color = BABYLON.Color3.FromHexString(color); lines.alpha = preview ? .38 : .85; lines.isPickable = false;
            this._navalMarks.push(lines);
        }
        this._lastPose = '';
    },
    _navalPointOf(where) {
        const s = String(where || '');
        if (/^port:/i.test(s)) {
            const name = s.slice(5);
            const area = (this._atlas?.territories || []).find(t => String(t.name).toUpperCase() === name.toUpperCase());
            return this._map.provinceByName[name] || (area && this._distantPosition(area.name)) || null;
        }
        return (this._map.seaPositionOf && this._map.seaPositionOf(s)) || this._map.areaPositionByName?.[s] || null;
    },

    /** Miniature style of a Realm: the Islamic Realms of the south and east
     *  (Ottomans, Mamluks, Maghreb, the Hordes, Persia…) field the Middle Eastern
     *  army and fleet pieces; everyone else the European soldier and ship. */
    _modelStyle(realmId) {
        const id = String(realmId || '').toLowerCase();
        if (!id) return 'west';
        if (this._realmFaith && this._realmFaith[id] !== undefined) return this._realmFaith[id] === 'muslim' ? 'east' : 'west';
        const rows = typeof EU_DATA !== 'undefined' && EU_DATA.realms && Array.isArray(EU_DATA.realms.realms) ? EU_DATA.realms.realms : [];
        const row = rows.find(r => r && String(r.id).toLowerCase() === id);
        const faiths = row ? [row.religion1444, row.religion1618].map(v => String(v || '').toLowerCase()) : [];
        return faiths.includes('muslim') ? 'east' : 'west';
    },
    _modelKey(t) { if (t.type === 'rebels') return 'rebels'; return (t.type === 'navy' ? 'navy' : 'army') + (this._modelStyle(t.realm) === 'east' ? ':east' : ''); },
    _loadModelTemplate(type) {
        if (this._modelTemplates[type]) return Promise.resolve(this._modelTemplates[type]);
        if (this._modelLoads[type]) return this._modelLoads[type];
        const url = { rebels: 'assets/eu/models/rebel-meeple.obj', navy: 'assets/eu/models/fleet.obj', 'navy:east': 'assets/eu/models/fleet-east.obj', 'army:east': 'assets/eu/models/infantry-east.obj' }[type] || 'assets/eu/models/infantry.obj';
        this._modelLoads[type] = BABYLON.SceneLoader.ImportMeshAsync('', '', url, this.scene).then(result => {
            const meshes = result.meshes.filter(m => m.getTotalVertices() > 0);
            let min = new BABYLON.Vector3(Infinity, Infinity, Infinity), max = new BABYLON.Vector3(-Infinity, -Infinity, -Infinity);
            for (const mesh of meshes) {
                mesh.computeWorldMatrix(true); const b = mesh.getBoundingInfo().boundingBox;
                min = BABYLON.Vector3.Minimize(min, b.minimumWorld); max = BABYLON.Vector3.Maximize(max, b.maximumWorld);
                mesh.setEnabled(false); mesh.isPickable = false;
            }
            return this._modelTemplates[type] = { meshes, min, max };
        }).catch(error => { console.warn('EU: используется резервная миниатюра', error); return null; });
        return this._modelLoads[type];
    },

    _attachModel(rec) {
        this._loadModelTemplate(this._modelKey(rec.meta)).then(template => {
            if (!template || rec.root.isDisposed()) return;
            const { min, max } = template;
            const scale = (rec.meta.type === 'navy' ? 150 : 125) / Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
            const holder = new BABYLON.TransformNode('miniatureModel', this.scene); holder.parent = rec.root;
            holder.scaling.setAll(scale);
            holder.position.set(-(min.x + max.x) * .5 * scale, 9 - min.y * scale, -(min.z + max.z) * .5 * scale);
            const material = rec.meta.type === 'rebels' ? this._mat('rebelWood', '#302c2b') : this._mat('miniatureIvory', '#ebdcc0'); material.specularColor = new BABYLON.Color3(.3, .26, .19); material.specularPower = 45;
            for (const source of template.meshes) {
                const mesh = source.clone('unit:' + rec.key, holder, true);
                mesh.setEnabled(true); mesh.isVisible = true; mesh.isPickable = true;
                mesh.material = material; mesh.metadata = { kind: 'token', token: rec.meta };
                this.shadow.addShadowCaster(mesh); mesh.receiveShadows = true;
            }
            rec.fallback.setEnabled(false); rec.modelRoot = holder;
        });
    },

    _spawnToken(t, key) {
        const root = new BABYLON.TransformNode('unit:' + key, this.scene), offset = this._tokenOffset(t);
        root.position.set(t.x + offset.x, t.type === 'navy' ? 4 : 34, t.z + offset.z);
        const dark = this._mat('baseDark', '#263b39'), enamel = this._mat('enamel:' + t.realm, this.colorForRealm(t.realm));
        const base = BABYLON.MeshBuilder.CreateCylinder('miniatureBase', { diameter: 82, height: 8, tessellation: 32 }, this.scene);
        base.material = dark; base.position.y = 4; base.parent = root;
        const rim = BABYLON.MeshBuilder.CreateTorus('factionRim', { diameter: 75, thickness: 5, tessellation: 32 }, this.scene);
        rim.position.y = 8; rim.material = enamel; rim.parent = root;
        const fallback = BABYLON.MeshBuilder.CreateCylinder('unitPawn', { diameterTop: 18, diameterBottom: 35, height: 65, tessellation: 10 }, this.scene);
        fallback.position.y = 40; fallback.parent = root; fallback.material = t.type === 'rebels' ? this._mat('rebelWood', '#302c2b') : this._mat('pawnIvory', '#e5d5b3');
        const flagpole = BABYLON.MeshBuilder.CreateCylinder('standardPole', { diameter: 3, height: 130, tessellation: 6 }, this.scene);
        flagpole.position.set(38, 69, 0); flagpole.parent = root; flagpole.material = dark;
        const flag = BABYLON.MeshBuilder.CreateBox('factionStandard', { width: 43, height: 27, depth: 3 }, this.scene);
        flag.position.set(58, 120, 0); flag.parent = root; flag.material = enamel;
        for (const mesh of root.getChildMeshes()) { mesh.metadata = { kind: 'token', token: t }; this.shadow.addShadowCaster(mesh); }
        const el = document.createElement('button'); el.type = 'button'; el.className = 'army-standard';
        el.style.setProperty('--faction', this.colorForRealm(t.realm));
        this._labelRoot.appendChild(el);
        const rec = { key, root, fallback, modelRoot: null, meta: t, label: el };
        el.addEventListener('click', event => { event.stopPropagation(); if (this._selectCb) this._selectCb({ kind: 'token', token: rec.meta }); });
        el.addEventListener('mouseenter', event => this._hover({ kind: 'token', token: rec.meta }, event));
        el.addEventListener('mousemove', event => this._hover({ kind: 'token', token: rec.meta }, event));
        el.addEventListener('mouseleave', () => this._hoverLeave());
        this._refreshStandard(rec); this._scaleUnitForOverview(rec); this._attachModel(rec); return rec;
    },

    _armyMapPoint(where, realm) {
        const area = String(where || '').toUpperCase();
        const candidates = (this._map?.provinces || []).filter(p => String(p.area).toUpperCase() === area);
        const p = candidates.find(p => this._ownerRows.get(p.name)?.owner === realm && p.capital)
            || candidates.find(p => this._ownerRows.get(p.name)?.owner === realm) || candidates[0];
        const territory = !p && (this._atlas?.territories || []).find(t => String(t.name).toUpperCase() === area);
        const point = p ? this._armyProvinceAnchor(p) : territory;
        return point ? { x: point.x, z: point.z, province: p?.name || null } : null;
    },
    _armyProvinceAnchor(province) {
        const atlas = this._atlas;
        if (this._armyAnchorAtlas !== atlas) { this._armyAnchorAtlas = atlas; this._armyAnchors = new Map(); }
        if (this._armyAnchors.has(province.name)) return this._armyAnchors.get(province.name);
        const rings = atlas?.provinces?.[province.name]?.rings;
        if (!rings?.length || typeof EUMap === 'undefined' || !EUMap._insideRings) return { x: province.x, z: province.z };
        // Use the largest land polygon, not the city icon (often a coastal port).
        // A grid-search pole of inaccessibility stays inside even concave tiles.
        const area = ring => Math.abs(ring.reduce((sum, pt, i) => { const next = ring[(i + 1) % ring.length]; return sum + pt[0] * next[1] - next[0] * pt[1]; }, 0));
        const ring = rings.reduce((best, r) => area(r) > area(best) ? r : best, rings[0]);
        const xs = ring.map(pt => pt[0]), zs = ring.map(pt => pt[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
        let point = null, best = -1;
        for (let i = 0; i <= 24; i++) for (let j = 0; j <= 24; j++) {
            const x = minX + (maxX - minX) * i / 24, z = minZ + (maxZ - minZ) * j / 24;
            if (!EUMap._insideRings(rings, x, z)) continue;
            let distance = Infinity;
            for (const r of rings) for (let k = 0; k < r.length; k++) {
                const a = r[k], b = r[(k + 1) % r.length], dx = b[0] - a[0], dz = b[1] - a[1];
                const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
                distance = Math.min(distance, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
            }
            if (distance > best) { best = distance; point = { x, z }; }
        }
        point ||= { x: province.x, z: province.z };
        this._armyAnchors.set(province.name, point); return point;
    },
    _tokenOffset(t) { return t.type === 'navy' ? { x: -35, z: -30 } : { x: 0, z: 0 }; },
    _isDistantUnit(t) {
        const raw = String(t?.area || '').replace(/^port:/i, '').toUpperCase();
        const p = t?.province && this._map?.provinceByName?.[t.province];
        if (p?.board && p.board !== 'europe') return true;
        if (this._colonial?.has(raw) || (this._atlas?.territories || []).some(a => String(a.name).toUpperCase() === raw)) return true;
        const seas = typeof EUMap !== 'undefined' && EUMap.DISTANT_SEAS;
        return !!(t?.type === 'navy' && seas && Object.hasOwn(seas, raw.toLowerCase()));
    },
    _scaleUnitForOverview(rec) {
        if (!rec?.root) return;
        const scale = this._schematic && this._isDistantUnit(rec.meta) ? DISTANT_UNIT_OVERVIEW_SCALE : 1;
        rec.root.scaling.setAll(scale);
    },
    /** The standard reads the composition: every Unit kind with its count and
     *  the leader's banner dice — for every Realm's Army and Fleet alike. */
    _standardHtml(t) {
        const P = EUPresentation, parts = [];
        if (t.type === 'rebels') return `${P.icon('fist')}<b>${P.esc(t.count)}</b>`;
        const names = { infantry: 'Пехота', cavalry: 'Кавалерия', artillery: 'Артиллерия', lightShip: 'Лёгкие корабли', heavyShip: 'Тяжёлые корабли', galley: 'Галеры' };
        const icons = { infantry: 'infantry', cavalry: 'cavalry', artillery: 'artillery', lightShip: 'ship', heavyShip: 'heavyShip', galley: 'galley' };
        const kinds = t.type === 'navy' ? ['lightShip', 'heavyShip', 'galley'] : ['infantry', 'cavalry', 'artillery'];
        const units = t.units || {};
        for (const k of kinds) {
            const n = Number(units[k]) || 0;
            if (n > 0) parts.push(`<span class="st-unit" title="${P.esc(names[k])}: ${n}">${P.icon(icons[k])}<b>${n}</b></span>`);
        }
        if (!parts.length) parts.push(`${P.icon(t.type === 'navy' ? 'ship' : 'swords')}<b>${t.type === 'navy' ? (t.count ?? 0) : (t.strength ?? 0)}</b>`);
        if (t.leader && t.leader.dice) {
            const kind = t.leader.kind === 'any' ? 'dice' : (icons[t.leader.kind] || 'dice');
            parts.push(`<span class="st-leader" title="${P.esc((t.leader.name ? t.leader.name + ': ' : '') + '+' + t.leader.dice + ' кубика боя')}">${P.icon('dice')}<b>+${t.leader.dice}</b>${t.leader.kind && t.leader.kind !== 'infantry' ? P.icon(kind) : ''}</span>`);
        }
        return parts.join('');
    },
    _refreshStandard(rec) {
        const t = rec.meta;
        rec.label.innerHTML = this._standardHtml(t);
        rec.label.title = t.type === 'rebels' ? `${this._t('info.rebel', 'Мятежники')} · ${EUPresentation.area(t.area)} · ${t.count}` : `${EUPresentation.realm(t.realm)} · ${t.type === 'navy' ? 'Флот' : 'Войско'} · ${t.type === 'navy' ? this.seaLabel(t.area) : EUPresentation.area(t.area)}`;
        rec.label.setAttribute('aria-label', rec.label.title + ' · сила ' + (t.strength || t.count || 0));
        rec.label.classList.toggle('mine', !!t.mine);
        rec.label.classList.toggle('navy', t.type === 'navy');
        rec.label.classList.toggle('selected', this._selectedTokenKey === `${t.type}:${t.area}`);
        rec.label.classList.toggle('can-act', !!(t.mine && this._canAct));
    },

    applyView(view) {
        if (!view) return;
        this._view = view;
        this._lobby = view.phase === 'lobby';
        this._realmFaith = Object.fromEntries(Object.values(view.mats || {}).filter(m => m && m.id && m.religion).map(m => [String(m.id).toLowerCase(), String(m.religion).toLowerCase()]));
        this._labelRoot.classList.toggle('in-lobby', this._lobby);
        this._ownerRows = new Map((view.sieges && view.sieges.provinces || []).map(p => [p.name, p]));
        // The table can grow or shrink a town (Develop actions, events): the
        // house miniatures follow the live sizes, not the printed atlas.
        this._syncTownModels();
        this._offLimits = new Set(view.scenarioLobby && view.scenarioLobby.offLimitsAreas || []);
        if (this._lobby && this._preview) for (const a of this._preview.offLimits) this._offLimits.add(a);
        this._refreshClosedSeas(this._lobby && this._preview ? [...this._preview.offLimitsSeas || []] : (view.scenarioLobby && view.scenarioLobby.offLimitsSeas || []));
        this._refreshClosedLand();
        this._syncColonyTowns();
        if (this._previewDirty || this._lobby !== this._previewWasLobby) {
            // A new preview (or leaving the lobby) re-tints every printed town.
            this._previewDirty = false; this._previewWasLobby = this._lobby;
            for (const p of this._map && this._map.provinces || []) if (!this._ownerRows.has(p.name)) this.setProvinceOwner(p.name, p.owner);
            // Town miniatures (walls, roofs, rims, islands) stay on the lobby
            // board; only the coloured pads are limited to the Realms at the table.
            for (const m of this._cityParts || []) if (m && typeof m.setEnabled === 'function') m.setEnabled(!this._schematic);
        }
        for (const [name, row] of this._ownerRows) {
            this.setProvinceOwner(name, EUPresentation.owner(row));
            const p = this._map.provinceByName[name];
            if (p && row.occupiedBy && !this._occupationMarks.has(name)) {
                const radius = (this._cityRadii[name] || 16) + 4;
                const circle = Array.from({ length: 33 }, (_, i) => [p.x + Math.cos(i / 32 * Math.PI * 2) * radius, p.z + Math.sin(i / 32 * Math.PI * 2) * radius]);
                const mark = this._lines('occupied:' + name, [circle], 38, '#b95135');
                if (mark) this._occupationMarks.set(name, mark);
            }
        }
        for (const [name, mark] of this._occupationMarks) if (!this._ownerRows.get(name)?.occupiedBy) {
            mark.dispose(); this._occupationMarks.delete(name);
        }
        for (const area of Object.keys(this._areaTiles)) this._refreshArea(area);
        this._refreshHre();
        this._refreshTradeTokens();
        const mySeat = view.you && view.you.seat;
        const myMat = mySeat != null && view.mats ? view.mats[mySeat] : null;
        const myId = myMat && myMat.id || null;
        const infByArea = new Map();
        const townState = new Map();
        const vassalOf = new Map();
        const myAllies = new Set((myMat && myMat.alliances) || (view.diplo && view.diplo.alliances) || []);
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            const byArea = new Map();
            for (const inf of mat.influence || []) {
                if (!inf || !inf.area || !(Number(inf.value) > 0)) continue;
                const up = String(inf.area).toUpperCase();
                byArea.set(up, (byArea.get(up) || 0) + Number(inf.value));
            }
            for (const [up, value] of byArea) {
                let arr = infByArea.get(up);
                if (!arr) { arr = []; infByArea.set(up, arr); }
                arr.push({ realm: mat.id, value, mine: mat.id === myId });
            }
            for (const tw of mat.towns || []) {
                if (tw && tw.name) townState.set(tw.name, tw);
            }
            for (const v of mat.vassals || []) {
                if (v && v.realm) vassalOf.set(v.realm, mat.id);
                if (v && v.name) townState.set(v.name, { ...v, overlord: mat.id });
            }
        }
        for (const arr of infByArea.values()) arr.sort((a, b) => (b.mine - a.mine) || (b.value - a.value) || a.realm.localeCompare(b.realm));
        for (const [npr, ov] of Object.entries(view.nprOverlords || {})) if (ov) vassalOf.set(npr, ov);
        const enemyRealms = new Set();
        // Realms with a seat at the table: their alliances and wars are printed
        // once in the roster line (EUHud), not on every one of their town plates.
        // Neutral towns keep their ally chip as it was — ours among them.
        const prRealms = new Set(Object.values(view.mats || {}).filter(Boolean).map(m => m.id));
        const activeWarPairs = new Set();
        for (const w of (view.diplo && view.diplo.wars) || []) {
            if (!w || w.ended || !w.attacker || !w.defender) continue;
            activeWarPairs.add([w.attacker, w.defender].sort().join('|'));
            if (myId && (w.attacker === myId || w.defender === myId)) enemyRealms.add(w.attacker === myId ? w.defender : w.attacker);
        }
        this._syncSiegeLadders(view, activeWarPairs);
        for (const e of (view.npr && view.npr.enemies) || []) if (e && e.id) enemyRealms.add(e.id);
        const nprAllies = new Map();
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            for (const a of mat.alliances || []) {
                const aid = a && typeof a === 'object' ? a.realm : a;
                if (aid && aid !== mat.id) {
                    if (!nprAllies.has(aid) || mat.id === myId) nprAllies.set(aid, mat.id);
                    if (!nprAllies.has(mat.id) || aid === myId) nprAllies.set(mat.id, aid);
                }
            }
        }
        if (Array.isArray(view.nprAllies)) {
            for (const entry of view.nprAllies) {
                if (entry && entry.realm && entry.bot && (!nprAllies.has(entry.realm) || entry.bot === myId)) {
                    nprAllies.set(entry.realm, entry.bot);
                }
            }
        }
        // Marriages and alliances are distinct relationships on the plaque.
        const nprMarriages = new Map();
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            for (const m of mat.marriages || []) {
                const other = m && typeof m === 'object' ? m.realm : m;
                if (other && (!nprMarriages.has(other) || mat.id === myId)) nprMarriages.set(other, mat.id);
            }
        }
        const nprUnrest = view.nprUnrest || {};
        const nprUnrestSet = new Set();
        for (const [rid, list] of Object.entries(nprUnrest)) {
            if (Array.isArray(list)) for (const town of list) nprUnrestSet.add(rid + '|' + String(town).toLowerCase());
        }
        const cityStatus = new Map();
        this._areaInfluence = infByArea;
        const claimsByArea = new Map();
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            for (const area of mat.claims || []) {
                const up = String(area).toUpperCase();
                if (!claimsByArea.has(up)) claimsByArea.set(up, []);
                claimsByArea.get(up).push({ realm: mat.id, mine: mat.id === myId });
            }
        }
        const coresByArea = new Map();
        for (const mat of Object.values(view.mats || {})) {
            if (!mat || !mat.id) continue;
            for (const area of mat.cores || []) {
                const up = String(area).toUpperCase();
                if (!coresByArea.has(up)) coresByArea.set(up, []);
                coresByArea.get(up).push({ realm: mat.id, mine: mat.id === myId });
            }
        }
        this._areaCores = coresByArea;
        this._areaClaims = claimsByArea;
        this._refreshInfluenceTokens(infByArea, claimsByArea);
        this._cityStatus = cityStatus;
        for (const label of [...this._labels, ...(typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels || [])]) {
            if (!label.el && !label.province && !label.areaLabel) continue;
            if (label.el) label.el.classList.toggle('off-limits', this._offLimits.has(label.area));
            if (label.areaLabel && label.area) {
                this._syncAreaLabel(label, infByArea.get(String(label.area).toUpperCase()));
            } else if (label.province) {
                const row = this._ownerRows.get(label.province);
                const owner = row ? EUPresentation.owner(row) : this._map.provinceByName[label.province].owner;
                const tw = townState.get(label.province);
                const alliance = owner && !prRealms.has(owner) ? (myAllies.has(owner) ? myId : (nprAllies.get(owner) || null)) : null;
                const marriage = owner && !prRealms.has(owner) ? nprMarriages.get(owner) : null;
                const ally = alliance || marriage || null;
                // A vassal Town's row owner is its overlord — suppress the
                // self-pair (Muscovy reading as its own vassal).
                const overlordFound = (tw && tw.overlord) || (owner ? (vassalOf.has(owner) ? vassalOf.get(owner) : (typeof EUPresentation.overlordOf === 'function' ? EUPresentation.overlordOf(view, owner) : null)) : null);
                const overlord = overlordFound && overlordFound !== owner ? overlordFound : null;
                const vassalRealm = tw && tw.overlord && tw.realm !== tw.overlord ? tw.realm : null;
                const st = {
                    nprManpower: Math.max(0, Number(view.nprManpower?.[label.province]) || 0),
                    war: !!(owner && !prRealms.has(owner) && enemyRealms.has(owner)),
                    occupiedBy: (row && row.occupiedBy) || (tw && tw.occupiedBy) || null,
                    unrest: row?.occupationUnrest ?? !!((row && row.unrest) || (tw && tw.unrest) || (owner && nprUnrestSet.has(owner + '|' + label.province.toLowerCase()))),
                    rebel: !!((row && row.rebel) || (tw && tw.rebel)),
                    overlord,
                    vassalRealm,
                    ally,
                    allyKind: alliance ? 'alliance' : marriage ? 'marriage' : null,
                    allyMine: !!(ally && ally === myId),
                };
                const shown = this._displayOwnerOf(label.province, owner);
                if (st.nprManpower || st.war || st.occupiedBy || st.unrest || st.rebel || st.overlord || st.vassalRealm || st.ally) cityStatus.set(label.province, st);
                if (label.el) label.el.style.setProperty('--city-owner', this.colorForRealm(shown));
                if (label.el && label.el.classList && typeof label.el.classList.toggle === 'function') {
                    label.el.classList.toggle('inactive', shown === 'inactive');
                    // The lobby board names only the towns of the Realms at the
                    // table: every town of a Realm that is not playing stays unnamed.
                    label.el.classList.toggle('lobby-hidden', !!(this._lobby && (!this._preview || shown === 'inactive' || !this._preview.realms.has(shown))));
                }
                if (label.el) this._syncCityLabel(label, shown === 'inactive' ? null : shown, cityStatus.get(label.province) || null);
                else EUBoardLabels.setCity(label, shown === 'inactive' ? null : shown, cityStatus.get(label.province) || null);
            }
        }
        this._syncCityResourceTokens(view);
        const tokens = [];
        for (const army of view.sieges && view.sieges.armies || []) {
            const point = this._armyMapPoint(army.where, army.realm);
            if (!point) continue;
            tokens.push({ type: 'army', realm: army.realm, province: point.province, area: army.where,
                x: point.x, z: point.z, strength: army.strength, mine: army.mine, units: army.units || null, leader: army.leader || null });
        }
        for (const [area, count] of Object.entries(view.rebels?.unitsByArea || {})) {
            if (!(count > 0) || this._offLimits.has(area)) continue;
            const point = this._armyMapPoint(area, null) || this._map.areaPositionByName?.[area];
            if (point) tokens.push({ type: 'rebels', realm: 'rebels', area, province: point.province || null,
                x: point.x, z: point.z, count, strength: count, mine: false });
        }
        // Separate opposing armies that share exactly the same board anchor.
        // Sort by realm so positions do not jump when the server changes order.
        const groups = new Map();
        for (const token of tokens) {
            const key = `${token.x}:${token.z}`;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(token);
        }
        for (const group of groups.values()) if (group.length > 1) {
            group.sort((a, b) => String(a.realm).localeCompare(String(b.realm)));
            group.forEach((token, i) => { token.x += (i - (group.length - 1) / 2) * 125; });
        }
        for (const mat of Object.values(view.mats || {})) for (const fleet of mat.armies || []) {
            const ships = (fleet.units || []).filter(u => ['lightShip', 'heavyShip', 'galley'].includes(u.type));
            if (!ships.length) continue;
            const where = String(fleet.where || '');
            const port = /^port:/i.test(where) && this._map.provinceByName[where.slice(5)];
            const point = this._navalPointOf(where);
            if (!point) continue;
            const units = {}; for (const u of ships) units[u.type] = (units[u.type] || 0) + Number(u.count || 0);
            const adm = mat.admiral || mat.general, dm = adm && adm.dice ? /^(\d+)\s+(.*)$/.exec(String(adm.dice)) : null;
            const navalDice = dm && (mat.admiral || /naval|any|choice/.test(dm[2].toLowerCase())) ? Number(dm[1]) : 0;
            tokens.push({ type: 'navy', realm: mat.id, province: port && port.name || null, area: where,
                x: point.x, z: point.z, mine: (view.seats || []).some(s => s.you && s.realm === mat.id),
                count: ships.reduce((n, u) => n + Number(u.count || 0), 0), units,
                leader: navalDice ? { name: adm.name || '', dice: navalDice, kind: 'any' } : null });
        }
        const previous = this._tokens.slice(), used = new Set(), next = [];
        for (const t of tokens) {
            const options = previous.filter(r => !used.has(r) && r.meta.type === t.type && r.meta.realm === t.realm);
            let rec = options.find(r => r.meta.area === t.area) || (t.type !== 'rebels' && options[0]);
            if (!rec) rec = this._spawnToken(t, `${t.type}:${t.realm}:${t.area}`);
            else {
                used.add(rec);
                const moved = rec.meta.x !== t.x || rec.meta.z !== t.z;
                rec.meta = t;
                rec.root.getChildMeshes().forEach(mesh => { mesh.metadata = { kind: 'token', token: t }; });
                if (moved) this.moveTokenTo(rec, t.x, t.z);
                this._refreshStandard(rec);
                this._scaleUnitForOverview(rec);
            }
            next.push(rec);
        }
        for (const rec of previous) if (!used.has(rec)) {
            this._moving = this._moving.filter(move => move.rec !== rec);
            rec.root.dispose(); rec.label.remove();
        }
        this._tokens = next;
        this._lastPose = '';
    },

    setProvinceOwner(name, realm) {
        const p = this._map.provinceByName[name], radius = this._cityRadii[name];
        if (!p || !radius) return;
        this._syncDistantOverviewCity(name, realm);
        realm = this._displayOwnerOf(name, realm);
        const closed = this._offLimits.has(p.area), key = closed ? 'closed' : realm || 'neutral';
        let template = this._cityTemplates[key];
        if (!template) {
            template = BABYLON.MeshBuilder.CreateCylinder('cityTemplate:' + key,
                { diameter: 1, height: 2, tessellation: 24 }, this.scene);
            template.material = this._mat('cityOwner:' + key, closed ? '#69756a' : this.colorForRealm(realm), true);
            template.isVisible = false; template.isPickable = false;
            this._cityTemplates[key] = template;
        }
        // Instance by enamel: hundreds of towns remain individually pickable
        // without hundreds of separate copies of the same cylinder geometry.
        // The lobby board draws only the towns of the Realms at the table.
        const visible = !(this._lobby && this._preview && (realm === 'inactive' || !realm));
        const old = this._tiles[name];
        if (old && old.sourceMesh === template) { old.isVisible = visible; if (this._portTokens && this._portTokens[name]) this._portTokens[name].isVisible = visible && !(p.board && p.board !== 'europe'); return; }
        if (old) old.dispose();
        const pad = template.createInstance('city:' + name);
        pad.position.set(p.x, 36, p.z); pad.scaling.set(radius * 1.72, 1, radius * 1.72);
        pad.isPickable = true; pad.metadata = { kind: 'province', name };
        pad.setEnabled(!this._schematic && !(p.board && p.board !== 'europe')); pad.isVisible = visible;
        this._tiles[name] = pad;
        if (this._portTokens && this._portTokens[name]) this._portTokens[name].isVisible = visible && !(p.board && p.board !== 'europe');
    },
    clearTokens() {
        for (const rec of this._tokens) { rec.root.dispose(); rec.label.remove(); }
        this._tokens = []; this._moving = [];
    },
    moveTokenTo(rec, x, z) {
        this._moving = this._moving.filter(move => move.rec !== rec);
        const offset = this._tokenOffset(rec.meta);
        const to = new BABYLON.Vector3(x + offset.x, rec.meta.type === 'navy' ? 4 : 34, z + offset.z);
        if (this._reducedMotion) rec.root.position.copyFrom(to);
        else this._moving.push({ rec, from: rec.root.position.clone(), to, t: 0 });
    },
    moveToken(token, province) { const p = this._map.provinceByName[province]; if (p && token._rec) this.moveTokenTo(token._rec, p.x, p.z); },

    onCancel(fn) { this._cancelCb = fn; },
    /** Frame `points` ([x, z]) inside a screen rectangle `rect` ({left, top,
     *  right, bottom} in CSS px) with the real camera projection: the lobby
     *  panels cover both sides of the screen, so the theatre is fitted into the
     *  window they leave open, not into the whole canvas. Returns the pose. */
    fitPoints(points, rect, beta = .5, anchor = { x: .5, y: .5 }) {
        const cam = this.camera;
        if (!cam || !points || !points.length) return null;
        const canvas = typeof this.engine?.getRenderingCanvas === 'function' ? this.engine.getRenderingCanvas() : null;
        const cw = canvas && canvas.clientWidth || (typeof window !== 'undefined' && window.innerWidth) || 1920;
        const ch = canvas && canvas.clientHeight || (typeof window !== 'undefined' && window.innerHeight) || 1080;
        const box = { left: Math.max(0, rect?.left ?? 0), top: Math.max(0, rect?.top ?? 0), right: Math.min(cw, rect?.right ?? cw), bottom: Math.min(ch, rect?.bottom ?? ch) };
        if (box.right - box.left < 80 || box.bottom - box.top < 80) return null;
        // Where the theatre's centre lands inside the window (fractions of its
        // width/height): the eye rests left of the window's middle, so the
        // lobby puts the Realms there and leaves the rest of the map as context.
        // `anchor.px`/`anchor.py` name the point in CSS pixels; `anchor.x`/`.y`
        // are fractions of the window. Either way it stays inside the window.
        const clampX = v => Math.min(box.right - 40, Math.max(box.left + 40, v)), clampY = v => Math.min(box.bottom - 40, Math.max(box.top + 40, v));
        const ax = clampX(anchor && typeof anchor.px === 'number' ? anchor.px : box.left + (box.right - box.left) * (anchor && typeof anchor.x === 'number' ? anchor.x : .5));
        const ay = clampY(anchor && typeof anchor.py === 'number' ? anchor.py : box.top + (box.bottom - box.top) * (anchor && typeof anchor.y === 'number' ? anchor.y : .5));
        const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
        let cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
        const canProject = typeof BABYLON !== 'undefined' && BABYLON.Vector3 && typeof cam.getViewMatrix === 'function' && typeof cam.getProjectionMatrix === 'function';
        const fovTan = Math.tan((cam.fov || .68) / 2);
        if (!canProject) {
            const needW = Math.max(...xs) - Math.min(...xs) + 700, needH = (Math.max(...zs) - Math.min(...zs)) * Math.max(.35, Math.cos(beta)) + 700;
            const freeW = (box.right - box.left) / cw, freeH = (box.bottom - box.top) / ch;
            const aspect = cw / ch;
            const radius = Math.max(cam.lowerRadiusLimit || 700, Math.min(cam.upperRadiusLimit || 29000, Math.max(needW / (2 * fovTan * aspect * freeW), needH / (2 * fovTan * freeH))));
            const viewW = radius * 2 * fovTan * aspect, viewH = radius * 2 * fovTan / Math.max(.35, Math.cos(beta));
            const hw = needW / viewW * cw / 2, hh = needH / viewH * ch / 2;
            const gx = Math.min(Math.max(ax, box.left + hw), box.right - hw), gy = Math.min(Math.max(ay, box.top + hh), box.bottom - hh);
            return { x: cx - viewW * (gx / cw - .5), z: cz + viewH * (gy / ch - .5), radius, beta };
        }
        const saved = { target: cam.target.clone(), radius: cam.radius, beta: cam.beta };
        // A stale render size (before the first layout) would skew the aspect.
        if (typeof this.engine.resize === 'function' && (Math.abs(this.engine.getRenderWidth() / this.engine.getRenderHeight() - cw / ch) > .01)) this.engine.resize();
        const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight();
        const sx = cw / w, sy = ch / h;
        const projectAll = (tx, tz, radius) => {
            cam.target.set(tx, 25, tz); cam.radius = radius; cam.beta = beta;
            const view = cam.getViewMatrix(true), proj = cam.getProjectionMatrix(true);
            const m = view.multiply(proj), vp = cam.viewport.toGlobal(w, h);
            let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity, behind = false;
            for (const [x, z] of points) {
                const q = BABYLON.Vector3.Project(new BABYLON.Vector3(x, 38, z), BABYLON.Matrix.Identity(), m, vp);
                if (!(q.z > 0 && q.z < 1)) behind = true;
                const px = q.x * sx, py = q.y * sy;
                l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
            }
            return { l, t, r, b, behind };
        };
        const pad = 36;
        const fits = (bb) => !bb.behind && bb.l >= box.left + pad && bb.r <= box.right - pad && bb.t >= box.top + pad && bb.b <= box.bottom - pad;
        // The box's centre goes to the anchor when it can; a wide theatre is
        // slid along until it lies inside the window (the window, not the
        // anchor, bounds the zoom).
        const goal = (bb) => {
            const hw = (bb.r - bb.l) / 2, hh = (bb.b - bb.t) / 2;
            return { x: Math.min(Math.max(ax, box.left + pad + hw), box.right - pad - hw), y: Math.min(Math.max(ay, box.top + pad + hh), box.bottom - pad - hh) };
        };
        const centre = (radius) => {
            // Move the target until the projected box sits on its goal point.
            for (let i = 0; i < 4; i++) {
                const bb = projectAll(cx, cz, radius), g = goal(bb);
                const dx = g.x - (bb.l + bb.r) / 2, dy = g.y - (bb.t + bb.b) / 2;
                if (Math.abs(dx) < 1 && Math.abs(dy) < 1) break;
                // Screen x grows with world x; screen y grows as world z falls
                // (the camera looks up the map from the south).
                const perPxX = radius * 2 * fovTan * (cw / ch) / cw, perPxY = perPxX / Math.max(.35, Math.cos(beta));
                cx -= dx * perPxX; cz += dy * perPxY;
            }
            return projectAll(cx, cz, radius);
        };
        let lo = cam.lowerRadiusLimit || 700, hi = cam.upperRadiusLimit || 29000;
        if (!fits(centre(hi))) lo = hi;
        for (let i = 0; i < 18 && hi - lo > 25; i++) {
            const mid = (lo + hi) / 2;
            if (fits(centre(mid))) hi = mid; else lo = mid;
        }
        centre(hi);
        cam.target.copyFrom(saved.target); cam.radius = saved.radius; cam.beta = saved.beta;
        return { x: cx, z: cz, radius: hi, beta };
    },
    focus(x, z, radius, beta) {
        if (!this.camera) return;
        this._stopInertia();
        const to = new BABYLON.Vector3(x, 25, z);
        const b1 = typeof beta === 'number' ? beta : this.camera.beta;
        if (this._reducedMotion) {
            this.camera.target.copyFrom(to);
            if (radius) this.camera.radius = radius;
            this.camera.beta = b1;
            return;
        }
        // Same destination as the flight under way: keep flying, do not restart.
        const cur = this._focusTween;
        if (cur && cur.to && Math.abs(cur.to.x - to.x) < 1 && Math.abs(cur.to.z - to.z) < 1 && Math.abs(cur.r1 - (radius || cur.r1)) < 1 && Math.abs(cur.b1 - b1) < 1e-4) return;
        this._focusTween = {
            from: this.camera.target.clone(), to,
            r0: this.camera.radius, r1: radius || this.camera.radius,
            b0: this.camera.beta, b1, t: 0,
        };
    },
    zoomBy(factor) {
        this._focusTween = null; this._stopInertia();
        this.camera.radius = Math.max(this.camera.lowerRadiusLimit, Math.min(this.camera.upperRadiusLimit, this.camera.radius * factor));
    },
    resetView() {
        this._worldMode = false; this._syncPanSpeed();
        const home = this._homeView;
        if (!home) { this.focus(980, 3670, 5200, .50); return; }
        this.camera.alpha = home.alpha;
        this.focus(home.target.x, home.target.z, home.radius, home.beta);
    },
    // A replaced board (the HRE & Italy map) flies to its own theatre: the
    // open Areas frame the camera, and that pose becomes the home view so
    // resetView keeps returning to it for the rest of the session.
    frameTheatre(points) {
        if (!points || !points.length || typeof this.fitPoints !== 'function' || !this.camera) return false;
        const pose = this.fitPoints(points, null, .5);
        if (!pose) return false;
        this.camera.target.set(pose.x, 25, pose.z);
        this._homeView = { alpha: this.camera.alpha, beta: pose.beta, radius: pose.radius, target: this.camera.target.clone() };
        this.focus(pose.x, pose.z, pose.radius, pose.beta);
        return true;
    },
    setLayer(layer) {
        if (!Object.hasOwn(EUPresentation.mapLayers, layer)) return false;
        this._layer = layer; this._political = layer === 'political';
        this._sharedBorders?.setEnabled(layer !== 'religion');
        const isTrade = layer === 'trade';
        if (this._tradeRoot) {
            this._tradeRoot.setEnabled(isTrade);
            if (isTrade) this._refreshTradeTokens();
        }
        if (this._seaBoundaryMat) this._seaBoundaryMat.alpha = isTrade ? .84 : .55;
        if (this._seaBoundaryLine) this._seaBoundaryLine.alpha = isTrade ? .94 : SEA_BOUNDARY_WIDTH;
        for (const area of Object.keys(this._areaTiles)) this._refreshArea(area);
        this._refreshDistantPaint();
        this._refreshHre();
        if (this._hreRoot) this._hreRoot.setEnabled(layer === 'hre');
        if (this._influenceRoot) this._influenceRoot.setEnabled(layer === 'political');
        this._lastPose = '';
        return true;
    },
    // Relief is no longer a mode: the ground shading carries it, so both settings
    // keep the political wash.
    setPolitical(on) { return this.setLayer('political'); },
    _syncPanSpeed() {
        // Babylon 9 uses movement.panSpeed for the input-map pan handler;
        // the legacy panningSensibility setting does not affect that path.
        if (this.camera?.movement) this.camera.movement.panSpeed = this._worldMode || this.camera.radius >= 9000 ? 3.5 : 1;
    },
    setWorldMode(on) {
        this._worldMode = !!on; this._syncPanSpeed();
        this._schematic = !!on;
        if (on) {
            // Frame the entire unified world map (Americas left, Europe/Africa
            // centred, Asia/Australia right, Antarctica at the bottom).
            const frame = this._atlas && this._atlas.projection && this._atlas.projection.frame;
            const cx = frame ? (frame[0] + frame[2]) / 2 : 0;
            const cz = frame ? (frame[1] + frame[3]) / 2 : 0;
            this.focus(cx, cz, WORLD_RADIUS, .12);
        } else this.resetView();
        this._applySchematic();
    },
    toggleTilt() { this.camera.beta = this.camera.beta < .2 ? .52 : .08; },
    setLabels(on) { this._labelsOn = on; this._lastPose = ''; },
    resize() { if (this.engine) { this.engine.resize(); this._lastPose = ''; } if (typeof this._onResize === 'function') this._onResize(); },
    onResize(fn) { this._onResize = fn; },
    /** Put the camera straight on a pose: no tween, the next frame is the final one. */
    jumpTo(x, z, radius, beta) {
        if (!this.camera) return;
        this._focusTween = null; this._stopInertia();
        this.camera.target.set(x, 25, z);
        if (radius) this.camera.radius = Math.max(this.camera.lowerRadiusLimit || 700, Math.min(this.camera.upperRadiusLimit || 29000, radius));
        if (typeof beta === 'number') this.camera.beta = beta;
        if (this.scene && typeof this.scene.updateTransformMatrix === 'function') { this.camera.getViewMatrix(true); this.camera.getProjectionMatrix(true); this.scene.updateTransformMatrix(true); }
    },
    /** Project with the camera at `pose` ({x, z, radius, beta}) without drawing
     *  a frame: the pose is tried, measured and the camera put back. */
    projectAt(pose, points, y = 38) {
        const cam = this.camera;
        if (!cam || !this.scene || typeof this.scene.updateTransformMatrix !== 'function') return null;
        const keep = { x: cam.target.x, z: cam.target.z, radius: cam.radius, beta: cam.beta };
        const tween = this._focusTween;
        this.jumpTo(pose.x, pose.z, pose.radius, pose.beta);
        const out = points.map(([x, z]) => this.project(x, z, y));
        this.jumpTo(keep.x, keep.z, keep.radius, keep.beta);
        this._focusTween = tween;
        return out;
    },
    project(x, z, y = 38) {
        const w = this.engine.getRenderWidth(), h = this.engine.getRenderHeight();
        const p = BABYLON.Vector3.Project(new BABYLON.Vector3(x, y, z), BABYLON.Matrix.Identity(),
            this.scene.getTransformMatrix(), this.camera.viewport.toGlobal(w, h));
        const canvas = this.engine.getRenderingCanvas();
        return { x: p.x * canvas.clientWidth / w, y: p.y * canvas.clientHeight / h, visible: p.z > 0 && p.z < 1 };
    },

    _updateLabels() {
        const cam = this.camera;
        // A .01-radian cache step is several screen pixels at atlas scale.
        // Reuse labels only for an identical pose, never a rounded one.
        const pose = [cam.alpha, cam.beta, cam.radius, cam.target.x, cam.target.y, cam.target.z,
            cam.fov, this.engine.getRenderWidth(), this.engine.getRenderHeight()].join(':');
        if (pose === this._lastPose && !this._moving.length && !(typeof EUBoardLabels !== 'undefined' && EUBoardLabels.dirty)) return;
        this._lastPose = pose;
        if (typeof EUBoardLabels !== 'undefined' && EUBoardLabels.labels) EUBoardLabels.update();
        const width = this._labelRoot.clientWidth, height = this._labelRoot.clientHeight;
        // Broad-phase grid: collision results are identical to the old linear
        // scan, but labels only compare against rectangles in nearby cells.
        const occupied = new Map(), cellSize = 96;
        const cellsFor = rect => {
            const cells = [];
            for (let x = Math.floor(rect[0] / cellSize); x <= Math.floor(rect[2] / cellSize); x++)
                for (let y = Math.floor(rect[1] / cellSize); y <= Math.floor(rect[3] / cellSize); y++) cells.push(x + ':' + y);
            return cells;
        };
        const occupy = rect => {
            for (const key of cellsFor(rect)) {
                let cell = occupied.get(key);
                if (!cell) occupied.set(key, cell = []);
                cell.push(rect);
            }
        };
        const collides = rect => cellsFor(rect).some(key => (occupied.get(key) || []).some(r =>
            rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1]));
        // Selected/marching cities win over passive labels, and armies win over all.
        for (const rec of this._tokens) {
            const p = this.project(rec.root.position.x, rec.root.position.z, rec.root.position.y + 145 * rec.root.scaling.y);
            const visible = p.visible && p.x > 25 && p.x < width - 25 && p.y > 70 && p.y < height - 65;
            rec.label.hidden = !visible;
            if (visible) {
                rec.label.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
                occupy([p.x - 30, p.y - 40, p.x + 30, p.y + 15]);
            }
        }
        // Seat signatures (lobby only): screen-space plaques over the
        // capitals of the Realms at the table and of the DNPRs in play.
        if (this._preview && this._lobby && this._labelRoot && !(this._seatLabels && this._seatLabels.size))
            this._syncSeatLabels();
        if (this._seatLabels && this._seatLabels.size) {
            for (const rec of this._seatLabels.values()) {
                if (!rec.p) { rec.el.style.display = 'none'; continue; }
                const p = this.project(rec.p.x, rec.p.z, 50);
                const visible = p.visible && p.x > 30 && p.x < width - 30 && p.y > 40 && p.y < height - 30;
                rec.el.style.display = visible ? '' : 'none';
                if (visible) rec.el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-130%)`;
            }
        }
        // Lobby: the capital of a Realm at the table is always named, above any
        // zoom level, schema or collision with other labels.
        const lobbyTown = (r) => !!(this._lobby && this._preview && r.province && this._preview.capitals && this._preview.capitals.has(r.province));
        const priority = r => r.province && lobbyTown(r) ? 7
                : r.province && (r.province === this._selection || r.province === this._hoverName) ? 6
                : this._moveNames.has(r.province) ? 5
                : r.areaLabel && r.area === this._selectionArea ? 4
                : r.tradeLabel && this._layer === 'trade' ? (r.hasMerchants || r.hasPirates ? 3.8 : r.distant ? 3.55 : 3.4)
                : r.province && this._selectionArea && r.area === this._selectionArea ? 3.2
                : r.seaLinkLabel ? 2.8
                : r.capital ? 2.55
                : r.continentLabel ? 2.35
                : r.seaLabel ? (this._layer === 'trade' ? 2.25 : 2.1)
                : r.areaLabel ? (r.distant ? 1.85 : 2)
                : r.major ? 1.65
                : r.territoryLabel ? 1.55
                : r.far ? 1 : 0;
        // Priorities depend on interaction, not camera pose. Avoid sorting on
        // every camera frame while still detecting all membership/priority changes.
        const priorities = this._labels.map(priority);
        const previous = this._labelSortCache;
        let labels;
        if (previous && previous.source.length === this._labels.length && this._labels.every((r, i) => r === previous.source[i] && priorities[i] === previous.priorities[i])) labels = previous.labels;
        else {
            labels = this._labels.map((label, i) => ({ label, priority: priorities[i], i })).sort((a, b) => b.priority - a.priority || a.i - b.i).map(x => x.label);
            this._labelSortCache = { source: this._labels.slice(), priorities, labels };
        }
        const hasMove = this._moveNames.size > 0;
        for (const label of labels) {
            if (!label.el) continue;
            const hovered = !!(label.province && label.province === this._hoverName);
            const inSelArea = !!(label.province && this._selectionArea && label.area === this._selectionArea);
            const flashed = !!(this._highlight && this._highlight.labelSet && this._highlight.labelSet.has(label));
            const pinned = lobbyTown(label);
            const important = !!(pinned || flashed || label.province && label.province === this._selection || this._moveNames.has(label.province)
                || hovered || label.areaLabel && label.area === this._selectionArea);
            const isTrade = this._layer === 'trade';
            const lod = label.tradeLabel ? (isTrade && (label.distant || label.hasMerchants || label.hasPirates || cam.radius < 15500))
                : label.continentLabel ? cam.radius >= 8800
                : label.seaLinkLabel ? cam.radius >= 3800
                : label.seaLabel ? (label.distant ? cam.radius >= 3200 : cam.radius < (isTrade ? 12500 : 10200))
                : label.territoryLabel ? cam.radius < 24500
                : label.islandLabel ? cam.radius < 2200
                : label.areaLabel ? (label.distant ? cam.radius < 13500 : (this._schematic ? cam.radius < 8600 : cam.radius < 4800))
                : label.realmLabel ? (cam.radius > 4300 && cam.radius < 11800)
                : label.far ? cam.radius > (label.farMin || 4300)
                : label.capital ? cam.radius < (this._lobby ? 7400 : 5600)
                : label.major ? (inSelArea ? cam.radius < 5800 : cam.radius < 4200)
                : (inSelArea ? cam.radius < 4600 : cam.radius < 2300);
            // Labels excluded by zoom/layer cannot participate in collisions.
            // Do not project them; keep all later state/class updates intact.
            const eligible = this._labelsOn && !(label.realmLabel && ['religion', 'hre'].includes(this._layer))
                && !(this._schematic && label.province && !pinned) && (lod || important) && !(this._lobby && !label.province);
            const p = eligible ? this.project(label.x, label.z, label.y) : { visible: false, x: 0, y: 0 };
            let show = eligible && p.visible && p.x > 35 && p.x < width - 35 && p.y > 75 && p.y < height - 75;
            // The lobby is a clean board: no Area, sea, continent, territory or
            // Realm names at all — only the towns of the Realms at the table,
            // whatever the label's cached state says.
            if (show && this._lobby && !label.province) show = false;
            if (show && label.province && this._lobby) {
                const row = this._ownerRows && this._ownerRows.get(label.province);
                const owner = row ? EUPresentation.owner(row) : (this._map && this._map.provinceByName[label.province] || {}).owner;
                const shown = this._preview ? this._displayOwnerOf(label.province, owner) : null;
                // No Scenario preview yet, or a town of a Realm not at the table: no name.
                if (!this._preview || !shown || shown === 'inactive' || !this._preview.realms.has(shown)) show = false;
            }
            if (show) {
                const textLen = (label.el.textContent || '').length;
                const chipPad = label.tradeLabel ? 18 + (label.merchantCount || 0) * 17 + (label.hasPirates ? 20 : 0) : 0;
                const charW = label.far ? 6.2 : label.areaLabel ? 6.4 : label.capital ? 6.6 : label.major ? 5.8 : 5.2;
                const padX = label.province ? (label.capital ? 14 : 6) : 10;
                const w = label.territoryLabel ? textLen * 6 + 26
                    : label.seaLinkLabel ? textLen * 5.4 + 16
                    : Math.min(label.areaLabel ? 190 : 270, textLen * charW) + padX + chipPad;
                const h = label.territoryLabel || label.seaLinkLabel ? 22
                    : label.areaLabel ? 30
                    : label.province ? (label.capital ? 24 : 20) : 26;
                const rect = [p.x - w / 2, p.y + 7, p.x + w / 2, p.y + h];
                if (!important && collides(rect)) show = false;
                else occupy(rect);
                label.el.style.transform = `translate(${p.x}px,${p.y + 8}px) translateX(-50%)`;
            }
            label.el.hidden = !show;
            if (label.province && !!label._pinned !== pinned) { label._pinned = pinned; label.el.classList.toggle('lobby-capital', pinned); }
            label.el.classList.toggle('selected', important && !(pinned && !flashed && !hovered && label.province !== this._selection));
            if (label.province) {
                const dimmed = hasMove && !this._moveNames.has(label.province) && label.province !== this._selection;
                if (!!label._hovered !== hovered) { label._hovered = hovered; label.el.classList.toggle('hovered', hovered); }
                if (!!label._dimmed !== dimmed) { label._dimmed = dimmed; label.el.classList.toggle('dimmed', dimmed); }
            }
        }
        for (const n of this._navalLabels || []) {
            if (!n.el) continue;
            const p = this.project(n.x, n.z, n.y);
            const show = p.visible && p.x > 30 && p.x < width - 30 && p.y > 70 && p.y < height - 70;
            n.el.hidden = !show;
            if (show) n.el.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
        }
    },

    update(dt) {
        this._syncPanSpeed();
        this._time += dt;
        if (!this._reducedMotion && this._pulseMeshes && this._pulseMeshes.length) {
            const s = 1 + Math.sin(this._time * 4.2) * 0.1;
            for (let i = this._pulseMeshes.length - 1; i >= 0; i--) {
                const m = this._pulseMeshes[i];
                if (!m || m.isDisposed()) { this._pulseMeshes.splice(i, 1); continue; }
                m.scaling.set(s, 1, s);
            }
        }
        if (this._highlight) {
            const hl = this._highlight;
            hl.t += dt;
            if (hl.t >= hl.duration) {
                this.clearHighlight();
            } else {
                const fadeIn = Math.min(1, hl.t / 0.2);
                const fadeOut = Math.min(1, (hl.duration - hl.t) / 0.75);
                const env = fadeIn * fadeOut;
                const pulse = this._reducedMotion ? 1 : (0.68 + 0.32 * Math.sin(hl.t * 7.5));
                for (const w of hl.washes) w.mat.alpha = w.base * env * pulse;
                for (const ln of hl.lines) if (ln && !ln.isDisposed() && 'alpha' in ln) ln.alpha = env * (0.65 + 0.35 * pulse);
                for (const r of hl.rings) {
                    if (!r.mesh || r.mesh.isDisposed()) continue;
                    const sc = this._reducedMotion ? 1 : (r.outer ? (1 + ((hl.t * 1.1) % 1) * 0.55) : (1 + Math.sin(hl.t * 7.5) * 0.16));
                    r.mesh.scaling.set(sc, 1, sc);
                    if (r.mesh.material) r.mesh.material.alpha = env * 0.95;
                }
            }
        }
        if (this._focusTween) {
            const t = this._focusTween; t.t = Math.min(1, t.t + dt * 2.4);
            const e = 1 - Math.pow(1 - t.t, 3);
            this.camera.target.copyFrom(BABYLON.Vector3.Lerp(t.from, t.to, e));
            this.camera.radius = t.r0 + (t.r1 - t.r0) * e;
            if (typeof t.b0 === 'number' && typeof t.b1 === 'number') this.camera.beta = t.b0 + (t.b1 - t.b0) * e;
            if (t.t === 1) this._focusTween = null;
        }
        for (let i = this._moving.length - 1; i >= 0; i--) {
            const m = this._moving[i]; m.t = Math.min(1, m.t + dt * 1.5);
            const e = m.t * m.t * (3 - 2 * m.t);
            m.rec.root.position.copyFrom(BABYLON.Vector3.Lerp(m.from, m.to, e));
            m.rec.root.position.y += Math.sin(m.t * Math.PI) * 28;
            if (m.t === 1) this._moving.splice(i, 1);
        }
        // Keep the full unified world atlas within reach after a long pan.
        const wx = this._map && this._map.bounds ? this._map.bounds.x : 12600;
        const wz = this._map && this._map.bounds ? this._map.bounds.z : 8100;
        this.camera.target.x = Math.max(-wx, Math.min(wx, this.camera.target.x));
        this.camera.target.z = Math.max(-wz, Math.min(wz, this.camera.target.z));
        // Past the schematic threshold the town miniatures give way to Areas and
        // armies; zooming back in restores them without a mode switch.
        const radius = this._focusTween ? this._focusTween.r1 : this.camera.radius;
        // The lobby frames a whole theatre from a little further out and keeps
        // the drawn board (towns, coats of arms) rather than the schematic one.
        // The lobby board keeps its town miniatures at any lobby zoom.
        const schematic = this._worldMode || (!(this._lobby && this._preview) && radius >= SCHEMATIC_RADIUS);
        if (schematic !== this._schematic) { this._schematic = schematic; this._applySchematic(); }
    },
    /** Observe actual frame intervals only while the local camera moves. */
    observePerformance(now, visible = true) {
        const q = this._quality, cam = this.camera;
        if (!q || !cam || !cam.target || !Number.isFinite(now)) return;
        const pose = [cam.alpha, cam.beta, cam.radius, cam.target.x, cam.target.y, cam.target.z].join(':');
        if (!visible) {
            q.lastNow = null; q.lastPose = null; q.started = now;
            q.sampleMs = q.frames = q.slow = q.fastMs = 0;
            return;
        }
        if (q.started == null) q.started = now;
        const elapsed = q.lastNow == null ? 0 : now - q.lastNow;
        const moving = q.lastPose != null && pose !== q.lastPose;
        q.lastNow = now; q.lastPose = pose;
        // Background tabs, page startup and long stalls are not GPU benchmarks.
        if (elapsed <= 0 || elapsed > 1000) { q.sampleMs = q.frames = q.slow = q.fastMs = 0; return; }
        if (!moving) {
            if (now - q.lastMotion > 10000) q.sampleMs = q.frames = q.slow = q.fastMs = 0;
            return;
        }
        q.lastMotion = now;
        // Restore one step only after sustained smooth camera motion. The long
        // recovery window and cooldown prevent oscillation on marginal devices.
        q.fastMs = elapsed <= 28 ? (q.fastMs || 0) + elapsed : 0;
        if (q.level > 0 && q.fastMs >= 12000 && now - q.lastChange >= 15000) {
            q.level--; q.lastChange = now; q.fastMs = q.sampleMs = q.frames = q.slow = 0;
            if (this.scene) this.scene.shadowsEnabled = q.level === 0 ? q.baseShadows !== false : false;
            if (this.engine?.setHardwareScalingLevel) this.engine.setHardwareScalingLevel(q.level === 0 ? q.baseScale : Math.max(q.baseScale, 1));
            this._lastPose = '';
            if (typeof this._onQualityChange === 'function') this._onQualityChange(q.level);
            return;
        }
        if (now - q.started < 5000 || (q.lastChange && now - q.lastChange < 8000) || q.level >= 2) return;
        q.sampleMs += elapsed; q.frames++; if (elapsed > 35) q.slow++;
        if (q.sampleMs < 2200 || q.frames < 20) return;
        const slow = q.sampleMs / q.frames > 38 && q.slow / q.frames >= .7;
        q.sampleMs = q.frames = q.slow = 0;
        if (!slow) return;
        if (q.level === 0 && this.scene) q.baseShadows = this.scene.shadowsEnabled;
        q.level++; q.lastChange = now; q.fastMs = 0;
        if (this.scene) this.scene.shadowsEnabled = false;
        if (this.engine?.setHardwareScalingLevel) this.engine.setHardwareScalingLevel(Math.max(q.baseScale, q.level === 1 ? 1 : 1.5));
        this._lastPose = '';
        if (typeof this._onQualityChange === 'function') this._onQualityChange(q.level);
    },
    // Opt-in timings from the browser console: startPerformanceSample(), then
    // stopPerformanceSample(). CPU wall time does not measure GPU completion.
    startPerformanceSample() { this._performanceSample = { frames: 0, renderMs: 0, labelsMs: 0, labelsRuns: 0 }; },
    stopPerformanceSample() {
        const sample = this._performanceSample;
        this._performanceSample = null;
        return sample;
    },
    renderFrame(now) {
        if (!this.scene) return;
        this._applyOverviewCityScale();
        const sample = this._performanceSample;
        const start = sample ? performance.now() : 0;
        this.scene.render();
        const rendered = sample ? performance.now() : 0;
        const q = this._quality;
        // Limit expensive DOM-label projection only on slow devices. The next
        // frame after the interval still projects the latest camera position.
        if (!q?.level || !Number.isFinite(now) || now - q.lastLabels >= (q.level === 1 ? 40 : 65)) {
            this._updateLabels();
            if (sample) sample.labelsRuns++;
            if (q && Number.isFinite(now)) q.lastLabels = now;
        }
        if (sample) {
            sample.frames++;
            sample.renderMs += rendered - start;
            sample.labelsMs += performance.now() - rendered;
        }
    },
};
if (typeof window !== 'undefined') window.EUWorld3D = EUWorld3D;
if (typeof module !== 'undefined') module.exports = EUWorld3D;
