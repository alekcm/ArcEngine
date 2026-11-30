/**
 * 3D Babylon.js Tabletop for Tainted Grail: Fall of Avalon.
 * Includes interactive location hover/travel highlights and authentic Menhir dial counters.
 */

function parseObjZUp(text, targetHeight = 3.0) {
  const verts = [];
  const uvs = [];
  const normals = [];
  const positions = [];
  const outUVs = [];
  const outNormals = [];
  const indices = [];
  const seen = new Map();

  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    const tag = parts[0];

    if (tag === 'v' && parts.length >= 4) {
      const p = parts.slice(1, 4).map(Number);
      verts.push(p);
      for (let j = 0; j < 3; j++) {
        min[j] = Math.min(min[j], p[j]);
        max[j] = Math.max(max[j], p[j]);
      }
    } else if (tag === 'vt' && parts.length >= 3) {
      uvs.push(parts.slice(1, 3).map(Number));
    } else if (tag === 'vn' && parts.length >= 4) {
      normals.push(parts.slice(1, 4).map(Number));
    } else if (tag === 'f' && parts.length >= 4) {
      const face = [];
      for (const token of parts.slice(1)) {
        const segs = token.split('/');
        const vi = Number(segs[0]) - 1;
        const ti = segs[1] ? Number(segs[1]) - 1 : -1;
        const ni = segs[2] ? Number(segs[2]) - 1 : -1;
        const key = `${vi}/${ti}/${ni}`;

        if (!seen.has(key)) {
          const pt = verts[vi];
          if (!pt) continue;

          positions.push(pt[0], pt[2], -pt[1]);

          if (ti >= 0 && uvs[ti]) {
            outUVs.push(uvs[ti][0], uvs[ti][1]);
          } else {
            outUVs.push(0, 0);
          }

          if (ni >= 0 && normals[ni]) {
            outNormals.push(normals[ni][0], normals[ni][2], -normals[ni][1]);
          } else {
            outNormals.push(0, 1, 0);
          }

          seen.set(key, (positions.length / 3) - 1);
        }
        face.push(seen.get(key));
      }

      for (let i = 1; i < face.length - 1; i++) {
        indices.push(face[0], face[i], face[i + 1]);
      }
    }
  }

  const zSpan = max[2] - min[2] || 1;
  const scale = targetHeight / zSpan;
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const baseZ = min[2];

  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] - cx) * scale;
    positions[i + 1] = (positions[i + 1] - baseZ) * scale;
    positions[i + 2] = (positions[i + 2] + cy) * scale;
  }

  return { positions, uvs: outUVs, normals: outNormals, indices };
}

const objMeshCache = new Map();

async function loadObjMesh(scene, name, objUrl, textureUrl, height = 3.0) {
  const key = `${objUrl}_${height}`;
  if (!objMeshCache.has(key)) {
    try {
      const res = await fetch(objUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseObjZUp(text, height);
      objMeshCache.set(key, parsed);
    } catch (err) {
      console.warn(`Failed to parse OBJ ${objUrl}:`, err);
      return null;
    }
  }

  const data = objMeshCache.get(key);
  if (!data) return null;

  const mesh = new BABYLON.Mesh(name, scene);
  const vd = new BABYLON.VertexData();
  vd.positions = data.positions;
  vd.uvs = data.uvs;
  vd.normals = data.normals;
  vd.indices = data.indices;
  vd.applyToMesh(mesh);

  const mat = new BABYLON.StandardMaterial(`${name}_mat`, scene);
  if (textureUrl) {
    const tex = new BABYLON.Texture(textureUrl, scene, false, false);
    mat.diffuseTexture = tex;
  } else {
    mat.diffuseColor = new BABYLON.Color3(0.5, 0.45, 0.4);
  }
  mat.specularColor = new BABYLON.Color3(0.12, 0.12, 0.12);
  mesh.material = mat;

  return mesh;
}

export class Board3D {
  constructor(canvasId, onLocationClick) {
    this.canvas = document.getElementById(canvasId);
    this.onLocationClick = onLocationClick;

    this.engine = new BABYLON.Engine(this.canvas, true, { preserveDrawingBuffer: true, stencil: true });
    this.scene = new BABYLON.Scene(this.engine);
    this.scene.clearColor = new BABYLON.Color4(0.04, 0.05, 0.07, 1.0);

    // Deep Celtic Wyrdness fog
    this.scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.012;
    this.scene.fogColor = new BABYLON.Color3(0.06, 0.07, 0.1);

    this.locationMeshes = new Map();
    this.menhirMeshes = new Map();
    this.heroMeshes = new Map();
    this.activePlayerLocId = 101;

    this.initCamera();
    this.initLights();
    this.initEnvironment();

    window.addEventListener('resize', () => this.engine.resize());
    this.engine.runRenderLoop(() => this.scene.render());
  }

  initCamera() {
    this.camera = new BABYLON.ArcRotateCamera(
      'camera',
      -Math.PI / 2,
      Math.PI / 3.4,
      34,
      new BABYLON.Vector3(0, 0, 0),
      this.scene
    );
    this.camera.attachControl(this.canvas, true);
    this.camera.lowerBetaLimit = 0.1;
    this.camera.upperBetaLimit = Math.PI / 2.15;
    this.camera.lowerRadiusLimit = 12;
    this.camera.upperRadiusLimit = 65;
    this.camera.wheelPrecision = 20;
  }

  initLights() {
    this.ambientLight = new BABYLON.HemisphericLight('hemiLight', new BABYLON.Vector3(0, 1, 0), this.scene);
    this.ambientLight.intensity = 0.75;
    this.ambientLight.diffuse = new BABYLON.Color3(0.85, 0.9, 1.0);
    this.ambientLight.groundColor = new BABYLON.Color3(0.18, 0.2, 0.25);

    this.dirLight = new BABYLON.DirectionalLight('dirLight', new BABYLON.Vector3(-1, -2, -1), this.scene);
    this.dirLight.position = new BABYLON.Vector3(20, 50, 20);
    this.dirLight.intensity = 0.9;
    this.dirLight.diffuse = new BABYLON.Color3(1.0, 0.95, 0.88);
  }

  initEnvironment() {
    const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: 160, height: 160 }, this.scene);
    const groundMat = new BABYLON.StandardMaterial('groundMat', this.scene);
    groundMat.diffuseColor = new BABYLON.Color3(0.09, 0.11, 0.14);
    groundMat.specularColor = new BABYLON.Color3(0.03, 0.03, 0.03);
    ground.material = groundMat;
    ground.position.y = -0.1;

    const ring = BABYLON.MeshBuilder.CreateTorus('ritualRing', { diameter: 48, thickness: 0.15, tessellation: 64 }, this.scene);
    const ringMat = new BABYLON.StandardMaterial('ringMat', this.scene);
    ringMat.emissiveColor = new BABYLON.Color3(0.18, 0.14, 0.08);
    ringMat.diffuseColor = new BABYLON.Color3(0.2, 0.16, 0.1);
    ring.material = ringMat;
    ring.position.y = -0.05;
  }

  updateState(state) {
    if (!state) return;

    const activeHero = state.players[state.activePlayerIndex];
    if (activeHero) {
      this.activePlayerLocId = activeHero.locationId;
    }

    this.syncLocations(state.locations);
    this.syncMenhirs(state.menhirs);
    this.syncHeroes(state.players);
  }

  syncLocations(locations) {
    const SPACING_X = 8.6;
    const SPACING_Z = 12.0;

    const CARD_W = 7.0;
    const CARD_D = 10.0;

    for (const [idStr, loc] of Object.entries(locations)) {
      const id = parseInt(idStr, 10);
      let entry = this.locationMeshes.get(id);

      if (!entry) {
        const root = new BABYLON.TransformNode(`locRoot_${id}`, this.scene);

        // 1. Dark stone card bevel
        const baseBox = BABYLON.MeshBuilder.CreateBox(`locBase_${id}`, {
          width: CARD_W + 0.3,
          height: 0.2,
          depth: CARD_D + 0.3
        }, this.scene);
        const baseMat = new BABYLON.StandardMaterial(`locBaseMat_${id}`, this.scene);
        baseMat.diffuseColor = new BABYLON.Color3(0.14, 0.16, 0.19);
        baseMat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
        baseBox.material = baseMat;
        baseBox.position.y = 0.1;
        baseBox.parent = root;

        // 2. Card face plane with 1:1 original scan
        const cardPlane = BABYLON.MeshBuilder.CreatePlane(`locFace_${id}`, {
          width: CARD_W,
          height: CARD_D
        }, this.scene);
        cardPlane.rotation.x = Math.PI / 2;
        cardPlane.position.y = 0.21;
        cardPlane.parent = root;

        const faceMat = new BABYLON.StandardMaterial(`locFaceMat_${id}`, this.scene);
        if (loc.image) {
          const tex = new BABYLON.Texture(loc.image, this.scene);
          faceMat.diffuseTexture = tex;
        } else {
          faceMat.diffuseColor = new BABYLON.Color3(0.25, 0.3, 0.35);
        }
        faceMat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        cardPlane.material = faceMat;

        // 3. Glowing movement indicator ring
        const glowBorder = BABYLON.MeshBuilder.CreateTorus(`glowBorder_${id}`, {
          diameter: 8.5,
          thickness: 0.15,
          tessellation: 32
        }, this.scene);
        glowBorder.rotation.x = Math.PI / 2;
        glowBorder.position.y = 0.18;
        glowBorder.parent = root;
        glowBorder.setEnabled(false);

        const glowMat = new BABYLON.StandardMaterial(`glowMat_${id}`, this.scene);
        glowMat.emissiveColor = new BABYLON.Color3(0.85, 0.65, 0.2);
        glowBorder.material = glowMat;

        const coord = loc.coords || { x: 0, y: 0 };
        root.position.x = coord.x * SPACING_X;
        root.position.z = coord.y * SPACING_Z;
        root.position.y = 0;

        const onPick = () => {
          if (this.onLocationClick) this.onLocationClick(id);
        };
        baseBox.actionManager = new BABYLON.ActionManager(this.scene);
        baseBox.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPickTrigger, onPick));
        cardPlane.actionManager = new BABYLON.ActionManager(this.scene);
        cardPlane.actionManager.registerAction(new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPickTrigger, onPick));

        entry = { root, baseBox, cardPlane, glowBorder };
        this.locationMeshes.set(id, entry);
      }
    }

    for (const [id, entry] of this.locationMeshes.entries()) {
      if (!locations[id]) {
        entry.root.dispose();
        this.locationMeshes.delete(id);
      }
    }
  }

  async syncMenhirs(menhirs) {
    const activeIds = new Set();

    for (const m of menhirs) {
      activeIds.add(m.locationId);
      let entry = this.menhirMeshes.get(m.locationId);

      if (!entry) {
        const root = new BABYLON.TransformNode(`menhirRoot_${m.locationId}`, this.scene);
        const locEntry = this.locationMeshes.get(m.locationId);
        if (locEntry) {
          root.position.x = locEntry.root.position.x;
          root.position.z = locEntry.root.position.z + 1.8;
          root.position.y = 0.22;
        }

        const menhirLight = new BABYLON.PointLight(`menhirLight_${m.locationId}`, new BABYLON.Vector3(0, 4, 0), this.scene);
        menhirLight.parent = root;
        menhirLight.diffuse = new BABYLON.Color3(1.0, 0.8, 0.4);
        menhirLight.intensity = 1.6;
        menhirLight.range = 18;

        const objUrl = `/data/3d/models/menhir1.obj`;
        const texUrl = `/data/3d/textures/menhir1.png`;

        loadObjMesh(this.scene, `menhirMesh_${m.locationId}`, objUrl, texUrl, 4.8).then(mesh => {
          if (mesh) {
            mesh.parent = root;
          } else {
            const cyl = BABYLON.MeshBuilder.CreateCylinder(`menhirFall_${m.locationId}`, {
              height: 4.8,
              diameterTop: 1.2,
              diameterBottom: 2.2
            }, this.scene);
            const mMat = new BABYLON.StandardMaterial(`mMat_${m.locationId}`, this.scene);
            mMat.diffuseColor = new BABYLON.Color3(0.4, 0.38, 0.35);
            cyl.material = mMat;
            cyl.position.y = 2.4;
            cyl.parent = root;
          }
        });

        // 3D Dial Figurine with dynamic numeric texture (8 to 1 countdown!)
        const dialCyl = BABYLON.MeshBuilder.CreateCylinder(`dialCyl_${m.locationId}`, {
          height: 0.4,
          diameter: 2.4,
          tessellation: 8
        }, this.scene);
        dialCyl.position.y = 0.25;
        dialCyl.parent = root;

        const dynamicTex = new BABYLON.DynamicTexture(`dialTex_${m.locationId}`, { width: 256, height: 256 }, this.scene);
        const dialMat = new BABYLON.StandardMaterial(`dialMat_${m.locationId}`, this.scene);
        dialMat.diffuseTexture = dynamicTex;
        dialMat.emissiveTexture = dynamicTex;
        dialCyl.material = dialMat;

        entry = { root, dialCyl, dynamicTex, light: menhirLight };
        this.menhirMeshes.set(m.locationId, entry);
      }

      // Update dial number display
      if (entry && entry.dynamicTex) {
        const ctx = entry.dynamicTex.getContext();
        ctx.fillStyle = '#1c160c';
        ctx.fillRect(0, 0, 256, 256);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 10;
        ctx.strokeRect(10, 10, 236, 236);

        ctx.font = 'bold 120px Georgia, serif';
        ctx.fillStyle = '#f39c12';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(m.dial), 128, 128);
        entry.dynamicTex.update();
      }
    }

    for (const [locId, entry] of this.menhirMeshes.entries()) {
      if (!activeIds.has(locId)) {
        entry.root.dispose();
        this.menhirMeshes.delete(locId);
      }
    }
  }

  async syncHeroes(players) {
    const colors = {
      brown: new BABYLON.Color3(0.65, 0.35, 0.15),
      green: new BABYLON.Color3(0.2, 0.65, 0.3),
      blue: new BABYLON.Color3(0.2, 0.45, 0.8),
      gray: new BABYLON.Color3(0.55, 0.55, 0.55),
      red: new BABYLON.Color3(0.75, 0.2, 0.2)
    };

    for (const p of players) {
      let entry = this.heroMeshes.get(p.id);

      if (!entry) {
        const root = new BABYLON.TransformNode(`heroRoot_${p.id}`, this.scene);

        const objName = p.id === 'niamh' ? 'niamh.001.obj' : `${p.id}.obj`;
        const objUrl = `/data/3d/models/${objName}`;
        const texUrl = `/data/3d/textures/${p.id}.png`;

        loadObjMesh(this.scene, `heroMesh_${p.id}`, objUrl, texUrl, 2.8).then(mesh => {
          if (mesh) {
            mesh.parent = root;
          } else {
            const cyl = BABYLON.MeshBuilder.CreateCylinder(`heroCyl_${p.id}`, {
              height: 2.4,
              diameterTop: 0.8,
              diameterBottom: 1.4
            }, this.scene);
            const mat = new BABYLON.StandardMaterial(`hMat_${p.id}`, this.scene);
            mat.diffuseColor = colors[p.color] || new BABYLON.Color3(0.8, 0.8, 0.8);
            cyl.material = mat;
            cyl.position.y = 1.2;
            cyl.parent = root;
          }
        });

        const baseRing = BABYLON.MeshBuilder.CreateCylinder(`heroBase_${p.id}`, {
          height: 0.25,
          diameter: 1.8
        }, this.scene);
        const baseMat = new BABYLON.StandardMaterial(`baseMat_${p.id}`, this.scene);
        baseMat.diffuseColor = colors[p.color] || new BABYLON.Color3(0.8, 0.8, 0.8);
        baseMat.emissiveColor = colors[p.color] ? colors[p.color].scale(0.3) : new BABYLON.Color3(0.2, 0.2, 0.2);
        baseRing.material = baseMat;
        baseRing.parent = root;
        baseRing.position.y = 0.12;

        entry = { root };
        this.heroMeshes.set(p.id, entry);
      }

      const locEntry = this.locationMeshes.get(p.locationId);
      if (locEntry) {
        entry.root.position.x = locEntry.root.position.x + (p.seatIndex * 1.6 - 0.8);
        entry.root.position.z = locEntry.root.position.z - 2.2;
        entry.root.position.y = 0.22;
      }
    }
  }
}
