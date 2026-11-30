/**
 * 3D Babylon.js Tabletop for Tainted Grail: Fall of Avalon.
 * Supports authentic 3D OBJ miniature models for Menhirs and Heroes.
 */

function parseObj(text, height = 2) {
  const verts = [], uv = [], normals = [], positions = [], uvs = [], norms = [], indices = [], seen = new Map();
  let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], completeNormals = true;
  const index = (s, n) => {
    const i = Number(s);
    if (!Number.isInteger(i) || i === 0) throw new Error('Invalid OBJ index');
    return i < 0 ? n + i : i - 1;
  };
  for (const line of text.split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/), tag = parts[0];
    if (tag === 'v' && parts.length >= 4) {
      const p = parts.slice(1, 4).map(Number);
      if (p.some(x => !Number.isFinite(x))) throw new Error('Invalid OBJ vertex');
      verts.push(p);
      for (let j = 0; j < 3; j++) {
        min[j] = Math.min(min[j], p[j]);
        max[j] = Math.max(max[j], p[j]);
      }
    } else if (tag === 'vt' && parts.length >= 3) {
      uv.push(parts.slice(1, 3).map(Number));
    } else if (tag === 'vn' && parts.length >= 4) {
      normals.push(parts.slice(1, 4).map(Number));
    } else if (tag === 'f' && parts.length >= 4) {
      const face = [];
      for (const token of parts.slice(1)) {
        const v = token.split('/'), vi = index(v[0], verts.length), ti = v[1] ? index(v[1], uv.length) : -1, ni = v[2] ? index(v[2], normals.length) : -1;
        const key = vi + '/' + ti + '/' + ni;
        if (!seen.has(key)) {
          const point = verts[vi];
          if (!point) throw new Error('OBJ vertex outside range');
          positions.push(...point);
          const tex = ti >= 0 ? uv[ti] : null;
          uvs.push(...(tex ? [tex[0], tex[1]] : [0, 0]));
          const normal = ni >= 0 ? normals[ni] : null;
          norms.push(...(normal || [0, 0, 0]));
          if (!normal) completeNormals = false;
          seen.set(key, positions.length / 3 - 1);
        }
        face.push(seen.get(key));
      }
      for (let i = 1; i < face.length - 1; i++) indices.push(face[0], face[i], face[i + 1]);
    }
  }
  if (!positions.length || !indices.length || !(max[1] > min[1])) throw new Error('Empty OBJ');
  const scale = height / (max[1] - min[1]), cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] - cx) * scale;
    positions[i + 1] = (positions[i + 1] - min[1]) * scale;
    positions[i + 2] = (positions[i + 2] - cz) * scale;
  }
  return { positions, uvs, normals: completeNormals ? norms : null, indices };
}

const objMeshCache = new Map();

async function loadObjMesh(scene, name, objUrl, textureUrl, height = 3) {
  const key = `${name}_${height}`;
  if (!objMeshCache.has(key)) {
    try {
      const res = await fetch(objUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const parsed = parseObj(text, height);
      objMeshCache.set(key, parsed);
    } catch (e) {
      console.warn(`Could not load OBJ ${objUrl}, using fallback mesh:`, e);
      return null;
    }
  }

  const data = objMeshCache.get(key);
  if (!data) return null;

  const mesh = new BABYLON.Mesh(name, scene);
  const vd = new BABYLON.VertexData();
  vd.positions = data.positions;
  vd.uvs = data.uvs;
  vd.indices = data.indices;
  if (data.normals) {
    vd.normals = data.normals;
  } else {
    vd.normals = [];
    BABYLON.VertexData.ComputeNormals(vd.positions, vd.indices, vd.normals);
  }
  vd.applyToMesh(mesh);

  const mat = new BABYLON.StandardMaterial(`${name}_mat`, scene);
  if (textureUrl) {
    mat.diffuseTexture = new BABYLON.Texture(textureUrl, scene);
  } else {
    mat.diffuseColor = new BABYLON.Color3(0.5, 0.45, 0.4);
  }
  mat.specularColor = new BABYLON.Color3(0.15, 0.15, 0.15);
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

    // Fog of Wyrdness
    this.scene.fogMode = BABYLON.Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.015;
    this.scene.fogColor = new BABYLON.Color3(0.07, 0.08, 0.1);

    this.locationMeshes = new Map();
    this.menhirMeshes = new Map();
    this.heroMeshes = new Map();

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
      30,
      new BABYLON.Vector3(0, 0, 0),
      this.scene
    );
    this.camera.attachControl(this.canvas, true);
    this.camera.lowerBetaLimit = 0.1;
    this.camera.upperBetaLimit = Math.PI / 2.2;
    this.camera.lowerRadiusLimit = 10;
    this.camera.upperRadiusLimit = 60;
    this.camera.wheelPrecision = 20;
  }

  initLights() {
    this.ambientLight = new BABYLON.HemisphericLight('hemiLight', new BABYLON.Vector3(0, 1, 0), this.scene);
    this.ambientLight.intensity = 0.7;
    this.ambientLight.diffuse = new BABYLON.Color3(0.85, 0.88, 0.95);
    this.ambientLight.groundColor = new BABYLON.Color3(0.2, 0.22, 0.25);

    this.dirLight = new BABYLON.DirectionalLight('dirLight', new BABYLON.Vector3(-1, -2, -1), this.scene);
    this.dirLight.position = new BABYLON.Vector3(20, 40, 20);
    this.dirLight.intensity = 0.9;
    this.dirLight.diffuse = new BABYLON.Color3(1.0, 0.95, 0.85);
  }

  initEnvironment() {
    const ground = BABYLON.MeshBuilder.CreateGround('ground', { width: 140, height: 140 }, this.scene);
    const groundMat = new BABYLON.StandardMaterial('groundMat', this.scene);
    groundMat.diffuseColor = new BABYLON.Color3(0.1, 0.12, 0.15);
    groundMat.specularColor = new BABYLON.Color3(0.04, 0.04, 0.04);
    ground.material = groundMat;
    ground.position.y = -0.5;
  }

  updateState(state) {
    if (!state) return;
    this.syncLocations(state.locations);
    this.syncMenhirs(state.menhirs);
    this.syncHeroes(state.players);
  }

  syncLocations(locations) {
    const SPACING = 9.5;

    for (const [idStr, loc] of Object.entries(locations)) {
      const id = parseInt(idStr, 10);
      let mesh = this.locationMeshes.get(id);

      if (!mesh) {
        mesh = BABYLON.MeshBuilder.CreateBox(`loc_${id}`, { width: 7.5, height: 0.3, depth: 7.5 }, this.scene);
        const mat = new BABYLON.StandardMaterial(`locMat_${id}`, this.scene);

        if (loc.image) {
          const tex = new BABYLON.Texture(loc.image, this.scene);
          mat.diffuseTexture = tex;
        } else {
          mat.diffuseColor = new BABYLON.Color3(0.2, 0.25, 0.3);
        }
        mat.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
        mesh.material = mat;

        const coord = loc.coords || { x: 0, y: 0 };
        mesh.position.x = coord.x * SPACING;
        mesh.position.z = coord.y * SPACING;
        mesh.position.y = 0;

        mesh.actionManager = new BABYLON.ActionManager(this.scene);
        mesh.actionManager.registerAction(
          new BABYLON.ExecuteCodeAction(BABYLON.ActionManager.OnPickTrigger, () => {
            if (this.onLocationClick) this.onLocationClick(id);
          })
        );

        this.locationMeshes.set(id, mesh);
      }
    }

    for (const [id, mesh] of this.locationMeshes.entries()) {
      if (!locations[id]) {
        mesh.dispose();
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
        const locMesh = this.locationMeshes.get(m.locationId);
        if (locMesh) {
          root.position.x = locMesh.position.x;
          root.position.z = locMesh.position.z;
          root.position.y = 0.15;
        }

        // Try authentic 3D OBJ model from data/3d/models/
        const objUrl = `/data/3d/models/menhir1.obj`;
        const texUrl = `/data/3d/textures/menhir1.png`;

        loadObjMesh(this.scene, `menhirMesh_${m.locationId}`, objUrl, texUrl, 4.5).then(loadedMesh => {
          if (loadedMesh) {
            loadedMesh.parent = root;
          } else {
            // Procedural fallback
            const cyl = BABYLON.MeshBuilder.CreateCylinder(`menhirFall_${m.locationId}`, {
              height: 5,
              diameterTop: 1.2,
              diameterBottom: 2.2
            }, this.scene);
            const mMat = new BABYLON.StandardMaterial(`mMat_${m.locationId}`, this.scene);
            mMat.diffuseColor = new BABYLON.Color3(0.4, 0.38, 0.35);
            cyl.material = mMat;
            cyl.position.y = 2.5;
            cyl.parent = root;
          }
        });

        // Glowing dial counter ring
        const dialRing = BABYLON.MeshBuilder.CreateTorus(`dial_${m.locationId}`, {
          diameter: 2.4,
          thickness: 0.35,
          tessellation: 16
        }, this.scene);
        const dialMat = new BABYLON.StandardMaterial(`dialMat_${m.locationId}`, this.scene);
        dialMat.emissiveColor = new BABYLON.Color3(0.95, 0.75, 0.25);
        dialRing.material = dialMat;
        dialRing.parent = root;
        dialRing.position.y = 1.0;

        entry = { root, dialRing };
        this.menhirMeshes.set(m.locationId, entry);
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

        // Load 3D hero OBJ
        const objName = p.id === 'niamh' ? 'niamh.001.obj' : `${p.id}.obj`;
        const objUrl = `/data/3d/models/${objName}`;
        const texUrl = `/data/3d/textures/${p.id}.png`;

        loadObjMesh(this.scene, `heroMesh_${p.id}`, objUrl, texUrl, 2.8).then(loadedMesh => {
          if (loadedMesh) {
            loadedMesh.parent = root;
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

        // Hero base ring in faction color
        const baseRing = BABYLON.MeshBuilder.CreateCylinder(`heroBase_${p.id}`, {
          height: 0.2,
          diameter: 1.8
        }, this.scene);
        const baseMat = new BABYLON.StandardMaterial(`baseMat_${p.id}`, this.scene);
        baseMat.diffuseColor = colors[p.color] || new BABYLON.Color3(0.8, 0.8, 0.8);
        baseMat.emissiveColor = colors[p.color] ? colors[p.color].scale(0.3) : new BABYLON.Color3(0.2, 0.2, 0.2);
        baseRing.material = baseMat;
        baseRing.parent = root;
        baseRing.position.y = 0.1;

        entry = { root };
        this.heroMeshes.set(p.id, entry);
      }

      const locMesh = this.locationMeshes.get(p.locationId);
      if (locMesh) {
        entry.root.position.x = locMesh.position.x + (p.seatIndex * 1.5 - 0.75);
        entry.root.position.z = locMesh.position.z + 1.2;
        entry.root.position.y = 0.15;
      }
    }
  }
}
