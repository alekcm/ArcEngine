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
    _hoverRing: null,
    _moveMarks: [],
    _ownerMarks: new Map(),
    _modelTemplates: {},
    _modelLoads: {},
    _tokenMaterials: {},
    _occupationMat: null,
    _moveMat: null,
    _focusTween: null,
    _homeView: null,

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
        // Keep the scanned board crisp: exponential distance fog was tinting the
        // paper itself and flattening the map's contrast at the default camera range.
        scene.fogMode = BABYLON.Scene.FOGMODE_NONE;
        scene.ambientColor = new BABYLON.Color3(0.62, 0.57, 0.50);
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
        const cam = new BABYLON.ArcRotateCamera('cam', -Math.PI / 2, 0.42,
            5350, new BABYLON.Vector3(0, 56, 0), scene);
        cam.attachControl(canvas, true);
        cam.lowerRadiusLimit = 1350;
        cam.upperRadiusLimit = 9300;
        cam.wheelPrecision = 32;
        cam.panningSensibility = 58;
        cam.panningInertia = 0.84;
        cam.lowerBetaLimit = 0.25;
        cam.upperBetaLimit = 1.15;
        cam.angularSensibilityX = 4200;
        cam.angularSensibilityY = 6200;
        cam.inertia = 0.78;
        cam.minZ = 1;
        cam.maxZ = 14000;
        this.camera = cam;
        this._homeView = { alpha: cam.alpha, beta: cam.beta, radius: cam.radius,
            target: cam.target.clone() };

        // Picking: left click selects a province / token.
        scene.onPointerObservable.add(info => {
            if (info.type === BABYLON.PointerEventTypes.POINTERMOVE) {
                const hit = scene.pick(scene.pointerX, scene.pointerY,
                    mesh => !!(mesh && mesh.metadata && mesh.metadata.kind === 'province'));
                const mesh = hit && hit.hit ? hit.pickedMesh : null;
                if (mesh && this._hoverRing && mesh !== this._lastHover) {
                    this._lastHover = mesh;
                    this._hoverRing.position.x = mesh.position.x;
                    this._hoverRing.position.z = mesh.position.z;
                    this._hoverRing.isVisible = true;
                } else if (!mesh && this._hoverRing) {
                    this._lastHover = null;
                    this._hoverRing.isVisible = false;
                }
                return;
            }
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
        const woodMat = new BABYLON.StandardMaterial('walnut', scene);
        woodMat.diffuseColor = BABYLON.Color3.FromHexString('#35251a');
        woodMat.specularColor = BABYLON.Color3.FromHexString('#403020');
        woodMat.specularPower = 18;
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

        // The scan already contains the printed province artwork. Province
        // picking stays invisible instead of laying 754 extra coins over it.
        const hitMat = new BABYLON.StandardMaterial('provinceHitMaterial', scene);
        hitMat.diffuseColor = BABYLON.Color3.White();
        hitMat.alpha = 0.001;
        hitMat.disableLighting = true;
        hitMat.disableDepthWrite = true;
        hitMat.backFaceCulling = false;
        for (const p of map.provinces) {
            const hit = BABYLON.MeshBuilder.CreateDisc('hit_' + p.name,
                { radius: p.size ? 62 : 48, tessellation: 8 }, scene);
            hit.rotation.x = -Math.PI / 2;
            hit.position.set(p.x, 58, p.z);
            hit.material = hitMat;
            hit.isPickable = true;
            hit.metadata = { kind: 'province', name: p.name };
            this._tiles[p.name] = hit;
        }

        const ringMat = new BABYLON.StandardMaterial('selectionInkMat', scene);
        ringMat.diffuseColor = BABYLON.Color3.FromHexString('#f0c768');
        ringMat.emissiveColor = BABYLON.Color3.FromHexString('#d7a643').scale(0.16);
        const makeRing = (name, diameter, thickness, material) => {
            const ring = BABYLON.MeshBuilder.CreateTorus(name, { diameter, thickness, tessellation: 32 }, scene);
            ring.material = material;
            ring.rotation.x = Math.PI / 2;
            ring.position.y = 60;
            ring.isPickable = false;
            ring.isVisible = false;
            return ring;
        };
        this._selectRing = makeRing('selectedProvince', 84, 4, ringMat);
        const hoverMat = new BABYLON.StandardMaterial('hoverInkMat', scene);
        hoverMat.diffuseColor = BABYLON.Color3.FromHexString('#f7ead1');
        hoverMat.emissiveColor = BABYLON.Color3.FromHexString('#f7ead1').scale(0.18);
        this._hoverRing = makeRing('hoverProvince', 72, 2, hoverMat);
    },

    _modelSpec(type) {
        const dir = 'EU4/Токены, жетоны и модели/';
        if (type === 'army') return [dir, 'BF07EC300893CBFAA1192DFAD7834F2C3E5D971F_soldier_low-poly.obj'];
        if (type === 'navy') return [dir, 'FB63C915DB2529E0210C26EEDFD717929BB7E7A6_ship_low-poly.obj'];
        return null;
    },

    _loadModelTemplate(type) {
        if (this._modelTemplates[type]) return Promise.resolve(this._modelTemplates[type]);
        if (this._modelLoads[type]) return this._modelLoads[type];
        const spec = this._modelSpec(type);
        if (!spec || !BABYLON.SceneLoader || !BABYLON.SceneLoader.ImportMeshAsync) return Promise.resolve(null);
        this._modelLoads[type] = BABYLON.SceneLoader.ImportMeshAsync('', spec[0], spec[1], this.scene)
            .then(result => {
                const meshes = (result.meshes || []).filter(mesh => mesh && mesh.getTotalVertices && mesh.getTotalVertices() > 0);
                if (!meshes.length) return null;
                let minX = Infinity, minY = Infinity, minZ = Infinity;
                let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
                for (const mesh of meshes) {
                    mesh.computeWorldMatrix(true);
                    const box = mesh.getBoundingInfo().boundingBox;
                    minX = Math.min(minX, box.minimumWorld.x); minY = Math.min(minY, box.minimumWorld.y); minZ = Math.min(minZ, box.minimumWorld.z);
                    maxX = Math.max(maxX, box.maximumWorld.x); maxY = Math.max(maxY, box.maximumWorld.y); maxZ = Math.max(maxZ, box.maximumWorld.z);
                    mesh.isPickable = false;
                    mesh.setEnabled(false);
                }
                const template = { meshes, bounds: { minX, minY, minZ, maxX, maxY, maxZ } };
                this._modelTemplates[type] = template;
                return template;
            })
            .catch(error => {
                console.warn('EUWorld3D: модель не загрузилась, оставляю жетон-запаску', spec[1], error);
                return null;
            });
        return this._modelLoads[type];
    },

    _attachModel(rec, type) {
        if (!rec || rec.modelRoot || rec.root.isDisposed()) return;
        this._loadModelTemplate(type).then(template => {
            if (!template || rec.root.isDisposed() || rec.modelRoot) return;
            const b = template.bounds;
            const maxExtent = Math.max(b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ) || 1;
            const targetExtent = type === 'navy' ? 58 : 46;
            const scale = targetExtent / maxExtent;
            const holder = new BABYLON.TransformNode('asset_' + type + '_' + rec.meta.realm, this.scene);
            holder.parent = rec.root;
            holder.scaling.setAll(scale);
            holder.position.set(-(b.minX + b.maxX) * 0.5 * scale,
                4 - b.minY * scale, -(b.minZ + b.maxZ) * 0.5 * scale);
            for (const source of template.meshes) {
                const clone = source.clone('assetPart_' + type + '_' + rec.meta.realm, holder, true);
                if (!clone) continue;
                clone.setEnabled(true);
                clone.isVisible = true;
                clone.isPickable = true;
                clone.metadata = { kind: 'token', token: rec.meta };
                const key = type + ':' + rec.meta.realm;
                if (!this._tokenMaterials[key]) {
                    const mat = new BABYLON.StandardMaterial('miniature_' + key, this.scene);
                    const faction = BABYLON.Color3.FromHexString(this.colorForRealm(rec.meta.realm));
                    mat.diffuseColor = faction.scale(0.88);
                    mat.specularColor = BABYLON.Color3.FromHexString('#d7c7a4').scale(0.3);
                    mat.specularPower = 42;
                    this._tokenMaterials[key] = mat;
                }
                clone.material = this._tokenMaterials[key];
                clone.receiveShadows = true;
                this.shadow.addShadowCaster(clone);
            }
            rec.modelRoot = holder;
            if (rec.fallback) rec.fallback.setEnabled(false);
        });
    },

    _tokenOffset(t) {
        const id = String(t.realm || 'neutral');
        let hash = 0;
        for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
        const angle = (hash % 12) * Math.PI / 6;
        const ring = 23;
        const roleX = t.type === 'capital' ? -22 : t.type === 'navy' ? 22 : 0;
        const roleZ = t.type === 'capital' ? -15 : t.type === 'navy' ? 15 : 0;
        return { x: roleX + Math.cos(angle) * ring, z: roleZ + Math.sin(angle) * ring };
    },

    _spawnToken(t) {
        const scene = this.scene;
        const root = new BABYLON.TransformNode('tok_' + t.type + '_' + t.realm, scene);
        const offset = this._tokenOffset(t);
        root.position.set(t.x + offset.x, 55.5, t.z + offset.z);
        const realmColor = BABYLON.Color3.FromHexString(this.colorForRealm(t.realm));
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
        const fallback = new BABYLON.TransformNode('fallback_' + t.type + '_' + t.realm, scene);
        fallback.parent = root;
        const add = (mesh, y, mat) => { mesh.position.y = y; mesh.material = mat; mesh.parent = fallback; return mesh; };

        if (t.type === 'capital') {
            add(BABYLON.MeshBuilder.CreateCylinder('capitalBase', { diameter: 30, height: 7, tessellation: 16 }, scene), 4, dark);
            add(BABYLON.MeshBuilder.CreateCylinder('capitalKeep', { diameter: 18, height: 18, tessellation: 8 }, scene), 15, enamel);
            add(BABYLON.MeshBuilder.CreateCylinder('capitalCrown', { diameterTop: 11, diameterBottom: 22, height: 8, tessellation: 8 }, scene), 27, ivory);
            const jewel = add(BABYLON.MeshBuilder.CreateSphere('capitalJewel', { diameter: 8, segments: 8 }, scene), 34, enamel);
            jewel.scaling.y = 0.8;
        } else {
            // A proper low-profile faction base remains under the imported OBJ.
            const base = BABYLON.MeshBuilder.CreateCylinder('miniBase_' + t.type, { diameter: 36, height: 5, tessellation: 24 }, scene);
            base.position.y = 2.5; base.material = dark; base.parent = root;
            const top = BABYLON.MeshBuilder.CreateCylinder('miniBaseTop_' + t.type, { diameter: 31, height: 2, tessellation: 24 }, scene);
            top.position.y = 5; top.material = enamel; top.parent = root;
            if (t.type === 'army') {
                const body = add(BABYLON.MeshBuilder.CreateSphere('armyFigureFallback', { diameter: 18, segments: 10 }, scene), 17, enamel);
                body.scaling.set(0.72, 1.1, 0.72);
                add(BABYLON.MeshBuilder.CreateSphere('armyHeadFallback', { diameter: 10, segments: 10 }, scene), 30, ivory);
                const pole = add(BABYLON.MeshBuilder.CreateCylinder('armyPoleFallback', { diameter: 2, height: 20, tessellation: 6 }, scene), 34, dark);
                pole.position.x = 14;
                const flag = add(BABYLON.MeshBuilder.CreateBox('armyFlagFallback', { width: 12, height: 8, depth: 2 }, scene), 38, enamel);
                flag.position.x = 20;
            } else {
                add(BABYLON.MeshBuilder.CreateBox('shipHullFallback', { width: 32, depth: 12, height: 7 }, scene), 10, enamel);
                add(BABYLON.MeshBuilder.CreateCylinder('shipMastFallback', { diameter: 2, height: 22, tessellation: 6 }, scene), 25, dark);
                const sail = add(BABYLON.MeshBuilder.CreatePlane('shipSailFallback', { width: 12, height: 15 }, scene), 28, ivory);
                sail.position.x = 3; sail.rotation.y = Math.PI / 2;
            }
        }
        root.getChildMeshes().forEach(mesh => {
            mesh.metadata = { kind: 'token', token: t };
            mesh.receiveShadows = true;
            if (mesh !== fallback) this.shadow.addShadowCaster(mesh);
        });
        root.metadata = { kind: 'token', token: t };
        const rec = { root, fallback, meta: t, modelRoot: null };
        this._tokens.push(rec);
        t._rec = rec;
        if (t.type !== 'capital') this._attachModel(rec, t.type);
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

    _updateOwnershipMarks(rows) {
        const live = new Set();
        for (const row of rows) {
            const province = this._map.provinceByName[row.name];
            if (!province) continue;
            const changed = row.owner && row.owner !== this._map.ownerOf[row.name];
            const occupied = !!row.occupiedBy;
            if (!changed && !occupied) continue;
            live.add(row.name);
            let rec = this._ownerMarks.get(row.name);
            if (!rec) {
                const base = BABYLON.MeshBuilder.CreateCylinder('ownerMark_' + row.name,
                    { diameter: 28, height: 2, tessellation: 6 }, this.scene);
                base.position.set(province.x, 56.5, province.z);
                base.isPickable = false;
                const occupancy = BABYLON.MeshBuilder.CreateTorus('occupationMark_' + row.name,
                    { diameter: 34, thickness: 3, tessellation: 16 }, this.scene);
                occupancy.rotation.x = Math.PI / 2;
                occupancy.position.set(province.x + 20, 59, province.z);
                occupancy.isPickable = false;
                const dark = new BABYLON.StandardMaterial('ownerEdge_' + row.name, this.scene);
                dark.diffuseColor = BABYLON.Color3.FromHexString('#30251d');
                base.material = dark;
                rec = { base, mark: null, occupancy };
                this._ownerMarks.set(row.name, rec);
            }
            if (changed) {
                const key = 'owner-marker:' + row.owner;
                if (!this._tokenMaterials[key]) {
                    const mat = new BABYLON.StandardMaterial(key, this.scene);
                    const color = BABYLON.Color3.FromHexString(this.colorForRealm(row.owner));
                    mat.diffuseColor = color;
                    mat.emissiveColor = color.scale(0.12);
                    mat.specularColor = BABYLON.Color3.FromHexString('#e7d4a8').scale(0.22);
                    this._tokenMaterials[key] = mat;
                }
                rec.base.material = this._tokenMaterials[key];
            } else {
                rec.base.material = this.scene.getMaterialByName('ownerEdge_' + row.name);
            }
            rec.occupancy.isVisible = occupied;
            if (occupied) rec.occupancy.material = this._occupationMaterial();
        }
        for (const [name, rec] of this._ownerMarks) {
            if (live.has(name)) continue;
            if (rec.base && !rec.base.isDisposed()) rec.base.dispose();
            if (rec.occupancy && !rec.occupancy.isDisposed()) rec.occupancy.dispose();
            this._ownerMarks.delete(name);
        }
    },

    _occupationMaterial() {
        if (!this._occupationMat) {
            this._occupationMat = new BABYLON.StandardMaterial('occupationRed', this.scene);
            this._occupationMat.diffuseColor = BABYLON.Color3.FromHexString('#a94732');
            this._occupationMat.emissiveColor = BABYLON.Color3.FromHexString('#7e3022').scale(0.16);
        }
        return this._occupationMat;
    },

    showMoveTargets(names) {
        for (const mark of this._moveMarks) mark.dispose();
        this._moveMarks = [];
        for (const name of names || []) {
            const tile = this._tiles[name];
            if (!tile) continue;
            const mark = BABYLON.MeshBuilder.CreateTorus('moveTarget_' + name,
                { diameter: 66, thickness: 3, tessellation: 24 }, this.scene);
            mark.rotation.x = Math.PI / 2;
            mark.position.set(tile.position.x, 60, tile.position.z);
            mark.material = this._moveTargetMaterial();
            mark.isPickable = false;
            this._moveMarks.push(mark);
        }
    },

    _moveTargetMaterial() {
        if (!this._moveMat) {
            this._moveMat = new BABYLON.StandardMaterial('moveTargetMat', this.scene);
            this._moveMat.diffuseColor = BABYLON.Color3.FromHexString('#88b27a');
            this._moveMat.emissiveColor = BABYLON.Color3.FromHexString('#55784c').scale(0.22);
        }
        return this._moveMat;
    },

    /** Apply authoritative province ownership and army locations from EUView. */
    applyView(view) {
        if (!view) return;
        const rows = view.sieges && view.sieges.provinces || [];
        const byName = new Map(rows.map(p => [p.name, p]));
        this._updateOwnershipMarks(rows);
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
            const areaProvinces = this._map.provinces.filter(p => String(p.area || '').toLocaleLowerCase('ru') === area);
            if (!areaProvinces.length) continue;
            const point = this._map.areaPositionByName && this._map.areaPositionByName[areaProvinces[0].area]
                || { x: areaProvinces[0].x, z: areaProvinces[0].z };
            const province = areaProvinces.reduce((best, p) =>
                Math.hypot(p.x - point.x, p.z - point.z) < Math.hypot(best.x - point.x, best.z - point.z) ? p : best);
            upsert({ type: 'army', realm: army.realm, province: province.name,
                area: army.where, x: point.x, z: point.z, strength: army.strength });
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
        this._selectRing.position.set(t.position.x, 60, t.position.z);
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
        const offset = this._tokenOffset(rec.meta);
        this._moving.push({ rec, from: rec.root.position.clone(),
            to: new BABYLON.Vector3(x + offset.x, 55.5, z + offset.z), t: 0 });
    },

    moveToken(token, toProvinceName) {
        const rec = token._rec;
        const dest = this._map.provinceByName[toProvinceName];
        if (dest) this.moveTokenTo(rec, dest.x, dest.z);
    },

    focus(x, z) {
        if (!this.camera) return;
        this._focusTween = { from: this.camera.target.clone(), to: new BABYLON.Vector3(x, 56, z), t: 0 };
    },

    zoomBy(factor) {
        if (!this.camera) return;
        this.camera.radius = Math.max(this.camera.lowerRadiusLimit,
            Math.min(this.camera.upperRadiusLimit, this.camera.radius * factor));
    },

    resetView() {
        if (!this.camera || !this._homeView) return;
        this.camera.alpha = this._homeView.alpha;
        this.camera.beta = this._homeView.beta;
        this.camera.radius = this._homeView.radius;
        this.focus(this._homeView.target.x, this._homeView.target.z);
    },

    /** Per-frame: advance short, quiet movement and camera tweens. */
    update(dt) {
        if (this._focusTween) {
            const tween = this._focusTween;
            tween.t = Math.min(1, tween.t + dt * 2.5);
            const e = 1 - Math.pow(1 - tween.t, 3);
            this.camera.setTarget(BABYLON.Vector3.Lerp(tween.from, tween.to, e));
            if (tween.t >= 1) this._focusTween = null;
        }
        for (let i = this._moving.length - 1; i >= 0; i--) {
            const mv = this._moving[i];
            mv.t = Math.min(1, mv.t + dt * 2.2);
            const e = 1 - Math.pow(1 - mv.t, 3);
            mv.rec.root.position.x = mv.from.x + (mv.to.x - mv.from.x) * e;
            mv.rec.root.position.z = mv.from.z + (mv.to.z - mv.from.z) * e;
            mv.rec.root.position.y = mv.to.y + Math.sin(mv.t * Math.PI) * 2;
            if (mv.t >= 1) this._moving.splice(i, 1);
        }
    },

    renderFrame() {
        if (this.scene && this.scene.activeCamera) this.scene.render();
    },
};

if (typeof window !== 'undefined') window.EUWorld3D = EUWorld3D;
if (typeof module !== 'undefined') module.exports = EUWorld3D;
