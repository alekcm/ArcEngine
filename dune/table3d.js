/* table3d.js — the 3D table for Dune, built with the exact visual language of
   the EU 3D campaign client (js/eu/EUWorld3D.js):
     • fullscreen Babylon canvas: sky-blue clear, EXP2 sky fog, one sun with a
       blurred shadow map and a hemispheric fill;
     • a parchment ground plane (#cdb892) carrying the printed Arrakis board;
     • every territory is a flat raised plate (a box, width/height by terrain,
       ink edges, neutral colour until a faction holds it) standing on the
       board — EU's province tiles, one to one;
     • strongholds are EU capitals (shaft + orb), armies are EU army tokens
       (disc base + conical helmet + banner) in their faction colour;
     • the storm is a wedge arc on the sand, homeworlds are shield discs on the
       outer ring, the selection is EU's gold torus;
     • LMB orbit, RMB pan, wheel zoom; a click picks a tile / token / shield
       and routes its metadata to game.js. */

const DuneTable3D = (() => {
  const DEFAULT_ALPHA = -Math.PI / 2;
  const DEFAULT_BETA = Math.PI / 3.1;      // EU's camera pitch
  const DEFAULT_RADIUS = 52;
  const CAMERA_FOV = 0.7;
  const SIZE = 40;                          // the map is 100% = 40 world units
  const GROUND = '#cdb892';                 // EU parchment ground
  const NEUTRAL = '#c9b083';                // neutral tile: parchment tan
  const CITY_TILE = '#b28f56';              // stronghold plate: darker tan

  let canvas = null, engine = null, scene = null, camera = null, shadow = null;
  let labels = null, ready = false, selectCb = null;
  let selectRing = null, stormRoot = null;

  let sites = [], factions = [], selectedSite = null, selectedHomeworld = null;
  let homeworlds = [];
  let stormStarted = false, stormSector = 0, armyOverlay = null;
  let armiesData = {}, spiceData = {}, markersData = {};

  const tiles = new Map();        // site id -> { root, body, mat, height, width }
  const tokens = new Map();       // key -> root
  const homeworldRoots = new Map();
  const labelEls = new Map();

  const TERRAIN_LIFT = { sand: 0.42, rock: 0.66, polar: 0.3 };
  const TERRAIN_TINT = { sand: '#d4bb84', rock: '#b7955f', polar: '#c9c19f' };

  // map percentages -> world (x east, z south, y up)
  function point(x, y, height = 0) {
    return { x: (Number(x) / 100 - 0.5) * SIZE, y: height, z: (Number(y) / 100 - 0.5) * SIZE };
  }
  function vector(x, y, height = 0) {
    const p = point(x, y, height);
    return new BABYLON.Vector3(p.x, p.y, p.z);
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function inkMesh(mesh, width = 1.1) {
    mesh.enableEdgesRendering();
    mesh.edgesWidth = width;
    mesh.edgesColor = new BABYLON.Color4(0.09, 0.09, 0.09, 1);
    return mesh;
  }

  function paint(name, hex, emissive = 0.12) {
    const mat = new BABYLON.StandardMaterial(name, scene);
    const c = BABYLON.Color3.FromHexString(hex);
    mat.diffuseColor = c;
    mat.specularColor = BABYLON.Color3.Black();
    mat.emissiveColor = c.scale(emissive);
    return mat;
  }

  function tint(mat, hex, emissive = 0.12) {
    const c = BABYLON.Color3.FromHexString(hex);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(emissive);
  }

  function disposeTree(root) {
    if (!root) return;
    const mats = new Set();
    for (const mesh of root.getChildMeshes()) {
      if (mesh.material) mats.add(mesh.material);
      mesh.dispose();
    }
    for (const mat of mats) mat.dispose();
    root.dispose();
  }

  function makeRoot(name) { return new BABYLON.TransformNode(name, scene); }

  function addChild(mesh, root, cast = true) {
    mesh.parent = root;
    if (cast && shadow) shadow.addShadowCaster(mesh);
    return mesh;
  }

  function tag(root, meta) {
    root.metadata = meta;
    root.getChildMeshes().forEach((mesh) => { mesh.metadata = meta; });
    return root;
  }

  function isStronghold(site) { return !!site.city && site.id !== 'hidden-mobile-stronghold'; }

  // ── engine ────────────────────────────────────────────────────────────────
  function init(canvasEl) {
    if (ready) return true;
    if (typeof BABYLON === 'undefined') { console.warn('DuneTable3D: libs/babylon.js не загружен.'); return false; }
    canvas = canvasEl || document.getElementById('world3d');
    if (!canvas) return false;
    try {
      engine = new BABYLON.Engine(canvas, true, {
        preserveDrawingBuffer: false, stencil: true, antialias: true,
        adaptToDeviceRatio: true, powerPreference: 'high-performance',
      }, false);
    } catch (error) { console.error('DuneTable3D: WebGL недоступен', error); return false; }

    scene = new BABYLON.Scene(engine);
    scene.clearColor = new BABYLON.Color4(0.662, 0.811, 0.890, 1);
    scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    scene.fogColor = BABYLON.Color3.FromHexString('#a9cfe3');
    scene.fogDensity = 0.00022;
    scene.ambientColor = new BABYLON.Color3(0.6, 0.6, 0.6);

    const hemi = new BABYLON.HemisphericLight('hemi', new BABYLON.Vector3(0.2, 1, 0.1), scene);
    hemi.intensity = 0.55;
    hemi.diffuse = BABYLON.Color3.FromHexString('#fff7e6');
    hemi.groundColor = BABYLON.Color3.FromHexString('#c2c7ad');

    const sun = new BABYLON.DirectionalLight('sun', new BABYLON.Vector3(-0.55, -0.85, -0.35), scene);
    sun.position = new BABYLON.Vector3(900, 1400, 600);
    sun.intensity = 0.85;
    sun.diffuse = BABYLON.Color3.FromHexString('#ffedc7');
    shadow = new BABYLON.ShadowGenerator(2048, sun);
    shadow.useBlurExponentialShadowMap = true;
    shadow.blurKernel = 24;
    shadow.darkness = 0.55;

    camera = new BABYLON.ArcRotateCamera('cam', DEFAULT_ALPHA, DEFAULT_BETA, DEFAULT_RADIUS, new BABYLON.Vector3(0, 0, 1.6), scene);
    camera.attachControl(canvas, true);
    camera.lowerRadiusLimit = 10;
    camera.upperRadiusLimit = 120;
    camera.wheelPrecision = 20;
    camera.panningSensibility = 36;
    camera.panningInertia = 0.82;
    camera.angularSensibilityX = 2200;
    camera.angularSensibilityY = 2200;
    camera.minZ = 0.5;
    camera.maxZ = 900;
    camera.fov = CAMERA_FOV;

    scene.onPointerObservable.add((info) => {
      if (info.type !== BABYLON.PointerEventTypes.POINTERPICK || !selectCb) return;
      const mesh = info.pickInfo && info.pickInfo.pickedMesh;
      const meta = mesh && mesh.metadata;
      if (!meta) return;
      if (meta.kind === 'ground') {
        const hit = info.pickInfo.pickedPoint;
        const pick = hit ? nearestSite(hit) : null;
        selectCb(pick || { kind: 'board', id: null });
        return;
      }
      if (meta.kind !== 'storm') selectCb(meta);
    });

    selectRing = BABYLON.MeshBuilder.CreateTorus('selRing', { diameter: 2.6, thickness: 0.22, tessellation: 36 }, scene);
    selectRing.rotation.x = Math.PI / 2;
    const ringMat = new BABYLON.StandardMaterial('selRingMat', scene);
    ringMat.emissiveColor = BABYLON.Color3.FromHexString('#ffd23f');
    ringMat.disableLighting = true;
    selectRing.material = ringMat;
    selectRing.isVisible = false;

    stormRoot = makeRoot('storm');
    stormRoot.setEnabled(false);

    engine.runRenderLoop(() => {
      if (!scene || scene.isDisposed) return;
      scene.render();
      syncLabels();
    });
    window.addEventListener('resize', resize);
    canvas.addEventListener('webglcontextlost', () => { ready = false; });

    ready = true;
    return true;
  }

  function resize() { if (engine) engine.resize(); }

  // ── the board: EU's parchment ground + the printed Arrakis circle ────────
  function buildBoard() {
    if (!scene) return;
    const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: SIZE * 4, height: SIZE * 4, subdivisions: 2 }, scene);
    ground.position.y = -0.02;
    ground.receiveShadows = true;
    const gm = paint('groundMat', GROUND, 0.18);
    ground.material = gm;
    ground.metadata = { kind: 'ground' };
    loadTexture();
  }

  let boardDecal = null;
  function loadTexture() {
    if (typeof Image === 'undefined' || typeof location === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      if (!scene || scene.isDisposed) return;
      const size = 2048;
      const texture = new BABYLON.DynamicTexture('boardTexture', { width: size, height: size }, scene, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE, BABYLON.Constants.TEXTUREFORMAT_RGBA, false);
      const ctx = texture.getContext();
      ctx.clearRect(0, 0, size, size);
      // The art is 1100×1005: site percents read as percents of the image, so the
      // image is stretched to the square decal. The printed circle (centre
      // 551,492 px, radius 487 px) becomes an ellipse on the square.
      const cx = (551 / 1100) * size, cy = (492 / 1005) * size;
      const rx = (487 / 1100) * size, ry = (487 / 1005) * size;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, size, size);
      ctx.restore();
      texture.hasAlpha = true;
      texture.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE;
      texture.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
      texture.update();

      boardDecal = BABYLON.MeshBuilder.CreateGround('boardDecal', { width: SIZE, height: SIZE, subdivisions: 1 }, scene);
      boardDecal.position.y = 0.005;
      const dm = new BABYLON.StandardMaterial('boardDecalMat', scene);
      dm.diffuseTexture = texture;
      dm.opacityTexture = texture;
      dm.useAlphaFromDiffuseTexture = true;
      dm.diffuseColor = new BABYLON.Color3(1, 1, 1);
      dm.emissiveColor = new BABYLON.Color3(0.34, 0.31, 0.26);
      dm.specularColor = BABYLON.Color3.Black();
      dm.backFaceCulling = true;
      boardDecal.material = dm;
      boardDecal.receiveShadows = true;
      boardDecal.metadata = { kind: 'ground' };
    };
    img.onerror = () => console.warn('DuneTable3D: не удалось загрузить assets/dune-board.png');
    img.src = 'assets/dune-board.png';
  }

  // ── territory plates (EU province tiles) ────────────────────────────────
  function siteTile(site) {
    const city = isStronghold(site);
    const width = city ? 1.55 : 1.22;
    const height = city ? 0.9 : (TERRAIN_LIFT[site.terrain] ?? 0.42) + ((site.sector ?? 0) % 3) * 0.06;
    const root = makeRoot('tile-' + site.id);
    const mat = paint('tileMat-' + site.id, city ? CITY_TILE : (TERRAIN_TINT[site.terrain] || NEUTRAL), 0.16);
    const body = BABYLON.MeshBuilder.CreateBox('tileBody-' + site.id, { width, depth: width, height }, scene);
    body.position.y = height / 2;
    body.material = mat;
    body.receiveShadows = true;
    inkMesh(body, 1.1);
    body.parent = root;
    return { root, body, mat, height, width, city };
  }

  // ── tokens (EU silhouettes: capital shaft+orb, army disc+helmet+banner) ──
  function capitalToken(height) {
    const root = makeRoot('capital');
    const shaft = addChild(BABYLON.MeshBuilder.CreateCylinder('c1', { diameter: 0.34, height: 1.6, tessellation: 10 }, scene), root);
    shaft.position.y = height + 0.8;
    const tip = addChild(BABYLON.MeshBuilder.CreateSphere('c2', { diameter: 0.62, segments: 10 }, scene), root);
    tip.position.y = height + 1.75;
    const mat = paint('capMat', '#3a2c1a', 0.1);
    shaft.material = mat;
    tip.material = paint('capTip', '#ffd889', 0.3);
    return root;
  }

  function armyToken(hex) {
    const root = makeRoot('army');
    const base = addChild(BABYLON.MeshBuilder.CreateCylinder('a1', { diameter: 1.05, height: 0.3, tessellation: 16 }, scene), root);
    base.position.y = 0.15;
    const helmet = addChild(BABYLON.MeshBuilder.CreateCylinder('a2', { diameterTop: 0.08, diameterBottom: 0.72, height: 0.95, tessellation: 12 }, scene), root);
    helmet.position.y = 0.78;
    const banner = addChild(BABYLON.MeshBuilder.CreateBox('a3', { width: 0.14, depth: 0.66, height: 1.15 }, scene), root);
    banner.position.y = 1.45;
    const mat = paint('armMat', hex, 0.2);
    base.material = mat;
    helmet.material = mat;
    banner.material = mat;
    return root;
  }

  function spiceCrystals(site, amount) {
    const root = makeRoot('spice');
    const gold = paint('spiceMat', '#e8a93a', 0.3);
    const pile = clamp(Math.ceil((Number(amount) || 1) / 4), 1, 3);
    for (let i = 0; i < pile; i++) {
      const crystal = addChild(BABYLON.MeshBuilder.CreateCylinder('spiceCrystal', { diameterTop: 0, diameterBottom: 0.44, height: 0.7 + (i % 2) * 0.22, tessellation: 5 }, scene), root);
      const a = (i / pile) * Math.PI * 2;
      crystal.position.set(Math.cos(a) * 0.3, 0.36, Math.sin(a) * 0.3);
      crystal.material = gold;
    }
    return root;
  }

  function homeworldShield(field) {
    const f = factions.find((item) => item.id === field.faction);
    const hex = f ? f.color : '#c79a3a';
    const root = makeRoot('hw-' + field.id);
    const disc = addChild(BABYLON.MeshBuilder.CreateCylinder('hwDisc', { diameter: 2.3, height: 0.42, tessellation: 28 }, scene), root);
    disc.position.y = 0.21;
    disc.material = paint('hwMat-' + field.id, hex, 0.2);
    const rim = addChild(BABYLON.MeshBuilder.CreateTorus('hwRim', { diameter: 2.3, thickness: 0.18, tessellation: 28 }, scene), root);
    rim.position.y = 0.44;
    rim.material = paint('hwRimMat', '#f3ead6', 0.25);
    inkMesh(rim, 0.9);
    const banner = addChild(BABYLON.MeshBuilder.CreateCylinder('hwPole', { diameter: 0.11, height: 1.5, tessellation: 8 }, scene), root);
    banner.position.y = 1.15;
    banner.material = paint('hwPoleMat', '#2a2118');
    const flag = addChild(BABYLON.MeshBuilder.CreateBox('hwFlag', { width: 0.14, depth: 0.8, height: 0.56 }, scene), root);
    flag.position.y = 1.7;
    flag.material = paint('hwFlagMat', hex, 0.25);
    return tag(root, { kind: 'homeworld', id: field.id });
  }

  // The storm: three amber spikes on the active sector and a short arc of the
  // storm front; it sweeps around the board one 20° sector at a time.
  function stormArc(sector) {
    for (const child of stormRoot.getChildMeshes()) child.dispose();
    const mat = paint('stormMat', '#e8803a', 0.45);
    mat.alpha = 0.92;
    // The board is read clockwise from the top: sector k spans k*20°..k*20+20°
    // of the disc (DuneModel.sectorFromPoint), so its centre is at k*20+10.
    const centre = ((sector * 20 + 10 - 90) * Math.PI) / 180;
    const edge = SIZE * 0.5;
    // Three amber sand spires riding the sector, plus a low wall on the outer rim.
    for (const [d, r, h] of [[-0.12, 1.1, 1.8], [0, 1.17, 2.4], [0.12, 1.1, 1.7]]) {
      const a = centre + d;
      const spike = BABYLON.MeshBuilder.CreateCylinder('stormSpike', { diameterTop: 0.06, diameterBottom: 1.6, height: h, tessellation: 8 }, scene);
      spike.position.set(Math.cos(a) * edge * r, h / 2, Math.sin(a) * edge * r);
      spike.material = mat;
      spike.parent = stormRoot;
      inkMesh(spike, 0.9);
    }
    for (let i = -2; i <= 2; i++) {
      const a = centre + i * 0.075;
      const seg = BABYLON.MeshBuilder.CreateBox('stormFront', { width: 0.3, depth: 1.2, height: 0.85 }, scene);
      seg.position.set(Math.cos(a) * edge * 1.01, 0.42, Math.sin(a) * edge * 1.01);
      seg.rotation.y = -a;
      seg.material = mat;
      seg.parent = stormRoot;
      inkMesh(seg, 0.8);
    }
    stormRoot.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'storm' }; });
    stormRoot.setEnabled(true);
  }

  // ── sync ────────────────────────────────────────────────────────────────
  function ownerOf(siteId) {
    const holders = (armiesData[siteId] || []).filter((entry) => entry && entry.count > 0 && factions.some((f) => f.id === entry.faction));
    if (!holders.length) return null;
    return holders.slice().sort((a, b) => b.count - a.count)[0].faction;
  }

  function syncTiles() {
    const wanted = new Set();
    for (const site of sites) {
      wanted.add(site.id);
      if (!tiles.has(site.id)) tiles.set(site.id, siteTile(site));
      const tile = tiles.get(site.id);
      const p = point(site.x, site.y, 0);
      tile.root.position.set(p.x, 0, p.z);
      const owner = ownerOf(site.id);
      const f = owner ? factions.find((item) => item.id === owner) : null;
      tint(tile.mat, f ? f.color : (tile.city ? CITY_TILE : (TERRAIN_TINT[site.terrain] || NEUTRAL)), 0.16);
    }
    for (const [id, tile] of [...tiles]) {
      if (!wanted.has(id)) { disposeTree(tile.root); tiles.delete(id); }
    }
  }

  function syncTokens() {
    const wanted = new Set();
    for (const site of sites) {
      const tile0 = tiles.get(site.id);
      if (!tile0) continue;
      if (isStronghold(site)) {
        const key = `cap:${site.id}`;
        wanted.add(key);
        if (!tokens.has(key)) tokens.set(key, capitalToken(tile0.height));
        const root = tokens.get(key);
        root.position.set(tile0.root.position.x, 0, tile0.root.position.z);
        root.metadata = { kind: 'site', id: site.id };
        root.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'site', id: site.id }; });
      }
      if (site.id === 'hidden-mobile-stronghold') continue;
      const tile = tiles.get(site.id);
      if (!tile) continue;
      const holders = (armiesData[site.id] || []).filter((entry) => entry && entry.count > 0 && factions.some((f) => f.id === entry.faction));
      holders.forEach((entry, index) => {
        const key = `army:${site.id}:${entry.faction}`;
        wanted.add(key);
        if (!tokens.has(key)) {
          const f = factions.find((item) => item.id === entry.faction);
          tokens.set(key, armyToken(f ? f.color : '#c79a3a'));
        }
        const root = tokens.get(key);
        const spread = holders.length > 1 ? 0.62 : 0;
        const angle = (index / Math.max(1, holders.length)) * Math.PI * 2 + 0.7;
        root.position.set(
          tile.root.position.x + Math.cos(angle) * spread,
          tile.height,
          tile.root.position.z + Math.sin(angle) * spread,
        );
        root.metadata = { kind: 'site', id: site.id };
        root.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'site', id: site.id }; });
      });
      const amount = Number(spiceData[site.id]) || 0;
      if (amount > 0) {
        const key = `spice:${site.id}`;
        wanted.add(key);
        if (!tokens.has(key)) tokens.set(key, spiceCrystals(site, amount));
        const root = tokens.get(key);
        root.position.set(tile.root.position.x + 0.58, tile.height, tile.root.position.z + 0.58);
        root.metadata = { kind: 'site', id: site.id };
        root.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'site', id: site.id }; });
      }
      const marks = markersData[site.id];
      if (marks && marks.length) {
        marks.forEach((kind, index) => {
          const key = `mark:${site.id}:${kind}`;
          wanted.add(key);
          if (!tokens.has(key)) {
            const color = { terror: '#c0392b', ambassador: '#b28399', nofield: '#8ca2b0', discovery: '#68a6b0', aftermath: '#7a6a58' }[kind] || '#c79a3a';
            const root = makeRoot(key);
            const cap = addChild(BABYLON.MeshBuilder.CreateCylinder('mkCap', { diameterTop: 0.12, diameterBottom: 0.4, height: 0.55, tessellation: 10 }, scene), root);
            cap.position.y = 0.27;
            cap.material = paint('mkMat', color, 0.3);
            inkMesh(cap, 0.8);
            tokens.set(key, root);
          }
          const root = tokens.get(key);
          const angle = index * 1.3 + 2.4;
          root.position.set(tile.root.position.x + Math.cos(angle) * 0.55, tile.height, tile.root.position.z + Math.sin(angle) * 0.55);
          root.metadata = { kind: 'site', id: site.id };
          root.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'site', id: site.id }; });
        });
      }
      if (armyOverlay && armyOverlay.siteId === site.id && armyOverlay.count > 0) {
        const key = `advisor:${site.id}`;
        wanted.add(key);
        if (!tokens.has(key)) {
          const root = makeRoot(key);
          const adv = factions.find((f) => f.id === 'bene-gesserit');
          const mark = addChild(BABYLON.MeshBuilder.CreateCylinder('advMark', { diameter: 0.62, height: 0.42, tessellation: 12 }, scene), root);
          mark.position.y = 0.21;
          mark.material = paint('advMat', adv ? adv.color : '#a38cbb', 0.28);
          inkMesh(mark, 0.8);
          tokens.set(key, root);
        }
        const root = tokens.get(key);
        root.position.set(tile.root.position.x - 0.55, tile.height, tile.root.position.z - 0.55);
        root.metadata = { kind: 'site', id: site.id };
        root.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'site', id: site.id }; });
      }
    }
    for (const [key, root] of [...tokens]) {
      if (!wanted.has(key)) { disposeTree(root); tokens.delete(key); }
    }
  }

  function syncHomeworlds() {
    const wanted = new Set();
    for (const field of homeworlds) {
      wanted.add(field.id);
      if (!homeworldRoots.has(field.id)) homeworldRoots.set(field.id, homeworldShield(field));
      const root = homeworldRoots.get(field.id);
      const p = point(field.x, field.y, 0);
      root.position.set(p.x, 0.02, p.z);
    }
    for (const [id, root] of [...homeworldRoots]) {
      if (!wanted.has(id)) { disposeTree(root); homeworldRoots.delete(id); }
    }
  }

  function update(data = {}) {
    if (data.sites) sites = data.sites;
    if (data.factions) factions = data.factions;
    if ('selectedSite' in data) selectedSite = data.selectedSite || null;
    if ('selectedHomeworld' in data) selectedHomeworld = data.selectedHomeworld || null;
    if (Array.isArray(data.homeworlds)) homeworlds = data.homeworlds;
    if ('stormStarted' in data) stormStarted = !!data.stormStarted;
    if ('stormSector' in data) stormSector = Number(data.stormSector) || 0;
    if ('armyOverlay' in data) armyOverlay = data.armyOverlay || null;
    if (data.armies) armiesData = data.armies;
    if (data.spiceOnMap) spiceData = data.spiceOnMap;
    if (data.markers) markersData = data.markers;
    if (!ready) return;

    syncTiles();
    syncTokens();
    syncHomeworlds();

    const tile = selectedSite ? tiles.get(selectedSite) : null;
    selectRing.isVisible = !!tile;
    if (tile) {
      selectRing.position.set(tile.root.position.x, tile.height + 0.14, tile.root.position.z);
      selectRing.scaling.setAll(tile.width / 1.45);
    }

    if (stormStarted) stormArc(stormSector);
    else stormRoot.setEnabled(false);
    syncLabels();
  }

  // ── picking ─────────────────────────────────────────────────────────────
  function nearestSite(point3d) {
    const mx = (point3d.x / SIZE + 0.5) * 100;
    const my = (point3d.z / SIZE + 0.5) * 100;
    if (Math.hypot(mx - 50, my - 49) > 50) return null;
    let best = null, bestDist = 4.2;
    for (const site of sites) {
      const dist = Math.hypot(site.x - mx, site.y - my);
      if (dist < bestDist) { bestDist = dist; best = { kind: 'site', id: site.id }; }
    }
    let bestWorld = null, bestWorldDist = 5.2;
    for (const field of homeworlds) {
      const dist = Math.hypot(field.x - mx, field.y - my);
      if (dist < bestWorldDist) { bestWorldDist = dist; bestWorld = { kind: 'homeworld', id: field.id }; }
    }
    if (bestWorld && (!best || bestWorldDist < bestDist)) return bestWorld;
    return best;
  }

  // ── labels (DOM projection, as in the EU HUD) ───────────────────────────
  function project(x, y, height = 0) {
    if (!camera || !engine || !scene) return null;
    const w = engine.getRenderWidth(), h = engine.getRenderHeight();
    if (!w || !h) return null;
    const p = BABYLON.Vector3.Project(vector(x, y, height), BABYLON.Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(w, h));
    return { x: (p.x / w) * 100, y: (p.y / h) * 100 };
  }

  function placeLabel(el, p) {
    el.style.left = `${p.x}%`;
    el.style.top = `${p.y}%`;
  }

  function syncLabels() {
    if (!labels || !ready) return;
    const close = !!camera && camera.radius < 34;
    for (const site of sites) {
      const city = isStronghold(site);
      const show = city || close || site.id === selectedSite;
      let el = labelEls.get('site:' + site.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'site-label' + (city ? ' city' : '');
        el.textContent = site.name;
        labels.appendChild(el);
        labelEls.set('site:' + site.id, el);
      }
      el.style.display = show ? '' : 'none';
      if (!show) continue;
      el.classList.toggle('sel', site.id === selectedSite);
      const tile = tiles.get(site.id);
      const lift = tile ? tile.height + (city ? 0.5 : 0.35) : 0.5;
      const p = project(site.x, site.y, lift);
      if (p) placeLabel(el, p);
    }
    for (const field of homeworlds) {
      let el = labelEls.get('hw:' + field.id);
      const f = factions.find((item) => item.id === field.faction);
      if (!el) {
        el = document.createElement('div');
        el.className = 'hw-label';
        el.textContent = field.name;
        labels.appendChild(el);
        labelEls.set('hw:' + field.id, el);
      }
      el.style.setProperty('--faction-color', f ? f.color : '#c79a3a');
      el.classList.toggle('sel', field.id === selectedHomeworld);
      const p = project(field.x, field.y, 2.0);
      if (p) placeLabel(el, p);
    }
    for (const [key, el] of [...labelEls]) {
      const [kind, id] = key.split(':');
      const alive = kind === 'site' ? sites.some((site) => site.id === id) : homeworlds.some((field) => field.id === id);
      if (!alive) { el.remove(); labelEls.delete(key); }
    }
  }

  function onSelect(cb) { selectCb = cb; }
  function setLabels(el) { labels = el; }

  function resetCamera() {
    if (!camera) return;
    camera.alpha = DEFAULT_ALPHA;
    camera.beta = DEFAULT_BETA;
    camera.radius = DEFAULT_RADIUS;
    camera.setTarget(new BABYLON.Vector3(0, 0, 1.6));
  }

  function pointPercent(x, y, height = 0) {
    const p = point(x, y, height);
    return { x: p.x, z: p.z };
  }

  return {
    init, resize, buildBoard, loadTexture, update, syncLabels, setLabels, project, onSelect, resetCamera,
    point, pointPercent, setMarkers: (m) => { markersData = m || {}; },
    status: () => ({ ready, decal: !!boardDecal, tiles: tiles.size, sites: sites.length, homeworlds: homeworlds.length, stormStarted }),
    get engine() { return engine; },
    get scene() { return scene; },
  };
})();

if (typeof window !== 'undefined') window.DuneTable3D = DuneTable3D;
if (typeof module !== 'undefined') module.exports = DuneTable3D;
