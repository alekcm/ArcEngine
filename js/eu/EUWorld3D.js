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
        // A tabletop scene rather than the washed-out sky-blue demo background.
        scene.clearColor = new BABYLON.Color4(0.075, 0.047, 0.032, 1);
        scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
        scene.fogColor = BABYLON.Color3.FromHexString('#24160f');
        scene.fogDensity = 0.000035;
        scene.ambientColor = new BABYLON.Color3(0.45, 0.40, 0.34);
        this.scene = scene;

        // One sun for the whole world (matches the kit's WORLD3D_SUN_* constants).
        const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0.2, 1, 0.1), scene);
        hemi.intensity = 0.78;
        hemi.diffuse = BABYLON.Color3.FromHexString('#fff3df');
        hemi.groundColor = BABYLON.Color3.FromHexString('#574336');

        const sun = new BABYLON.DirectionalLight('sun',
            new BABYLON.Vector3(-0.42, -0.82, -0.38), scene);
        sun.position = new BABYLON.Vector3(2500, 4200, 1800);
        sun.intensity = 0.72;
        sun.diffuse = BABYLON.Color3.FromHexString('#ffedc7');
        this.sun = sun;
        const shadow = new BABYLON.ShadowGenerator(2048, sun);
        shadow.useBlurExponentialShadowMap = true;
        shadow.blurKernel = 24;
        shadow.darkness = 0.55;
        this.shadow = shadow;

        // Camera: orbit (LMB), pan (RMB), zoom (wheel) — a grand-strategy view.
        const cam = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, 0.62,
            5900, new BABYLON.Vector3(0, 56, 0), scene);
        cam.attachControl(canvas, true);
        cam.lowerRadiusLimit = 1900;
        cam.upperRadiusLimit = 10500;
        cam.wheelPrecision = 24;
        cam.panningSensibility = 48;
        cam.panningInertia = 0.84;
        cam.angularSensibilityX = 2600;
        cam.angularSensibilityY = 4200;
        cam.minZ = 1;
        cam.maxZ = 14000;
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

        // Dark walnut tabletop, a substantial board frame, and the actual printed
        // Deluxe 1444 game board. The drawing is the base layer; authoritative
        // ownership coins and unit miniatures sit just above its ink.
        const table = BABYLON.MeshBuilder.CreateBox('table', { width: 8600, depth: 5700, height: 90 }, scene);
        table.position.y = -40;
        const woodTexture = new BABYLON.DynamicTexture('walnutGrain', { width: 1024, height: 1024 }, scene, false);
        const woodCtx = woodTexture.getContext();
        woodCtx.fillStyle = '#342116'; woodCtx.fillRect(0, 0, 1024, 1024);
        for (let i = 0; i < 190; i++) {
            const y = (i / 190) * 1024;
            const shade = 28 + ((i * 37) % 20);
            woodCtx.strokeStyle = `rgba(${shade + 20},${shade + 5},${shade - 5},${0.10 + (i % 4) * 0.025})`;
            woodCtx.lineWidth = 1 + (i % 3);
            woodCtx.beginPath(); woodCtx.moveTo(0, y);
            woodCtx.bezierCurveTo(300, y + (i % 9) - 4, 700, y - (i % 7) + 3, 1024, y + (i % 5) - 2);
            woodCtx.stroke();
        }
        for (const [x, y, rx, ry] of [[180,250,52,12],[720,730,68,15],[530,420,34,10]]) {
            woodCtx.strokeStyle = 'rgba(15,8,5,.22)'; woodCtx.lineWidth = 3;
            for (let k = 0; k < 4; k++) {
                woodCtx.beginPath(); woodCtx.ellipse(x, y, rx - k * 9, ry - k * 2, 0, 0, Math.PI * 2); woodCtx.stroke();
            }
        }
        woodTexture.update(false);
        woodTexture.uScale = 5; woodTexture.vScale = 3;
        const woodMat = new BABYLON.StandardMaterial('walnut', scene);
        woodMat.diffuseTexture = woodTexture;
        woodMat.diffuseColor = new BABYLON.Color3(0.72, 0.62, 0.52);
        woodMat.specularColor = new BABYLON.Color3(0.12, 0.09, 0.06);
        woodMat.specularPower = 20;
        table.material = woodMat; table.receiveShadows = true;

        const boardWidth = EUMap.WORLD_X * 2, boardDepth = EUMap.WORLD_Z * 2;
        const frame = BABYLON.MeshBuilder.CreateBox('boardFrame',
            { width: boardWidth + 100, depth: boardDepth + 100, height: 50 }, scene);
        frame.position.y = 30;
        const frameMat = new BABYLON.StandardMaterial('boardFrameMat', scene);
        frameMat.diffuseColor = BABYLON.Color3.FromHexString('#49301f');
        frameMat.specularColor = BABYLON.Color3.FromHexString('#6c5036');
        frameMat.specularPower = 32;
        frame.material = frameMat; frame.receiveShadows = true;

        const board = BABYLON.MeshBuilder.CreateGround('printedBoard',
            { width: boardWidth, height: boardDepth, subdivisions: 1 }, scene);
        board.position.y = 55.5;
        board.isPickable = false;
        const boardMat = new BABYLON.StandardMaterial('printedBoardMat', scene);
        const boardTexture = new BABYLON.Texture('assets/eu/europa-board-1444.jpg', scene, false, false,
            BABYLON.Texture.TRILINEAR_SAMPLINGMODE, () => {}, err => console.warn('Map image could not be loaded', err));
        boardTexture.uScale = 1; boardTexture.vScale = -1; boardTexture.vOffset = 1;
        boardMat.diffuseTexture = boardTexture;
        boardMat.diffuseColor = new BABYLON.Color3(0.96, 0.94, 0.88);
        boardMat.emissiveColor = new BABYLON.Color3(0.035, 0.03, 0.025);
        boardMat.specularColor = new BABYLON.Color3(0.03, 0.025, 0.02);
        boardMat.specularPower = 8;
        board.material = boardMat;
        board.receiveShadows = true;

        const trimMat = new BABYLON.StandardMaterial('boardTrim', scene);
        trimMat.diffuseColor = BABYLON.Color3.FromHexString('#a27a45');
        trimMat.emissiveColor = BABYLON.Color3.FromHexString('#a27a45').scale(0.08);
        const trim = [
            [[0, 58.5, -(boardDepth / 2 + 32)], [boardWidth + 80, 4, 12]],
            [[0, 58.5,  (boardDepth / 2 + 32)], [boardWidth + 80, 4, 12]],
            [[-(boardWidth / 2 + 32), 58.5, 0], [12, 4, boardDepth + 80]],
            [[ (boardWidth / 2 + 32), 58.5, 0], [12, 4, boardDepth + 80]],
        ];
        trim.forEach(([pos, size], i) => {
            const rail = BABYLON.MeshBuilder.CreateBox('trim_' + i, { width: size[0], height: size[1], depth: size[2] }, scene);
            rail.position.set(...pos); rail.material = trimMat;
        });

        // Low, rounded enamel counters replace the oversized floating square blocks.
        for (const p of map.provinces) {
            const d = p.size ? 45 : 34;
            const base = BABYLON.MeshBuilder.CreateCylinder('coinEdge_' + p.name,
                { diameter: d + 5, height: 6, tessellation: 12 }, scene);
            base.position.set(p.x, 59, p.z);
            const baseMat = new BABYLON.StandardMaterial('coinEdgeMat_' + p.name, scene);
            baseMat.diffuseColor = BABYLON.Color3.FromHexString('#30251d');
            baseMat.specularColor = BABYLON.Color3.FromHexString('#887456');
            baseMat.specularPower = 24;
            base.material = baseMat; base.receiveShadows = true;

            const tile = BABYLON.MeshBuilder.CreateCylinder('p_' + p.name,
                { diameter: d, height: 4, tessellation: 12 }, scene);
            tile.position.set(p.x, 64, p.z);
            const mat = new BABYLON.StandardMaterial('m_' + p.name, scene);
            mat.diffuseColor = BABYLON.Color3.FromHexString('#8e8779');
            mat.specularColor = BABYLON.Color3.FromHexString('#b5a68e');
            mat.specularPower = 28;
            tile.material = mat;
            tile.receiveShadows = true;
            tile.enableEdgesRendering();
            tile.edgesWidth = 1.0;
            tile.edgesColor = new BABYLON.Color4(0.13, 0.09, 0.055, 1);
            tile.metadata = { kind: 'province', name: p.name };
            this._tiles[p.name] = tile;
        }

        // Selection ring follows the board surface and reads like a brass marker.
        const ring = BABYLON.MeshBuilder.CreateTorus('selRing',
            { diameter: 68, thickness: 3.5, tessellation: 32 }, scene);
        const rm = new BABYLON.StandardMaterial('selRingMat', scene);
        rm.diffuseColor = BABYLON.Color3.FromHexString('#e4ba6b');
        rm.emissiveColor = BABYLON.Color3.FromHexString('#d9ad5d').scale(0.18);
        ring.material = rm;
        ring.isVisible = false;
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 67;
        this._selectRing = ring;
    },

    _spawnToken(t) {
        const scene = this.scene;
        const root = new BABYLON.TransformNode('tok_' + t.type + '_' + t.realm, scene);
        root.position.set(t.x, 66, t.z);
        const realmHex = this.colorForRealm(t.realm);
        const realmColor = BABYLON.Color3.FromHexString(realmHex);
        const material = (name, color, metallic = 0.05) => {
            const mat = new BABYLON.StandardMaterial(name, scene);
            mat.diffuseColor = color;
            mat.specularColor = new BABYLON.Color3(metallic + 0.14, metallic + 0.11, metallic + 0.08);
            mat.specularPower = 42;
            return mat;
        };
        const enamel = material('enamel_' + t.type + '_' + t.realm, realmColor, 0.12);
        const dark = material('edge_' + t.type + '_' + t.realm, BABYLON.Color3.FromHexString('#30241b'), 0.08);
        const ivory = material('ivory_' + t.type + '_' + t.realm, BABYLON.Color3.FromHexString('#e8d9bd'), 0.03);
        const add = (mesh, y, mat) => { mesh.position.y = y; mesh.material = mat; mesh.parent = root; return mesh; };

        if (t.type === 'capital') {
            add(BABYLON.MeshBuilder.CreateCylinder('capitalBase', { diameter: 30, height: 7, tessellation: 16 }, scene), 4, dark);
            add(BABYLON.MeshBuilder.CreateCylinder('capitalKeep', { diameter: 18, height: 18, tessellation: 8 }, scene), 15, enamel);
            add(BABYLON.MeshBuilder.CreateCylinder('capitalCrown', { diameterTop: 11, diameterBottom: 22, height: 8, tessellation: 8 }, scene), 27, ivory);
            const jewel = add(BABYLON.MeshBuilder.CreateSphere('capitalJewel', { diameter: 8, segments: 8 }, scene), 34, enamel);
            jewel.scaling.y = 0.8;
        } else if (t.type === 'army') {
            add(BABYLON.MeshBuilder.CreateCylinder('armyBase', { diameter: 36, height: 7, tessellation: 16 }, scene), 4, dark);
            add(BABYLON.MeshBuilder.CreateCylinder('armyRim', { diameter: 31, height: 4, tessellation: 16 }, scene), 8, enamel);
            const body = add(BABYLON.MeshBuilder.CreateSphere('armyFigure', { diameter: 19, segments: 10 }, scene), 19, enamel);
            body.scaling.set(0.72, 1.08, 0.72);
            add(BABYLON.MeshBuilder.CreateSphere('armyHead', { diameter: 11, segments: 10 }, scene), 32, ivory);
            add(BABYLON.MeshBuilder.CreateSphere('armyHelmet', { diameter: 13, segments: 8 }, scene), 37, enamel);
            const pole = add(BABYLON.MeshBuilder.CreateCylinder('armyStandardPole', { diameter: 2.2, height: 24, tessellation: 6 }, scene), 34, dark);
            pole.position.x = 15;
            const flag = add(BABYLON.MeshBuilder.CreateBox('armyStandard', { width: 13, height: 9, depth: 2 }, scene), 39, enamel);
            flag.position.x = 21;
            flag.rotation.z = -0.08;
        } else { // navy: a low, enamelled ship counter with a visible sail
            add(BABYLON.MeshBuilder.CreateCylinder('navyBase', { diameter: 38, height: 7, tessellation: 16 }, scene), 4, dark);
            add(BABYLON.MeshBuilder.CreateBox('navyHull', { width: 33, depth: 13, height: 8 }, scene), 11, enamel);
            add(BABYLON.MeshBuilder.CreateCylinder('navyMast', { diameter: 2.5, height: 24, tessellation: 6 }, scene), 26, dark);
            const sail = add(BABYLON.MeshBuilder.CreatePlane('navySail', { width: 13, height: 17 }, scene), 29, ivory);
            sail.position.x = 3; sail.rotation.y = Math.PI / 2;
        }
        root.getChildMeshes().forEach(mesh => {
            mesh.metadata = { kind: 'token', token: t };
            mesh.receiveShadows = true;
            this.shadow.addShadowCaster(mesh);
        });
        root.metadata = { kind: 'token', token: t };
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
            const hex = owner ? this.colorForRealm(owner) : '#938977';
            const color = BABYLON.Color3.FromHexString(hex);
            const material = this._tiles[name].material;
            material.diffuseColor = color.scale(0.86);
            material.emissiveColor = color.scale(0.035);
        }
        const previous = this._tokens.slice();
        const previousMoves = this._moving.slice();
        this._tokens = [];
        this._moving = previousMoves.filter(m => previous.includes(m.rec));
        const retained = new Set();
        const upsert = token => {
            const area = String(token.area || '').toLocaleLowerCase('ru');
            const candidates = previous.filter(candidate => !retained.has(candidate)
                && candidate.meta.type === token.type
                && (token.type === 'capital' ? candidate.meta.province === token.province
                    : candidate.meta.realm === token.realm));
            const rec = candidates.find(candidate =>
                String(candidate.meta.area || '').toLocaleLowerCase('ru') === area) || candidates[0];
            if (!rec) { this._spawnToken(token); return; }
            retained.add(rec);
            const moved = rec.meta.x !== token.x || rec.meta.z !== token.z;
            rec.meta = token; token._rec = rec;
            rec.root.metadata = { kind: 'token', token };
            rec.root.getChildMeshes().forEach(child => {
                child.metadata = { kind: 'token', token };
                if (child.material && child.material.name.startsWith('enamel_')) {
                    child.material.diffuseColor = BABYLON.Color3.FromHexString(this.colorForRealm(token.realm));
                }
            });
            this._tokens.push(rec);
            if (moved) {
                this._moving = this._moving.filter(m => m.rec !== rec);
                this.moveTokenTo(rec, token.x, token.z);
            }
        };
        for (const row of rows) {
            if (!row.capital || !row.owner) continue;
            const tile = this._tiles[row.name];
            if (tile) upsert({ type: 'capital', realm: row.owner, province: row.name,
                area: row.area, x: tile.position.x, z: tile.position.z });
        }
        const armies = view.sieges && view.sieges.armies || [];
        for (const army of armies) {
            const area = String(army.where || '').toLocaleLowerCase('ru');
            const province = this._map.provinces.find(p => String(p.area || '').toLocaleLowerCase('ru') === area);
            if (!province) continue;
            upsert({ type: 'army', realm: army.realm, province: province.name,
                area: army.where, x: province.x, z: province.z, strength: army.strength });
        }
        // The public mats also describe fleets, while the siege sheet deliberately
        // lists land forces only. Put each fleet counter in its printed sea zone or port.
        for (const mat of Object.values(view.mats || {})) {
            for (const fleet of mat.armies || []) {
                const ships = (fleet.units || []).filter(unit => ['lightShip', 'heavyShip', 'galley'].includes(unit.type));
                if (!ships.length) continue;
                const where = String(fleet.where || '');
                let point = null;
                if (/^port:/i.test(where)) {
                    const province = this._map.provinceByName[where.slice(5)];
                    if (province) point = { x: province.x, z: province.z };
                } else point = this._map.seaPositionOf && this._map.seaPositionOf(where);
                if (!point) {
                    const province = this._map.provinces.find(p => String(p.area || '').toLocaleLowerCase('ru') === where.toLocaleLowerCase('ru'));
                    if (province) point = { x: province.x, z: province.z };
                }
                if (!point) continue;
                upsert({ type: 'navy', realm: mat.id, province: null, area: where,
                    x: point.x, z: point.z, count: ships.reduce((sum, unit) => sum + (Number(unit.count) || 0), 0) });
            }
        }
        for (const rec of previous) {
            if (retained.has(rec) || this._tokens.includes(rec)) continue;
            this._moving = this._moving.filter(m => m.rec !== rec);
            if (rec.root && !rec.root.isDisposed()) rec.root.dispose(false, true);
        }
    },

    onSelect(cb) { this._selectCb = cb; },

    /** Highlight a province (or token's province) by name; pass null to clear. */
    select(name) {
        if (this._selectRing) this._selectRing.isVisible = false;
        if (!name || !this._tiles[name]) return;
        const t = this._tiles[name];
        this._selectRing.position.set(t.position.x, 68, t.position.z);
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

    /** Smoothly move a token to a world position (a province or a sea zone). */
    moveTokenTo(rec, x, z) {
        if (!rec) return;
        this._moving.push({ rec, from: rec.root.position.clone(), to: new BABYLON.Vector3(x, 66, z), t: 0 });
    },

    moveToken(token, toProvinceName) {
        const rec = token._rec;
        const dest = this._map.provinceByName[toProvinceName];
        if (dest) this.moveTokenTo(rec, dest.x, dest.z);
    },

    focus(x, z) {
        if (this.camera) this.camera.setTarget(new BABYLON.Vector3(x, 56, z));
    },

    /** Per-frame: advance token tweens. */
    update(dt) {
        for (let i = this._moving.length - 1; i >= 0; i--) {
            const mv = this._moving[i];
            mv.t = Math.min(1, mv.t + dt * 1.4);
            const e = mv.t < 0.5 ? 2 * mv.t * mv.t : 1 - Math.pow(-2 * mv.t + 2, 2) / 2; // easeInOut
            mv.rec.root.position.x = mv.from.x + (mv.to.x - mv.from.x) * e;
            mv.rec.root.position.z = mv.from.z + (mv.to.z - mv.from.z) * e;
            mv.rec.root.position.y = 66 + Math.sin(mv.t * Math.PI) * 26; // a small tabletop hop
            if (mv.t >= 1) this._moving.splice(i, 1);
        }
    },

    renderFrame() {
        if (this.scene && this.scene.activeCamera) this.scene.render();
    },
};

if (typeof window !== 'undefined') window.EUWorld3D = EUWorld3D;
if (typeof module !== 'undefined') module.exports = EUWorld3D;
