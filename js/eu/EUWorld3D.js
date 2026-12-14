// EUWorld3D.js — the 3D world for Europa Universalis, drawn with the same
// Babylon engine the rest of the kit ships (libs/babylon.js). It reuses the
// kit's visual language: a single sun with real shadows, a sky-coloured fog,
// and ink edges on every object — the cartoon / board-game outline that makes
// Nemesis, Warhammer and The Witcher read as "a game", not a table of numbers.
//
// It is deliberately thin: EUMap.js gives it fixed geometry, while the only
// campaign facts it draws are read from authoritative EUView snapshots passed
// through EUGame3D.js. It never creates or resolves game state locally.

const EUWorld3D = {
    engine: null,
    scene: null,
    camera: null,
    sun: null,
    shadow: null,
    _map: null,
    _tiles: {},          // provinceName -> mesh
    _tokens: [],         // { mesh, meta }
    _moving: [],         // tokens currently animating
    _selectRing: null,
    _selectCb: null,
    _hoverMat: null,

    /** Bring up the engine on the canvas. false — no Babylon / WebGL. */
    init(canvas) {
        if (typeof BABYLON === 'undefined') {
            console.warn('EUWorld3D: libs/babylon.js не загружен.');
            return false;
        }
        try {
            this.engine = new BABYLON.Engine(canvas, true, {
                preserveDrawingBuffer: false, stencil: true, antialias: true,
                adaptToDeviceRatio: true, powerPreference: 'high-performance',
            }, false);
        } catch (e) { console.error('EUWorld3D: WebGL недоступен', e); return false; }

        const scene = new BABYLON.Scene(this.engine);
        // Sky-blue clear colour (Color4: r,g,b,a). Kept explicit — Color4.FromHexString
        // wants 8 hex digits, so a 6-digit string would misparse.
        scene.clearColor = new BABYLON.Color4(0.662, 0.811, 0.890, 1);
        scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
        scene.fogColor = BABYLON.Color3.FromHexString('#a9cfe3');
        scene.fogDensity = 0.00022;
        scene.ambientColor = new BABYLON.Color3(0.6, 0.6, 0.6);
        this.scene = scene;

        // One sun for the whole world (matches the kit's WORLD3D_SUN_* constants).
        const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0.2, 1, 0.1), scene);
        hemi.intensity = 0.55;
        hemi.diffuse = BABYLON.Color3.FromHexString('#fff7e6');
        hemi.groundColor = BABYLON.Color3.FromHexString('#c2c7ad');

        const sun = new BABYLON.DirectionalLight('sun',
            new BABYLON.Vector3(-0.55, -0.85, -0.35), scene);
        sun.position = new BABYLON.Vector3(900, 1400, 600);
        sun.intensity = 0.85;
        sun.diffuse = BABYLON.Color3.FromHexString('#ffedc7');
        this.sun = sun;
        const shadow = new BABYLON.ShadowGenerator(2048, sun);
        shadow.useBlurExponentialShadowMap = true;
        shadow.blurKernel = 24;
        shadow.darkness = 0.55;
        this.shadow = shadow;

        // Camera: orbit (LMB), pan (RMB), zoom (wheel) — a grand-strategy view.
        const cam = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, Math.PI / 3.1,
            2000, new BABYLON.Vector3(0, 0, 0), scene);
        cam.attachControl(canvas, true);
        cam.lowerRadiusLimit = 280;
        cam.upperRadiusLimit = 4200;
        cam.wheelPrecision = 18;
        cam.panningSensibility = 28;
        cam.panningInertia = 0.82;
        cam.angularSensibilityX = 2200;
        cam.angularSensibilityY = 2200;
        cam.minZ = 1;
        cam.maxZ = 9000;
        this.camera = cam;

        // Picking: left click selects a province / token.
        scene.onPointerObservable.add(info => {
            if (info.type !== BABYLON.PointerEventTypes.POINTERPICK) return;
            const m = info.pickInfo && info.pickInfo.pickedMesh;
            if (!m || !m.metadata) return;
            if (this._selectCb) this._selectCb(m.metadata);
        });

        return true;
    },

    resize() { if (this.engine) this.engine.resize(); },

    /** Build the shared board: ground, every province tile, every token. */
    buildMap(map) {
        this._map = map;
        const scene = this.scene;

        // The map base: a large parchment board that covers every province, centred
        // on the actual extent (the Americas sit far to the west of Europe).
        let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
        for (const p of map.provinces) {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
        }
        const pad = 450;
        const gw = (maxX - minX) + pad * 2, gd = (maxZ - minZ) + pad * 2;
        const ground = BABYLON.MeshBuilder.CreateGround('ground',
            { width: gw, height: gd, subdivisions: 2 }, scene);
        ground.position.set((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
        const gm = new BABYLON.StandardMaterial('groundMat', scene);
        gm.diffuseColor = BABYLON.Color3.FromHexString('#cdb892');
        gm.specularColor = new BABYLON.Color3(0, 0, 0);
        gm.emissiveColor = BABYLON.Color3.FromHexString('#cdb892').scale(0.18);
        ground.material = gm;
        ground.receiveShadows = true;
        ground.metadata = { kind: 'ground' };

        const NEUTRAL = '#9aa089';
        for (const p of map.provinces) {
            const h = 6 + p.tax * 1.4 + (p.size ? 4 : 0);
            const w = p.size ? 46 : 34;
            const tile = BABYLON.MeshBuilder.CreateBox('p_' + p.name,
                { width: w, depth: w, height: h }, scene);
            tile.position.set(p.x, h / 2 - 1, p.z);
            // Ownership is intentionally blank until the first authoritative server view arrives.
            const col = NEUTRAL;
            const mat = new BABYLON.StandardMaterial('m_' + p.name, scene);
            const c = BABYLON.Color3.FromHexString(col);
            mat.diffuseColor = c;
            mat.specularColor = new BABYLON.Color3(0, 0, 0);
            mat.emissiveColor = c.scale(0.12);
            tile.material = mat;
            tile.receiveShadows = true;
            tile.enableEdgesRendering();
            tile.edgesWidth = 1.1;
            tile.edgesColor = new BABYLON.Color4(0.09, 0.09, 0.09, 1);
            tile.metadata = { kind: 'province', name: p.name };
            this._tiles[p.name] = tile;
        }

        // No local/mock ownership or unit tokens: server EUView paints them after connect.

        // Selection ring (kept hidden until something is picked).
        const ring = BABYLON.MeshBuilder.CreateTorus('selRing',
            { diameter: 70, thickness: 6, tessellation: 36 }, scene);
        const rm = new BABYLON.StandardMaterial('selRingMat', scene);
        rm.emissiveColor = BABYLON.Color3.FromHexString('#ffd23f');
        rm.disableLighting = true;
        ring.material = rm;
        ring.isVisible = false;
        ring.rotation.x = Math.PI / 2;
        this._selectRing = ring;
    },

    _spawnToken(t) {
        const scene = this.scene;
        const root = new BABYLON.TransformNode('tok_' + t.type + '_' + t.realm, scene);
        root.position.set(t.x, 6, t.z);
        const col = (this._map.realms[t.realm] && this._map.realms[t.realm].colorHex) || '#cccccc';
        const c = BABYLON.Color3.FromHexString(col);
        const mk = (name, mat) => {
            const m = new BABYLON.StandardMaterial(name, scene);
            m.diffuseColor = c; m.specularColor = new BABYLON.Color3(0, 0, 0);
            m.emissiveColor = c.scale(0.2);
            return m;
        };
        let body;
        if (t.type === 'capital') {
            const shaft = BABYLON.MeshBuilder.CreateCylinder('c1', { diameter: 14, height: 70, tessellation: 10 }, scene);
            shaft.position.y = 35;
            const tip = BABYLON.MeshBuilder.CreateSphere('c2', { diameter: 22, segments: 10 }, scene);
            tip.position.y = 74;
            shaft.material = mk('capMat', 0); tip.material = mk('capTip', 0);
            shaft.parent = root; tip.parent = root;
            body = shaft;
        } else if (t.type === 'army') {
            const base = BABYLON.MeshBuilder.CreateCylinder('a1', { diameter: 30, height: 10, tessellation: 16 }, scene);
            base.position.y = 6;
            const helmet = BABYLON.MeshBuilder.CreateCylinder('a2', { diameterTop: 2, diameterBottom: 20, height: 26, tessellation: 12 }, scene);
            helmet.position.y = 24;
            const banner = BABYLON.MeshBuilder.CreateBox('a3', { width: 4, depth: 18, height: 36 }, scene);
            banner.position.set(0, 38, 0);
            base.material = mk('armBase', 0); helmet.material = mk('armHelm', 0); banner.material = mk('armBan', 0);
            base.parent = root; helmet.parent = root; banner.parent = root;
            body = base;
        } else { // navy
            const hull = BABYLON.MeshBuilder.CreateBox('n1', { width: 44, depth: 16, height: 10 }, scene);
            hull.position.y = 8;
            const sail = BABYLON.MeshBuilder.CreateBox('n2', { width: 4, depth: 14, height: 34 }, scene);
            sail.position.set(0, 30, 0);
            hull.material = mk('navHull', 0); sail.material = mk('navSail', 0);
            hull.parent = root; sail.parent = root;
            body = hull;
        }
        if (body) this.shadow.addShadowCaster(body);
        root.metadata = { kind: 'token', token: t };
        // make the whole token pickable through its children
        root.getChildMeshes().forEach(ch => { ch.metadata = { kind: 'token', token: t }; });
        const rec = { root, meta: t };
        this._tokens.push(rec);
        t._rec = rec;
        return rec;
    },

    /** Stable fallback colour for a realm, including unseated NPR realms. */
    colorForRealm(id) {
        const known = this._map && this._map.realms[id];
        return known ? known.colorHex : (EUMap._colorFor(id || '').hex);
    },

    clearTokens() {
        for (const item of this._tokens) {
            if (item.root && !item.root.isDisposed()) item.root.dispose();
        }
        this._tokens = [];
        this._moving = [];
    },

    /** Apply authoritative province ownership and army locations from EUView. */
    applyView(view) {
        if (!view) return;
        const rows = view.sieges && view.sieges.provinces || [];
        const byName = new Map(rows.map(p => [p.name, p]));
        for (const name of Object.keys(this._tiles)) {
            const row = byName.get(name);
            const owner = row && row.owner;
            const hex = owner ? this.colorForRealm(owner) : '#9aa089';
            const color = BABYLON.Color3.FromHexString(hex);
            const material = this._tiles[name].material;
            material.diffuseColor = color;
            material.emissiveColor = color.scale(0.12);
        }
        const previous = this._tokens.slice();
        const previousMoves = this._moving.slice();
        this._tokens = [];
        this._moving = previousMoves.filter(m => previous.includes(m.rec));
        const retained = new Set();
        for (const row of rows) {
            if (!row.capital || !row.owner) continue;
            const tile = this._tiles[row.name];
            if (!tile) continue;
            this._spawnToken({ type: 'capital', realm: row.owner, province: row.name,
                area: row.area, x: tile.position.x, z: tile.position.z });
        }
        const armies = view.sieges && view.sieges.armies || [];
        for (const army of armies) {
            const area = String(army.where || '').toLocaleLowerCase('ru');
            const province = this._map.provinces.find(p => String(p.area || '').toLocaleLowerCase('ru') === area);
            if (!province) continue;
            const token = { type: 'army', realm: army.realm, province: province.name,
                area: army.where, x: province.x, z: province.z, strength: army.strength };
            const candidates = previous.filter(rec => !retained.has(rec) && rec.meta.type === 'army' && rec.meta.realm === army.realm);
            const rec = candidates.find(x => String(x.meta.area || '').toLocaleLowerCase('ru') === area) || candidates[0];
            if (!rec) { this._spawnToken(token); continue; }
            retained.add(rec);
            const movedArea = String(rec.meta.area || '').toLocaleLowerCase('ru') !== area;
            rec.meta = token; token._rec = rec;
            rec.root.metadata = { kind: 'token', token };
            rec.root.getChildMeshes().forEach(child => { child.metadata = { kind: 'token', token }; });
            this._tokens.push(rec);
            if (movedArea) {
                this._moving = this._moving.filter(m => m.rec !== rec);
                this.moveToken(token, token.province);
            } else if (!this._moving.some(m => m.rec === rec)) {
                rec.root.position.set(token.x, 6, token.z);
            }
        }
        for (const rec of previous) {
            if (retained.has(rec)) continue;
            this._moving = this._moving.filter(m => m.rec !== rec);
            if (rec.root && !rec.root.isDisposed()) rec.root.dispose();
        }
    },

    onSelect(cb) { this._selectCb = cb; },

    /** Highlight a province (or token's province) by name; pass null to clear. */
    select(name) {
        if (this._selectRing) this._selectRing.isVisible = false;
        if (!name || !this._tiles[name]) return;
        const t = this._tiles[name];
        this._selectRing.position.set(t.position.x, 8, t.position.z);
        this._selectRing.isVisible = true;
    },

    /** Recolour a province tile (used when a province changes hands). */
    setProvinceOwner(name, realmId) {
        const t = this._tiles[name];
        if (!t) return;
        const col = realmId && this._map.realms[realmId] ? this._map.realms[realmId].colorHex : '#9aa089';
        const c = BABYLON.Color3.FromHexString(col);
        const mat = t.material;
        mat.diffuseColor = c; mat.emissiveColor = c.scale(0.12);
    },

    /** Smoothly move a token to a province (animated along the board). */
    moveToken(token, toProvinceName) {
        const rec = token._rec; if (!rec) return;
        const dest = this._map.provinceByName[toProvinceName];
        if (!dest) return;
        this._moving.push({ rec, from: rec.root.position.clone(), to: new BABYLON.Vector3(dest.x, 6, dest.z), t: 0 });
    },

    focus(x, z) {
        if (this.camera) this.camera.setTarget(new BABYLON.Vector3(x, 0, z));
    },

    /** Per-frame: advance token tweens. */
    update(dt) {
        for (let i = this._moving.length - 1; i >= 0; i--) {
            const mv = this._moving[i];
            mv.t = Math.min(1, mv.t + dt * 1.4);
            const e = mv.t < 0.5 ? 2 * mv.t * mv.t : 1 - Math.pow(-2 * mv.t + 2, 2) / 2; // easeInOut
            mv.rec.root.position.x = mv.from.x + (mv.to.x - mv.from.x) * e;
            mv.rec.root.position.z = mv.from.z + (mv.to.z - mv.from.z) * e;
            mv.rec.root.position.y = 6 + Math.sin(mv.t * Math.PI) * 40; // little hop
            if (mv.t >= 1) this._moving.splice(i, 1);
        }
    },

    renderFrame() {
        if (this.scene && this.scene.activeCamera) this.scene.render();
    },
};

if (typeof window !== 'undefined') window.EUWorld3D = EUWorld3D;
if (typeof module !== 'undefined') module.exports = EUWorld3D;
