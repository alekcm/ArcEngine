/* table3d.js — the 3D table for Dune, rebuilt on the EU client's visual language:
   a fullscreen Babylon canvas, sky-coloured fog, one sun with real shadows and
   ink edges on every object. Arrakis is a round board on a dark felt stand:
   strongholds are gold keeps, armies are standard-bearer banners, spice is
   amber crystal, the storm is an orange ring and the homeworlds are floating
   discs on the outer ring. SITES and game facts come from game.js / model.js. */

const DuneTable3D = (() => {
  const VIEW_KEY = 'arcengine.dune.view3d';
  const DEFAULT_ALPHA = -Math.PI / 2;
  const DEFAULT_BETA = 0.94;
  const DEFAULT_RADIUS = 68;
  const CAMERA_FOV = 0.68;
  const SIZE = 40;              // board plane in world units (100% of the map = SIZE)
  const BOARD_Y = 0.32;

  let canvas = null, engine = null, scene = null, camera = null, shadow = null;
  let board = null, labels = null, ready = false, textureReady = false;
  let selectCb = null;
  let selectRing = null, stormRoot = null;

  let sites = [], factions = [], selectedSite = null, selectedHomeworld = null;
  let homeworlds = [];
  let stormStarted = false, stormSector = 0, armyOverlay = null;
  let armiesData = {}, spiceData = {};

  const pieces = new Map();      // persistent key -> TransformNode
  const homeworldRoots = new Map();
  const labelEls = new Map();

  function point(x, y, height = 0) {
    return { x: (Number(x) / 100 - 0.5) * SIZE, y: height, z: (Number(y) / 100 - 0.5) * SIZE };
  }

  function vector(x, y, height = 0) {
    const p = point(x, y, height);
    return new BABYLON.Vector3(p.x, p.y, p.z);
  }

  function ink(mesh, width = 1.1) {
    mesh.enableEdgesRendering();
    mesh.edgesWidth = width;
    mesh.edgesColor = new BABYLON.Color4(0.09, 0.09, 0.09, 1);
    return mesh;
  }

  function material(name, color, emissive = 0.12) {
    const mat = new BABYLON.StandardMaterial(name, scene);
    const c = BABYLON.Color3.FromHexString(color);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(emissive);
    mat.specularColor = BABYLON.Color3.Black();
    return mat;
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

  function makeRoot(name) {
    return new BABYLON.TransformNode(name, scene);
  }

  function addChild(mesh, root, cast = true) {
    mesh.parent = root;
    if (cast && shadow) shadow.addShadowCaster(mesh);
    ink(mesh);
    return mesh;
  }

  function tag(root, meta) {
    root.metadata = meta;
    root.getChildMeshes().forEach((mesh) => { mesh.metadata = meta; });
    return root;
  }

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

    camera = new BABYLON.ArcRotateCamera('cam', DEFAULT_ALPHA, DEFAULT_BETA, DEFAULT_RADIUS, new BABYLON.Vector3(0, 1, 0), scene);
    camera.attachControl(canvas, true);
    camera.lowerRadiusLimit = 12;
    camera.upperRadiusLimit = 140;
    camera.wheelPrecision = 25;
    camera.panningSensibility = 90;
    camera.panningInertia = 0.82;
    camera.angularSensibilityX = 1400;
    camera.angularSensibilityY = 1400;
    camera.minZ = 0.1;
    camera.maxZ = 400;
    camera.fov = CAMERA_FOV;

    scene.onPointerObservable.add((info) => {
      if (info.type !== BABYLON.PointerEventTypes.POINTERPICK || !selectCb) return;
      const mesh = info.pickInfo && info.pickInfo.pickedMesh;
      const meta = mesh && mesh.metadata;
      if (!meta) return;
      if (meta.kind !== 'board') { if (meta.kind !== 'storm') selectCb(meta); return; }
      const hit = info.pickInfo.pickedPoint;
      if (!hit) return;
      const pick = nearestOnBoard(hit);
      if (pick) selectCb(pick);
      else if (selectCb) selectCb({ kind: 'board', id: null });
    });

    selectRing = BABYLON.MeshBuilder.CreateTorus('selRing', { diameter: 2.1, thickness: 0.14, tessellation: 36 }, scene);
    selectRing.rotation.x = Math.PI / 2;
    selectRing.isVisible = false;
    const ringMat = new BABYLON.StandardMaterial('selRingMat', scene);
    ringMat.emissiveColor = BABYLON.Color3.FromHexString('#ffd23f');
    ringMat.disableLighting = true;
    selectRing.material = ringMat;

    stormRoot = makeRoot('storm');
    stormRoot.setEnabled(false);

    scene.executeWhenReady(() => { syncLabels(); });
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

  // A click on the printed board resolves to the closest territory (or homeworld field).
  function nearestOnBoard(point3d) {
    const mx = (point3d.x / SIZE + 0.5) * 100;
    const my = (point3d.z / SIZE + 0.5) * 100;
    if (Math.hypot(mx - 50, my - 50) > 49.5) return null; // stand / felt ring
    let best = null, bestDist = 4.6;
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

  function buildBoard() {
    if (!scene) return;
    const stand = BABYLON.MeshBuilder.CreateCylinder('stand', { diameter: 53, height: 1.4, tessellation: 64 }, scene);
    stand.position.y = -0.95;
    stand.material = material('standMat', '#2b2117', 0.08);
    stand.receiveShadows = true;

    const bed = BABYLON.MeshBuilder.CreateCylinder('rimBed', { diameter: 44.5, height: 0.62, tessellation: 96 }, scene);
    bed.position.y = -0.27;
    bed.material = material('rimBedMat', '#251a11', 0.06);
    bed.receiveShadows = true;

    const rim = ink(BABYLON.MeshBuilder.CreateTorus('rim', { diameter: 42.8, thickness: 1.5, tessellation: 96 }, scene), 1.2);
    rim.position.y = 0.04;
    rim.material = material('rimMat', '#b78542', 0.18);
    rim.receiveShadows = true;

    const line = ink(BABYLON.MeshBuilder.CreateTorus('rimLine', { diameter: 41.4, thickness: 0.09, tessellation: 96 }, scene), 1.1);
    line.rotation.x = Math.PI / 2;
    line.position.y = 0.42;
    line.material = material('rimLineMat', '#f0c77a', 0.3);

    board = BABYLON.MeshBuilder.CreateGround('board', { width: SIZE * 0.99, height: SIZE * 0.99, subdivisions: 1 }, scene);
    board.position.y = BOARD_Y;
    board.receiveShadows = true;
    board.metadata = { kind: 'board' };
    const mat = new BABYLON.StandardMaterial('boardMat', scene);
    mat.diffuseColor = new BABYLON.Color3(0.95, 0.91, 0.81);
    mat.emissiveColor = new BABYLON.Color3(0.19, 0.175, 0.145);
    mat.specularColor = BABYLON.Color3.Black();
    mat.useAlphaFromDiffuseTexture = true;
    board.material = mat;
    loadTexture();
  }

  // The printed board comes from assets/dune-board.png; the photo also holds
  // slivers of the neighbouring player mats in its corners, so the square is
  // clipped to the printed circle (centre 551,491 of 1100x1005; radius 487 px).
  function loadTexture() {
    if (typeof Image === 'undefined' || typeof location === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      if (!scene || scene.isDisposed || !board) return;
      const size = 1600;
      const texture = new BABYLON.DynamicTexture('boardTexture', { width: size, height: size }, scene, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE, BABYLON.Constants.TEXTUREFORMAT_RGBA, false);
      const ctx = texture.getContext();
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      const ratio = size / img.naturalWidth;
      const h = img.naturalHeight * ratio;
      const cx = (551 / 1100) * size;
      const cy = (size - h) / 2 + (491 / 1005) * h;
      ctx.arc(cx, cy, 0.4427 * size, 0, Math.PI * 2);
      ctx.clip();
      ctx.filter = 'brightness(1.14) saturate(1.08) contrast(1.04)';
      ctx.drawImage(img, 0, (size - h) / 2, size, h);
      ctx.filter = 'none';
      ctx.restore();
      texture.hasAlpha = true;
      texture.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE;
      texture.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
      texture.update();
      board.material.diffuseTexture = texture;
      textureReady = true;
    };
    img.onerror = () => console.warn('DuneTable3D: не удалось загрузить assets/dune-board.png');
    img.src = 'assets/dune-board.png';
  }

  // ── pieces ────────────────────────────────────────────────────────────────
  function stronghold(site) {
    const root = makeRoot('city-' + site.id);
    const stone = material('cityStone-' + site.id, '#e2b866', 0.14);
    const dark = material('cityDark-' + site.id, '#3c2518', 0.05);
    const base = addChild(BABYLON.MeshBuilder.CreateCylinder('cBase', { diameter: 2.1, height: 0.26, tessellation: 16 }, scene), root);
    base.position.y = 0.13; base.material = dark;
    const tower = addChild(BABYLON.MeshBuilder.CreateBox('cTower', { width: 1.05, depth: 1.05, height: 1.55 }, scene), root);
    tower.position.y = 1.0; tower.material = stone;
    const roof = addChild(BABYLON.MeshBuilder.CreateCylinder('cRoof', { diameterTop: 0, diameterBottom: 1.4, height: 0.8, tessellation: 4 }, scene), root);
    roof.position.y = 2.16; roof.rotation.y = Math.PI / 4; roof.material = dark;
    for (const side of [-0.82, 0.82]) {
      const turret = addChild(BABYLON.MeshBuilder.CreateCylinder('cTurret', { diameter: 0.5, height: 1.05, tessellation: 10 }, scene), root);
      turret.position.set(side, 0.78, 0.24); turret.material = stone;
    }
    return tag(root, { kind: 'site', id: site.id });
  }

  function standards(site, entries, overlay) {
    const root = makeRoot('armies-' + site.id);
    const live = entries.filter((entry) => entry && entry.count > 0 && factions.some((f) => f.id === entry.faction));
    live.forEach((entry, index) => {
      const f = factions.find((item) => item.id === entry.faction);
      const offset = (index - (live.length - 1) / 2) * 0.8;
      const base = addChild(BABYLON.MeshBuilder.CreateCylinder('bBase', { diameter: 1.1, height: 0.3, tessellation: 16 }, scene), root);
      base.position.set(offset, 0.15, 1.1); base.material = material('bBaseMat', '#21170f', 0.08);
      const pole = addChild(BABYLON.MeshBuilder.CreateCylinder('bPole', { diameter: 0.13, height: 1.9, tessellation: 6 }, scene), root);
      pole.position.set(offset, 1.2, 1.1); pole.material = material('bPoleMat', '#e5ca8b', 0.12);
      const flag = addChild(BABYLON.MeshBuilder.CreateBox('bFlag', { width: 0.95, depth: 0.14, height: 0.68 }, scene), root);
      flag.position.set(offset + 0.44, 1.74, 1.1); flag.material = material('bFlagMat', f.color, 0.34);
    });
    if (overlay && overlay.siteId === site.id && overlay.count > 0) {
      const advisors = factions.find((f) => f.id === 'bene-gesserit');
      const mark = addChild(BABYLON.MeshBuilder.CreateCylinder('advisorMark', { diameter: 0.5, height: 0.36, tessellation: 12 }, scene), root);
      mark.position.set(1.05, 0.5, -0.9);
      mark.material = material('advisorMat', advisors ? advisors.color : '#a38cbb', 0.22);
    }
    return tag(root, { kind: 'site', id: site.id });
  }

  function spicePile(site, amount) {
    const root = makeRoot('spice-' + site.id);
    const gold = material('spiceMat-' + site.id, '#efb44f', 0.3);
    for (let i = 0; i < 3; i++) {
      const crystal = addChild(BABYLON.MeshBuilder.CreateCylinder('spiceCrystal', { diameterTop: 0, diameterBottom: 0.42, height: 0.55 + (i % 2) * 0.18, tessellation: 5 }, scene), root);
      crystal.position.set((i - 1) * 0.34, 0.3, i === 1 ? -0.22 : 0.12);
      crystal.material = gold;
    }
    root.scaling.setAll(Math.min(1.35, 0.75 + Math.max(1, Number(amount) || 1) / 16));
    return tag(root, { kind: 'site', id: site.id });
  }

  function homeworldNode(field) {
    const f = factions.find((item) => item.id === field.faction);
    const root = makeRoot('hw-' + field.id);
    const disc = addChild(BABYLON.MeshBuilder.CreateCylinder('hwDisc', { diameter: 2.8, height: 0.42, tessellation: 32 }, scene), root);
    disc.position.y = 0.21; disc.material = material('hwMat-' + field.id, f ? f.color : '#d7ae63', 0.2);
    const pin = addChild(BABYLON.MeshBuilder.CreateCylinder('hwPin', { diameterTop: 0.06, diameterBottom: 0.34, height: 0.9, tessellation: 10 }, scene), root);
    pin.position.y = 0.85; pin.material = material('hwPinMat-' + field.id, '#f3ead6', 0.18);
    return tag(root, { kind: 'homeworld', id: field.id });
  }

  function stormMarker() {
    for (const child of stormRoot.getChildMeshes()) child.dispose();
    const mat = material('stormMat', '#ed8a43', 0.5);
    const ring = BABYLON.MeshBuilder.CreateTorus('stormRing', { diameter: 2.0, thickness: 0.26, tessellation: 32 }, scene);
    ring.rotation.x = Math.PI / 2; ring.material = mat; ring.parent = stormRoot;
    const cone = BABYLON.MeshBuilder.CreateCylinder('stormCone', { diameterTop: 0.16, diameterBottom: 0.9, height: 1.3, tessellation: 12 }, scene);
    cone.position.y = 0.85; cone.material = mat; cone.parent = stormRoot;
    stormRoot.getChildMeshes().forEach((mesh) => { mesh.metadata = { kind: 'storm' }; });
    stormRoot.setEnabled(true);
  }

  // ── sync ─────────────────────────────────────────────────────────────────
  function syncPieces() {
    const wanted = new Set();
    for (const site of sites) {
      const p = point(site.x, site.y, BOARD_Y);
      if (site.city && site.id !== 'hidden-mobile-stronghold') {
        const key = 'city:' + site.id;
        wanted.add(key);
        if (!pieces.has(key)) pieces.set(key, stronghold(site));
        pieces.get(key).position.set(p.x, p.y, p.z);
      }
      const entries = site.id === 'hidden-mobile-stronghold' ? [] : (armiesData[site.id] || []);
      const showArmy = entries.some((entry) => entry && entry.count > 0) || (armyOverlay && armyOverlay.siteId === site.id && armyOverlay.count > 0);
      if (showArmy) {
        const key = 'armies:' + site.id;
        wanted.add(key);
        if (!pieces.has(key)) pieces.set(key, standards(site, entries, armyOverlay));
        pieces.get(key).position.set(p.x, p.y, p.z);
      }
      const amount = Number(spiceData[site.id]) || 0;
      if (amount > 0) {
        const key = 'spice:' + site.id;
        wanted.add(key);
        if (!pieces.has(key)) pieces.set(key, spicePile(site, amount));
        const root = pieces.get(key);
        root.position.set(p.x, p.y + 0.03, p.z);
        root.scaling.setAll(Math.min(1.35, 0.75 + amount / 16));
      }
    }
    for (const [key, root] of [...pieces]) {
      if (!wanted.has(key)) { disposeTree(root); pieces.delete(key); }
    }
  }

  function syncHomeworlds() {
    const wanted = new Set();
    for (const field of homeworlds) {
      wanted.add(field.id);
      if (!homeworldRoots.has(field.id)) homeworldRoots.set(field.id, homeworldNode(field));
      const p = point(field.x, field.y, BOARD_Y);
      homeworldRoots.get(field.id).position.set(p.x, p.y, p.z);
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
    if (!ready) return;

    syncPieces();
    syncHomeworlds();

    const site = sites.find((item) => item.id === selectedSite);
    selectRing.isVisible = !!site;
    if (site) selectRing.position.copyFrom(vector(site.x, site.y, BOARD_Y + 0.2));

    if (stormStarted) {
      const angle = ((stormSector * 20 - 90) * Math.PI) / 180;
      const p = point(50 + 47 * Math.cos(angle), 50 + 47 * Math.sin(angle), BOARD_Y + 0.1);
      stormRoot.position.set(p.x, p.y, p.z);
      stormMarker();
    } else stormRoot.setEnabled(false);
    syncLabels();
  }

  function project(x, y, height = BOARD_Y) {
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
    const close = !!camera && camera.radius < 46;
    for (const site of sites) {
      let el = labelEls.get('site:' + site.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'site-label' + (site.city && site.id !== 'hidden-mobile-stronghold' ? ' city' : '');
        el.textContent = site.name;
        labels.appendChild(el);
        labelEls.set('site:' + site.id, el);
      }
      const strongholdSite = site.city && site.id !== 'hidden-mobile-stronghold';
      const show = strongholdSite || ((close || site.id === selectedSite) && site.id !== 'hidden-mobile-stronghold');
      el.style.display = show ? '' : 'none';
      if (!show) continue;
      el.classList.toggle('sel', site.id === selectedSite);
      const p = project(site.x, site.y, BOARD_Y + (site.city ? 3.3 : 0.8));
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
      const p = project(field.x, field.y, BOARD_Y + 1.7);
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
    camera.setTarget(new BABYLON.Vector3(0, 1, 0));
  }

  function pointPercent(x, y, height = BOARD_Y) {
    const p = point(x, y, height);
    return { x: p.x, z: p.z };
  }

  return {
    init, resize, buildBoard, loadTexture, update, syncLabels, setLabels, project, onSelect, resetCamera,
    point, pointPercent,
    status: () => ({ ready, textureReady, sites: sites.length, homeworlds: homeworlds.length, stormStarted }),
    get engine() { return engine; },
    get scene() { return scene; },
  };
})();

if (typeof window !== 'undefined') window.DuneTable3D = DuneTable3D;
if (typeof module !== 'undefined') module.exports = DuneTable3D;
