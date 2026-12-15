// EUWorld3D.js — a north-up relief atlas with physical miniatures and readable
// screen-space standards. Like the Nemesis scene, the board is the main actor;
// the renderer consumes server snapshots and never resolves a game rule.
/** @satisfies {Record<string, any>} */
const EUWorld3D = {
    engine: null, scene: null, camera: null, shadow: null, sun: null,
    _map: null, _atlas: null, _tiles: {}, _areaTiles: {}, _cityRadii: {}, _cityTemplates: {}, _offLimits: new Set(), _tokens: [], _moving: [], _materials: {},
    _modelTemplates: {}, _modelLoads: {}, _ownerRows: new Map(),
    _selectCb: null, _hoverCb: null, _selectRing: null, _hoverRing: null,
    _selection: null, _selectionArea: null, _hoverName: null, _moveMarks: [], _moveNames: new Set(),
    _focusTween: null, _homeView: null, _labelRoot: null, _labels: [],
    _occupationMarks: new Map(), _landTexture: null,
    _political: true, _layer: 'political', _view: null, _hreRoot: null, _hreFills: {}, _labelsOn: true, _time: 0, _lastPose: '', _lobby: true,
    _reducedMotion: false,

    init(canvas) {
        if (typeof BABYLON === 'undefined') return false;
        try {
            this.engine = new BABYLON.Engine(canvas, true, { stencil: true, antialias: true,
                preserveDrawingBuffer: false, powerPreference: 'high-performance' });
            this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));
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
        sun.position.set(1200, 3500, -1600);
        sun.intensity = .65;
        sun.diffuse = BABYLON.Color3.FromHexString('#fff0ce');
        const shadow = this.shadow = new BABYLON.ShadowGenerator(2048, sun);
        shadow.usePercentageCloserFiltering = true;
        shadow.filteringQuality = BABYLON.ShadowGenerator.QUALITY_MEDIUM;
        shadow.bias = .002;
        shadow.normalBias = 1.5;
        shadow.darkness = .32;
        const cam = this.camera = new BABYLON.ArcRotateCamera('atlasCamera', -Math.PI / 2, .52,
            5100, new BABYLON.Vector3(-430, 25, 250), scene);
        cam.fov = .68;
        cam.lowerRadiusLimit = 800; cam.upperRadiusLimit = 8500;
        cam.lowerBetaLimit = .08; cam.upperBetaLimit = 1.02;
        cam.minZ = 10; cam.maxZ = 18000;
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
        let down = null;
        canvas.addEventListener('pointerdown', event => {
            down = { x: event.clientX, y: event.clientY, button: event.button };
            this._focusTween = null;
            canvas.classList.add('dragging');
        });
        const stopDrag = () => canvas.classList.remove('dragging');
        canvas.addEventListener('pointerup', stopDrag);
        canvas.addEventListener('pointercancel', stopDrag);
        canvas.addEventListener('pointerleave', () => { stopDrag(); this._hover(null); });
        canvas.addEventListener('wheel', () => { this._focusTween = null; }, { passive: true });
        scene.onPointerObservable.add(info => {
            if (info.type === BABYLON.PointerEventTypes.POINTERMOVE) {
                if (info.event.buttons) return;
                const hit = scene.pick(scene.pointerX, scene.pointerY, mesh => !!(mesh.metadata && mesh.metadata.kind));
                const meta = hit && hit.hit && hit.pickedMesh.metadata;
                this._hover(meta, info.event);
            }
            if (info.type !== BABYLON.PointerEventTypes.POINTERUP || !down || down.button !== 0) return;
            const event = info.event;
            if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6) return;
            const hit = scene.pick(scene.pointerX, scene.pointerY, mesh => !!(mesh.metadata && mesh.metadata.kind));
            if (hit && hit.hit && this._selectCb) this._selectCb(hit.pickedMesh.metadata);
        });
        return true;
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
            positions.push(x, y, z); normals.push(0, 1, 0); uv.push((x + 3400) / 6800, (z + 2052) / 4104);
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

    buildMap(map) {
        this._map = map; this._atlas = map.atlas || EU_ATLAS;
        const sea = BABYLON.MeshBuilder.CreateGround('atlasSea', { width: 18000, height: 14000 }, this.scene);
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
        texture.uScale = 3; texture.vScale = 3;
        // Unlit textures must be emissive; diffuse-only would render black.
        seaMat.emissiveTexture = texture;
        seaMat.emissiveColor = BABYLON.Color3.Black();
        sea.isPickable = false; sea.position.y = -5;
        const grid = [];
        for (let at = -7000; at <= 7000; at += 500) {
            grid.push([new BABYLON.Vector3(at, -4, -7000), new BABYLON.Vector3(at, -4, 7000)]);
            grid.push([new BABYLON.Vector3(-7000, -4, at), new BABYLON.Vector3(7000, -4, at)]);
        }
        const graticule = BABYLON.MeshBuilder.CreateLineSystem('seaGraticule', { lines: grid, useVertexAlpha: true }, this.scene);
        graticule.color = BABYLON.Color3.FromHexString('#b5c2ab'); graticule.alpha = .08; graticule.isPickable = false;
        const grain = this._landTexture = new BABYLON.DynamicTexture('paperGrain', { width: 256, height: 256 }, this.scene, true);
        const paper = grain.getContext(), pixels = paper.getImageData(0, 0, 256, 256);
        for (let i = 0; i < pixels.data.length; i += 4) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const value = 229 + seed % 25;
            pixels.data[i] = value; pixels.data[i + 1] = value; pixels.data[i + 2] = value; pixels.data[i + 3] = 255;
        }
        paper.putImageData(pixels, 0, 0); grain.update(); grain.uScale = 22; grain.vScale = 14;
        const shelfMat = this._mat('coastalShelf', '#53757a');
        const edgeMat = this._mat('landEdge', '#6a7667');
        this._atlas.coast.forEach((data, i) => this._surface('coastalShelf' + i, data, 3, shelfMat));
        this._atlas.land.forEach((data, i) => this._surface('landRelief' + i, data, 28, edgeMat, true));
        // A province is a town marker, not a bounded patch of land (§2).
        // One uninterrupted surface per printed Area, including mixed realms.
        for (const [area, data] of Object.entries(this._atlas.areaTiles)) {
            const mesh = this._surface('area:' + area, data, 32, this._mat('area:' + area, '#a3a58c'));
            if (!mesh) continue;
            mesh.isPickable = true; mesh.metadata = { kind: 'area', name: area };
            this._areaTiles[area] = mesh;
            this._refreshArea(area);
        }
        this._lines('areaBorders', Object.values(this._atlas.areas).flat(), 33.2, '#f0e5bf', .75);
        this._lines('coastline', this._atlas.land.flatMap(l => l.rings), 33, '#ddcf9f', .65);
        for (const inset of this._atlas.insets) {
            const [l, b, r, t] = inset.frame;
            this._lines('inset:' + inset.id, [[[l - 18, b - 18], [r + 18, b - 18], [r + 18, t + 60], [l - 18, t + 60]]], 6, '#a8b1a0', .5);
            this._label(inset.name, (l + r) / 2, t + 38, 'inset-label', { far: true });
        }
        this._buildHreLayer();
        this._buildCities();
        this._buildMountains();
        this._addAtlasLabels();
        this._buildCompass();
    },

    setMap(map) {
        if (this._map?.year === map.year) { this._map = map; return; }
        for (const mesh of this.scene.meshes.slice()) mesh.dispose();
        for (const node of this.scene.transformNodes.slice()) node.dispose();
        for (const material of this.scene.materials.slice()) material.dispose();
        for (const texture of this.scene.textures.slice()) texture.dispose();
        this._materials = {}; this._tiles = {}; this._areaTiles = {}; this._cityRadii = {}; this._cityTemplates = {};
        this._hreFills = {}; this._hreRoot = null; this._occupationMarks = new Map();
        this._tokens = []; this._moving = []; this._labels = [];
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
            const owner = this._ownerRows.has(p.name) ? EUPresentation.owner(this._ownerRows.get(p.name)) : p.owner;
            const n = p.size ? 2 : 1;
            color.addInPlace(BABYLON.Color3.FromHexString(this.colorForRealm(owner)).scale(n)); weight += n;
        }
        const printed = this._map.areaByName[area];
        const faith = EUPresentation.areaFaith(area, this._view, printed && printed.religion);
        mat.diffuseColor = this._offLimits.has(area) ? BABYLON.Color3.FromHexString('#58665e')
            : this._layer === 'religion' ? BABYLON.Color3.FromHexString(EUPresentation.religion(faith).color)
            : this._layer === 'hre' ? BABYLON.Color3.FromHexString(EUPresentation.empireColors.outside)
            : this._layer === 'political' && weight ? color.scale(1 / weight) : BABYLON.Color3.FromHexString('#a3a58c');
        mat.diffuseTexture = this._landTexture;
        mesh.metadata.offLimits = this._offLimits.has(area);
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
    colorForRealm(id) { return EUPresentation.color(id); },

    _buildCities() {
        const stone = this._mat('cityStone', '#f2e4c0'), roof = this._mat('cityRoof', '#465b51');
        const rim = this._mat('cityRim', '#e2cf9f'), walls = [], roofs = [], rims = [];
        for (const p of this._map.provinces) {
            const nearest = Math.min(...this._map.provinces.filter(other => other !== p && other.board === p.board)
                .map(other => Math.hypot(p.x - other.x, p.z - other.z)));
            // Close pairs (Berlin/Potsdam, Venezia/Treviso) keep separate pads
            // without shifting their canonical city anchors.
            const radius = Math.max(6, Math.min(p.board !== 'europe' ? 9 : p.capital ? 23 : p.size ? 20 : 16, nearest * .43));
            this._cityRadii[p.name] = radius;
            const base = BABYLON.MeshBuilder.CreateCylinder('cityRim:' + p.name,
                { diameter: radius * 2, height: 3, tessellation: 24 }, this.scene);
            base.position.set(p.x, 34, p.z); base.material = rim; rims.push(base);
            this.setProvinceOwner(p.name, p.owner);
            const size = radius * (p.capital ? .7 : p.size ? .67 : .62);
            const tower = BABYLON.MeshBuilder.CreateBox('cityTower', { width: size, depth: size * .8, height: size * 1.3 }, this.scene);
            tower.position.set(p.x, 37 + size * .65, p.z); tower.material = stone; walls.push(tower);
            const top = BABYLON.MeshBuilder.CreateCylinder('cityRoof', { diameterTop: 0, diameterBottom: size * 1.45, height: size * .8, tessellation: 4 }, this.scene);
            top.rotation.y = Math.PI / 4; top.position.set(p.x, 37 + size * 1.7, p.z); top.material = roof; roofs.push(top);
            if (p.capital) {
                const hall = BABYLON.MeshBuilder.CreateBox('cityHall', { width: size * .65, depth: size, height: size * .65 }, this.scene);
                hall.position.set(p.x + size * .6, 37 + size * .325, p.z); hall.material = stone; walls.push(hall);
            }
        }
        for (const [name, list] of Object.entries({ townWalls: walls, townRoofs: roofs, townRims: rims })) {
            if (!list.length) continue;
            const merged = BABYLON.Mesh.MergeMeshes(list, true, true);
            if (merged) { merged.name = name; merged.isPickable = false; merged.receiveShadows = true; }
        }
    },

    _buildMountains() {
        const rock = this._mat('mountainStone', '#788776'), tip = this._mat('mountainTips', '#c6ceb7');
        const parts = [], tips = [];
        // These 47 ridges come from the board's mountain EDGES, not guessed
        // geographic ranges. Each is 13–19 high, with a clear city exclusion.
        this._lines('mountainBorders', this._atlas.mountains.flatMap(r => r.paths), 33.8, '#415447', .5, false);
        for (const ridge of this._atlas.mountains) for (const p of ridge.peaks) {
            const mountain = BABYLON.MeshBuilder.CreateCylinder('borderMountain',
                { diameterTop: 0, diameterBottom: p.r * 2, height: p.h, tessellation: 5 }, this.scene);
            mountain.position.set(p.x, 32 + p.h / 2, p.z); mountain.rotation.y = p.rot; mountain.material = rock; parts.push(mountain);
            const cap = BABYLON.MeshBuilder.CreateCylinder('mountainTip',
                { diameterTop: 0, diameterBottom: p.r * .52, height: p.h * .26, tessellation: 5 }, this.scene);
            cap.position.set(p.x, 32 + p.h * .87 + .08, p.z); cap.rotation.y = p.rot; cap.material = tip; tips.push(cap);
        }
        for (const [name, list] of Object.entries({ borderMountains: parts, borderMountainTips: tips })) if (list.length) {
            const m = BABYLON.Mesh.MergeMeshes(list, true, true);
            m.name = name; m.isPickable = false; m.receiveShadows = true;
        }
    },

    _buildCompass() {
        const points = [], cx = -2030, cz = -850;
        for (let i = 0; i < 16; i++) {
            const a = i * Math.PI / 8, r = i % 2 ? 36 : i % 4 ? 90 : 145;
            points.push([cx + Math.sin(a) * r, cz + Math.cos(a) * r]);
        }
        this._lines('windrose', [points], 0, '#b5ad8c', .5);
        const circle = Array.from({ length: 65 }, (_, i) => [cx + Math.sin(i / 64 * Math.PI * 2) * 105, cz + Math.cos(i / 64 * Math.PI * 2) * 105]);
        this._lines('windroseCircle', [circle], 0, '#b5ad8c', .3);
        this._label('N', cx, cz + 183, 'compass-label', { far: true });
    },

    _label(text, x, z, cls, extra = {}) {
        const el = document.createElement(extra.province ? 'button' : 'div');
        el.className = 'atlas-label ' + cls; el.textContent = text;
        if (extra.province) {
            el.setAttribute('type', 'button'); el.setAttribute('aria-label', 'Город: ' + text);
            el.dataset.province = extra.province;
            el.addEventListener('click', event => { event.stopPropagation(); if (this._selectCb) this._selectCb({ kind: 'province', name: extra.province }); });
        }
        this._labelRoot.appendChild(el);
        const rec = { el, x, z, y: 38, ...extra }; this._labels.push(rec); return rec;
    },
    _addAtlasLabels() {
        for (const [text, lon, lat] of [
            ['АНГЛИЯ', -2.3, 53.6], ['ФРАНЦИЯ', 2.2, 46.2], ['КАСТИЛИЯ', -4.4, 40.2], ['ПОРТУГАЛИЯ', -8.1, 39.5],
            ['СВЯЩЕННАЯ РИМСКАЯ ИМПЕРИЯ', 10.4, 51.1], ['ПОЛЬША', 19.4, 52.3], ['ЛИТВА', 27, 54.3],
            ['МОСКОВИЯ', 39, 57.8], ['ОСМАНЫ', 30.2, 39.2], ['ВЕНГРИЯ', 20.8, 47.6],
            ['ШВЕЦИЯ', 16.7, 61.4], ['НОРВЕГИЯ', 8, 63.5], ['МАРОККО', -6.8, 32.5], ['МАМЛЮКИ', 32.2, 31.4],
        ]) {
            const p = EUMap.project(lon, lat); this._label(text, p.x, p.z, 'realm-label', { far: true, realmLabel: true });
        }
        for (const [text, lon, lat] of [['АТЛАНТИЧЕСКИЙ ОКЕАН', -10, 48], ['СРЕДИЗЕМНОЕ МОРЕ', 11, 36], ['ЧЁРНОЕ МОРЕ', 34, 43.1], ['СЕВЕРНОЕ МОРЕ', 3.3, 57.2]]) {
            const p = EUMap.project(lon, lat); this._label(text, p.x, p.z, 'sea-label', { far: true });
        }
        for (const [area, p] of Object.entries(this._atlas.areaLabels)) {
            this._label(area, p.x, p.z, 'area-label', { area, areaLabel: true, y: 34 });
        }
        for (const p of this._map.provinces) {
            const label = this._label(EUPresentation.city(p.name), p.x, p.z, 'city-label' + (p.capital ? ' capital-label' : ''),
                { province: p.name, area: p.area, capital: p.capital, y: 57 });
            label.el.style.setProperty('--city-owner', this.colorForRealm(p.owner));
        }
    },

    _hover(meta, event) {
        const name = typeof meta === 'string' ? meta : meta && (meta.kind === 'province' ? meta.name : meta.token && meta.token.province);
        const city = name && this._map.provinceByName[name];
        const area = city ? city.area : meta && meta.kind === 'area' ? meta.name : null;
        const key = name || area || null;
        if (key !== this._hoverName) {
            this._hoverName = key;
            if (this._hoverRing) this._hoverRing.dispose(); this._hoverRing = null;
            if (area && area !== this._selectionArea && this._atlas.areas[area]) {
                this._hoverRing = this._lines('hoverArea', this._atlas.areas[area], 34.7, '#fff1c7', .9);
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
        this._lastPose = '';
        if (!area || !this._atlas.areas[area]) return;
        this._selectRing = this._lines('selectedArea', this._atlas.areas[area], 35.5, '#ffe5a1');
        const p = city && this._map.provinceByName[city];
        if (p) {
            const ring = BABYLON.MeshBuilder.CreateTorus('selectionMedallion',
                { diameter: (this._cityRadii[city] || 16) * 2 + 12, thickness: 2.5, tessellation: 40 }, this.scene);
            ring.position.set(p.x, 36, p.z); ring.material = this._mat('selectionGold', '#ffe0a0', true); ring.isPickable = false;
            ring.parent = this._selectRing;
        }
    },
    select(name) { this.selectArea(name && this._map.provinceByName[name]?.area, name || null); },

    showMoveTargets(names, source) {
        this._moveMarks.forEach(mesh => mesh.dispose()); this._moveMarks = [];
        this._moveNames = new Set(names || []);
        const paths = [];
        for (const name of names || []) {
            const p = this._map.provinceByName[name];
            if (!p) continue;
            const outline = this._lines('march:' + name, this._atlas.areas[p.area] || [], 36, '#e8d080');
            if (outline) this._moveMarks.push(outline);
            const ring = BABYLON.MeshBuilder.CreateTorus('marchDestination', { diameter: 65, thickness: 4, tessellation: 32 }, this.scene);
            ring.position.set(p.x, 36, p.z); ring.material = this._mat('marchGold', '#e8d080', true); ring.isPickable = false; this._moveMarks.push(ring);
            if (source) paths.push([new BABYLON.Vector3(source.x, 45, source.z), new BABYLON.Vector3(p.x, 45, p.z)]);
        }
        if (paths.length) {
            const lines = BABYLON.MeshBuilder.CreateLineSystem('marchRoutes', { lines: paths, useVertexAlpha: true }, this.scene);
            lines.color = BABYLON.Color3.FromHexString('#e8d080'); lines.alpha = .65; lines.isPickable = false; this._moveMarks.push(lines);
        }
        this._lastPose = '';
    },

    _loadModelTemplate(type) {
        if (this._modelTemplates[type]) return Promise.resolve(this._modelTemplates[type]);
        if (this._modelLoads[type]) return this._modelLoads[type];
        const url = type === 'navy' ? 'assets/eu/models/fleet.obj' : 'assets/eu/models/infantry.obj';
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
        this._loadModelTemplate(rec.meta.type).then(template => {
            if (!template || rec.root.isDisposed()) return;
            const { min, max } = template;
            const scale = (rec.meta.type === 'navy' ? 150 : 125) / Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
            const holder = new BABYLON.TransformNode('miniatureModel', this.scene); holder.parent = rec.root;
            holder.scaling.setAll(scale);
            holder.position.set(-(min.x + max.x) * .5 * scale, 9 - min.y * scale, -(min.z + max.z) * .5 * scale);
            const material = this._mat('miniatureIvory', '#ebdcc0'); material.specularColor = new BABYLON.Color3(.3, .26, .19); material.specularPower = 45;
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
        fallback.position.y = 40; fallback.parent = root; fallback.material = this._mat('pawnIvory', '#e5d5b3');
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
        this._refreshStandard(rec); this._attachModel(rec); return rec;
    },

    _tokenOffset(t) { return { x: t.type === 'navy' ? -35 : 38, z: t.type === 'navy' ? -30 : -40 }; },
    _refreshStandard(rec) {
        const t = rec.meta;
        rec.label.innerHTML = EUPresentation.icon(t.type === 'navy' ? 'ship' : 'swords') + '<b>' + (t.type === 'navy' ? t.count : t.strength) + '</b>';
        rec.label.title = `${EUPresentation.realm(t.realm)} · ${t.type === 'navy' ? 'Флот' : 'Войско'} · ${t.area}`;
        rec.label.setAttribute('aria-label', rec.label.title + ' · сила ' + (t.strength || t.count || 0));
        rec.label.classList.toggle('mine', !!t.mine);
    },

    applyView(view) {
        if (!view) return;
        this._view = view;
        this._lobby = view.phase === 'lobby';
        this._labelRoot.classList.toggle('in-lobby', this._lobby);
        this._ownerRows = new Map((view.sieges && view.sieges.provinces || []).map(p => [p.name, p]));
        this._offLimits = new Set(view.scenarioLobby && view.scenarioLobby.offLimitsAreas || []);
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
        for (const label of this._labels) {
            label.el.classList.toggle('off-limits', this._offLimits.has(label.area));
            if (label.province) {
                const owner = this._ownerRows.has(label.province) ? EUPresentation.owner(this._ownerRows.get(label.province)) : this._map.provinceByName[label.province].owner;
                label.el.style.setProperty('--city-owner', this.colorForRealm(owner));
            }
        }
        const tokens = [];
        for (const army of view.sieges && view.sieges.armies || []) {
            const area = String(army.where || '').toLocaleLowerCase('ru');
            const candidates = this._map.provinces.filter(p => p.area.toLocaleLowerCase('ru') === area);
            const p = candidates.find(p => this._ownerRows.get(p.name)?.owner === army.realm && p.capital)
                || candidates.find(p => this._ownerRows.get(p.name)?.owner === army.realm) || candidates[0];
            if (!p) continue;
            tokens.push({ type: 'army', realm: army.realm, province: p.name, area: army.where,
                x: p.x, z: p.z, strength: army.strength, mine: army.mine });
        }
        for (const mat of Object.values(view.mats || {})) for (const fleet of mat.armies || []) {
            const ships = (fleet.units || []).filter(u => ['lightShip', 'heavyShip', 'galley'].includes(u.type));
            if (!ships.length) continue;
            const where = String(fleet.where || '');
            const port = /^port:/i.test(where) && this._map.provinceByName[where.slice(5)];
            const point = port || this._map.seaPositionOf(where) || this._map.areaPositionByName[where];
            if (!point) continue;
            tokens.push({ type: 'navy', realm: mat.id, province: port && port.name || null, area: where,
                x: point.x, z: point.z, mine: (view.seats || []).some(s => s.you && s.realm === mat.id),
                count: ships.reduce((n, u) => n + Number(u.count || 0), 0) });
        }
        const previous = this._tokens.slice(), used = new Set(), next = [];
        for (const t of tokens) {
            const options = previous.filter(r => !used.has(r) && r.meta.type === t.type && r.meta.realm === t.realm);
            let rec = options.find(r => r.meta.area === t.area) || options[0];
            if (!rec) rec = this._spawnToken(t, `${t.type}:${t.realm}:${t.area}`);
            else {
                used.add(rec);
                const moved = rec.meta.x !== t.x || rec.meta.z !== t.z;
                rec.meta = t;
                rec.root.getChildMeshes().forEach(mesh => { mesh.metadata = { kind: 'token', token: t }; });
                if (moved) this.moveTokenTo(rec, t.x, t.z);
                this._refreshStandard(rec);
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
        const old = this._tiles[name];
        if (old && old.sourceMesh === template) return;
        if (old) old.dispose();
        const pad = template.createInstance('city:' + name);
        pad.position.set(p.x, 36, p.z); pad.scaling.set(radius * 1.72, 1, radius * 1.72);
        pad.isPickable = true; pad.metadata = { kind: 'province', name };
        this._tiles[name] = pad;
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

    focus(x, z, radius) {
        if (!this.camera) return;
        this._stopInertia();
        const to = new BABYLON.Vector3(x, 25, z);
        if (this._reducedMotion) { this.camera.target.copyFrom(to); if (radius) this.camera.radius = radius; return; }
        this._focusTween = { from: this.camera.target.clone(), to, r0: this.camera.radius, r1: radius || this.camera.radius, t: 0 };
    },
    zoomBy(factor) {
        this._focusTween = null; this._stopInertia();
        this.camera.radius = Math.max(this.camera.lowerRadiusLimit, Math.min(this.camera.upperRadiusLimit, this.camera.radius * factor));
    },
    resetView() {
        this.camera.alpha = this._homeView.alpha; this.camera.beta = this._homeView.beta;
        this.focus(this._homeView.target.x, this._homeView.target.z, this._homeView.radius);
    },
    setLayer(layer) {
        if (!Object.hasOwn(EUPresentation.mapLayers, layer)) return false;
        this._layer = layer; this._political = layer === 'political';
        for (const area of Object.keys(this._areaTiles)) this._refreshArea(area);
        this._refreshHre();
        if (this._hreRoot) this._hreRoot.setEnabled(layer === 'hre');
        this._lastPose = '';
        return true;
    },
    setPolitical(on) { return this.setLayer(on ? 'political' : 'terrain'); },
    toggleTilt() { this.camera.beta = this.camera.beta < .2 ? .52 : .08; },
    setLabels(on) { this._labelsOn = on; this._lastPose = ''; },
    resize() { if (this.engine) { this.engine.resize(); this._lastPose = ''; } },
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
        if (pose === this._lastPose && !this._moving.length) return;
        this._lastPose = pose;
        const width = this._labelRoot.clientWidth, height = this._labelRoot.clientHeight;
        const occupied = [];
        // Selected/marching cities win over passive labels, and armies win over all.
        for (const rec of this._tokens) {
            const p = this.project(rec.root.position.x, rec.root.position.z, 145);
            const visible = p.visible && p.x > 25 && p.x < width - 25 && p.y > 70 && p.y < height - 65;
            rec.label.hidden = !visible;
            if (visible) {
                rec.label.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-100%)`;
                occupied.push([p.x - 30, p.y - 40, p.x + 30, p.y + 15]);
            }
        }
        const labels = this._labels.slice().sort((a, b) => {
            const priority = r => r.province && r.province === this._selection ? 5 : this._moveNames.has(r.province) ? 4
                : r.areaLabel && r.area === this._selectionArea ? 3 : r.capital ? 2.5 : r.areaLabel ? 2 : r.far ? 1 : 0;
            return priority(b) - priority(a);
        });
        for (const label of labels) {
            const p = this.project(label.x, label.z, label.y);
            const important = !!(label.province && label.province === this._selection || this._moveNames.has(label.province)
                || label.areaLabel && label.area === this._selectionArea);
            const lod = label.areaLabel ? cam.radius < 4600 : label.far ? cam.radius > 4300 : label.capital ? cam.radius < 6200 : cam.radius < 3100;
            let show = this._labelsOn && !(label.realmLabel && ['religion', 'hre'].includes(this._layer)) && p.visible && (lod || important) && p.x > 35 && p.x < width - 35 && p.y > 75 && p.y < height - 75;
            if (show) {
                const w = Math.min(label.areaLabel ? 180 : 270, label.el.textContent.length * (label.far || label.areaLabel ? 6 : 6.2)) + 10;
                const rect = [p.x - w / 2, p.y + 7, p.x + w / 2, p.y + (label.areaLabel ? 34 : 26)];
                if (!important && occupied.some(r => rect[0] < r[2] && rect[2] > r[0] && rect[1] < r[3] && rect[3] > r[1])) show = false;
                else occupied.push(rect);
                label.el.style.transform = `translate(${p.x}px,${p.y + 8}px) translateX(-50%)`;
            }
            label.el.hidden = !show;
            label.el.classList.toggle('selected', important);
        }
    },

    update(dt) {
        this._time += dt;
        if (this._focusTween) {
            const t = this._focusTween; t.t = Math.min(1, t.t + dt * 2.4);
            const e = 1 - Math.pow(1 - t.t, 3);
            this.camera.target.copyFrom(BABYLON.Vector3.Lerp(t.from, t.to, e));
            this.camera.radius = t.r0 + (t.r1 - t.r0) * e;
            if (t.t === 1) this._focusTween = null;
        }
        for (let i = this._moving.length - 1; i >= 0; i--) {
            const m = this._moving[i]; m.t = Math.min(1, m.t + dt * 1.5);
            const e = m.t * m.t * (3 - 2 * m.t);
            m.rec.root.position.copyFrom(BABYLON.Vector3.Lerp(m.from, m.to, e));
            m.rec.root.position.y += Math.sin(m.t * Math.PI) * 28;
            if (m.t === 1) this._moving.splice(i, 1);
        }
        // Keep the atlas within reach after a long pan.
        this.camera.target.x = Math.max(-3600, Math.min(3600, this.camera.target.x));
        this.camera.target.z = Math.max(-2300, Math.min(2300, this.camera.target.z));
    },
    renderFrame() {
        if (!this.scene) return;
        this.scene.render(); this._updateLabels();
    },
};
if (typeof window !== 'undefined') window.EUWorld3D = EUWorld3D;
if (typeof module !== 'undefined') module.exports = EUWorld3D;
