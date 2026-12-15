/* Babylon scene for the Dune table. The DOM keeps the game controls and labels;
 * this layer draws the physical board, strongholds, armies and spice in 3D. */
const DuneWorld3D = (() => {
  const SIZE = 10;
  const DEFAULT_ALPHA = -Math.PI / 2;
  // A slightly tilted perspective camera reads the board as a physical object
  // sitting on a table (the EU client's framing), not as a flat map print.
  const DEFAULT_BETA = 0.42;
  const CAMERA_RADIUS = 15.5;
  const CAMERA_FOV = 0.68;
  // The printed board inside assets/dune-board.png (1100x1005): centre (551, 491),
  // radius 487 — cropping to it removes the neighbouring player mats that stick
  // into the corners of the photo, in both the 2D and the 3D views.
  const BOARD_CIRCLE = { cx: 0.5009, cy: 0.4886, r: 0.4427 };
  const VIEW_KEY = 'arcengine.dune.view3d';
  let canvas, surface, viewport, engine, scene, camera, shadow, board, selection, storm;
  let ready = false, enabled = true, textureReady = false, dirty = true;
  let sites = [], factions = [], selectedSite = null, stormStarted = false, stormSector = 0;
  let resizeObserver = null;
  const cities = new Map(), armies = new Map(), spice = new Map(), worlds = new Map();

  function point(x, y, height = 0) {
    return { x: (Number(x) / 100 - 0.5) * SIZE, y: height, z: (Number(y) / 100 - 0.5) * SIZE };
  }

  function vector(x, y, height = 0) {
    const p = point(x, y, height);
    return new BABYLON.Vector3(p.x, p.y, p.z);
  }

  function material(name, color, emissive = 0.12) {
    const mat = new BABYLON.StandardMaterial(name, scene);
    const c = BABYLON.Color3.FromHexString(color);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(emissive);
    mat.specularColor = BABYLON.Color3.Black();
    return mat;
  }

  function rootAt(name, site, height = 0.15) {
    const root = new BABYLON.TransformNode(name, scene);
    const p = point(site.x, site.y, height);
    root.position.set(p.x, p.y, p.z);
    return root;
  }

  /* Ink edges: the dark outline on every piece — the cartoon / board-game look
   * the kit's scenes share, so tokens read as physical components. */
  function ink(mesh, width = 1.1) {
    mesh.enableEdgesRendering();
    mesh.edgesWidth = width;
    mesh.edgesColor = new BABYLON.Color4(0.07, 0.06, 0.05, 0.95);
    return mesh;
  }

  function child(mesh, root, cast = true) {
    mesh.parent = root;
    if (cast && shadow) shadow.addShadowCaster(mesh);
    ink(mesh);
    return mesh;
  }

  function dispose(root) {
    if (!root) return;
    const materials = new Set();
    for (const mesh of root.getChildMeshes()) {
      if (mesh.material) materials.add(mesh.material);
      mesh.dispose();
    }
    for (const mat of materials) mat.dispose();
    root.dispose();
  }

  function stronghold(site) {
    const root = rootAt('city-' + site.id, site);
    const stone = material('city-stone-' + site.id, '#b78a51', 0.11);
    const dark = material('city-dark-' + site.id, '#3c2518', 0.05);
    const base = child(BABYLON.MeshBuilder.CreateCylinder('base-' + site.id, { diameter: 0.43, height: 0.08, tessellation: 12 }, scene), root);
    base.position.y = 0.04; base.material = dark;
    const tower = child(BABYLON.MeshBuilder.CreateBox('tower-' + site.id, { width: 0.22, depth: 0.22, height: 0.34 }, scene), root);
    tower.position.y = 0.24; tower.material = stone;
    const roof = child(BABYLON.MeshBuilder.CreateCylinder('roof-' + site.id, { diameterTop: 0, diameterBottom: 0.29, height: 0.17, tessellation: 4 }, scene), root);
    roof.position.y = 0.49; roof.rotation.y = Math.PI / 4; roof.material = dark;
    for (const offset of [-0.18, 0.18]) {
      const turret = child(BABYLON.MeshBuilder.CreateCylinder('turret-' + site.id + offset, { diameter: 0.11, height: 0.22, tessellation: 8 }, scene), root);
      turret.position.set(offset, 0.17, 0.05); turret.material = stone;
    }
    return root;
  }

  function army(site, faction, index, total) {
    const key = site.id + ':' + faction.id;
    const root = rootAt('army-' + key, site, 0.18);
    const color = faction.color || '#d7ae63';
    const base = child(BABYLON.MeshBuilder.CreateCylinder('army-base-' + key, { diameter: 0.31, height: 0.08, tessellation: 16 }, scene), root);
    base.position.y = 0.04; base.material = material('army-base-mat-' + key, '#21170f', 0.09);
    const pole = child(BABYLON.MeshBuilder.CreateCylinder('army-pole-' + key, { diameter: 0.035, height: 0.42, tessellation: 6 }, scene), root);
    pole.position.y = 0.27; pole.material = material('army-pole-mat-' + key, '#e5ca8b', 0.11);
    const flag = child(BABYLON.MeshBuilder.CreateBox('army-flag-' + key, { width: 0.22, depth: 0.035, height: 0.16 }, scene), root);
    flag.position.set(0.1, 0.37, 0); flag.material = material('army-flag-mat-' + key, color, 0.2);
    root.position.x += (index - (total - 1) / 2) * 0.25;
    root.position.z += 0.13;
    return root;
  }

  function spicePile(site, amount) {
    const root = rootAt('spice-' + site.id, site, 0.17);
    const gold = material('spice-mat-' + site.id, '#efb44f', 0.3);
    for (let i = 0; i < 3; i++) {
      const crystal = child(BABYLON.MeshBuilder.CreateCylinder('spice-crystal-' + site.id + '-' + i, { diameterTop: 0, diameterBottom: 0.16, height: 0.22 + (i % 2) * 0.06, tessellation: 5 }, scene), root);
      crystal.position.set((i - 1) * 0.13, 0.12, i === 1 ? -0.08 : 0.05);
      crystal.material = gold;
    }
    root.scaling.setAll(Math.min(1.4, 0.8 + Math.max(1, Number(amount) || 1) / 18));
    return root;
  }

  function homeworld(field) {
    const root = rootAt('homeworld-' + field.id, field, 0.14);
    const faction = factions.find((f) => f.id === field.faction);
    const disc = child(BABYLON.MeshBuilder.CreateCylinder('homeworld-disc-' + field.id, { diameter: 0.46, height: 0.08, tessellation: 24 }, scene), root);
    disc.position.y = 0.04; disc.material = material('homeworld-mat-' + field.id, faction?.color || '#d7ae63', 0.14);
    return root;
  }

  function buildBoard() {
    // The table the board rests on: a felt disc so shadows and the board rim
    // have a surface under them instead of empty backdrop.
    const table = BABYLON.MeshBuilder.CreateCylinder('table', { diameter: 30, height: 0.6, tessellation: 64 }, scene);
    table.position.y = -0.43;
    table.material = material('table-mat', '#2b2117', 0.085);
    table.receiveShadows = true;
    const base = ink(BABYLON.MeshBuilder.CreateCylinder('arrakis-base', { diameter: 9.8, height: 0.22, tessellation: 128 }, scene), 1.4);
    base.position.y = -0.02; base.material = material('arrakis-base-mat', '#251a11', 0.08); base.receiveShadows = true;
    const rim = ink(BABYLON.MeshBuilder.CreateTorus('arrakis-rim', { diameter: 9.62, thickness: 0.13, tessellation: 128 }, scene), 1.4);
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.1; rim.material = material('arrakis-rim-mat', '#b78542', 0.18);
    const inner = ink(BABYLON.MeshBuilder.CreateTorus('arrakis-inner-rim', { diameter: 9.42, thickness: 0.035, tessellation: 128 }, scene), 1.2);
    inner.rotation.x = Math.PI / 2; inner.position.y = 0.12; inner.material = material('arrakis-inner-mat', '#f0c77a', 0.32);
    board = BABYLON.MeshBuilder.CreateGround('arrakis-map', { width: SIZE, height: SIZE, subdivisions: 1 }, scene);
    board.position.y = 0.13; board.receiveShadows = true;
    const mat = new BABYLON.StandardMaterial('arrakis-map-mat', scene);
    mat.diffuseColor = new BABYLON.Color3(0.95, 0.91, 0.81);
    mat.emissiveColor = new BABYLON.Color3(0.19, 0.175, 0.145);
    mat.specularColor = BABYLON.Color3.Black();
    mat.useAlphaFromDiffuseTexture = true;
    board.material = mat;

    selection = BABYLON.MeshBuilder.CreateTorus('selected-site', { diameter: 0.62, thickness: 0.055, tessellation: 40 }, scene);
    selection.rotation.x = Math.PI / 2; selection.position.y = 0.2; selection.isVisible = false;
    selection.material = material('selected-site-mat', '#ffe19a', 0.8);

    storm = new BABYLON.TransformNode('storm-marker', scene);
    const stormMat = material('storm-mat', '#ed8a43', 0.55);
    const ring = child(BABYLON.MeshBuilder.CreateTorus('storm-ring', { diameter: 0.42, thickness: 0.07, tessellation: 28 }, scene), storm, false);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.06; ring.material = stormMat;
    const cone = child(BABYLON.MeshBuilder.CreateCylinder('storm-cone', { diameterTop: 0.07, diameterBottom: 0.27, height: 0.42, tessellation: 12 }, scene), storm, false);
    cone.position.y = 0.25; cone.material = stormMat;
    storm.setEnabled(false);
  }

  function loadTexture() {
    const image = surface?.querySelector('.arrakis-map');
    if (!image) return;
    const draw = () => {
      if (!image.naturalWidth || !image.naturalHeight || !scene || scene.isDisposed) return;
      const size = 1600;
      const texture = new BABYLON.DynamicTexture('arrakis-texture', { width: size, height: size }, scene, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE, BABYLON.Constants.TEXTUREFORMAT_RGBA, false);
      const ctx = texture.getContext();
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.beginPath();
      const ratio = size / image.naturalWidth;
      const width = size, height = image.naturalHeight * ratio;
      // Clip to the printed board circle: the photo also contains fragments of
      // the neighbouring player mats in its corners.
      ctx.arc(BOARD_CIRCLE.cx * size, (size - height) / 2 + BOARD_CIRCLE.cy * height, BOARD_CIRCLE.r * size, 0, Math.PI * 2);
      ctx.clip();
      // The print is dim and yellowed; lift it so the board reads as a lit
      // game component rather than an old scan.
      ctx.filter = 'brightness(1.14) saturate(1.08) contrast(1.04)';
      ctx.drawImage(image, 0, (size - height) / 2, width, height);
      ctx.filter = 'none';
      ctx.restore();
      texture.hasAlpha = true; texture.wrapU = BABYLON.Texture.CLAMP_ADDRESSMODE; texture.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE; texture.update();
      board.material.diffuseTexture = texture;
      textureReady = true; dirty = true;
      if (enabled) viewport.dataset.world3d = 'ready';
      syncMarkers();
    };
    if (image.complete && image.naturalWidth) draw();
    else image.addEventListener('load', draw, { once: true });
  }

  function project(x, y, height = 0.15) {
    if (!camera || !engine || !scene) return null;
    const width = engine.getRenderWidth(), heightPx = engine.getRenderHeight();
    if (!width || !heightPx) return null;
    const p = BABYLON.Vector3.Project(vector(x, y, height), BABYLON.Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(width, heightPx));
    return { x: p.x / width * 100, y: p.y / heightPx * 100 };
  }

  function markerPosition(el) {
    const x = Number(el.dataset.mapX), y = Number(el.dataset.mapY);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const projected = enabled && ready ? project(x, y, Number(el.dataset.mapHeight) || 0.15) : { x, y };
    if (!projected) return;
    const dx = Number(el.dataset.offsetX) || 0, dy = Number(el.dataset.offsetY) || 0;
    el.style.setProperty('--x', dx ? `calc(${projected.x}% + ${dx}px)` : `${projected.x}%`);
    el.style.setProperty('--y', dy ? `calc(${projected.y}% + ${dy}px)` : `${projected.y}%`);
  }

  function syncMarkers() {
    if (!surface) return;
    for (const el of surface.querySelectorAll('[data-map-x][data-map-y]')) markerPosition(el);
  }

  function syncCities() {
    const wanted = new Set();
    for (const site of sites) {
      if (!site.city || site.id === 'hidden-mobile-stronghold') continue;
      wanted.add(site.id);
      if (!cities.has(site.id)) cities.set(site.id, stronghold(site));
      const root = cities.get(site.id); const p = point(site.x, site.y, 0.15);
      root.position.set(p.x, p.y, p.z);
    }
    for (const [id, root] of cities) if (!wanted.has(id)) { dispose(root); cities.delete(id); }
  }

  function syncArmies(data) {
    const wanted = new Set();
    for (const [siteId, entries] of Object.entries(data || {})) {
      const site = sites.find((s) => s.id === siteId);
      if (!site || !Array.isArray(entries)) continue;
      entries.forEach((entry, index) => {
        if (!entry || !(entry.count > 0)) return;
        const faction = factions.find((f) => f.id === entry.faction);
        if (!faction) return;
        const key = siteId + ':' + faction.id; wanted.add(key);
        if (!armies.has(key)) armies.set(key, army(site, faction, index, entries.length));
        const root = armies.get(key), p = point(site.x, site.y, 0.18);
        root.position.set(p.x + (index - (entries.length - 1) / 2) * 0.25, p.y, p.z + 0.13);
      });
    }
    for (const [key, root] of armies) if (!wanted.has(key)) { dispose(root); armies.delete(key); }
  }

  function syncSpice(data) {
    const wanted = new Set();
    for (const [siteId, amount] of Object.entries(data || {})) {
      const site = sites.find((s) => s.id === siteId);
      if (!site || !(amount > 0)) continue;
      wanted.add(siteId);
      if (!spice.has(siteId)) spice.set(siteId, spicePile(site, amount));
      else spice.get(siteId).scaling.setAll(Math.min(1.4, 0.8 + amount / 18));
    }
    for (const [key, root] of spice) if (!wanted.has(key)) { dispose(root); spice.delete(key); }
  }

  function syncWorlds(fields) {
    const wanted = new Set();
    for (const field of fields || []) {
      wanted.add(field.id);
      if (!worlds.has(field.id)) worlds.set(field.id, homeworld(field));
      const root = worlds.get(field.id), p = point(field.x, field.y, 0.14);
      root.position.set(p.x, p.y, p.z);
    }
    for (const [key, root] of worlds) if (!wanted.has(key)) { dispose(root); worlds.delete(key); }
  }

  function update(data = {}) {
    sites = data.sites || sites; factions = data.factions || factions; selectedSite = data.selectedSite || null;
    stormStarted = !!data.stormStarted; stormSector = Number(data.stormSector) || 0;
    if (ready) {
      syncCities(); syncArmies(data.armies); syncSpice(data.spiceOnMap); syncWorlds(data.homeworlds);
      const site = sites.find((s) => s.id === selectedSite);
      selection.isVisible = !!site;
      if (site) selection.position.copyFrom(vector(site.x, site.y, 0.2));
      storm.setEnabled(stormStarted);
      if (stormStarted) {
        const angle = (stormSector * 20 - 90) * Math.PI / 180;
        storm.position.copyFrom(vector(50 + 47 * Math.cos(angle), 50 + 47 * Math.sin(angle), 0.18));
      }
    }
    dirty = true;
  }

  function resize() {
    if (!engine || !canvas) return;
    engine.resize(); dirty = true;
  }

  function setEnabled(value) {
    enabled = !!value && !!engine;
    if (viewport) viewport.dataset.world3d = !engine || !ready ? 'fallback' : (enabled ? (textureReady ? 'ready' : 'loading') : 'flat');
    if (surface) surface.classList.toggle('world3d-active', enabled);
    const button = document.getElementById('toggle3d');
    if (button) {
      button.textContent = enabled ? '3D' : '2D'; button.setAttribute('aria-pressed', String(enabled));
      button.disabled = !engine || !ready;
      button.title = !engine || !ready ? '3D недоступен: WebGL не поддерживается, карта работает в 2D' : 'Переключить 3D / 2D';
    }
    try { localStorage.setItem(VIEW_KEY, enabled ? '1' : '0'); } catch { /* private mode */ }
    dirty = true; syncMarkers();
  }

  function init() {
    if (ready) return true;
    canvas = document.getElementById('dune3d'); surface = document.getElementById('mapSurface'); viewport = document.getElementById('mapViewport');
    if (!canvas || !surface || !viewport || typeof BABYLON === 'undefined') { setEnabled(false); return false; }
    try {
      engine = new BABYLON.Engine(canvas, true, { alpha: true, stencil: true, preserveDrawingBuffer: false, adaptToDeviceRatio: true, powerPreference: 'high-performance' }, false);
      scene = new BABYLON.Scene(engine);
      scene.clearColor = new BABYLON.Color4(0, 0, 0, 0);
      scene.ambientColor = new BABYLON.Color3(0.48, 0.40, 0.29);
      // Warm haze tinted like the felt table behind the canvas: the far rim of
      // the board settles into it, giving the view depth (table-scale fog —
      // the density that suits a world map would flatten this scene).
      scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
      scene.fogColor = new BABYLON.Color3(0.14, 0.11, 0.08);
      scene.fogDensity = 0.019;
      camera = new BABYLON.ArcRotateCamera('dune-camera', DEFAULT_ALPHA, DEFAULT_BETA, CAMERA_RADIUS, BABYLON.Vector3.Zero(), scene);
      camera.minZ = 0.5; camera.maxZ = 120; camera.fov = CAMERA_FOV;
      const hemi = new BABYLON.HemisphericLight('dune-hemi', new BABYLON.Vector3(0, 1, 0), scene);
      hemi.intensity = 0.78; hemi.diffuse = new BABYLON.Color3(1, 0.93, 0.78); hemi.groundColor = new BABYLON.Color3(0.22, 0.15, 0.09);
      const sun = new BABYLON.DirectionalLight('dune-sun', new BABYLON.Vector3(-0.5, -1, -0.35), scene);
      sun.position = new BABYLON.Vector3(6, 10, 5); sun.intensity = 1.04; sun.diffuse = new BABYLON.Color3(1, 0.87, 0.61);
      shadow = new BABYLON.ShadowGenerator(2048, sun); shadow.useBlurExponentialShadowMap = true; shadow.blurKernel = 24; shadow.darkness = 0.5;
      buildBoard(); loadTexture();
      engine.runRenderLoop(() => {
        if (!enabled || !scene || scene.isDisposed || !dirty) return;
        scene.render(); syncMarkers(); dirty = false;
      });
      if (typeof ResizeObserver !== 'undefined') { resizeObserver = new ResizeObserver(resize); resizeObserver.observe(surface); }
      window.addEventListener('resize', resize);
      canvas.addEventListener('webglcontextlost', () => { ready = false; setEnabled(false); });
      ready = true;
      let preference = '1'; try { preference = localStorage.getItem(VIEW_KEY) ?? '1'; } catch { /* private mode */ }
      setEnabled(preference !== '0'); resize();
      return true;
    } catch (error) {
      console.warn('Dune 3D unavailable; keeping the interactive 2D map.', error);
      if (engine) engine.dispose(); engine = null; ready = false; setEnabled(false);
      return false;
    }
  }

  function rotate(dx, dy) {
    if (!ready || !enabled || !camera) return;
    camera.alpha += dx * 0.006;
    camera.beta = Math.max(0.15, Math.min(0.75, camera.beta + dy * 0.004));
    dirty = true;
  }

  function resetCamera() {
    if (!camera) return;
    camera.alpha = DEFAULT_ALPHA; camera.beta = DEFAULT_BETA; dirty = true;
  }

  function status() {
    return { ready, enabled, textureReady, meshes: scene?.meshes.length || 0, cities: cities.size, armies: armies.size, spice: spice.size, selectedSite, cameraBeta: camera?.beta || null };
  }

  return { init, update, setEnabled, toggle: () => setEnabled(!enabled), rotate, resetCamera, syncMarkers, point, status };
})();

if (typeof window !== 'undefined') window.DuneWorld3D = DuneWorld3D;
