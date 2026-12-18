// Relief of the board (the nemesis approach, as in the EU branch: the board is built, not
// printed). The Continent is generated from authored geography (terrain-data.mjs — reviewed
// against the board-game materials, never a scan): the plains swell into hills, the authored
// massifs rise, the rivers are cut into them, the sea and the lakes flood, low-poly firs grow
// in the authored woods, dirt roads and sea routes run between the locations, and what the
// board art shows — castles, bridges, huts, a watchtower, ruins — stands there in 3D as
// separate merged meshes. No pixel of continent.jpg is read; the surface is painted from
// scratch (paintSurface) in the board's own palette.
//
// One look for everything: the terrain, the water, the roads, the buildings and the firs share
// the same toon lighting (BOARD_TOON) and the buildings are covered with a brushed stone
// texture in the painting's own blue-grey, without the ink edges of the miniatures — the
// board is painted, the miniatures are the plastic on it.
//
// Pure presentation: no rule reads anything from here (movement still comes from BOARD.adj).
/* global BABYLON */
import { proceduralField, sample, rockDetail, inPoly, distToPolyline, fillPolys, valueNoise, smooth, blur, distanceTo } from './relief-height.mjs';
import { toonMaterial } from './toon.js';
import { ATLAS_REGIONS, WEST_SEA, PEAKS, FORESTS, RIVERS, SNOW, LAKES, WATER_Y, BASE_Y, MAX_H, STEP } from './terrain-data.mjs';
import { BOARD } from '/shared/data/gen-data.mjs';

/** Lighting of everything painted on the board (soft bands, no hard glint, a faint rim). */
export const BOARD_TOON = { bands: 4, soft: 0.07, low: 0.5, spec: 0, specSize: 0.075, rim: 0.1, rimWidth: 0.2 };

/** Authored placements (design pixels of the 4096 x 3307 board frame): the 3D cities and the
 *  small props, the sea/land outlines. Angles are image angles in radians (0 = east, π/2 =
 *  south); a bridge's angle is the direction of its road. */
const CITIES = ATLAS_REGIONS.flatMap(r => r.buildings || []);
const PROPS = ATLAS_REGIONS.flatMap(r => r.props || []);
const SEA = [WEST_SEA, ...ATLAS_REGIONS.flatMap(r => r.sea || []), ...LAKES];
const LAND = ATLAS_REGIONS.flatMap(r => r.land || []);


/**
 * Sharp rock on the terrain's faces. The painting is laid on the terrain from above, so on a steep
 * face a pixel of it covers a long strip and blurs into streaks. Over those faces (and, fainter,
 * over all high ground) this plugin multiplies the painting by painted rock — rockDetail sampled in
 * world space on the three axis planes (triplanar: it is never stretched), in two scales. The
 * painting still gives the colour and the big shapes; the rock gives the surface something sharp.
 * A: (tile scale per world unit, strength, steepness from, steepness to); B: (high ground from,
 * high ground to, strength there, —).
 */
export const ROCK = { scale: 2.6, strength: 0.85, steepFrom: 0.22, steepTo: 0.55, highFrom: 0.1, highTo: 0.22, high: 0.45 };
class RockPlugin extends BABYLON.MaterialPluginBase {
    constructor(material, tex, cfg = ROCK) {
        super(material, 'ReliefRock', 210, { RELIEFROCK: false }, true, true);
        this.tex = tex; this.cfg = cfg;
    }
    getClassName() { return 'ReliefRockPlugin'; }
    prepareDefines(defines) { defines.RELIEFROCK = true; }
    isReadyForSubMesh() { return this.tex.isReady(); }
    getSamplers(samplers) { samplers.push('reliefRockSampler'); }
    getUniforms() {
        return {
            ubo: [{ name: 'reliefRockA', size: 4, type: 'vec4' }, { name: 'reliefRockB', size: 4, type: 'vec4' }],
            fragment: '#ifdef RELIEFROCK\nuniform vec4 reliefRockA;\nuniform vec4 reliefRockB;\n#endif',
        };
    }
    bindForSubMesh(ubo) {
        const c = this.cfg;
        ubo.updateFloat4('reliefRockA', c.scale, c.strength, c.steepFrom, c.steepTo);
        ubo.updateFloat4('reliefRockB', c.highFrom, c.highTo, c.high, 0);
        ubo.setTexture('reliefRockSampler', this.tex);
    }
    getCustomCode(shaderType) {
        if (shaderType !== 'fragment') return null;
        return {
            CUSTOM_FRAGMENT_DEFINITIONS: `
#ifdef RELIEFROCK
uniform sampler2D reliefRockSampler;
float reliefRockAt(vec3 p, vec3 bw) {
    return texture2D(reliefRockSampler, p.zy).r * bw.x + texture2D(reliefRockSampler, p.xz).r * bw.y + texture2D(reliefRockSampler, p.xy).r * bw.z;
}
#endif
`,
            CUSTOM_FRAGMENT_UPDATE_DIFFUSE: `
#ifdef RELIEFROCK
{
    vec3 rn = normalize(vNormalW);
    float steep = 1.0 - abs(rn.y);
    float rk = max(smoothstep(reliefRockA.z, reliefRockA.w, steep) * reliefRockA.y,
                   smoothstep(reliefRockB.x, reliefRockB.y, vPositionW.y) * reliefRockB.z);
    if (rk > 0.002) {
        vec3 bw = pow(abs(rn), vec3(4.0));
        bw /= (bw.x + bw.y + bw.z);
        vec3 p = vPositionW * reliefRockA.x;
        float d = reliefRockAt(p, bw) * 0.6 + reliefRockAt(p * 2.7 + 0.37, bw) * 0.4;
        baseColor.rgb *= mix(1.0, 0.45 + d * 1.1, rk);
    }
}
#endif
`,
        };
    }
}

/** The land: rolling hills of the plains (world units), the steepest rise the field allows between
 *  two cells (a mountain face, not a cone), and how far the board edge sinks into the frame. */
export const HILLS = 0.05;
export const SLOPE = 0.15;
export const EDGE = 18;

/** Image-pixel size → world size (the map plane is 16 wide over 4096 pixels). */
const PX = 16 / 4096;
/** The printed board, cropped to the design frame: the artwork the 3D relief is built on.
 *  Relative to the page (/client/), which is the only place the server mounts it — an absolute
 *  '/assets/…' is a 403 and Babylon paints the map with its red-and-black error checker. */
const SCAN_URL = 'assets/continent.jpg';
/** The terrace radius of a building, image pixels. */
export const footPx = (b) => b.foot * b.scale / PX;

export class Relief {
    /**
     * @param {BABYLON.Scene} scene
     * @param {BABYLON.ShadowGenerator} shadows
     * @param {{ mapW: number, mapH: number, pins: number[][] }} o  pins — [loc, design x, design y,
     *   bannerRight] of every location badge (their plates and miniature spots are kept level)
     */
    constructor(scene, shadows, o) {
        this.scene = scene; this.shadows = shadows; this.o = o;
        // Scanned mode paints the board with its own artwork instead of the procedural palette.
        this.scan = o.scan !== false;
        this.meshes = []; this.buildings = {};
        try { this.build(); this.ready = Promise.resolve(); }
        catch (e) { console.error('relief', e); this.error = String(e && e.stack || e); this.ready = Promise.resolve(); }
    }

    /** Builds the whole board from the authored geography (terrain-data.mjs): the procedural
     *  field, the painted surface, the water, the roads, the firs, the cities and the props. */
    build() {
        // design frame of the board (the same 4096 x 3307 frame the pins use)
        this.imgW = 4096; this.imgH = 3307;
        this.mats = this.makeMaterials();
        // courtyard floors lie just over the levelled terrace: drawn in front of it at any depth precision
        for (const f of ['yard', 'vengGrass', 'hengGrass']) this.mats[f].zOffset = -2;
        const step = STEP, gw = Math.floor((this.imgW - 1) / step) + 1, gh = Math.floor((this.imgH - 1) / step) + 1;
        this.gw = gw; this.gh = gh; this.step = step;
        const plateau = CITIES.map(b => ({ x: b.x, y: b.y, r: footPx(b), ry: b.footY ? b.footY * b.scale / PX : undefined, h: b.h, mound: b.mound }));
        this.field = proceduralField(gw, gh, {
            step, base: BASE_Y, maxH: MAX_H, waterLevel: WATER_Y,
            hills: HILLS, slope: SLOPE, edge: EDGE,
            peaks: PEAKS, rivers: RIVERS, sea: SEA, land: LAND,
            plateau, flat: this.flatZones(), liftPlateaus: true,
        });
        this.buildTerrain();
        // The scan already carries the sea, the rivers and the roads, so in scanned mode nothing
        // is laid over them: the relief is the only thing added to the printed board.
        if (!this.scan) {
            this.buildWater();
            this.buildRoads();
        } else {
            this.buildSheen();
        }
        // The artwork already has its woods, its castles and its villages: in scanned mode the
        // board stays flat there and the 3D furniture is the miniatures and the tokens alone.
        if (!this.scan) {
            this.plantFirs();
            for (const b of CITIES) {
                const p = this.world(b.x, b.y, b.h);
                const build = this['build' + b.kind[0].toUpperCase() + b.kind.slice(1)];
                const root = build.call(this, p, b.scale, b.rot, b);
                this.buildings[b.kind] = root;
            }
            for (const p of PROPS) this.buildProp(p);
        }
    }

    /** Design pixel -> world (the map plane spans the whole design frame). */
    world(ix, iy, y = 0) {
        return new BABYLON.Vector3((ix / this.imgW - 0.5) * this.o.mapW, y, (0.5 - iy / this.imgH) * this.o.mapH);
    }
    /** World -> design pixel. */
    pixel(x, z) {
        return [(x / this.o.mapW + 0.5) * this.imgW, (0.5 - z / this.o.mapH) * this.imgH];
    }
    /** Terrain height at a world point (0 on the flat board). */
    heightAt(x, z) {
        const [ix, iy] = this.pixel(x, z);
        return this.heightPx(ix, iy);
    }
    /** Terrain height at a design pixel. */
    heightPx(ix, iy) {
        return sample(this.field, this.gw, this.gh, ix / this.step, iy / this.step);
    }

    /** The water moves: the sheen drifts one way, its second layer the other, slowly. */
    update(dt) {
        this.t = (this.t || 0) + dt;
        if (this.water) this.water.position.y = WATER_Y + Math.sin(this.t * 0.9) * 0.0012;
        if (this.sheen) {
            this.sheen.uOffset = (this.t * 0.0035) % 1;
            this.sheen.vOffset = (this.t * 0.0016) % 1;
        }
        if (this.sheen2) {
            this.sheen2.uOffset = (0.5 - this.t * 0.0021) % 1;
            this.sheen2.vOffset = (0.3 + this.t * 0.0028) % 1;
        }
    }

    /**
     * The sheen of the printed sea: two additive layers of drifting wave crests laid just over
     * the water line. The artwork keeps its own painted sea — this only lets the light move over
     * it, the way a varnished board catches the lamp. Land stands above the layer, so the plane
     * costs nothing on the coast: the terrain simply hides it.
     */
    buildSheen() {
        const S = this.scene, T = 256;
        const layer = (seed, coast) => {
            const tex = new BABYLON.DynamicTexture('sheen' + seed, { width: T, height: T }, S, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
            const g = tex.getContext(), img = g.createImageData(T, T), d = img.data;
            for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
                const u = x / T, v = y / T;
                // Long swell lines that wander, whole periods across the tile so it repeats without a seam.
                const bend = Math.sin(u * 6.2832) * 0.55 + Math.sin((u * 2 + 0.3) * 6.2832) * 0.3;
                const w = Math.sin((v * 4 + bend) * 6.2832 + seed);
                const crest = Math.max(0, w);
                const a = Math.pow(crest, 6) * coast;
                const i = (y * T + x) * 4;
                d[i] = 214; d[i + 1] = 232; d[i + 2] = 234; d[i + 3] = Math.round(a * 255);
            }
            g.putImageData(img, 0, 0);
            tex.update();
            tex.wrapU = tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
            tex.uScale = 2.2; tex.vScale = 6;
            tex.anisotropicFilteringLevel = 4;
            return tex;
        };
        // Two very quiet layers: at rest the water reads as printed, in motion it catches the light.
        this.sheen = layer(1.3, 0.10);
        this.sheen2 = layer(4.1, 0.055);
        this.sheen2.uScale = 3.4; this.sheen2.vScale = -4.6;
        for (const [tex, y] of [[this.sheen, 0.0012], [this.sheen2, 0.0018]]) {
            const plane = BABYLON.MeshBuilder.CreateGround('relief_sheen', { width: this.o.mapW, height: this.o.mapH }, S);
            plane.position.y = WATER_Y + y;
            const m = new BABYLON.StandardMaterial('reliefM_sheen', S);
            m.diffuseTexture = tex; m.opacityTexture = tex; m.useAlphaFromDiffuseTexture = true;
            m.emissiveColor = new BABYLON.Color3(1, 1, 1); m.diffuseColor = new BABYLON.Color3(0, 0, 0);
            m.disableLighting = true; m.alphaMode = BABYLON.Engine.ALPHA_ADD; m.backFaceCulling = false;
            plane.material = m; plane.isPickable = false; plane.receiveShadows = false;
            this.meshes.push(plane);
        }
    }

    // ---------------------------------------------------------------------------------------
    // Materials: one toon lighting, a brushed texture in the painting's colours
    // ---------------------------------------------------------------------------------------
    makeMaterials() {
        const S = this.scene;
        // Brushed stone: short strokes of lighter and darker grey over a light base, faint courses
        // of masonry — the way the board painter draws a castle wall. Multiplied by each colour.
        const tex = new BABYLON.DynamicTexture('reliefStone', { width: 256, height: 256 }, S, true);
        const g = tex.getContext();
        g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
        let seed = 3;
        const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (let i = 0; i < 900; i++) {
            const v = 175 + Math.floor(rnd() * 80);
            g.strokeStyle = `rgba(${v},${v},${v + 6},0.55)`; g.lineWidth = 2 + rnd() * 5; g.lineCap = 'round';
            const x = rnd() * 256, y = rnd() * 256, l = 6 + rnd() * 18, a = (rnd() - 0.5) * 0.6;
            g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
        }
        g.strokeStyle = 'rgba(90,90,100,0.28)'; g.lineWidth = 2;
        for (let y = 16; y < 256; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
        tex.update();
        tex.wrapU = tex.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
        this.stoneTex = tex;
        // Painted rock (rockDetail: facets, cracks, grain) — the terrain's steep faces and the plinths
        const R = 256, rock = rockDetail(R), rt = new BABYLON.DynamicTexture('reliefRock', { width: R, height: R }, S, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
        const rg = rt.getContext(), rid = rg.createImageData(R, R);
        for (let i = 0; i < R * R; i++) { rid.data[i * 4] = rid.data[i * 4 + 1] = rid.data[i * 4 + 2] = rock[i]; rid.data[i * 4 + 3] = 255; }
        rg.putImageData(rid, 0, 0);
        rt.update();
        rt.wrapU = rt.wrapV = BABYLON.Texture.WRAP_ADDRESSMODE;
        rt.anisotropicFilteringLevel = 8;
        this.rockTex = rt;
        // furrows: light and dark stripes along a field
        const fieldTex = new BABYLON.DynamicTexture('reliefField', { width: 64, height: 64 }, S, true);
        const fg = fieldTex.getContext();
        fg.fillStyle = '#e8e8e8'; fg.fillRect(0, 0, 64, 64);
        for (let i = 0; i < 8; i++) { fg.fillStyle = 'rgba(70,60,40,0.35)'; fg.fillRect(i * 8, 0, 3, 64); }
        fg.strokeStyle = 'rgba(60,50,30,0.6)'; fg.lineWidth = 2; fg.strokeRect(1, 1, 62, 62);
        fieldTex.update();
        const mk = (name, hex, textured = true) => {
            const m = toonMaterial(S, 'rl_' + name, hex, BOARD_TOON);
            m.specularColor = new BABYLON.Color3(0, 0, 0);
            if (textured) m.diffuseTexture = tex;
            return m;
        };
        // colours sampled from the painting: the light blue-grey of the painted castles, the dark
        // slate of Ban Ard's roofs, the straw and timber of the huts
        return {
            wall: mk('wall', '#b9bccb'), tower: mk('tower', '#a9adbd'), keep: mk('keep', '#c3c3c8'),
            slate: mk('slate', '#565b6b'), dark: mk('dark', '#24252d', false), wood: mk('wood', '#6b4a30'),
            cloth: mk('cloth', '#8f2a22', false), road: mk('road', '#a39274'),
            white: mk('white', '#d6d3cb'), ruin: mk('ruin', '#9a988f'), roofBrown: mk('roofBrown', '#5a4136'),
            plaster: mk('plaster', '#cdbb94'), timber: mk('timber', '#7a5a3c'), thatch: mk('thatch', '#9a7442'),
            plank: mk('plank', '#8a6644'), yard: mk('yard', '#b3a68c'),
            // the other cities: Vengerberg's blue roofs, Beauclair's terracotta, Bechelt Nar's brown
            // stone, the red shingles of the villages, the mage's lilac, a grassy bastion
            roofBlue: mk('roofBlue', '#2b7aa3'), terracotta: mk('terracotta', '#d27e66'), roofRed: mk('roofRed', '#8c5246'),
            brownStone: mk('brownStone', '#80604c'), darkRoof: mk('darkRoof', '#56433b'), lilac: mk('lilac', '#8b6bb0'),
            grass: mk('grass', '#6f8a4a'), pale: mk('pale', '#d9d6cc'), leaf: mk('leaf', '#2f4f2c', false),
            // each city in its own colours, sampled from its painting (lit side, brightened the way
            // the approved Kaer Morhen stone is: painted #8e8fa1 -> #b9bccb)
            hengStone: mk('hengStone', '#b4c4cb'), hengWall: mk('hengWall', '#9eadb6'), hengGrass: mk('hengGrass', '#94a265'),
            vizTower: mk('vizTower', '#b3a9b2'), vizKeep: mk('vizKeep', '#d2cac8'), vizRoof: mk('vizRoof', '#4d6a7e'), vizPlaster: mk('vizPlaster', '#d8d0c8'),
            hcStone: mk('hcStone', '#dcdeee'),
            vengWall: mk('vengWall', '#d2cfcc'), vengGrass: mk('vengGrass', '#4f6e3c'),
            bnStone: mk('bnStone', '#ad866b'), bnDark: mk('bnDark', '#7a5641'),
            beauWhite: mk('beauWhite', '#e6e6e3'),
            // the west: Kaer Seren's grim grey, Novigrad's and Cidaris's red roofs, Cintra's white wall and dark spires
            ksStone: mk('ksStone', '#a2a5b0'), novWall: mk('novWall', '#ddd0c2'), novRoof: mk('novRoof', '#9c4a52'),
            cidWall: mk('cidWall', '#e3d9c6'), cidRoof: mk('cidRoof', '#94433d'), cinWall: mk('cinWall', '#dad6cc'), cinRoof: mk('cinRoof', '#a64e56'),
            spire: mk('spire', '#4e4352'), sail: mk('sail', '#ece6d4', false),
            // the south: Glenmore's white gables, Doldet's light stone, Lok Ihor's pink-white manor and grey straw,
            // Duvod's pale straw, Gorthur Gvaed's grey, Stygga's warm pink and burgundy, Ard Modron's dark wood
            glWall: mk('glWall', '#e4ddd0'), glRoof: mk('glRoof', '#8e5544'), glStone: mk('glStone', '#a3a3a6'), doStone: mk('doStone', '#cfcfd2'),
            liWhite: mk('liWhite', '#ecdedb'), liRoof: mk('liRoof', '#b0513f'), liThatch: mk('liThatch', '#a59c88'), duStone: mk('duStone', '#a19c95'),
            duThatch: mk('duThatch', '#d2c398'), ggStone: mk('ggStone', '#aaa9a5'), stStone: mk('stStone', '#e4d0c9'), stRoof: mk('stRoof', '#8e3f4b'),
            amWood: mk('amWood', '#5d4838'), amRoof: mk('amRoof', '#4b403a'),
            smoke: (() => { const m = mk('smoke', '#d9d9d6', false); m.alpha = 0.6; return m; })(),
            // fields round the farms: ripe and green, furrowed (fieldTex)
            fieldWheat: (() => { const m = mk('fieldWheat', '#c2b062', false); m.diffuseTexture = fieldTex; return m; })(),
            fieldGreen: (() => { const m = mk('fieldGreen', '#8fa452', false); m.diffuseTexture = fieldTex; return m; })(),
            rock: (() => { const m = mk('rock', '#a4adbf'); m.diffuseTexture = rt; rt.uScale = 3; rt.level = 1.65; return m; })(),
        };
    }

    // ---------------------------------------------------------------------------------------
    // A region: terrain, firs, buildings, props
    // ---------------------------------------------------------------------------------------
    /** Level zones of every location: the badge with the miniatures' spot above it and the name
     *  banner (to the left of the badge; to the right where the board has it there). */
    flatZones() {
        const out = [];
        for (const [, bx, by, right] of this.o.pins) {
            out.push({ x: bx, y: by - 60, rx: 110, ry: 110 }, { x: right ? bx + 185 : bx - 185, y: by - 52, rx: 140, ry: 40 });
        }
        return out;
    }

    // ---------------------------------------------------------------------------------------
    // The terrain mesh, its painted surface, the water and the roads
    // ---------------------------------------------------------------------------------------
    /** The terrain mesh: one heightfield over the whole design frame, painted from scratch. */
    buildTerrain() {
        const S = this.scene, { gw, gh, step, field } = this;
        const pos = new Float32Array(gw * gh * 3), uv = new Float32Array(gw * gh * 2);
        for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
            const lx = Math.min(this.imgW - 1, i * step), ly = Math.min(this.imgH - 1, j * step), k = j * gw + i;
            const p = this.world(lx, ly, field[j * gw + i]);
            pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z;
            uv[k * 2] = lx / (this.imgW - 1); uv[k * 2 + 1] = 1 - ly / (this.imgH - 1);
        }
        const idx = new Uint32Array((gw - 1) * (gh - 1) * 6);
        let t = 0;
        for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
            const a = j * gw + i, b = a + 1, d = a + gw, e = d + 1;
            idx[t++] = a; idx[t++] = b; idx[t++] = d;
            idx[t++] = b; idx[t++] = e; idx[t++] = d;
        }
        const nrm = new Float32Array(pos.length);
        BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
        if (nrm[1] < 0) {   // winding check: the normals of a flat corner must look up
            for (let q = 0; q < idx.length; q += 3) { const x = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = x; }
            BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
        }
        const vd = new BABYLON.VertexData();
        vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv;
        const mesh = new BABYLON.Mesh('relief_terrain', S);
        vd.applyToMesh(mesh);
        let m;
        if (this.scan) {
            // The board itself: the hand-painted artwork of the printed map, lifted onto the relief.
            // Its own painted shading is the base; the sun and the shadows of the model go on top.
            const tex = new BABYLON.Texture(SCAN_URL, S, false, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
            tex.anisotropicFilteringLevel = 8;
            tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
            this.surfaceTex = tex;
            m = new BABYLON.StandardMaterial('reliefM_terrain', S);
            m.diffuseTexture = tex;
            m.specularColor = new BABYLON.Color3(0.03, 0.03, 0.03); m.specularPower = 120;
            m.ambientColor = new BABYLON.Color3(0.55, 0.55, 0.55);
            // A touch of the artwork's own colour, so the paint never sinks into the shadows of the
            // relief: the printed board stays readable at every angle.
            m.emissiveTexture = tex; m.emissiveColor = new BABYLON.Color3(0.13, 0.13, 0.13);
        } else {
            const cv = this.paintSurface();
            this.surfaceCanvas = cv;
            const tex = new BABYLON.DynamicTexture('reliefSurface', cv, S, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
            tex.update();
            tex.anisotropicFilteringLevel = 8;
            tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
            m = toonMaterial(S, 'reliefM_terrain', '#ffffff', BOARD_TOON);
            m.diffuseTexture = tex; m.specularColor = new BABYLON.Color3(0, 0, 0);
            if (BABYLON.MaterialPluginBase) m.reliefRock = new RockPlugin(m, this.rockTex);
        }
        mesh.material = m; mesh.receiveShadows = true; mesh.isPickable = false;
        this.shadows.addShadowCaster(mesh);
        this.meshes.push(mesh);
        this.mesh = mesh;
    }

    /**
     * The painted surface of the board, from scratch (no scan): a muted, warm map of the
     * Continent — olive steppe, dark woods, slate mountains with snow only on the high crests,
     * sand and shallows on the coast, and the relief shaded the way the sun lights the model, so
     * the paint and the 3D relief agree instead of fighting. Masks come from the authored
     * geography (terrain-data.mjs); the colour is built per pixel from height, slope, the woods
     * and a little brush noise. The sharp rock detail sits on top of it (RockPlugin).
     */
    paintSurface() {
        const TW = 2048, TH = Math.round(TW * this.imgH / this.imgW);
        const stepT = this.imgW / (TW - 1);
        // authored masks, drawn on canvases (the fastest polygon fill the browser has)
        const mask = (draw, blurPx = 0) => {
            const c = document.createElement('canvas');
            c.width = TW; c.height = TH;
            const g = c.getContext('2d');
            g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH);
            g.fillStyle = g.strokeStyle = '#fff';
            g.lineCap = g.lineJoin = 'round';
            draw(g);
            const px = g.getImageData(0, 0, TW, TH).data, out = new Float32Array(TW * TH);
            for (let i = 0; i < TW * TH; i++) out[i] = px[i * 4] / 255;
            return blurPx ? blur(out, TW, TH, blurPx) : out;
        };
        const poly = (g, pts) => {
            g.beginPath();
            pts.forEach(([x, y], i) => (i ? g.lineTo(x / stepT, y / stepT) : g.moveTo(x / stepT, y / stepT)));
            g.closePath();
            g.fill();
        };
        const seaMask = mask(g => { for (const p of SEA) poly(g, p); for (const p of LAND) { g.fillStyle = '#000'; poly(g, p); g.fillStyle = '#fff'; } });
        const forest = mask(g => { for (const p of FORESTS) poly(g, p); }, 5);
        const snowAir = mask(g => { for (const s2 of SNOW) { g.beginPath(); g.ellipse(s2.x / stepT, s2.y / stepT, s2.rx / stepT, s2.ry / stepT, 0, 0, 6.2832); g.fill(); } }, 8);
        const riverMask = mask(g => { for (const r of RIVERS) { g.lineWidth = Math.max(2, r.w * 0.8 / stepT); g.beginPath(); r.pts.forEach(([x, y], i) => (i ? g.lineTo(x / stepT, y / stepT) : g.moveTo(x / stepT, y / stepT))); g.stroke(); } });
        // how far every texel is from the water, in design pixels: the beach has a width in units
        const coastDist = distanceTo(seaMask, TW, TH, stepT);

        const cv = document.createElement('canvas');
        cv.width = TW; cv.height = TH;
        const g = cv.getContext('2d');
        const img = g.createImageData(TW, TH), d = img.data;
        const hAt = (x, y) => sample(this.field, this.gw, this.gh, x / this.step, y / this.step);
        // The palette of the board: warm and muted, dark enough to sit in the HUD's palette.
        const GRASS_A = [96, 106, 60], GRASS_B = [120, 126, 70], GRASS_DRY = [150, 138, 88];
        const FOREST_A = [56, 70, 40], FOREST_B = [76, 90, 48];
        const ROCK_A = [78, 82, 88], ROCK_B = [150, 152, 158], SCREE = [122, 116, 102];
        const SNOW_C = [230, 233, 238], SAND = [182, 164, 122], BED = [34, 58, 62], RIVER = [46, 84, 92];
        const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
        const sunL = [-0.45, 0.72, 0.55], sl = Math.hypot(...sunL);
        const SNOW_H = MAX_H * 0.74, ROCK_H = MAX_H * 0.44;
        for (let ty = 0; ty < TH; ty++) for (let tx = 0; tx < TW; tx++) {
            const x = tx / (TW - 1) * (this.imgW - 1), y = ty / (TH - 1) * (this.imgH - 1), i = ty * TW + tx;
            const h = hAt(x, y);
            const dx = (hAt(x + this.step, y) - hAt(x - this.step, y)) / (2 * this.step * PX);
            const dz = (hAt(x, y + this.step) - hAt(x, y - this.step)) / (2 * this.step * PX);
            const slope = Math.hypot(dx, dz);
            const n1 = valueNoise(x / 300, y / 300, 41) * 0.5 + 0.5;      // patches, slow
            const n2 = valueNoise(x / 80, y / 80, 42) * 0.5 + 0.5;        // the brush, medium
            const n3 = valueNoise(x / 22, y / 22, 43) * 0.5 + 0.5;        // the tooth of the paper
            const grain = (n3 - 0.5) * 9;
            let c = mix(GRASS_A, GRASS_B, n1 * 0.7 + n2 * 0.3);
            // dry, straw-coloured steppe on the open high ground: a faint wash, not camouflage
            c = mix(c, GRASS_DRY, smooth(0.58, 0.98, n1 * 0.75 + n2 * 0.25) * smooth(0.16, 0.34, h) * 0.34);
            // the woods: a dark floor; the firs stand on it and the canopy is their own colour
            const f = forest[i];
            if (f > 0.02) c = mix(c, mix(FOREST_A, FOREST_B, n2), Math.min(1, f * 1.2));
            // rock on the steep faces and the high slopes: slate, with a scree apron below
            const rockK = Math.max(smooth(0.55, 1.15, slope), smooth(ROCK_H, ROCK_H + 0.12, h) * 0.85);
            if (rockK > 0.01) {
                c = mix(c, mix(ROCK_A, ROCK_B, smooth(0.55, 1.7, slope) * 0.8 + n2 * 0.25), rockK);
                c = mix(c, SCREE, smooth(0.34, 0.20, slope) * smooth(0.16, 0.30, h) * 0.3);
            }
            // snow: the high crests only, the line broken by noise (the authored snowfields help)
            const snowK = Math.max(smooth(SNOW_H, SNOW_H + 0.09, h + (n2 - 0.5) * 0.10) * smooth(0.3, 0.7, n1 + 0.2),
                snowAir[i] * smooth(0.18, 0.34, h) * 0.6);
            if (snowK > 0.01) c = mix(c, SNOW_C, Math.min(1, snowK));
            // water: the bed under the sea plane (mostly hidden), a beach and the river beds
            if (seaMask[i] > 0.5) c = BED;
            else if (coastDist[i] < 70) c = mix(SAND, c, smooth(26, 70, coastDist[i]) * smooth(0.16, 0.06, h));
            const rv = riverMask[i];
            if (rv > 0.15) c = mix(c, RIVER, Math.min(1, rv * 1.1));
            // baked relief: the same sun as the scene, so the paint agrees with the model
            const nx = -dx, ny = 1, nz = -dz, nl = Math.hypot(nx, ny, nz);
            const lam = (nx * sunL[0] + ny * sunL[1] + nz * sunL[2]) / (nl * sl);
            const shade = this.debugFlat ? 1 : 0.72 + 0.42 * Math.max(0, lam);
            // the map sinks into a dark, warm edge: the board frame takes over from there
            const ex = Math.min(x, this.imgW - 1 - x) / (this.imgW * 0.05), ey = Math.min(y, this.imgH - 1 - y) / (this.imgH * 0.05);
            const edgeK = 1 - 0.55 * (1 - smooth(0, 1, Math.min(1, Math.min(ex, ey))));
            d[i * 4] = Math.max(0, Math.min(255, c[0] * shade * edgeK + grain));
            d[i * 4 + 1] = Math.max(0, Math.min(255, c[1] * shade * edgeK + grain));
            d[i * 4 + 2] = Math.max(0, Math.min(255, c[2] * shade * edgeK + grain));
            d[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        if (this.debugProbe) for (const [px, py] of this.debugProbe) {
            const i = Math.round(py / (TH - 1) * (this.imgH - 1)) * 0 + Math.round(py * TW + px);
            console.log('probe', px, py, 'd', d[i * 4], d[i * 4 + 1], d[i * 4 + 2], 'forest', forest[i].toFixed(2), 'snowAir', snowAir[i].toFixed(2), 'sea', seaMask[i].toFixed(2), 'coast', coastDist[i].toFixed(0), 'h', hAt(px / (TW - 1) * (this.imgW - 1), py / (TH - 1) * (this.imgH - 1)).toFixed(3));
        }
        return cv;
    }

    /**
     * The sea and the rivers: one plane at the water level, painted from the depth of the bed —
     * deep teal in the open water, a lighter shelf along the coast, and a fine wave texture that
     * drifts a little every frame. The shallows are where the terrain under the plane is close to
     * the surface, so the colour follows the coast that the height field actually made.
     */
    buildWater() {
        const S = this.scene, W = 1024, H = Math.round(W * this.imgH / this.imgW);
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const g = cv.getContext('2d');
        const img = g.createImageData(W, H), d = img.data;
        const hAt = (x, y) => sample(this.field, this.gw, this.gh, x / this.step, y / this.step);
        const DEEP = [22, 46, 58], MID = [30, 62, 72], SHELF = [58, 104, 108], FOAM = [186, 202, 196];
        const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
        for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
            const x = tx / (W - 1) * (this.imgW - 1), y = ty / (H - 1) * (this.imgH - 1), i = ty * W + tx;
            const depth = WATER_Y - hAt(x, y);           // how deep the bed is under the water line
            const shelf = smooth(0.030, 0.004, depth);   // 1 at the shore, 0 in the open sea
            let c = mix(DEEP, MID, smooth(0.05, 0.01, Math.hypot(x - this.imgW * 0.18, y - this.imgH * 0.7) / 2400) * 0.5);
            c = mix(c, SHELF, Math.min(1, shelf * 0.95));
            if (shelf > 0.9) c = mix(c, FOAM, smooth(0.9, 1, shelf) * 0.5);
            // long swell: two crossing wave trains, integer periods so the texture tiles
            const u = tx / W, v = ty / H;
            const wave = Math.sin((u * 12 + v * 3) * 6.2832) * 0.5 + Math.sin((u * -5 + v * 9) * 6.2832) * 0.5;
            const k = 1 + wave * 0.06 * (1 - shelf);
            d[i * 4] = Math.max(0, Math.min(255, c[0] * k));
            d[i * 4 + 1] = Math.max(0, Math.min(255, c[1] * k));
            d[i * 4 + 2] = Math.max(0, Math.min(255, c[2] * k));
            d[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        this.waterCanvas = cv;
        const tex = new BABYLON.DynamicTexture('reliefWater', cv, S, true, BABYLON.Texture.TRILINEAR_SAMPLINGMODE);
        tex.update();
        tex.wrapU = tex.wrapV = BABYLON.Texture.CLAMP_ADDRESSMODE;
        tex.anisotropicFilteringLevel = 8;
        this.waterTex = { uOffset: 0, vOffset: 0 };   // the swell no longer tiles: nothing to drift
        const water = BABYLON.MeshBuilder.CreateGround('relief_water', { width: this.o.mapW, height: this.o.mapH }, S);
        water.position.y = WATER_Y;
        const m = toonMaterial(S, 'reliefM_water', '#ffffff', BOARD_TOON);
        m.diffuseTexture = tex; m.specularColor = new BABYLON.Color3(0, 0, 0);
        water.material = m; water.receiveShadows = true; water.isPickable = false;
        this.meshes.push(water);
        this.water = water;
    }

    /** Dirt roads and sea routes between the locations (the 43 edges of BOARD.adj): a ribbon
     *  draped over the field, or a pale ribbon on the water where the edge crosses the sea. */
    buildRoads() {
        const S = this.scene;
        const pinOf = {};
        for (const [n, bx, by] of this.o.pins) pinOf[n] = [bx, by];
        const seen = new Set(), dirt = [], sea = [];
        this.roadPts = [];
        for (const [a, list] of Object.entries(BOARD.adj)) for (const b of list) {
            const key = Math.min(+a, +b) + '-' + Math.max(+a, +b);
            if (seen.has(key) || !pinOf[a] || !pinOf[b]) continue;
            seen.add(key);
            const [ax, ay] = pinOf[a], [bx, by] = pinOf[b];
            const mx = (ax + bx) / 2, my = (ay + by) / 2;
            const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
            const bend = Math.sin(+a * 12.9898 + +b * 78.233) * 0.09 * len;
            const cx = mx - dy / len * bend, cy = my + dx / len * bend;
            const pts = [[ax, ay], [cx, cy], [bx, by]];
            this.roadPts.push(pts);
            const mid = this.world(cx, cy, 0);
            const onSea = this.heightAt(mid.x, mid.z) < WATER_Y - 0.002;
            (onSea ? sea : dirt).push(pts);
        }
        const ribbon = (pts, width, yFn) => {
            const samples = [];
            for (let s = 0; s + 1 < pts.length; s++) {
                const [x0, y0] = pts[s], [x1, y1] = pts[s + 1], n = 8;
                for (let i = 0; i < n; i++) samples.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]);
            }
            samples.push(pts[pts.length - 1]);
            const pos = [], uv = [], idx = [];
            samples.forEach(([x, y], i) => {
                const [px, py] = samples[Math.max(0, i - 1)], [nx, ny] = samples[Math.min(samples.length - 1, i + 1)];
                const dx = nx - px, dy = ny - py, l = Math.hypot(dx, dy) || 1;
                const ox = -dy / l * width / 2, oy = dx / l * width / 2;
                const w0 = this.world(x + ox, y + oy, 0), w1 = this.world(x - ox, y - oy, 0);
                pos.push(w0.x, yFn(w0.x, w0.z), w0.z, w1.x, yFn(w1.x, w1.z), w1.z);
                uv.push(0, i * 0.4, 1, i * 0.4);
            });
            for (let i = 0; i + 1 < samples.length; i++) {
                const a = i * 2, b = a + 1, c = a + 2, e = a + 3;
                idx.push(a, b, c, b, e, c);
            }
            const nrm = [];
            BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
            if (nrm[1] < 0) for (let q = 0; q < idx.length; q += 3) { const x = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = x; }
            BABYLON.VertexData.ComputeNormals(pos, idx, nrm);
            const vd = new BABYLON.VertexData();
            vd.positions = pos; vd.indices = idx; vd.normals = nrm; vd.uvs = uv;
            const mesh = new BABYLON.Mesh('road', S);
            vd.applyToMesh(mesh);
            mesh.isPickable = false; mesh.receiveShadows = true;
            return mesh;
        };
        const PW = 0.055 / PX;   // road width in design pixels (0.055 world units)
        const dirtMeshes = dirt.map(pts => ribbon(pts, PW, (x, z) => this.heightAt(x, z) + 0.004));
        const seaMeshes = sea.map(pts => ribbon(pts, 0.03 / PX, () => WATER_Y + 0.002));
        if (dirtMeshes.length) {
            const merged = BABYLON.Mesh.MergeMeshes(dirtMeshes, true, true);
            merged.name = 'relief_roads'; merged.material = this.mats.road;
            merged.isPickable = false; merged.receiveShadows = true;
            this.meshes.push(merged);
        }
        if (seaMeshes.length) {
            const merged = BABYLON.Mesh.MergeMeshes(seaMeshes, true, true);
            merged.name = 'relief_searoutes'; merged.material = this.mats.pale;
            merged.isPickable = false; merged.receiveShadows = true;
            this.meshes.push(merged);
        }
    }

    /** The footprint of a prop (for keeping firs clear of it). */
    holeOf(p) {
        if (p.kind === 'field') return null;   // laid over the grass, nothing to keep clear
        if (p.kind === 'bridge') return { x: p.x, y: p.y, rx: p.len / 2 + 5, ry: p.width / 2 + 4, angle: p.angle };
        if (p.kind === 'house') return { x: p.x, y: p.y, rx: 29, ry: 27 };
        if (p.kind === 'ruin') return { x: p.x, y: p.y, rx: 23, ry: 27 };
        if (p.kind === 'longhouse') return { x: p.x, y: p.y, rx: 18 * (p.size || 1), ry: 14 * (p.size || 1) };
        if (p.kind === 'menhirs') return { x: p.x, y: p.y, rx: 16, ry: 14 };
        return { x: p.x, y: p.y, rx: 15 * (p.size || 1), ry: 14 * (p.size || 1) };
    }

    /** Low-poly firs in the authored woods (thin instances: one draw call per colour). */
    plantFirs() {
        const S = this.scene;
        let seed = 11;
        const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        const kinds = ['#1f3b2a', '#2b4a2c', '#36502f'].map((hex, k) => {
            const top = BABYLON.MeshBuilder.CreateCylinder('firT' + k, { diameterTop: 0, diameterBottom: 0.05, height: 0.07, tessellation: 6 }, S);
            top.position.y = 0.085;
            const low = BABYLON.MeshBuilder.CreateCylinder('firL' + k, { diameterTop: 0.015, diameterBottom: 0.075, height: 0.08, tessellation: 6 }, S);
            low.position.y = 0.045;
            const trunk = BABYLON.MeshBuilder.CreateCylinder('firS' + k, { diameter: 0.014, height: 0.03, tessellation: 4 }, S);
            trunk.position.y = 0.012;
            const fir = BABYLON.Mesh.MergeMeshes([top, low, trunk], true);
            fir.convertToFlatShadedMesh();
            fir.material = toonMaterial(S, 'firM' + k, hex, BOARD_TOON);
            fir.material.specularColor = new BABYLON.Color3(0, 0, 0);
            fir.isPickable = false; fir.receiveShadows = true;
            return { fir, mats: [] };
        });
        const holes = PROPS.map(p => this.holeOf(p)).filter(Boolean);
        const busy = [...CITIES.map(b => ({ x: b.x, y: b.y, r: footPx(b) + 6 })), ...holes.map(o => ({ x: o.x, y: o.y, r: Math.max(o.rx, o.ry) + 4 })),
            ...PROPS.filter(p => p.kind === 'field').map(p => ({ x: p.x, y: p.y, r: Math.max(p.w, p.d) / 2 + 4 }))];
        const roads = this.roadPts || [];
        const STEP = 9;
        for (let y = 4; y < this.imgH - 4; y += STEP) for (let x = 4; x < this.imgW - 4; x += STEP) {
            const jx = Math.round(x + (rnd() - 0.5) * STEP), jy = Math.round(y + (rnd() - 0.5) * STEP);
            if (!FORESTS.some(q => inPoly(q, jx, jy))) continue;
            if (rnd() < 0.35) continue;   // thinning, so the woods are not a solid wall
            if (busy.some(b => Math.hypot(jx - b.x, jy - b.y) < b.r)) continue;
            if (roads.some(pts => distToPolyline(jx, jy, pts) < 10)) continue;
            const ht = this.heightPx(jx, jy);
            if (ht > 0.24 || ht < WATER_Y + 0.005) continue;   // the tree line, and nothing in the water
            const p = this.world(jx, jy, ht - 0.004);
            const s = 0.45 + rnd() * 0.35;   // a hut is 0.075: a fir a little taller than its roof
            const mat = BABYLON.Matrix.Compose(new BABYLON.Vector3(s, s * (0.9 + rnd() * 0.3), s), BABYLON.Quaternion.RotationAxis(BABYLON.Axis.Y, rnd() * 6.28), p);
            kinds[Math.floor(rnd() * kinds.length)].mats.push(mat);
        }
        for (const k of kinds) {
            if (!k.mats.length) { k.fir.dispose(); continue; }
            const buf = new Float32Array(k.mats.length * 16);
            k.mats.forEach((mm, q) => mm.copyToArray(buf, q * 16));
            k.fir.thinInstanceSetBuffer('matrix', buf, 16, true);
            k.fir.thinInstanceRefreshBoundingInfo();
            this.shadows.addShadowCaster(k.fir);
        }
        this.firCount = (this.firCount || 0) + kinds.reduce((s, k) => s + k.mats.length, 0);
    }

    // ---------------------------------------------------------------------------------------
    // Building kit (nemesis buildProps/mergeStatic): parts in local coordinates, merged per material
    // ---------------------------------------------------------------------------------------
    kit(name, at, rot = 0, scale = 1) {
        const S = this.scene;
        const root = new BABYLON.TransformNode(name, S);
        root.position = at; root.rotation.y = rot; root.scaling.setAll(scale);
        const parts = {};
        // parts are built unparented in the building's own coordinates: MergeMeshes bakes world
        // matrices, and only the merged mesh is hung on the root
        const add = (mesh, mat) => { (parts[mat] = parts[mat] || []).push(mesh); return mesh; };
        const k = {
            root,
            box: (w, hh, d, x, y, z, mat, ry = 0) => { const b = BABYLON.MeshBuilder.CreateBox('p', { width: w, height: hh, depth: d }, S); b.position.set(x, y, z); b.rotation.y = ry; return add(b, mat); },
            cyl: (dt, db, hh, x, y, z, mat, tess = 10) => { const c = BABYLON.MeshBuilder.CreateCylinder('p', { diameterTop: dt, diameterBottom: db, height: hh, tessellation: tess }, S); c.position.set(x, y, z); return add(c, mat); },
            /** A gabled roof along local x: a triangular prism. */
            roof: (len, span, hh, x, y, z, mat, ry = 0) => {
                const r = BABYLON.MeshBuilder.CreateCylinder('p', { diameter: 1, height: len, tessellation: 3 }, S);
                r.rotation.set(0, ry, Math.PI / 2); r.scaling.set(hh * 1.33, 1, span * 1.16);
                r.position.set(x, y + hh * 0.333, z); return add(r, mat);   // the eaves on y
            },
            /** A flat floor over an outline [[x, z]…] star-shaped around its centroid (a courtyard). */
            floor: (pts, y, mat) => {
                const cx = pts.reduce((q, p) => q + p[0], 0) / pts.length, cz = pts.reduce((q, p) => q + p[1], 0) / pts.length;
                const pos = [cx, y, cz], uv = [0.5 + cx * 2, 0.5 + cz * 2], ind = [];
                for (const [x, z] of pts) { pos.push(x, y, z); uv.push(0.5 + x * 2, 0.5 + z * 2); }
                // facing up (Babylon: clockwise from the viewer) whichever way the outline runs
                // both faces: seen from above whichever way the outline runs (never culled away)
                for (let i = 0; i < pts.length; i++) { const a = 1 + i, b = 1 + ((i + 1) % pts.length); ind.push(0, a, b, 0, b, a); }
                const nrm = []; for (let i = 0; i <= pts.length; i++) nrm.push(0, 1, 0);
                const m = new BABYLON.Mesh('p', S), vd = new BABYLON.VertexData();
                vd.positions = pos; vd.indices = ind; vd.normals = nrm; vd.uvs = uv;
                vd.applyToMesh(m);
                return add(m, mat);
            },
            poly: (size, x, y, z, mat) => { const p = BABYLON.MeshBuilder.CreatePolyhedron('p', { type: 2, size }, S); p.position.set(x, y, z); p.rotation.set(x * 40, z * 40, 0); return add(p, mat); },
            /** Merlons along a straight wall top. */
            crenels: (ax, az, bx, bz, y, t, mat, sp = 0.045, mw = 0.02, mh = 0.024) => {
                const len = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.floor(len / sp)), ry = Math.atan2(bx - ax, bz - az);
                for (let i = 0; i <= n; i += 2) k.box(t, mh, mw, ax + (bx - ax) * i / n, y + mh / 2, az + (bz - az) * i / n, mat, ry);
            },
            /** A solid block over a convex outline [[x, z]…] from y0 to y1: walls of `side`, a top of
             *  `top` (a terrace of Kaer Morhen, an inner keep block). */
            prism: (pts, y0, y1, side, top = side) => {
                let area = 0;
                for (let i = 0; i < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length]; area += ax * bz - bx * az; }
                const P = area > 0 ? pts : pts.slice().reverse(), n = P.length;
                const cx = P.reduce((q, p) => q + p[0], 0) / n, cz = P.reduce((q, p) => q + p[1], 0) / n;
                const mesh = (pos, ind, uv, mat) => {
                    const m = new BABYLON.Mesh('p', S), vd = new BABYLON.VertexData(), nrm = [];
                    BABYLON.VertexData.ComputeNormals(pos, ind, nrm);
                    vd.positions = pos; vd.indices = ind; vd.normals = nrm; vd.uvs = uv;
                    vd.applyToMesh(m);
                    return add(m, mat);
                };
                // top: a fan facing up (the winding that floor() showed visible)
                const tp = [cx, y1, cz], tu = [0.5 + cx * 2, 0.5 + cz * 2], ti = [];
                for (const [x, z] of P) { tp.push(x, y1, z); tu.push(0.5 + x * 2, 0.5 + z * 2); }
                for (let i = 0; i < n; i++) ti.push(0, 1 + i, 1 + (i + 1) % n);
                mesh(tp, ti, tu, top);
                // sides: each edge walked opposite to the top's walk (a closed, outward-facing solid)
                const sp = [], si = [], su = [];
                let run = 0;
                for (let i = 0; i < n; i++) {
                    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % n], len = Math.hypot(bx - ax, bz - az), v = sp.length / 3;
                    sp.push(bx, y1, bz, ax, y1, az, ax, y0, az, bx, y0, bz);
                    su.push((run + len) * 3, y1 * 3, run * 3, y1 * 3, run * 3, y0 * 3, (run + len) * 3, y0 * 3);
                    si.push(v, v + 1, v + 2, v, v + 2, v + 3);
                    run += len;
                }
                mesh(sp, si, su, side);
            },
            /** A ring of merlons (the crown of a round tower). */
            crown: (x, z, d, y, mat) => {
                k.cyl(d + 0.024, d + 0.01, 0.03, x, y + 0.015, z, mat, 12);
                const n = Math.max(6, Math.round(d * 70));
                for (let i = 0; i < n; i += 2) { const a = i / n * Math.PI * 2, r = d / 2 + 0.006; k.box(0.022, 0.026, 0.016, x + Math.cos(a) * r, y + 0.043, z + Math.sin(a) * r, mat, -a + Math.PI / 2); }
            },
            done: () => {
                for (const [mk, list] of Object.entries(parts)) {
                    const merged = BABYLON.Mesh.MergeMeshes(list, true, true);
                    merged.parent = root; merged.material = this.mats[mk];
                    merged.convertToFlatShadedMesh();
                    merged.isPickable = false; merged.receiveShadows = true;
                    this.shadows.addShadowCaster(merged);
                }
                return root;
            },
        };
        return k;
    }

    /**
     * Kaer Morhen as painted on the board: a keep climbing the mountainside in terraces. Three
     * crescent tiers, each higher and further back, open toward the valley (front-left): the lowest
     * with the gate, the middle one with a door in its curved wall, the top yard with the keep of
     * tall arched windows. Slender open-topped round towers stand at the horn of every tier and
     * rise highest at the back; all in pale blue-white stone with fine merlons. Laid out from the
     * painting's pixels (see docs/witcher/03-cities.md).
     */
    buildKaerMorhen(at, scale = 1, rot = 0, b) {
        const k = this.kit('kaerMorhen', at, rot, scale), { L, S } = this.mapper(b);
        this.plinth(k, 0.46);
        const tiers = [
            { top: 0.15, px: [[3530, 282], [3552, 290], [3583, 294], [3615, 293], [3642, 286], [3660, 272], [3678, 248], [3693, 212], [3695, 178], [3672, 150], [3622, 140], [3580, 158], [3545, 196], [3527, 240]] },
            { top: 0.29, px: [[3556, 250], [3584, 258], [3615, 262], [3644, 258], [3662, 246], [3684, 214], [3690, 180], [3667, 152], [3621, 143], [3586, 160], [3560, 196], [3552, 228]] },
            { top: 0.42, px: [[3590, 214], [3620, 222], [3650, 220], [3673, 204], [3686, 180], [3667, 154], [3622, 147], [3596, 165], [3586, 192]] },
        ];
        const inside = (pts, x, z) => {   // point in polygon
            let c = false;
            for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
                const [xi, zi] = pts[i], [xj, zj] = pts[j];
                if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
            }
            return c;
        };
        tiers.forEach((t, ti) => {
            const pts = t.px.map(([x, y]) => L(x, y)), next = tiers[ti + 1] && tiers[ti + 1].px.map(([x, y]) => L(x, y));
            k.prism(pts, -0.03, t.top, 'wall', 'yard');
            // a cornice and fine merlons on every edge not buried under the tier above
            for (let i = 0; i < pts.length; i++) {
                const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
                if (next && inside(next, (ax + bx) / 2, (az + bz) / 2)) continue;
                const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
                k.box(0.03, 0.012, len + 0.01, (ax + bx) / 2, t.top, (az + bz) / 2, 'wall', ry);
                k.crenels(ax, az, bx, bz, t.top + 0.006, 0.026, 'wall', 0.026, 0.013, 0.018);
            }
        });
        // the doors: the gate of the lowest tier, the door in the middle wall, the keep's door
        for (const [px, py, y] of [[3597, 294, 0], [3615, 262, 0.15], [3627, 206, 0.42]]) {
            const [x, z] = L(px, py);
            k.box(0.04, 0.07, 0.01, x, y + 0.035, z - 0.004, 'dark');
            k.cyl(0.04, 0.04, 0.01, x, y + 0.07, z - 0.004, 'dark', 10).rotation.x = Math.PI / 2;
        }
        // the keep on the top yard: tall arched windows, merlons
        const [kx, kz] = L(3628, 190), kw = S(34), kd = S(24);
        k.box(kw, 0.22, kd, kx, 0.42 + 0.11, kz, 'keep');
        k.box(kw + 0.014, 0.014, kd + 0.014, kx, 0.64, kz, 'keep');
        for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]])
            k.crenels(kx + ax * kw / 2, kz + az * kd / 2, kx + bx * kw / 2, kz + bz * kd / 2, 0.646, 0.02, 'keep', 0.026, 0.013, 0.018);
        for (let i = 0; i < 3; i++) {
            const x = kx - kw * 0.3 + i * kw * 0.3;
            k.box(0.018, 0.07, 0.006, x, 0.53, kz - kd / 2 - 0.003, 'dark');
            k.cyl(0.018, 0.018, 0.006, x, 0.565, kz - kd / 2 - 0.003, 'dark', 8).rotation.x = Math.PI / 2;
        }
        // the slender open-topped towers: at the horn of each tier, and the tallest at the back
        const towers = [[3530, 268, 24, 0.38], [3558, 226, 22, 0.54], [3655, 254, 20, 0.42], [3606, 190, 24, 0.7],
            [3612, 160, 22, 0.86], [3657, 205, 22, 0.68], [3668, 164, 18, 0.74], [3691, 178, 16, 0.62]];
        for (const [px, py, d, hh] of towers) {
            const [x, z] = L(px, py), D = S(d);
            k.cyl(D, D * 1.04, hh + 0.03, x, (hh - 0.03) / 2, z, 'tower', 14);
            k.cyl(D + 0.02, D, 0.024, x, hh, z, 'tower', 14);
            const n = Math.max(8, Math.round(D * 110));
            for (let i = 0; i < n; i += 2) { const a = i / n * Math.PI * 2, r = D / 2 + 0.006; k.box(0.013, 0.018, 0.012, x + Math.cos(a) * r, hh + 0.021, z + Math.sin(a) * r, 'tower', -a + Math.PI / 2); }
            k.cyl(D - 0.006, D - 0.006, 0.004, x, hh + 0.013, z, 'dark', 14);   // open top: dark inside
            for (let i = 0; i < Math.floor(hh / 0.1); i++) k.box(0.01, 0.03, 0.006, x, 0.08 + i * 0.09, z - D / 2 - 0.003, 'dark');
        }
        const root = k.done();
        this.castle = root;
        return root;
    }

    /**
     * Ban Ard, the mages' school, as painted: a fat white round tower under a tall brown cone
     * with dormers, ringed by slender towers with brown cones; brown timbered houses packed inside
     * a round white curtain banded with dark buttresses; a long walled causeway runs down to the
     * west; farms with fields lie round it (props).
     */
    buildBanArd(at, scale = 1, rot = 0, b) {
        const k = this.kit('banArd', at, rot, scale), { L, S, G } = this.mapper(b);
        k.cyl(0.46, 0.56, 0.26, 0, -0.135, 0, 'rock', 10);   // the plinth (see Kaer Morhen)
        // the round curtain with dark buttresses
        const [cx, cz] = L(3738, 600), R = S(52), N = 18, ring = [];
        for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; ring.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R * 0.92]); }
        for (let i = 0; i < N; i++) {
            const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % N], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(0.026, 0.085, len + 0.004, (ax + bx) / 2, 0.0425, (az + bz) / 2, 'white', ry);
            k.box(0.034, 0.01, len + 0.004, (ax + bx) / 2, 0.085, (az + bz) / 2, 'white', ry);
            if (i % 2 === 0) k.box(0.036, 0.09, 0.012, ax, 0.045, az, 'timber', ry);
        }
        k.floor(ring, 0.012, 'yard');
        // brown timbered houses inside the wall
        const houses = [[3712, 604, -0.5], [3730, 612, -0.1], [3752, 612, 0.2], [3770, 600, 0.6], [3708, 584, -1.1], [3772, 580, 1.1], [3742, 622, 0]];
        for (const [px, py, ry] of houses) { const [x, z] = L(px, py); this.townHouse(k, x, z, 0.06, 0.042, 0.05, 'timber', 'roofBrown', ry, null, 0.8); }
        // the ring of slender towers with brown cones
        const spire = (px, py, d, hh, ch) => { const [x, z] = L(px, py); this.roundTower(k, x, z, d, hh, 'white', 'roofBrown', ch); };
        for (const [px, py, hh, ch] of [[3712, 568, 0.2, 0.1], [3702, 590, 0.15, 0.08], [3769, 560, 0.22, 0.1], [3792, 566, 0.17, 0.08], [3760, 590, 0.16, 0.08], [3726, 588, 0.15, 0.08], [3744, 556, 0.14, 0.07]])
            spire(px, py, 0.048, hh, ch);
        // the great tower: fat and white, a gallery, the tall cone with dormers
        const [tx, tz] = L(3745, 582), D = S(42), TH = 0.3;
        k.cyl(D, D * 1.05, TH, tx, TH / 2, tz, 'white', 18);
        k.cyl(D + 0.02, D + 0.02, 0.016, tx, TH * 0.45, tz, 'white', 18);
        k.cyl(D + 0.024, D + 0.024, 0.016, tx, TH, tz, 'white', 18);
        k.cyl(0, D + 0.04, 0.2, tx, TH + 0.108, tz, 'roofBrown', 16);
        for (let i = 0; i < 3; i++) {
            const a = -Math.PI / 2 + (i - 1) * 0.9, r = D * 0.42, x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
            k.box(0.028, 0.026, 0.02, x, TH + 0.05, z, 'white', -a + Math.PI / 2);
            k.roof(0.03, 0.026, 0.016, x, TH + 0.063, z, 'roofBrown', -a);
        }
        for (let r = 0; r < 3; r++) for (const da of [-0.5, 0, 0.5]) {
            const a = -Math.PI / 2 + da, x = tx + Math.cos(a) * (D / 2 + 0.002), z = tz + Math.sin(a) * (D / 2 + 0.002);
            k.box(0.014, 0.022, 0.006, x, 0.06 + r * 0.075, z, 'dark', -a + Math.PI / 2);
        }
        // the causeway down to the west: a gatehouse in the wall, walled spans stepping down
        const [g0x, g0z] = L(3690, 604), [g1x, g1z] = L(3646, 628), ry = Math.atan2(g1x - g0x, g1z - g0z), len = Math.hypot(g1x - g0x, g1z - g0z);
        this.squareTower(k, g0x, g0z, 0.06, 0.12, 'white', ry);
        // each span stands on the ground under it (the hill falls away west of the terrace): its deck
        // steps down from the gate to the ground at the far end, its masonry reaches into the slope
        const NS = 6, gEnd = G(3646, 628);
        for (let i = 0; i < NS; i++) {
            const f = (i + 0.5) / NS, x = g0x + (g1x - g0x) * f, z = g0z + (g1z - g0z) * f;
            const ground = G(3690 + (3646 - 3690) * f, 604 + (628 - 604) * f);
            const top = Math.max(ground + 0.014, 0.06 * (1 - f) + (gEnd + 0.014) * f), bot = Math.min(ground, gEnd) - 0.05;
            k.box(0.044, top - bot, len / NS + 0.004, x, (top + bot) / 2, z, 'white', ry);
            for (const sd of [-1, 1]) k.box(0.008, 0.014, len / NS + 0.004, x + Math.cos(ry) * sd * 0.02, top + 0.007, z - Math.sin(ry) * sd * 0.02, 'white', ry);
        }
        return k.done();
    }

    // ---------------------------------------------------------------------------------------
    // Shared pieces of the cities (local units of a building; its plinth radius is `foot`)
    // ---------------------------------------------------------------------------------------
    /** Painting pixels -> a building's own units (anchor b.x, b.y; for buildings laid out from
     *  the board art with rot 0): L(px, py) -> [x, z], S(pixels) -> length. */
    mapper(b) {
        const s = PX / b.scale;
        // G: the terrain under a painting pixel in the building's units (for parts standing off the terrace)
        return { L: (px, py) => [(px - b.x) * s, -(py - b.y) * s], S: (n) => n * s, G: (px, py) => (this.heightPx(px, py) - b.h) / b.scale };
    }

    /** The plinth of rock under a building (see Kaer Morhen): its top just under the terrace. */
    plinth(k, foot) { k.cyl(foot * 1.9, foot * 2.7, 0.34, 0, -0.175, 0, 'rock', 11); }

    /** A ring of walls through `pts` with merlons, optionally a round tower at every corner. */
    curtain(k, pts, hh, t, mat, towers = null, skip = []) {
        for (let i = 0; i < pts.length; i++) {
            if (skip.includes(i)) continue;
            const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
            const len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(t, hh, len, (ax + bx) / 2, hh / 2, (az + bz) / 2, mat, ry);
            k.box(t + 0.01, 0.01, len, (ax + bx) / 2, hh, (az + bz) / 2, mat, ry);
            k.crenels(ax, az, bx, bz, hh + 0.006, t, mat);
        }
        if (towers) pts.forEach(([x, z], i) => this.roundTower(k, x, z, towers.d, towers.h + (i % 3) * 0.015, towers.mat || mat, towers.roof, towers.coneH));
    }

    /** A round tower: crenellated, or with a cone roof of material `roof` (`coneH` tall). */
    roundTower(k, x, z, d, hh, mat, roof = null, coneH = null, tess = 12) {
        k.cyl(d, d * 1.08, hh, x, hh / 2, z, mat, tess);
        if (roof) {
            const ch = coneH || d * 1.6;
            k.cyl(d + 0.014, d + 0.014, 0.012, x, hh, z, mat, tess);
            k.cyl(0, d + 0.022, ch, x, hh + ch / 2 + 0.006, z, roof, tess);
        } else k.crown(x, z, d, hh, mat);
        for (let i = 0; i < Math.floor(hh / 0.09); i++) k.box(0.011, 0.024, 0.006, x, 0.05 + i * 0.08, z - d / 2 - 0.002, 'dark');
    }

    /** A round tower ribbed with buttresses (Haern Caduch, Bechelt Nar), crenellated on top. */
    ribbedTower(k, x, z, d, hh, mat, ribs = 8, flare = 1.08) {
        k.cyl(d, d * flare, hh, x, hh / 2, z, mat, 16);
        for (let i = 0; i < ribs; i++) {
            const a = (i + 0.5) / ribs * Math.PI * 2, r = d / 2 * (1 + (flare - 1) / 2);
            k.box(0.014, hh * 0.92, 0.014, x + Math.cos(a) * r, hh * 0.46, z + Math.sin(a) * r, mat, -a);
        }
        // a corbelled parapet over the ribs
        k.cyl(d + 0.03, d, 0.03, x, hh + 0.005, z, mat, 16);
        k.crown(x, z, d + 0.02, hh + 0.02, mat);
        for (let i = 0; i < Math.floor(hh / 0.1); i++) k.box(0.011, 0.03, 0.006, x, 0.06 + i * 0.09, z - d / 2 - 0.004, 'dark');
    }

    /** A square tower with merlons (or a pyramid roof). */
    squareTower(k, x, z, w, hh, mat, ry = 0, roof = null) {
        k.box(w, hh, w, x, hh / 2, z, mat, ry);
        k.box(w + 0.014, 0.016, w + 0.014, x, hh, z, mat, ry);
        if (roof) k.cyl(0, w * 1.45, w * 1.1, x, hh + w * 0.55 + 0.008, z, roof, 4).rotation.y = ry + Math.PI / 4;
        else {
            const c = Math.cos(ry), s = Math.sin(ry), q = (w + 0.01) / 2;
            const corner = (u, v) => [x + u * c + v * s, z - u * s + v * c];
            const cs = [corner(-q, -q), corner(q, -q), corner(q, q), corner(-q, q)];
            for (let i = 0; i < 4; i++) k.crenels(...cs[i], ...cs[(i + 1) % 4], hh + 0.008, 0.018, mat);
        }
        for (let i = 0; i < Math.floor(hh / 0.1); i++) k.box(0.014, 0.026, 0.006, x, 0.06 + i * 0.09, z - w / 2 - 0.003, 'dark', ry);
    }

    /** A house: walls, a gabled roof (`pitch` of the depth), windows; `timber` adds the dark
     *  beams of a half-timbered upper storey (Vizima). */
    townHouse(k, x, z, w, d, hh, wall, roof, ry = 0, timber = null, pitch = 0.62, y0 = 0) {
        if (y0) { k.box(w, hh + 0.04, d, x, y0 + (hh - 0.04) / 2, z, wall, ry); return this.houseTop(k, x, z, w, d, hh, roof, ry, pitch, y0); }
        k.box(w, hh, d, x, hh / 2, z, wall, ry);
        k.roof(w * 1.06, d * 1.12, d * pitch, x, hh, z, roof, ry);
        const c = Math.cos(ry), s = Math.sin(ry);
        const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
        if (timber) {
            k.box(w + 0.004, 0.006, d + 0.004, x, hh * 0.5, z, timber, ry);
            k.box(w + 0.004, 0.006, d + 0.004, x, hh - 0.003, z, timber, ry);
            for (const u of [-w / 2, 0, w / 2]) { const [px, pz] = at(u, -d / 2 - 0.002); k.box(0.006, hh * 0.5, 0.004, px, hh * 0.75, pz, timber, ry); }
        }
        for (const u of [-w * 0.22, w * 0.22]) { const [px, pz] = at(u, -d / 2 - 0.003); k.box(0.01, 0.016, 0.004, px, hh * (timber ? 0.3 : 0.6), pz, 'dark', ry); }
    }

    /** The roof and windows of a house standing on ground at y0 (off the terrace: on a hill, by the water). */
    houseTop(k, x, z, w, d, hh, roof, ry, pitch, y0) {
        k.roof(w * 1.06, d * 1.12, d * pitch, x, y0 + hh, z, roof, ry);
        const c = Math.cos(ry), s = Math.sin(ry);
        for (const u of [-w * 0.22, w * 0.22]) k.box(0.01, 0.016, 0.004, x + u * c + (-d / 2 - 0.003) * s, y0 + hh * 0.6, z - u * s + (-d / 2 - 0.003) * c, 'dark', ry);
    }

    /** A slender turret from y0: a shaft, a ring, a needle cone (Beauclair, Cintra, Novigrad). */
    turret(k, x, z, y0, d, hh, roof, ch, mat, tess = 10) {
        k.cyl(d, d * 1.06, hh, x, y0 + hh / 2, z, mat, tess);
        k.cyl(d + 0.012, d + 0.012, 0.01, x, y0 + hh, z, mat, tess);
        k.cyl(0, d + 0.02, ch, x, y0 + hh + ch / 2 + 0.005, z, roof, tess);
        if (hh > 0.08) k.box(0.009, 0.02, 0.006, x, y0 + hh * 0.7, z - d / 2 - 0.002, 'dark');
    }

    /** Points of a painted outline (pixels) on a jittered grid, clear of the circles in `avoid`
     *  ([px, py, r]): where the houses of a town stand. */
    scatterPx(poly, step, seed, avoid = []) {
        let sd = seed;
        const rnd = () => { sd = (sd * 9301 + 49297) % 233280; return sd / 233280; };
        const xs = poly.map(p => p[0]), ys = poly.map(p => p[1]), out = [];
        for (let y = Math.min(...ys); y <= Math.max(...ys); y += step) for (let x = Math.min(...xs); x <= Math.max(...xs); x += step) {
            const px = x + (rnd() - 0.5) * step * 0.5, py = y + (rnd() - 0.5) * step * 0.5;
            if (!inPoly(poly, px, py) || avoid.some(([ax, ay, r]) => Math.hypot(px - ax, py - ay) < r)) continue;
            out.push([px, py, rnd(), rnd(), rnd()]);
        }
        return out;
    }

    /** A pennant on a pole. */
    flag(k, x, y, z, mat = 'pale') {
        k.cyl(0.004, 0.004, 0.07, x, y + 0.035, z, 'dark', 4);
        k.box(0.004, 0.018, 0.04, x, y + 0.058, z + 0.02, mat);
    }

    /** A tree of the gardens (a trunk and a round crown). */
    tree(k, x, z, s = 1) {
        k.cyl(0.008 * s, 0.01 * s, 0.026 * s, x, 0.013 * s, z, 'wood', 5);
        k.poly(0.028 * s, x, 0.048 * s, z, 'leaf');
    }

    /** A ring of dark arches round a drum (Beauclair's arcades). */
    arcade(k, x, z, d, y, n, aw = 0.026, ah = 0.045, from = 0, to = Math.PI * 2) {
        for (let i = 0; i < n; i++) {
            const a = from + (i + 0.5) / n * (to - from), r = d / 2 + 0.002;
            k.box(aw, ah, 0.006, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 'dark', -a + Math.PI / 2);
        }
    }

    /**
     * Hengfors, as painted: two castles joined high up by a walled bridge, the road running under
     * its arch. West, on the rock: the tall square keep with a lesser tower, a long flat-roofed hall,
     * and in front a low round bastion whose top is a yellow-green lawn with a square tower standing
     * on it. East: a stepped square gatehouse of three crenellated stages. Cool blue-grey stone.
     */
    buildHengfors(at, scale = 1, rot = 0, b) {
        const k = this.kit('hengfors', at, rot, scale), { L, S } = this.mapper(b), M = 'hengStone', W = 'hengWall';
        this.plinth(k, 0.48);
        const sq = (px, py, w, hh, mat = M, d = w) => { const [x, z] = L(px, py); if (d === w) this.squareTower(k, x, z, S(w), hh, mat); else { k.box(S(w), hh, S(d), x, hh / 2, z, mat); } return [x, z]; };
        // the west castle: the keep, the lesser tower, the block that joins them to the bastion
        sq(2456, 350, 34, 0.5);
        sq(2492, 350, 20, 0.36);
        sq(2470, 372, 44, 0.2, W, 22);
        // the long hall with a flat roof and rows of windows
        const [hx, hz] = L(2422, 372), hw = S(34), hd = S(26);
        k.box(hw, 0.16, hd, hx, 0.08, hz, W);
        k.box(hw + 0.02, 0.016, hd + 0.02, hx, 0.168, hz, M);
        for (let r = 0; r < 2; r++) for (let q = 0; q < 4; q++) k.box(0.014, 0.022, 0.006, hx - hw * 0.36 + q * hw * 0.24, 0.05 + r * 0.06, hz - hd / 2 - 0.003, 'dark');
        // the round bastion: a lawn on top, a square tower standing on the lawn
        const [bx, bz] = L(2455, 410), br = S(48);
        k.cyl(br * 2, br * 2.06, 0.11, bx, 0.055, bz, W, 22);
        k.crown(bx, bz, br * 2, 0.11, W);
        k.cyl(br * 2 - 0.03, br * 2 - 0.03, 0.004, bx, 0.142, bz, 'hengGrass', 22);
        for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.42; k.box(0.012, 0.022, 0.006, bx + Math.cos(a) * (br + 0.003), 0.055, bz + Math.sin(a) * (br + 0.003), 'dark', -a + Math.PI / 2); }
        // the tower on the lawn fills most of it: only a crescent of grass shows in front
        const [ox, oz] = L(2457, 405), ow = S(60), od = S(48);
        k.box(ow, 0.16, od, ox, 0.14 + 0.08, oz, M);
        k.box(ow + 0.014, 0.014, od + 0.014, ox, 0.3, oz, M);
        for (const [ax, az, cx, cz] of [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]]) k.crenels(ox + ax * ow / 2, oz + az * od / 2, ox + cx * ow / 2, oz + cz * od / 2, 0.307, 0.018, M);
        for (const dx of [-0.3, 0, 0.3]) k.box(0.016, 0.026, 0.006, ox + dx * ow, 0.23, oz - od / 2 - 0.003, 'dark');
        // the bridge on high between the two castles, the road under its arch
        const [b0x, bz0] = L(2500, 354), [b1x] = L(2546, 354), blen = b1x - b0x;
        k.box(blen + 0.04, 0.06, 0.07, (b0x + b1x) / 2, 0.2, bz0, W);
        for (const sd of [-1, 1]) k.crenels(b0x - 0.02, bz0 + sd * 0.032, b1x + 0.02, bz0 + sd * 0.032, 0.23, 0.014, W);
        k.box(blen * 0.55, 0.03, 0.074, (b0x + b1x) / 2, 0.155, bz0, W);   // the arch's crown
        for (const x of [b0x, b1x]) k.box(0.05, 0.2, 0.08, x, 0.1, bz0, W);
        // the east castle: the stepped gatehouse
        const [ex, ez] = L(2556, 402);
        k.box(S(56), 0.13, S(44), ex, 0.065, ez, W);
        for (const [ax, az, cx, cz] of [[-1, -1, 1, -1], [-1, -1, -1, 1], [1, -1, 1, 1]]) k.crenels(ex + ax * S(28), ez + az * S(22), ex + cx * S(28), ez + cz * S(22), 0.13, 0.02, W);
        k.box(0.05, 0.08, 0.006, ex - S(6), 0.04, ez - S(22) - 0.003, 'wood');
        sq(2562, 392, 40, 0.25, M, 32);
        const [e2x, e2z] = L(2562, 392);
        for (const [ax, az, cx, cz] of [[-1, -1, 1, -1], [-1, -1, -1, 1], [1, -1, 1, 1], [-1, 1, 1, 1]]) k.crenels(e2x + ax * S(20), e2z + az * S(16), e2x + cx * S(20), e2z + cz * S(16), 0.25, 0.02, M);
        for (let q = 0; q < 3; q++) k.box(0.014, 0.024, 0.006, e2x - S(12) + q * S(12), 0.19, e2z - S(16) - 0.003, 'dark');
        sq(2570, 380, 22, 0.38);
        return k.done();
    }

    /**
     * Vizima, as painted: a town first — big two- and three-storey houses, half-timbered, under
     * steep slate-teal roofs, packed inside a low wall on its island in the river; in the middle a
     * small castle of fat round towers huddled together, and behind it the tall square donjon. A
     * stone bridge of arches leaves the west gate over the moat.
     */
    buildVizima(at, scale = 1, rot = 0, b) {
        const k = this.kit('vizima', at, rot, scale), { L, S } = this.mapper(b), T = 'vizTower';
        // the island's stone bank (the city stands on the plain by its river, no rock)
        const ek = k.cyl(S(268), S(276), 0.08, 0, -0.035, 0, T, 28); ek.scaling.z = 84 / 134;
        // the low wall round the island
        const wall = [[2214, 884], [2224, 910], [2242, 935], [2266, 954], [2318, 967], [2368, 974], [2420, 967], [2452, 945], [2462, 908], [2456, 876], [2438, 852], [2400, 842], [2340, 838], [2282, 840], [2238, 852]].map(([x, y]) => L(x, y));
        this.curtain(k, wall, 0.065, 0.022, T);
        k.floor(wall, 0.012, 'yard');
        for (const [px, py, d, hh] of [[2242, 935, 18, 0.1], [2368, 974, 18, 0.1], [2452, 945, 16, 0.09], [2216, 886, 16, 0.09]]) { const [x, z] = L(px, py); this.roundTower(k, x, z, S(d), hh, T); }
        // the castle: fat round towers huddled round a block, the tall donjon behind
        k.prism([[2278, 902], [2310, 880], [2350, 888], [2352, 912], [2332, 934], [2290, 928]].map(([x, y]) => L(x, y)), -0.02, 0.1, T, 'yard');
        for (const [px, py, d, hh] of [[2276, 905, 20, 0.16], [2310, 914, 26, 0.18], [2350, 898, 24, 0.19], [2310, 882, 18, 0.17], [2333, 936, 16, 0.13], [2278, 930, 14, 0.12]]) {
            const [x, z] = L(px, py); this.roundTower(k, x, z, S(d), hh, T, null, null, 16);
        }
        const [kx, kz] = L(2398, 868);
        this.squareTower(k, kx, kz, S(36), 0.44, 'vizKeep');
        // the town: big half-timbered houses under steep teal roofs; [x, y, width, depth px, eaves, ridge angle]
        const houses = [[2262, 858, 30, 22, 0.13, 0.1], [2236, 876, 26, 20, 0.11, 0.3], [2258, 886, 26, 20, 0.12, 0], [2292, 860, 28, 20, 0.14, -0.1],
            [2352, 853, 36, 24, 0.16, 0], [2440, 884, 38, 28, 0.17, 0], [2416, 906, 26, 20, 0.12, 0.1], [2392, 920, 24, 18, 0.11, 0],
            [2376, 940, 24, 18, 0.11, 0.2], [2420, 936, 28, 20, 0.12, -0.1], [2445, 914, 22, 18, 0.11, 0], [2352, 952, 24, 32, 0.14, 0],
            [2300, 954, 24, 18, 0.1, 0.1], [2404, 955, 24, 18, 0.1, 0], [2320, 848, 26, 18, 0.12, 0], [2380, 862, 24, 18, 0.13, 0.15],
            [2250, 914, 22, 18, 0.1, 0.5], [2420, 860, 24, 18, 0.12, -0.1], [2328, 962, 18, 16, 0.09, 0], [2448, 940, 18, 14, 0.09, 0.4]];
        for (const [px, py, w, d, hh, ry] of houses) { const [x, z] = L(px, py); this.townHouse(k, x, z, S(w), S(d), hh, 'vizPlaster', 'vizRoof', ry, 'timber', 1.05); }
        // the tall house with a pyramid roof at the back-left corner
        const [tx, tz] = L(2240, 848);
        k.box(S(18), 0.17, S(18), tx, 0.085, tz, 'vizPlaster');
        k.cyl(0, S(18) * 1.5, 0.1, tx, 0.17 + 0.05, tz, 'vizRoof', 4).rotation.y = Math.PI / 4;
        // the stone bridge of arches from the west gate over the moat
        const [g0x, g0z] = L(2266, 954), [g1x, g1z] = L(2222, 972), ry = Math.atan2(g1x - g0x, g1z - g0z), len = Math.hypot(g1x - g0x, g1z - g0z);
        k.box(0.05, 0.02, len, (g0x + g1x) / 2, 0.045, (g0z + g1z) / 2, T, ry);
        for (let i = 0; i <= 3; i++) { const f = i / 3; k.box(0.05, 0.05, 0.02, g0x + (g1x - g0x) * f, 0.01, g0z + (g1z - g0z) * f, T, ry); }
        for (const sd of [-1, 1]) k.box(0.008, 0.016, len, (g0x + g1x) / 2 + Math.cos(ry) * sd * 0.022, 0.063, (g0z + g1z) / 2 - Math.sin(ry) * sd * 0.022, T, ry);
        return k.done();
    }

    /**
     * Haern Caduch, the School of the Bear, as painted: a fortress of very pale lilac-white stone
     * on a rock ledge, all verticals. In front two massive round towers flaring at the foot and
     * fluted with heavy ribs, tall narrow arched windows between the ribs, a corbelled crown;
     * between them the gate wall with its tall arch and a gatehouse behind. At the back two tall
     * octagonal towers with flat crenellated tops (the right one the tallest) joined by a gallery;
     * a buttressed wall down the left side, a lower one to the right. No roofs, no ring wall.
     */
    buildHaernCaduch(at, scale = 1, rot = 0, b) {
        const k = this.kit('haernCaduch', at, rot, scale), { L, S } = this.mapper(b), M = 'hcStone';
        this.plinth(k, 0.42);
        const fluted = (px, py, d, hh, ribs) => {
            const [x, z] = L(px, py), D = S(d);
            k.cyl(D, D * 1.04, hh + 0.05, x, (hh - 0.05) / 2, z, M, 18);
            k.cyl(D * 1.04, D * 1.22, 0.12, x, 0.01, z, M, 18);   // the flared foot
            for (let i = 0; i < ribs; i++) {
                const a = (i + 0.5) / ribs * Math.PI * 2, r = D / 2 + 0.008;
                k.box(0.026, hh * 0.84, 0.022, x + Math.cos(a) * r, hh * 0.42, z + Math.sin(a) * r, M, -a + Math.PI / 2);
                // tall arched windows between the ribs on the side seen from the valley
                const w = a + Math.PI / ribs;
                if (Math.sin(w) < -0.3) for (const y of [hh * 0.42, hh * 0.68]) {
                    k.box(0.016, 0.07, 0.006, x + Math.cos(w) * (D / 2 + 0.002), y, z + Math.sin(w) * (D / 2 + 0.002), 'dark', -w + Math.PI / 2);
                    k.cyl(0.016, 0.016, 0.006, x + Math.cos(w) * (D / 2 + 0.002), y + 0.035, z + Math.sin(w) * (D / 2 + 0.002), 'dark', 6).rotation.set(Math.PI / 2, 0, -w + Math.PI / 2);
                }
            }
            k.cyl(D + 0.06, D + 0.01, 0.05, x, hh + 0.01, z, M, 18);   // the corbelled crown
            k.crown(x, z, D + 0.05, hh + 0.03, M);
        };
        const octagon = (px, py, d, hh) => {
            const [x, z] = L(px, py), D = S(d);
            k.cyl(D, D, hh + 0.05, x, (hh - 0.05) / 2, z, M, 8).rotation.y = Math.PI / 8;
            k.cyl(D + 0.03, D + 0.005, 0.035, x, hh + 0.005, z, M, 8).rotation.y = Math.PI / 8;
            for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, r = D / 2 + 0.01; k.box(0.03, 0.03, 0.014, x + Math.cos(a) * r, hh + 0.038, z + Math.sin(a) * r, M, -a + Math.PI / 2); }
            for (let i = 0; i < Math.floor(hh / 0.12); i++) k.box(0.014, 0.04, 0.006, x, 0.1 + i * 0.11, z - D / 2 - 0.004, 'dark');
        };
        const wall = (ax, ay, bx, by, hh, t, buttress = false) => {
            const [x0, z0] = L(ax, ay), [x1, z1] = L(bx, by), len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
            k.box(S(t), hh + 0.04, len, (x0 + x1) / 2, (hh - 0.04) / 2, (z0 + z1) / 2, M, ry);
            k.crenels(x0, z0, x1, z1, hh + 0.004, S(t) + 0.006, M, 0.04, 0.022, 0.026);
            if (buttress) for (let f = 0.1; f < 1; f += 0.2) k.box(S(t) + 0.03, hh * 0.9, 0.024, x0 + (x1 - x0) * f, hh * 0.45, z0 + (z1 - z0) * f, M, ry);
        };
        // the solid mass of the ward on its ledge
        k.prism([[2330, 1790], [2445, 1795], [2478, 1842], [2440, 1852], [2380, 1848], [2340, 1840]].map(([x, y]) => L(x, y)), -0.03, 0.2, M, 'yard');
        // the back: two octagons and the gallery between them, a wall to the right
        octagon(2342, 1772, 40, 0.6);
        octagon(2410, 1774, 44, 0.8);
        const [gx, gz] = L(2377, 1778);
        k.box(S(36), 0.44, S(22), gx, 0.2, gz, M);
        k.crenels(gx - S(18), gz - S(11), gx + S(18), gz - S(11), 0.424, 0.02, M, 0.04, 0.022, 0.026);
        for (let i = 0; i < 4; i++) k.box(0.014, 0.04, 0.006, gx - S(13) + i * S(8.6), 0.33, gz - S(11) - 0.003, 'dark');
        wall(2428, 1782, 2470, 1802, 0.24, 14);
        // the sides: a tall buttressed wall down the left, a lower one to the right of the gate
        wall(2324, 1786, 2350, 1848, 0.32, 16, true);
        wall(2470, 1858, 2500, 1838, 0.17, 12);
        // the gatehouse behind the gate wall
        const [hx, hz] = L(2410, 1842), hw = S(56), hd = S(30);
        k.box(hw, 0.38, hd, hx, 0.17, hz, M);
        k.crenels(hx - hw / 2, hz - hd / 2, hx + hw / 2, hz - hd / 2, 0.364, 0.02, M, 0.04, 0.022, 0.026);
        for (let i = 0; i < 4; i++) { const x = hx - hw * 0.33 + i * hw * 0.22; k.box(0.016, 0.05, 0.006, x, 0.27, hz - hd / 2 - 0.003, 'dark'); k.cyl(0.016, 0.016, 0.006, x, 0.295, hz - hd / 2 - 0.003, 'dark', 6).rotation.x = Math.PI / 2; }
        // the gate wall between the front towers: the tall arch
        const [fx, fz] = L(2410, 1866), fw = S(56), fd = S(18);
        k.box(fw, 0.31, fd, fx, 0.135, fz, M);
        k.crenels(fx - fw / 2, fz - fd / 2, fx + fw / 2, fz - fd / 2, 0.294, 0.02, M, 0.04, 0.022, 0.026);
        k.box(0.07, 0.13, 0.006, fx, 0.065, fz - fd / 2 - 0.003, 'dark');
        k.cyl(0.07, 0.07, 0.006, fx, 0.13, fz - fd / 2 - 0.003, 'dark', 10).rotation.x = Math.PI / 2;
        for (const dx of [-0.07, 0.07]) k.box(0.014, 0.04, 0.006, fx + dx, 0.22, fz - fd / 2 - 0.003, 'dark');
        // the two fluted towers, the left one the bigger
        fluted(2368, 1856, 46, 0.5, 11);
        fluted(2452, 1864, 40, 0.37, 10);
        return k.done();
    }

    /** Vengerberg: the white castle under teal-blue roofs — a wide round donjon, slender towers
     *  with tall cones and pennants, blue-roofed halls, a low crenellated wall round a green
     *  bailey with trees. */
    buildVengerberg(at, scale = 1, rot = 0) {
        const k = this.kit('vengerberg', at, rot, scale), M = 'vengWall', R = 'roofBlue';
        this.plinth(k, 0.44);
        const ring = [[-0.36, -0.22], [0.06, -0.34], [0.36, -0.16], [0.32, 0.22], [-0.04, 0.34], [-0.38, 0.12]];
        this.curtain(k, ring, 0.07, 0.026, M);
        ring.forEach(([x, z], i) => { if (i % 2 === 0) this.roundTower(k, x, z, 0.055, 0.1, M, R, 0.12); else this.roundTower(k, x, z, 0.05, 0.09, M); });
        k.floor(ring, 0.012, 'vengGrass');
        // the round donjon
        k.cyl(0.2, 0.21, 0.2, 0.06, 0.1, 0.06, M, 18);
        k.crown(0.06, 0.06, 0.2, 0.2, M);
        k.cyl(0.18, 0.18, 0.004, 0.06, 0.205, 0.06, 'dark', 18);
        // slender towers with tall cones and the halls
        const tw = [[-0.16, 0.14, 0.07, 0.36, 0.2], [0.22, 0.16, 0.07, 0.3, 0.17], [-0.25, -0.06, 0.06, 0.25, 0.15], [0.18, -0.06, 0.055, 0.22, 0.14]];
        for (const [x, z, d, hh, ch] of tw) { this.roundTower(k, x, z, d, hh, M, R, ch); this.flag(k, x, hh + ch, z); }
        this.townHouse(k, -0.1, -0.12, 0.17, 0.09, 0.09, M, R, 0.25, null, 0.75);
        this.townHouse(k, -0.24, -0.2, 0.12, 0.08, 0.07, M, R, 0.45, null, 0.75);
        this.townHouse(k, -0.04, 0.24, 0.14, 0.08, 0.08, M, R, 0.1, null, 0.75);
        for (const [x, z] of [[0.26, 0.02], [-0.3, 0.04], [0.1, -0.24], [0.04, -0.18], [-0.18, 0.02]]) this.tree(k, x, z);
        return k.done();
    }

    /** Bechelt Nar: a copper-brown gothic keep — a tall ribbed round tower flaring at its foot,
     *  a gallery and a crown of spires on top, beside it a hall under a steep dark roof with a
     *  round apse and a spire. No outer wall (as painted). */
    buildBecheltNar(at, scale = 1, rot = 0) {
        const k = this.kit('becheltNar', at, rot, scale), M = 'bnStone', R = 'darkRoof';
        this.plinth(k, 0.4);
        // the tower: a flared ribbed skirt, the shaft, a gallery, the crown of spires
        const tx = -0.12, tz = -0.02;
        this.ribbedTower(k, tx, tz, 0.2, 0.14, M, 12, 1.5);
        k.cyl(0.15, 0.17, 0.42, tx, 0.14 + 0.21, tz, M, 16);
        for (let i = 0; i < 10; i++) { const a = (i + 0.5) / 10 * Math.PI * 2; k.box(0.01, 0.4, 0.01, tx + Math.cos(a) * 0.08, 0.35, tz + Math.sin(a) * 0.08, 'bnDark', -a); }
        k.cyl(0.21, 0.15, 0.05, tx, 0.585, tz, M, 16);
        k.cyl(0.13, 0.13, 0.06, tx, 0.64, tz, M, 16);
        k.cyl(0, 0.12, 0.2, tx, 0.77, tz, R, 12);
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.cyl(0, 0.022, 0.1, tx + Math.cos(a) * 0.09, 0.66, tz + Math.sin(a) * 0.09, R, 6); }
        for (let i = 0; i < 4; i++) k.box(0.012, 0.035, 0.006, tx, 0.2 + i * 0.09, tz - 0.083, 'dark');
        // the hall with its steep roof, the round apse in front, the spire
        k.box(0.22, 0.17, 0.14, 0.13, 0.085, 0.04, M, -0.1);
        k.roof(0.23, 0.16, 0.17, 0.13, 0.17, 0.04, R, -0.1);
        this.ribbedTower(k, 0.06, -0.05, 0.12, 0.12, M, 7, 1.05);
        k.cyl(0, 0.13, 0.09, 0.06, 0.18, -0.05, R, 12);
        k.box(0.03, 0.06, 0.03, 0.22, 0.31, 0.04, M);
        k.cyl(0, 0.045, 0.2, 0.22, 0.44, 0.04, R, 8);
        for (const sx of [0.1, 0.15, 0.2]) k.box(0.012, 0.04, 0.006, sx, 0.09, -0.03 - (sx - 0.13) * 0.1, 'dark', -0.1);
        return k.done();
    }

    /**
     * Beauclair, as painted: a fairy-tale white palace on the mountainside, asymmetric. Round
     * tiers ringed with dark arcades carry it; on them the hall with a great arched window under a
     * salmon roof, the slender tall tower at the left with a balcony, an arcaded lantern and a
     * needle spire, a round arcaded drum-tower at the far left; needle turrets everywhere. Below
     * in front the little town: white houses under salmon roofs, the gate with its turrets, trees.
     * No ring wall round it.
     */
    buildBeauclair(at, scale = 1, rot = 0, b) {
        const k = this.kit('beauclair', at, rot, scale), { L, S, G } = this.mapper(b), M = 'beauWhite', R = 'terracotta';
        this.plinth(k, 0.48);
        // the two round arcaded tiers
        const [ax, az] = L(3365, 1848), A = S(124);
        k.cyl(A, A * 1.02, 0.17, ax, 0.045, az, M, 30);
        k.cyl(A + 0.016, A + 0.016, 0.014, ax, 0.13, az, M, 30);
        this.arcade(k, ax, az, A, 0.07, 16, 0.026, 0.06, Math.PI * 1.04, Math.PI * 1.96);
        const [bx, bz] = L(3360, 1828), B = S(88);
        k.cyl(B, B, 0.1, bx, 0.18, bz, M, 26);
        k.cyl(B + 0.014, B + 0.014, 0.012, bx, 0.232, bz, M, 26);
        this.arcade(k, bx, bz, B, 0.18, 12, 0.022, 0.05, Math.PI * 1.06, Math.PI * 1.94);
        // the drum-tower at the far left: two rings of arches, a turret on top
        const [dx, dz] = L(3303, 1815), D = S(40);
        k.cyl(D, D * 1.03, 0.36, dx, 0.16, dz, M, 18);
        k.cyl(D + 0.016, D + 0.016, 0.014, dx, 0.34, dz, M, 18);
        this.arcade(k, dx, dz, D, 0.22, 7, 0.02, 0.05, Math.PI, Math.PI * 2);
        this.arcade(k, dx, dz, D, 0.29, 7, 0.018, 0.035, Math.PI, Math.PI * 2);
        this.turret(k, dx + 0.02, dz + 0.02, 0.34, 0.06, 0.09, R, 0.13, M);
        // the hall: a great arched window, a salmon roof; its annex to the right
        const [hx, hz] = L(3372, 1786), hw = S(58), hd = S(34);
        k.box(hw, 0.44, hd, hx, 0.22, hz, M);
        k.roof(hw * 1.04, hd * 1.14, 0.11, hx, 0.44, hz, R);
        k.box(0.075, 0.13, 0.006, hx + hw * 0.08, 0.31, hz - hd / 2 - 0.003, 'dark');
        k.cyl(0.075, 0.075, 0.006, hx + hw * 0.08, 0.375, hz - hd / 2 - 0.003, 'dark', 12).rotation.x = Math.PI / 2;
        for (const u of [-0.32, 0.4]) k.box(0.018, 0.05, 0.006, hx + u * hw, 0.33, hz - hd / 2 - 0.003, 'dark');
        const [nx, nz] = L(3406, 1774), nw = S(30);
        k.box(nw, 0.37, nw, nx, 0.185, nz, M);
        k.roof(nw * 1.06, nw * 1.12, 0.1, nx, 0.37, nz, R, Math.PI / 2);
        k.box(0.02, 0.05, 0.006, nx, 0.29, nz - nw / 2 - 0.003, 'dark');
        // the tall tower: a balcony, windows, the arcaded lantern, the needle spire
        const [tx, tz] = L(3333, 1782), T = S(30);
        k.cyl(T, T * 1.05, 0.64, tx, 0.3, tz, M, 14);
        k.cyl(T + 0.04, T + 0.02, 0.018, tx, 0.47, tz, M, 14);
        k.cyl(T + 0.02, T + 0.02, 0.016, tx, 0.62, tz, M, 14);
        k.cyl(T * 0.78, T * 0.78, 0.08, tx, 0.66, tz, M, 10);
        this.arcade(k, tx, tz, T * 0.78, 0.66, 6, 0.016, 0.04);
        k.cyl(T * 0.8 + 0.012, T * 0.8 + 0.012, 0.01, tx, 0.705, tz, M, 10);
        k.cyl(0, T * 0.84, 0.24, tx, 0.83, tz, R, 12);
        for (let i = 0; i < 3; i++) k.box(0.014, 0.04, 0.006, tx, 0.3 + i * 0.07, tz - T / 2 - 0.003, 'dark');
        // needle turrets on the tiers and the hall
        for (const [px, py, d, hh, ch] of [[3404, 1756, 0.05, 0.47, 0.14], [3368, 1810, 0.05, 0.33, 0.12], [3428, 1812, 0.05, 0.3, 0.12],
            [3398, 1800, 0.044, 0.29, 0.11], [3344, 1810, 0.044, 0.28, 0.1], [3286, 1850, 0.04, 0.19, 0.09]]) {
            const [x, z] = L(px, py); this.turret(k, x, z, 0, d, hh, R, ch, M);
        }
        // the town below: white houses under salmon roofs, the gate and its turrets, trees
        for (const [px, py, w, d, hh, ry] of [[3352, 1905, 40, 22, 0.08, 0.1], [3402, 1894, 36, 22, 0.08, -0.05], [3448, 1866, 26, 20, 0.07, 0.5],
            [3458, 1894, 24, 18, 0.07, 0.3], [3312, 1898, 24, 18, 0.08, 0], [3430, 1846, 20, 16, 0.06, 0.6]]) {
            const [x, z] = L(px, py); this.townHouse(k, x, z, S(w), S(d), hh, M, R, ry, null, 0.75, Math.min(0, G(px, py)));
        }
        const [gx, gz] = L(3312, 1898);
        k.box(0.04, 0.06, 0.006, gx, Math.min(0, G(3312, 1898)) + 0.03, gz - S(9) - 0.003, 'dark');
        for (const [px, py, hh] of [[3292, 1880, 0.16], [3332, 1884, 0.14], [3402, 1924, 0.12]]) { const [x, z] = L(px, py), g = Math.min(0, G(px, py)); this.turret(k, x, z, g - 0.03, 0.045, hh + 0.03, R, 0.1, M); }
        for (const [px, py] of [[3290, 1838], [3442, 1838], [3326, 1872], [3424, 1878], [3462, 1846], [3378, 1880], [3470, 1872]]) { const [x, z] = L(px, py); this.tree(k, x, z, 1.25); }
        return k.done();
    }

    /**
     * Kaer Seren, the School of the Griffin, as painted: a grim, squat grey fortress on the snowy
     * shore, not one roof. At the back right the huge round drum-tower with a broad machicolated
     * crown, the tallest and fattest of all; against it a square block with rows of windows; in
     * front three smaller round towers with crenellated crowns, crenellated curtains between;
     * an arcaded bridge leaves it to the east.
     */
    buildKaerSeren(at, scale = 1, rot = 0, b) {
        const k = this.kit('kaerSeren', at, rot, scale), { L, S, G } = this.mapper(b), M = 'ksStone';
        this.plinth(k, 0.4);
        // the heavy lower ward: a solid mass, crenellated all round
        const ward = [[1500, 470], [1522, 418], [1560, 400], [1610, 398], [1652, 425], [1650, 478], [1555, 492]].map(([x, y]) => L(x, y));
        k.prism(ward, -0.03, 0.12, M, M);
        for (let i = 0; i < ward.length; i++) { const [ax, az] = ward[i], [bx, bz] = ward[(i + 1) % ward.length]; k.crenels(ax, az, bx, bz, 0.124, 0.026, M, 0.04, 0.022, 0.026); }
        // the square block with its rows of windows
        const [qx, qz] = L(1576, 426), qw = S(54), qd = S(40);
        k.box(qw, 0.36, qd, qx, 0.17, qz, M);
        k.box(qw + 0.014, 0.014, qd + 0.014, qx, 0.35, qz, M);
        for (const [ax, az, cx, cz] of [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]]) k.crenels(qx + ax * qw / 2, qz + az * qd / 2, qx + cx * qw / 2, qz + cz * qd / 2, 0.358, 0.022, M, 0.04, 0.022, 0.026);
        for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) k.box(0.014, 0.03, 0.006, qx - qw * 0.36 + i * qw * 0.24, 0.2 + r * 0.08, qz - qd / 2 - 0.003, 'dark');
        // the drum: the tallest, a broad machicolated crown, dark inside
        const [dx, dz] = L(1622, 428), D = S(58), H = 0.6;
        k.cyl(D, D * 1.05, H + 0.03, dx, (H - 0.03) / 2, dz, M, 20);
        k.cyl(D + 0.07, D, 0.06, dx, H - 0.01, dz, M, 20);
        for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * Math.PI * 2, r = D / 2 + 0.018; k.box(0.012, 0.03, 0.03, dx + Math.cos(a) * r, H - 0.05, dz + Math.sin(a) * r, M, -a); }
        k.crown(dx, dz, D + 0.05, H + 0.02, M);
        k.cyl(D, D, 0.004, dx, H + 0.035, dz, 'dark', 20);
        for (let i = 0; i < 4; i++) k.box(0.014, 0.034, 0.006, dx, 0.16 + i * 0.1, dz - D / 2 - 0.004, 'dark');
        k.box(0.04, 0.07, 0.006, dx - D * 0.36, 0.155, dz - D * 0.36, 'dark', Math.PI / 4);   // the arched door
        // the three front towers and the one behind them
        for (const [px, py, d, hh] of [[1527, 420, 30, 0.38], [1504, 468, 34, 0.28], [1550, 482, 38, 0.32], [1586, 458, 30, 0.36]]) { const [x, z] = L(px, py); this.roundTower(k, x, z, S(d), hh, M); }
        // the arcaded bridge to the east
        const [e0x, e0z] = L(1652, 414), [e1x, e1z] = L(1702, 404), ry = Math.atan2(e1x - e0x, e1z - e0z), len = Math.hypot(e1x - e0x, e1z - e0z);
        const ge = Math.min(0, G(1702, 404));
        k.box(0.06, 0.03, len, (e0x + e1x) / 2, 0.12, (e0z + e1z) / 2, M, ry);
        for (const sd of [-1, 1]) k.box(0.01, 0.02, len, (e0x + e1x) / 2 + Math.cos(ry) * sd * 0.028, 0.145, (e0z + e1z) / 2 - Math.sin(ry) * sd * 0.028, M, ry);
        for (let i = 1; i <= 3; i++) {
            const f = i / 3, x = e0x + (e1x - e0x) * f, z = e0z + (e1z - e0z) * f, g = ge * f - 0.04;
            k.box(0.06, 0.12 - g, 0.03, x, (0.12 + g) / 2, z, M, ry);
        }
        for (let i = 0; i < 3; i++) { const f = (i + 0.5) / 3; k.box(0.034, 0.05, 0.062, e0x + (e1x - e0x) * f, 0.08, e0z + (e1z - e0z) * f, 'dark', ry + Math.PI / 2); }
        return k.done();
    }

    /**
     * Novigrad, as painted: the biggest, busiest city of the board, all crimson roofs. A rocky hill
     * at the left carries the temple-castle with its tall tower under a red pyramid roof and houses
     * round it; a bridge of arches curves from the hill across the town; the east quarter is a mass
     * of white timbered houses under steep red roofs with a second spire; a low wall with red-coned
     * turrets runs along the water at the front and round the east side.
     */
    buildNovigrad(at, scale = 1, rot = 0, b) {
        const k = this.kit('novigrad', at, rot, scale), { L, S } = this.mapper(b), W = 'novWall', R = 'novRoof';
        // the town stands on the plain by the sea: a low bank, no rock plinth
        const ek = k.cyl(S(236), S(244), 0.06, 0, -0.018, 0, 'yard', 28); ek.scaling.z = 102 / 118;
        // the hill and the temple-castle on it
        const [hx, hz] = L(1788, 764), HT = 0.17;
        const hill = k.cyl(S(66), S(118), HT + 0.04, hx, HT / 2 - 0.02, hz, 'rock', 7); hill.scaling.z = 0.85;
        k.cyl(S(30), S(56), 0.08, hx + S(22), 0.03, hz - S(20), 'rock', 6);
        const [tx, tz] = L(1796, 744), tw = S(20);
        k.box(tw, 0.42, tw, tx, HT + 0.12, tz, W);
        k.box(tw + 0.012, 0.012, tw + 0.012, tx, HT + 0.33, tz, W);
        k.cyl(0, tw * 1.45, tw * 1.6, tx, HT + 0.336 + tw * 0.8, tz, R, 4).rotation.y = Math.PI / 4;
        for (let i = 0; i < 3; i++) k.box(0.012, 0.026, 0.006, tx, HT + 0.08 + i * 0.07, tz - tw / 2 - 0.003, 'dark');
        for (const [px, py, w, d, hh, ry] of [[1768, 750, 22, 16, 0.07, 0.3], [1816, 756, 20, 16, 0.08, -0.2], [1774, 780, 22, 16, 0.06, 0.1], [1806, 782, 18, 14, 0.06, -0.1], [1790, 798, 20, 14, 0.05, 0]]) {
            const [x, z] = L(px, py); this.townHouse(k, x, z, S(w), S(d), hh, W, R, ry, 'timber', 0.9, HT - 0.04);
        }
        // the bridge of arches from the hill across the town
        const span = (ax, ay, bx, by, y, n) => {
            const [x0, z0] = L(ax, ay), [x1, z1] = L(bx, by), ry = Math.atan2(x1 - x0, z1 - z0), len = Math.hypot(x1 - x0, z1 - z0);
            k.box(0.05, 0.022, len, (x0 + x1) / 2, y, (z0 + z1) / 2, 'pale', ry);
            for (const sd of [-1, 1]) k.box(0.008, 0.016, len, (x0 + x1) / 2 + Math.cos(ry) * sd * 0.022, y + 0.018, (z0 + z1) / 2 - Math.sin(ry) * sd * 0.022, 'pale', ry);
            for (let i = 0; i <= n; i++) { const f = i / n; k.box(0.05, y, 0.02, x0 + (x1 - x0) * f, y / 2, z0 + (z1 - z0) * f, 'pale', ry); }
            for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; k.box(0.052, y * 0.55, 0.03, x0 + (x1 - x0) * f, y * 0.3, z0 + (z1 - z0) * f, 'dark', ry + Math.PI / 2); }
        };
        span(1808, 800, 1852, 812, 0.12, 4);
        span(1852, 812, 1858, 856, 0.09, 2);
        // the houses: the east quarter, the quarter under the hill
        const avoid = [[1788, 768, 44], [1830, 806, 12], [1854, 834, 11], [1880, 768, 12], [1910, 886, 12]];
        const quarters = [
            [[1838, 772], [1900, 760], [1944, 786], [1952, 850], [1942, 900], [1880, 906], [1846, 882], [1830, 830]],
            [[1738, 818], [1792, 826], [1830, 842], [1846, 900], [1782, 906], [1736, 882]],
        ];
        quarters.forEach((poly, qi) => {
            for (const [px, py, r1, r2, r3] of this.scatterPx(poly, 16, 41 + qi * 7, avoid)) {
                const [x, z] = L(px, py);
                this.townHouse(k, x, z, S(13 + 8 * r1), S(10 + 5 * r2), 0.055 + 0.05 * r3, W, R, (r1 - 0.5) * 0.5 + (r2 > 0.7 ? Math.PI / 2 : 0), r3 > 0.4 ? 'timber' : null, 0.95);
            }
        });
        // the spires: a white tower with a tall red spire, a lower one with a pyramid roof
        const [sx, sz] = L(1880, 768), sw = S(16);
        k.box(sw, 0.34, sw, sx, 0.17, sz, W);
        k.cyl(0, sw * 1.3, 0.2, sx, 0.34 + 0.1, sz, R, 8);
        for (let i = 0; i < 3; i++) k.box(0.01, 0.022, 0.006, sx, 0.1 + i * 0.07, sz - sw / 2 - 0.003, 'dark');
        const [ux, uz] = L(1910, 886);
        this.squareTower(k, ux, uz, S(18), 0.24, W, 0, R);
        // the wall along the water and round the east side, turrets with red cones
        const wall = [[1762, 904], [1800, 918], [1870, 922], [1950, 914], [1962, 862], [1956, 802], [1936, 772]].map(([x, y]) => L(x, y));
        for (let i = 0; i < wall.length - 1; i++) {
            const [ax, az] = wall[i], [bx, bz] = wall[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(0.024, 0.07, len, (ax + bx) / 2, 0.035, (az + bz) / 2, W, ry);
            k.crenels(ax, az, bx, bz, 0.074, 0.024, W);
        }
        for (const [px, py] of [[1800, 918], [1950, 914], [1962, 862], [1762, 904]]) { const [x, z] = L(px, py); this.roundTower(k, x, z, S(14), 0.13, W, R, 0.1); }
        return k.done();
    }

    /**
     * Cidaris, as painted: a small sea port. A two-masted ship lies at the wooden pier; white
     * timbered houses under dark red roofs crowd the water, their ground floors arched warehouses;
     * behind them a white square watchtower; a crenellated yard at the right and a piece of wall
     * at the front right.
     */
    buildCidaris(at, scale = 1, rot = 0, b) {
        const k = this.kit('cidaris', at, rot, scale), { L, S, G } = this.mapper(b), W = 'cidWall', R = 'cidRoof';
        // the long warehouse on the quay: a row of dark arches
        const [qx, qz] = L(1340, 1106), qw = S(80), qd = S(18);
        k.box(qw, 0.07, qd, qx, 0.035, qz, W);
        k.roof(qw * 1.03, qd * 1.12, 0.035, qx, 0.07, qz, R);
        for (let i = 0; i < 7; i++) k.box(0.022, 0.04, 0.006, qx - qw * 0.42 + i * qw * 0.14, 0.022, qz - qd / 2 - 0.003, 'dark');
        // the houses on the water
        for (let [px, py, w, d, hh, ry] of [[1388, 1075, 36, 26, 0.13, 0.05], [1430, 1068, 28, 22, 0.12, -0.1], [1478, 1078, 30, 22, 0.12, 0.1], [1512, 1088, 26, 20, 0.1, 0.4],
            [1414, 1104, 30, 22, 0.11, 0], [1452, 1110, 26, 20, 0.1, 0.2], [1492, 1112, 28, 22, 0.1, -0.1], [1530, 1116, 30, 22, 0.11, 0.1], [1556, 1098, 22, 18, 0.09, 0.3],
            [1450, 1088, 20, 16, 0.13, 0], [1372, 1098, 22, 18, 0.08, 0], [1546, 1132, 26, 18, 0.08, 0], [1404, 1128, 22, 16, 0.07, 0.1], [1470, 1134, 22, 16, 0.07, -0.1],
            [1408, 1086, 18, 14, 0.09, 0.2], [1496, 1094, 18, 14, 0.1, -0.2], [1520, 1136, 18, 14, 0.07, 0.3], [1434, 1124, 18, 14, 0.08, -0.3]]) {
            const [x, z] = L(px, py);
            w *= 0.8; d *= 0.8; hh *= 0.8;
            this.townHouse(k, x, z, S(w), S(d), hh, W, R, ry, 'timber', 0.85, Math.min(0, G(px, py)));
            const c = Math.cos(ry), s = Math.sin(ry);   // arched ground floor
            for (const u of [-0.25, 0.25]) k.box(0.02, 0.032, 0.005, x + u * S(w) * c + (-S(d) / 2 - 0.003) * s, Math.min(0, G(px, py)) + 0.016, z - u * S(w) * s + (-S(d) / 2 - 0.003) * c, 'dark', ry);
        }
        // the white watchtower
        const [tx, tz] = L(1462, 1052);
        this.squareTower(k, tx, tz, S(22), 0.34, W);
        // the crenellated yard at the right, the wall at the front right
        const yard = [[1502, 1046], [1544, 1046], [1544, 1068], [1502, 1068]].map(([x, y]) => L(x, y));
        this.curtain(k, yard, 0.06, 0.02, W);
        const fw = [[1478, 1152], [1522, 1148], [1566, 1140]].map(([x, y]) => L(x, y));
        for (let i = 0; i < 2; i++) {
            const [ax, az] = fw[i], [bx, bz] = fw[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az), g = Math.min(0, G(1500 + i * 44, 1150));
            k.box(0.022, 0.07 - g, len, (ax + bx) / 2, (0.07 + g) / 2, (az + bz) / 2, W, ry);
            k.crenels(ax, az, bx, bz, 0.074, 0.022, W);
        }
        for (const [px, py] of [[1478, 1152], [1566, 1140]]) { const [x, z] = L(px, py); this.roundTower(k, x, z, S(14), 0.1, W); }
        // the wooden pier into the harbour
        const [p0x, p0z] = L(1336, 1082), [p1x, p1z] = L(1372, 1062), pr = Math.atan2(p1x - p0x, p1z - p0z), pl = Math.hypot(p1x - p0x, p1z - p0z), pg = G(1350, 1072) + 0.016;
        k.box(0.04, 0.008, pl, (p0x + p1x) / 2, pg, (p0z + p1z) / 2, 'plank', pr);
        for (let i = 0; i <= 3; i++) { const f = i / 3; for (const sd of [-1, 1]) k.box(0.008, 0.05, 0.008, p0x + (p1x - p0x) * f + Math.cos(pr) * sd * 0.02, pg - 0.02, p0z + (p1z - p0z) * f - Math.sin(pr) * sd * 0.02, 'wood'); }
        // the ship: a hull with a raised stern, two masts, sails
        const [sx, sz] = L(1312, 1064), sg = G(1312, 1064) + 0.004, sr = -0.35, c = Math.cos(sr), s = Math.sin(sr);
        const P = (u, v) => [sx + u * c + v * s, sz - u * s + v * c];
        k.box(S(46), 0.034, S(11), sx, sg + 0.012, sz, 'wood', sr);
        { const [x, z] = P(-S(25), 0); k.box(S(10), 0.026, S(7), x, sg + 0.016, z, 'wood', sr); }
        { const [x, z] = P(S(20), 0); k.box(S(12), 0.03, S(10), x, sg + 0.042, z, 'wood', sr); }
        for (const [u, hh] of [[-S(8), 0.19], [S(8), 0.16]]) {
            const [x, z] = P(u, 0);
            k.cyl(0.006, 0.008, hh, x, sg + 0.03 + hh / 2, z, 'wood', 5);
            k.box(0.004, hh * 0.38, S(15), x, sg + 0.03 + hh * 0.42, z, 'sail', sr + Math.PI / 2);
            k.box(0.004, hh * 0.3, S(12), x, sg + 0.03 + hh * 0.8, z, 'sail', sr + Math.PI / 2);
        }
        return k.done();
    }

    /**
     * Cintra, as painted: a perfectly round high wall, white with dark buttresses, and the town
     * packed inside it — crimson roofs, white walls, dark slender spires of the temples, a big
     * gabled hall; at the front left grey rock breaks through the wall; gate towers at the east;
     * a few houses outside the wall.
     */
    buildCintra(at, scale = 1, rot = 0, b) {
        const k = this.kit('cintra', at, rot, scale), { L, S, G } = this.mapper(b), W = 'cinWall', R = 'cinRoof';
        const CX = 1555, CY = 1584, RX = 122, RY = 64, N = 32, ring = [];
        for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; ring.push([CX + Math.cos(a) * RX, CY + Math.sin(a) * RY]); }
        const rockAt = (px, py) => px < 1505 && py > 1598;
        const pts = ring.map(([x, y]) => L(x, y));
        for (let i = 0; i < N; i++) {
            const [a0, a1] = [ring[i], ring[(i + 1) % N]];
            if (rockAt((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2)) continue;
            const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % N], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(0.03, 0.15, len + 0.004, (ax + bx) / 2, 0.055, (az + bz) / 2, W, ry);
            k.box(0.042, 0.012, len + 0.004, (ax + bx) / 2, 0.13, (az + bz) / 2, W, ry);
            if (i % 2 === 0) k.box(0.044, 0.12, 0.016, ax, 0.04, az, 'ruin', ry);
        }
        k.floor(pts, 0.012, 'yard');
        // the rock breaking through the wall
        for (const [px, py, d, hh] of [[1470, 1612, 30, 0.14], [1490, 1632, 26, 0.17], [1454, 1630, 22, 0.1], [1506, 1648, 20, 0.08], [1482, 1600, 18, 0.11]]) {
            const [x, z] = L(px, py); k.cyl(S(d) * 0.55, S(d) * 1.1, hh + 0.04, x, hh / 2 - 0.02, z, 'rock', 6).rotation.y = px;
        }
        // the gate towers at the east
        for (const [px, py] of [[1676, 1572], [1672, 1600]]) { const [x, z] = L(px, py); this.roundTower(k, x, z, S(20), 0.17, W); }
        // the temples: dark slender spires, the big gabled hall
        const spires = [[1505, 1540, 0.2, 0.15], [1580, 1527, 0.27, 0.18], [1622, 1537, 0.2, 0.14], [1545, 1562, 0.16, 0.12], [1640, 1560, 0.14, 0.1]];
        for (const [px, py, hh, ch] of spires) { const [x, z] = L(px, py); this.turret(k, x, z, 0, S(10), hh, 'spire', ch, 'spire', 8); }
        const [hx, hz] = L(1578, 1556);
        this.townHouse(k, hx, hz, S(34), S(20), 0.13, W, R, 0.1, null, 1.1);
        // the houses packed inside the wall
        const inner = []; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; inner.push([CX + Math.cos(a) * (RX - 12), CY + Math.sin(a) * (RY - 9)]); }
        const avoid = [[1478, 1622, 34], [1578, 1556, 22], ...spires.map(([x, y]) => [x, y, 8])];
        for (const [px, py, r1, r2, r3] of this.scatterPx(inner, 15, 77, avoid)) {
            const [x, z] = L(px, py);
            this.townHouse(k, x, z, S(12 + 7 * r1), S(10 + 4 * r2), 0.05 + 0.05 * r3, 'pale', R, (r1 - 0.5) * 0.7 + (r2 > 0.6 ? Math.PI / 2 : 0), null, 0.95);
        }
        // and a few outside it
        for (const [px, py, ry] of [[1572, 1664, 0.1], [1602, 1670, -0.2], [1632, 1662, 0.3], [1656, 1670, 0], [1466, 1554, 0.4], [1450, 1570, -0.2]]) {
            const [x, z] = L(px, py); this.townHouse(k, x, z, S(16), S(12), 0.06, 'pale', R, ry, null, 0.95, Math.min(0, G(px, py)));
        }
        return k.done();
    }

    /** A house with a stepped gable to the front (-z of its own turn `ry`): Glenmore's houses
     *  and hall. The ridge runs front to back, so the gable faces the valley. */
    gableHouse(k, x, z, w, d, hh, wall, roof, ry = 0, steps = 3, y0 = 0) {
        const c = Math.cos(ry), s = Math.sin(ry), at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
        k.box(w, hh + 0.04 - y0 * 0, d, x, y0 + (hh - 0.04) / 2, z, wall, ry);
        k.roof(d * 1.04, w * 1.1, w * 0.75, x, y0 + hh, z, roof, ry + Math.PI / 2);
        // the stepped gable: blocks narrowing upward on the front face
        const rise = w * 0.75;
        for (let i = 0; i < steps; i++) {
            const f = (i + 0.5) / steps, sw = w * (1 - f) + 0.01, [gx, gz] = at(0, -d / 2 + 0.006);
            k.box(sw, rise / steps + 0.004, 0.014, gx, y0 + hh + rise * i / steps + rise / steps / 2, gz, wall, ry);
        }
        const [dx, dz] = at(0, -d / 2 - 0.003);
        k.box(Math.min(0.022, w * 0.3), 0.034, 0.005, dx, y0 + hh * 0.45, dz, 'dark', ry);
    }

    /** Glenmore, as painted: an open little town on the meadow by the sea, no walls. A tall thin
     *  round tower of grey stone, its top broken; a big hall with stepped gables and a tall arched
     *  window; white houses with stepped gables under brown-red roofs; a plank landing at the water. */
    buildGlenmore(at, scale = 1, rot = 0, b) {
        const k = this.kit('glenmore', at, rot, scale), { L, S, G } = this.mapper(b), W = 'glWall', R = 'glRoof';
        // the tower: slender, arched openings at the top, the crown broken unevenly
        const [tx, tz] = L(1760, 2152), T = S(24), TH = 0.5;
        k.cyl(T, T * 1.08, TH + 0.04, tx, (TH - 0.04) / 2, tz, 'glStone', 12);
        for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2, hgt = [0.05, 0.02, 0.07, 0.03, 0.06, 0.01][i];
            k.box(0.03, hgt, 0.02, tx + Math.cos(a) * T * 0.45, TH + hgt / 2, tz + Math.sin(a) * T * 0.45, 'glStone', -a + Math.PI / 2);
        }
        for (const y of [0.15, 0.27, 0.42]) k.box(0.016, y > 0.4 ? 0.06 : 0.03, 0.006, tx, y, tz - T / 2 - 0.004, 'dark');
        // the hall: stepped gables, the tall arched window in the front gable
        const [hx, hz] = L(1830, 2168);
        this.gableHouse(k, hx, hz, S(40), S(52), 0.17, W, R, -0.15, 4);
        const c = Math.cos(-0.15), s2 = Math.sin(-0.15), fz = -S(26) - 0.004;
        k.box(0.04, 0.12, 0.006, hx + fz * s2, 0.14, hz + fz * c, 'dark', -0.15);
        k.cyl(0.04, 0.04, 0.006, hx + fz * s2, 0.2, hz + fz * c, 'dark', 10).rotation.set(Math.PI / 2, 0, 0.15);
        // the houses round the paths
        for (const [px, py, w, d, hh, ry, st] of [[1682, 2182, 22, 26, 0.08, 0.3, 3], [1712, 2150, 20, 24, 0.08, 0.1, 3], [1746, 2160, 18, 20, 0.07, -0.2, 0],
            [1664, 2214, 20, 24, 0.07, 0.2, 3], [1694, 2226, 22, 26, 0.08, -0.1, 0], [1728, 2222, 20, 24, 0.08, 0.15, 3], [1786, 2166, 20, 22, 0.07, -0.3, 0],
            [1780, 2214, 22, 24, 0.08, 0.1, 3], [1814, 2212, 20, 22, 0.07, -0.2, 0], [1850, 2205, 18, 20, 0.06, 0.3, 3], [1700, 2196, 16, 18, 0.06, 0, 0]]) {
            const [x, z] = L(px, py), g = Math.min(0, G(px, py));
            if (st) this.gableHouse(k, x, z, S(w), S(d), hh, W, R, ry, st, g);
            else this.townHouse(k, x, z, S(d), S(w), hh, W, R, ry, null, 0.8, g);
        }
        // the plank landing down to the water
        const [p0x, p0z] = L(1626, 2222), [p1x, p1z] = L(1660, 2218), pg = G(1640, 2220) + 0.014, pr = Math.atan2(p1x - p0x, p1z - p0z);
        k.box(0.03, 0.008, Math.hypot(p1x - p0x, p1z - p0z), (p0x + p1x) / 2, pg, (p0z + p1z) / 2, 'plank', pr);
        return k.done();
    }

    /** Doldet, as painted: a town in a bowl of snowy mountains. A low crenellated wall curves
     *  round it; in the middle the big round white tower; at the right the gate with its arch and
     *  a second round tower; red-roofed houses on the slope inside. */
    buildDoldet(at, scale = 1, rot = 0, b) {
        const k = this.kit('doldet', at, rot, scale), { L, S, G } = this.mapper(b), M = 'doStone';
        this.plinth(k, 0.46);
        const wall = [[1745, 2662], [1724, 2690], [1722, 2725], [1745, 2752], [1790, 2762], [1850, 2762], [1896, 2750]].map(([x, y]) => L(x, y));
        for (let i = 0; i < wall.length - 1; i++) {
            const [ax, az] = wall[i], [bx, bz] = wall[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(0.026, 0.11, len + 0.004, (ax + bx) / 2, 0.035, (az + bz) / 2, M, ry);
            k.crenels(ax, az, bx, bz, 0.094, 0.026, M);
        }
        k.floor([...wall, L(1900, 2700), L(1860, 2650), L(1790, 2640)], 0.012, 'yard');
        // the big round tower
        const [tx, tz] = L(1805, 2682), T = S(40);
        k.cyl(T, T * 1.05, 0.4, tx, 0.18, tz, M, 18);
        k.crown(tx, tz, T, 0.38, M);
        for (let i = 0; i < 3; i++) for (const da of [-0.5, 0.5]) { const a = -Math.PI / 2 + da; k.box(0.014, 0.03, 0.006, tx + Math.cos(a) * (T / 2 + 0.002), 0.12 + i * 0.09, tz + Math.sin(a) * (T / 2 + 0.002), 'dark', -a + Math.PI / 2); }
        // the gate: an arched block, the second round tower, a wall to the big tower
        const [gx, gz] = L(1856, 2714), gw = S(36), gd = S(16);
        k.box(gw, 0.18, gd, gx, 0.07, gz, M);
        k.crenels(gx - gw / 2, gz - gd / 2, gx + gw / 2, gz - gd / 2, 0.164, 0.02, M);
        k.box(0.05, 0.08, 0.006, gx, 0.04, gz - gd / 2 - 0.003, 'dark');
        k.cyl(0.05, 0.05, 0.006, gx, 0.08, gz - gd / 2 - 0.003, 'dark', 10).rotation.x = Math.PI / 2;
        const [rx, rz] = L(1888, 2716); this.roundTower(k, rx, rz, S(22), 0.24, M);
        const [ix0, iz0] = L(1838, 2712), [ix1, iz1] = L(1818, 2696);
        k.box(0.02, 0.09, Math.hypot(ix1 - ix0, iz1 - iz0), (ix0 + ix1) / 2, 0.045, (iz0 + iz1) / 2, M, Math.atan2(ix1 - ix0, iz1 - iz0));
        // the houses
        for (const [px, py, w, d, hh, ry] of [[1758, 2690, 24, 18, 0.08, 0.3], [1748, 2722, 22, 16, 0.07, -0.2], [1774, 2738, 20, 16, 0.06, 0], [1842, 2652, 26, 18, 0.08, 0.2],
            [1872, 2632, 22, 16, 0.07, -0.1], [1828, 2740, 24, 16, 0.07, 0], [1860, 2744, 20, 16, 0.06, 0.2], [1838, 2674, 18, 14, 0.07, 0], [1896, 2690, 20, 16, 0.07, 0.4], [1776, 2710, 16, 14, 0.06, -0.3]]) {
            const [x, z] = L(px, py); this.townHouse(k, x, z, S(w), S(d), hh, 'pale', 'roofRed', ry, 'timber', 0.8, Math.min(0, G(px, py)));
        }
        return k.done();
    }

    /** Lok Ihor, as painted: an elven manor among a village. In the middle the white-pink manor
     *  with a carved facade, red gables and slender turrets under red cones; round it wooden
     *  cottages under grey straw, some only rafters (half built or half fallen); a well. */
    buildLokIhor(at, scale = 1, rot = 0, b) {
        const k = this.kit('lokIhor', at, rot, scale), { L, S, G } = this.mapper(b), M = 'liWhite', R = 'liRoof';
        // the manor: the main block, a front gable, arched windows, the turrets
        const [mx, mz] = L(2696, 2528), mw = S(56), md = S(30);
        k.box(mw, 0.22, md, mx, 0.11, mz, M);
        k.roof(mw * 1.04, md * 1.14, 0.1, mx, 0.22, mz, R);
        k.box(S(20), 0.28, 0.03, mx + S(4), 0.14, mz - md / 2 - 0.012, M);
        k.roof(0.03, S(22), 0.08, mx + S(4), 0.28, mz - md / 2 - 0.012, R, Math.PI / 2);
        for (let r = 0; r < 2; r++) for (let i = 0; i < 5; i++) {
            const x = mx - mw * 0.4 + i * mw * 0.2;
            k.box(0.014, 0.04, 0.006, x, 0.07 + r * 0.08, mz - md / 2 - (Math.abs(x - mx - S(4)) < S(10) ? 0.03 : 0.003), 'dark');
        }
        for (const [px, py, d, hh, ch] of [[2664, 2526, 16, 0.32, 0.12], [2690, 2508, 12, 0.32, 0.11], [2726, 2512, 12, 0.28, 0.1], [2668, 2546, 10, 0.2, 0.08]]) {
            const [x, z] = L(px, py); this.turret(k, x, z, 0, S(d), hh, R, ch, M);
        }
        // the cottages: wood under grey straw; some only rafters
        for (const [px, py, w, d, hh, ry, bare] of [[2580, 2522, 30, 22, 0.07, 0.2, 0], [2606, 2510, 26, 20, 0.07, -0.3, 1], [2570, 2548, 26, 20, 0.06, 0.1, 0],
            [2612, 2546, 24, 18, 0.06, 0.3, 0], [2592, 2582, 30, 22, 0.07, -0.1, 0], [2628, 2588, 24, 18, 0.06, 0.2, 1], [2690, 2588, 30, 22, 0.07, 0, 0],
            [2736, 2574, 26, 20, 0.06, -0.2, 0], [2758, 2554, 24, 18, 0.06, 0.3, 1], [2716, 2596, 20, 16, 0.05, 0.1, 0]]) {
            const [x, z] = L(px, py), g = Math.min(0, G(px, py)), W = S(w), D = S(d);
            if (!bare) { this.townHouse(k, x, z, W, D, hh, 'timber', 'liThatch', ry, null, 0.8, g); continue; }
            k.box(W, hh + 0.04, D, x, g + (hh - 0.04) / 2, z, 'timber', ry);
            const c = Math.cos(ry), sn = Math.sin(ry);
            for (let i = 0; i < 4; i++) {
                const u = -W / 2 + W * (i + 0.5) / 4, cx = x + u * c, cz = z - u * sn;
                for (const sd of [-1, 1]) {
                    const r = k.box(0.006, D * 0.62, 0.006, cx + sd * D * 0.24 * sn, g + hh + D * 0.2, cz + sd * D * 0.24 * c, 'wood', ry);
                    r.rotation.x = sd * 0.85; r.rotation.y = ry;
                }
            }
            k.box(W, 0.006, 0.006, x, g + hh + D * 0.42, z, 'wood', ry);
        }
        // the well
        const [wx, wz] = L(2645, 2552);
        k.cyl(0.03, 0.032, 0.025, wx, 0.012, wz, 'ruin', 8);
        for (const sd of [-1, 1]) k.box(0.004, 0.04, 0.004, wx + sd * 0.012, 0.04, wz, 'wood');
        k.roof(0.04, 0.034, 0.014, wx, 0.058, wz, 'liThatch');
        return k.done();
    }

    /** Duvod, as painted: a village first — a tight cluster of wooden and brick houses under pale
     *  straw; behind it a small manor of grey stone with a tall gable, a curved white wall and a
     *  round tower under a red cone. */
    buildDuvod(at, scale = 1, rot = 0, b) {
        const k = this.kit('duvod', at, rot, scale), { L, S, G } = this.mapper(b), T = 'duThatch';
        // the manor: the tall gabled stone house, the curved wall, the tower
        const [mx, mz] = L(2086, 2998), g0 = Math.min(0, G(2086, 2998));
        this.townHouse(k, mx, mz, S(34), S(30), 0.17, 'duStone', 'roofRed', Math.PI / 2 + 0.1, null, 1.0, g0);
        const arc = [[2098, 2978], [2112, 2970], [2130, 2967], [2148, 2972], [2160, 2984]].map(([x, y]) => [...L(x, y), Math.min(0, G(x, y))]);
        for (let i = 0; i < arc.length - 1; i++) {
            const [ax, az, ga] = arc[i], [bx, bz] = arc[i + 1], len = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
            k.box(0.022, 0.07 - ga + 0.03, len + 0.004, (ax + bx) / 2, (0.07 + ga - 0.03) / 2, (az + bz) / 2, 'white', ry);
        }
        const [tx, tz] = L(2165, 3004), gt = Math.min(0, G(2165, 3004));
        this.turret(k, tx, tz, gt - 0.03, S(22), 0.23, 'roofRed', 0.13, 'white', 12);
        // the village
        for (const [px, py, w, d, hh, ry, brick] of [[1996, 3080, 36, 24, 0.09, 0.3, 1], [2036, 3045, 26, 20, 0.07, 0.1, 0], [2082, 3055, 26, 20, 0.07, -0.1, 0],
            [2120, 3046, 22, 18, 0.06, 0.2, 0], [2148, 3072, 26, 18, 0.06, 0.4, 0], [2050, 3104, 26, 20, 0.07, 0, 1], [2090, 3102, 22, 18, 0.06, -0.2, 0],
            [2126, 3095, 22, 18, 0.06, 0.3, 0], [2016, 3110, 20, 16, 0.06, 0, 0], [2060, 3078, 20, 16, 0.06, 0.5, 0], [2106, 3076, 18, 14, 0.05, 0, 0], [2160, 3040, 18, 14, 0.05, -0.3, 0]]) {
            const [x, z] = L(px, py);
            this.townHouse(k, x, z, S(w), S(d), hh, brick ? 'brownStone' : 'timber', brick ? 'roofRed' : T, ry, null, 0.85, Math.min(0, G(px, py)));
        }
        return k.done();
    }

    /** Gorthur Gvaed, as painted: a low grey fort on the lake shore, all horizontal — long walls
     *  pierced with round loopholes, angular bastions, the gate with two arches; inside white
     *  houses under red roofs and a square tower under a tall red pyramid. */
    buildGorthurGvaed(at, scale = 1, rot = 0, b) {
        const k = this.kit('gorthurGvaed', at, rot, scale), { L, S } = this.mapper(b), M = 'ggStone';
        this.plinth(k, 0.44);
        // inside, behind the walls: the houses and the tower
        for (const [px, py, w, d, hh] of [[3800, 2404, 34, 22, 0.12], [3838, 2394, 24, 18, 0.11], [3902, 2396, 22, 16, 0.1], [3778, 2420, 22, 16, 0.1]]) {
            const [x, z] = L(px, py); this.townHouse(k, x, z, S(w), S(d), hh, 'pale', 'roofRed', 0, null, 0.75);
        }
        const [tx, tz] = L(3862, 2402);
        this.squareTower(k, tx, tz, S(26), 0.22, M, 0, 'roofRed');
        // the walls: blocks of different heights, round loopholes, fine merlons, the gate
        const blocks = [[[3752, 2440], [3830, 2436], [3832, 2468], [3760, 2470]], [[3830, 2426], [3872, 2424], [3874, 2464], [3832, 2466]], [[3872, 2420], [3936, 2420], [3940, 2458], [3874, 2462]]];
        const tops = [0.075, 0.095, 0.085];
        blocks.forEach((bl, bi) => {
            const pts = bl.map(([x, y]) => L(x, y)), top = tops[bi];
            k.prism(pts, -0.03, top, M, M);
            for (let i = 0; i < 4; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 4]; k.crenels(ax, az, bx, bz, top + 0.004, 0.02, M, 0.03, 0.014, 0.016); }
            // round loopholes along the front face (pts[2] → pts[3] runs along the front)
            const [fx0, fz0] = pts[3], [fx1, fz1] = pts[2], ry = Math.atan2(fx1 - fx0, fz1 - fz0), n = Math.max(2, Math.round(Math.hypot(fx1 - fx0, fz1 - fz0) / 0.05));
            for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
                const f = (i + 0.5) / n, x = fx0 + (fx1 - fx0) * f, z = fz0 + (fz1 - fz0) * f - 0.003;
                if (bi === 2 && f > 0.45) continue;   // the gate is there
                k.cyl(0.012, 0.012, 0.006, x, top * (0.35 + r * 0.32), z, 'dark', 8).rotation.set(Math.PI / 2, ry - Math.PI / 2, 0);
            }
        });
        for (const px of [3906, 3926]) {
            const [x, z] = L(px, 2460);
            k.box(0.032, 0.04, 0.006, x, 0.02, z - 0.003, 'dark');
            k.cyl(0.032, 0.032, 0.006, x, 0.04, z - 0.003, 'dark', 10).rotation.x = Math.PI / 2;
        }
        return k.done();
    }

    /** Stygga, the School of the Cat, as painted: a round keep stepped like a cake — concentric
     *  crenellated drums, each higher and narrower, a dome on top; warm pinkish stone, burgundy
     *  cones; an outer polygonal wall with turrets under burgundy cones. */
    buildStygga(at, scale = 1, rot = 0, b) {
        const k = this.kit('stygga', at, rot, scale), { L, S } = this.mapper(b), M = 'stStone', R = 'stRoof';
        this.plinth(k, 0.46);
        const ring = [[2945, 2986], [2990, 2975], [3060, 2988], [3110, 3008], [3106, 3040], [3040, 3050], [2960, 3042], [2940, 3016]].map(([x, y]) => L(x, y));
        this.curtain(k, ring, 0.09, 0.026, M);
        k.floor(ring, 0.012, 'yard');
        for (const [px, py, hh] of [[2950, 2986, 0.2], [2990, 2975, 0.23], [2942, 3030, 0.14], [3106, 3040, 0.14], [3110, 3006, 0.16], [3040, 3050, 0.12]]) {
            const [x, z] = L(px, py); this.turret(k, x, z, 0, 0.05, hh, R, 0.1, M);
        }
        // the drums, each with a ring of dark windows and merlons
        const drums = [[3046, 3004, 110, 0.17], [3050, 2992, 74, 0.29], [3058, 2982, 42, 0.4]];
        drums.forEach(([px, py, d, hh], i) => {
            const [x, z] = L(px, py), D = S(d);
            k.cyl(D, D * 1.02, hh + 0.03, x, (hh - 0.03) / 2, z, M, 24);
            k.crown(x, z, D, hh, M);
            this.arcade(k, x, z, D, hh - 0.045, Math.round(d / 7), 0.012, 0.026, Math.PI * 0.9, Math.PI * 2.1);
        });
        const [tx, tz] = L(3058, 2982), T = S(42);
        k.cyl(T * 0.7, T * 0.7, 0.05, tx, 0.43 + 0.025, tz, M, 14);
        k.cyl(0, T * 0.82, 0.08, tx, 0.5 + 0.04, tz, R, 14);
        // burgundy cones on the drums' rims
        for (const [px, py, y0, hh] of [[3074, 3034, 0.17, 0.06], [3098, 3016, 0.17, 0.06], [3028, 2976, 0.29, 0.06], [3086, 2986, 0.29, 0.05], [3014, 3030, 0.17, 0.05]]) {
            const [x, z] = L(px, py); this.turret(k, x, z, y0, 0.044, hh, R, 0.08, M);
        }
        return k.done();
    }

    /** Ard Modron, as painted: a mountain hamlet pressed under dark rock — wooden houses with steep
     *  shingle roofs and crossed gable boards, a long house with smoke from its roof, fenced yards.
     *  No walls, no stone. */
    buildArdModron(at, scale = 1, rot = 0, b) {
        const k = this.kit('ardModron', at, rot, scale), { L, S, G } = this.mapper(b), W = 'amWood';
        for (const [px, py, w, d, hh, ry, roof] of [[3668, 3026, 36, 30, 0.09, 0.3, 'amRoof'], [3692, 3072, 26, 20, 0.07, 0.1, 'amRoof'], [3740, 3058, 40, 22, 0.08, -0.2, 'amRoof'],
            [3800, 3040, 30, 22, 0.08, 0.2, 'slate'], [3830, 3078, 26, 20, 0.07, -0.1, 'amRoof'], [3782, 3092, 28, 20, 0.07, 0.3, 'slate'], [3722, 3108, 26, 20, 0.07, 0, 'amRoof'],
            [3684, 3110, 22, 18, 0.06, 0.2, 'slate'], [3850, 3102, 22, 18, 0.06, -0.3, 'amRoof'], [3760, 3082, 18, 14, 0.05, 0, 'amRoof']]) {
            const [x, z] = L(px, py), g = Math.min(0, G(px, py)), Wd = S(w), D = S(d);
            this.townHouse(k, x, z, Wd, D, hh, W, roof, ry, null, 1.05, g);
            // crossed boards over both gable ends
            const c = Math.cos(ry), sn = Math.sin(ry);
            for (const sd of [-1, 1]) for (const lean of [-0.7, 0.7]) {
                const u = sd * (Wd * 0.53), bx = x + u * c, bz = z - u * sn;
                const bd = k.box(0.006, 0.05, 0.006, bx, g + hh + D * 1.05 * 1.12 * 0.95 + 0.012, bz, 'wood', ry);
                bd.rotation.set(lean, ry, 0);
            }
        }
        // the stone foot of the big house, the smoke of the long house, fences
        const [hx, hz] = L(3668, 3026);
        k.box(S(40), 0.03, S(34), hx, 0.0, hz, 'ruin', 0.3);
        const [sx, sz] = L(3744, 3054);
        for (let i = 0; i < 4; i++) k.poly(0.012 + i * 0.005, sx + i * 0.008, 0.16 + i * 0.035, sz + i * 0.006, 'smoke');
        for (const [ax, ay, bx2, by2] of [[3700, 3092, 3760, 3100], [3800, 3112, 3860, 3118], [3706, 3046, 3712, 3090]]) {
            const [x0, z0] = L(ax, ay), [x1, z1] = L(bx2, by2), g = Math.min(0, G((ax + bx2) / 2, (ay + by2) / 2)), len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
            k.box(0.004, 0.016, len, (x0 + x1) / 2, g + 0.01, (z0 + z1) / 2, 'wood', ry);
            for (let i = 0; i <= 4; i++) k.box(0.006, 0.026, 0.006, x0 + (x1 - x0) * i / 4, g + 0.008, z0 + (z1 - z0) * i / 4, 'wood');
        }
        return k.done();
    }

    /** Small things painted on the map: bridges, huts, a farmstead, a watchtower, ruins. */
    buildProp(p) {
        const at = this.world(p.x, p.y, this.heightPx(p.x, p.y));
        if (p.kind === 'field') {
            // a ploughed plot (w × d px) draped over the ground, furrows along its length
            const g = BABYLON.MeshBuilder.CreateGround('field', { width: p.w * PX, height: p.d * PX, subdivisions: 4, updatable: true }, this.scene);
            const pos = g.getVerticesData(BABYLON.VertexBuffer.PositionKind), c = Math.cos(p.angle || 0), sn = Math.sin(p.angle || 0);
            for (let i = 0; i < pos.length; i += 3) {
                const lx = pos[i], lz = pos[i + 2], x = at.x + lx * c + lz * sn, z = at.z - lx * sn + lz * c;
                pos[i] = x; pos[i + 2] = z; pos[i + 1] = this.heightAt(x, z) + 0.004;
            }
            const nrm = [];
            BABYLON.VertexData.ComputeNormals(pos, g.getIndices(), nrm);
            g.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
            g.updateVerticesData(BABYLON.VertexBuffer.NormalKind, nrm);
            g.refreshBoundingInfo();
            g.material = this.mats[p.crop || 'fieldWheat'];
            g.isPickable = false; g.receiveShadows = true;
            return g;
        }
        if (p.kind === 'bridge') {
            // The deck lies at the level of the banks it joins (the river bed is cut between them).
            const dx = Math.cos(p.angle) * p.len / 2, dy = Math.sin(p.angle) * p.len / 2;
            const bank = Math.max(this.heightPx(p.x - dx, p.y - dy), this.heightPx(p.x + dx, p.y + dy));
            at.y = bank + 0.004;
            const L = p.len * PX, W = p.width * PX;
            const k = this.kit('bridge', at, p.angle);
            if (p.stone) {
                // a humped stone bridge: two sloping spans and a level crown, parapets, piers in the bed
                const rise = 0.016, side = L * 0.36, slope = Math.atan2(rise, side);
                for (const s of [-1, 1]) {
                    const b = k.box(side, 0.014, W, s * (L / 2 - side / 2), rise / 2, 0, 'wall');
                    b.rotation.z = -s * slope;
                    const pa = k.box(side, 0.014, 0.008, s * (L / 2 - side / 2), rise / 2 + 0.012, W / 2 - 0.004, 'wall'); pa.rotation.z = -s * slope;
                    const pb = k.box(side, 0.014, 0.008, s * (L / 2 - side / 2), rise / 2 + 0.012, -W / 2 + 0.004, 'wall'); pb.rotation.z = -s * slope;
                    k.box(0.03, 0.06, W * 0.9, s * L * 0.2, -0.025, 0, 'ruin');
                }
                k.box(L - 2 * side + 0.004, 0.014, W, 0, rise, 0, 'wall');
                k.box(L - 2 * side + 0.004, 0.014, 0.008, 0, rise + 0.012, W / 2 - 0.004, 'wall');
                k.box(L - 2 * side + 0.004, 0.014, 0.008, 0, rise + 0.012, -W / 2 + 0.004, 'wall');
            } else {
                // a plank bridge on posts with a rail on each side
                const n = Math.max(4, Math.round(L / 0.014));
                for (let i = 0; i < n; i++) k.box(L / n * 0.82, 0.008, W, -L / 2 + (i + 0.5) * L / n, 0, 0, i % 2 ? 'plank' : 'wood');
                for (const sx of [-0.3, 0.3]) for (const sz of [-1, 1]) k.box(0.008, 0.06, 0.008, sx * L, -0.02, sz * W / 2, 'wood');
                for (const sz of [-1, 1]) k.box(L, 0.006, 0.006, 0, 0.02, sz * W / 2, 'wood');
                for (const sx of [-0.45, 0, 0.45]) for (const sz of [-1, 1]) k.box(0.006, 0.02, 0.006, sx * L, 0.01, sz * W / 2, 'wood');
            }
            return k.done();
        }
        if (p.kind === 'hut') {
            const s = 0.075 * (p.size || 1);
            const k = this.kit('hut', at, p.rot || 0);
            if (p.round) {   // a round granary with a conical thatch
                k.cyl(s * 0.75, s * 0.8, s * 0.5, 0, s * 0.25 - 0.01, 0, 'plaster', 9);
                k.cyl(0, s * 1.0, s * 0.55, 0, s * 0.5 + s * 0.27 - 0.01, 0, 'thatch', 9);
            } else {
                k.box(s, s * 0.5, s * 0.72, 0, s * 0.25 - 0.012, 0, (p.x + p.y) % 2 ? 'plaster' : 'timber');
                k.roof(s * 1.12, s * 0.86, s * 0.42, 0, s * 0.5 - 0.012, 0, p.roof || 'thatch');
                k.box(s * 0.12, s * 0.3, s * 0.12, s * 0.28, s * 0.72, s * 0.12, 'ruin');      // chimney
                k.box(s * 0.16, s * 0.28, 0.004, -s * 0.2, s * 0.13 - 0.012, -s * 0.36 - 0.002, 'dark');   // door
            }
            return k.done();
        }
        if (p.kind === 'house') {
            // a two-storey timbered farmhouse with a barn wing, as painted by the river
            const k = this.kit('house', at, p.rot || 0);
            k.box(0.12, 0.1, 0.09, 0, 0.04, 0, 'plaster');
            for (const sx of [-0.058, -0.02, 0.02, 0.058]) k.box(0.008, 0.1, 0.004, sx, 0.04, -0.046, 'timber');
            k.box(0.12, 0.008, 0.004, 0, 0.05, -0.046, 'timber');
            k.roof(0.13, 0.1, 0.06, 0, 0.09, 0, 'roofBrown');
            k.box(0.08, 0.06, 0.07, -0.085, 0.02, 0.03, 'timber', 0);
            k.roof(0.085, 0.075, 0.04, -0.085, 0.05, 0.03, 'thatch', 0);
            for (const sx of [-0.035, 0.035]) k.box(0.018, 0.024, 0.004, sx, 0.065, -0.047, 'dark');
            k.box(0.022, 0.04, 0.004, 0, 0.0, -0.047, 'dark');
            return k.done();
        }
        if (p.kind === 'watchtower') {
            const k = this.kit('watchtower', at, 0);
            k.cyl(0.06, 0.07, 0.21, 0, 0.095, 0, 'white', 10);
            if (p.roof) { k.cyl(0.075, 0.075, 0.012, 0, 0.205, 0, 'white', 10); k.cyl(0, 0.08, 0.12, 0, 0.27, 0, p.roof, 10); }   // a mage's tower: a pointed roof
            else k.crown(0, 0, 0.06, 0.2, 'white');
            for (let i = 0; i < 3; i++) k.box(0.01, 0.024, 0.006, 0, 0.06 + i * 0.05, -0.032, 'dark');
            return k.done();
        }
        if (p.kind === 'rocks') {
            // boulders lying in the grass: a few rough stones, the biggest in the middle
            const k = this.kit('rocks', at, (p.x * 7 + p.y) % 6.28), z = p.size || 1;
            const st = [[0, 0, 0.034], [0.04, 0.012, 0.022], [-0.038, -0.01, 0.026], [0.012, -0.034, 0.016], [-0.012, 0.032, 0.014]];
            for (const [x, zz, r] of st) { const b = k.poly(r * z, x * z, r * z * 0.25 - 0.008, zz * z, 'rock'); b.scaling.y = 0.6; }
            return k.done();
        }
        if (p.kind === 'hall') {
            // a dark timbered hall of Bechelt Nar's estate: a steep roof, a gable porch
            const k = this.kit('hall', at, p.rot || 0), z = p.size || 1;
            k.box(0.12 * z, 0.07 * z, 0.08 * z, 0, 0.035 * z - 0.01, 0, 'brownStone');
            k.roof(0.13 * z, 0.09 * z, 0.08 * z, 0, 0.07 * z - 0.01, 0, 'darkRoof');
            k.box(0.04 * z, 0.05 * z, 0.04 * z, 0.03 * z, 0.025 * z - 0.01, -0.055 * z, 'timber');
            for (const sx of [-0.04, 0, 0.04]) k.box(0.012 * z, 0.022 * z, 0.004, sx * z, 0.04 * z - 0.01, -0.041 * z, 'dark');
            return k.done();
        }
        if (p.kind === 'longhouse') {
            // a northern long house of Skellige: low walls, a long steep dark roof, crossed boards on the gables
            const z = p.size || 1, k = this.kit('longhouse', at, p.rot || 0);
            k.box(0.13 * z, 0.05 * z, 0.06 * z, 0, 0.025 * z - 0.012, 0, p.stone ? 'ruin' : 'amWood');
            k.roof(0.14 * z, 0.07 * z, 0.06 * z, 0, 0.05 * z - 0.012, 0, p.stone ? 'darkRoof' : 'amRoof');
            for (const sd of [-1, 1]) for (const lean of [-0.7, 0.7]) k.box(0.005, 0.03 * z, 0.005, sd * 0.07 * z, 0.11 * z - 0.006, 0, 'wood').rotation.x = lean;
            k.box(0.016 * z, 0.03 * z, 0.004, 0, 0.012 * z - 0.012, -0.031 * z, 'dark');
            return k.done();
        }
        if (p.kind === 'menhirs') {
            // standing stones in a ring
            const k = this.kit('menhirs', at, p.rot || 0), n = p.n || 5, r = p.r || 0.035;
            for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, hh = 0.045 + (i % 3) * 0.012; k.box(0.012, hh + 0.02, 0.009, Math.cos(a) * r, hh / 2 - 0.01, Math.sin(a) * r, 'ruin', -a); }
            return k.done();
        }
        if (p.kind === 'ruin') {
            // broken walls of a small fort, a stump of its tower, rubble
            const k = this.kit('ruin', at, 0.3);
            k.box(0.1, 0.05, 0.016, 0, 0.015, -0.04, 'ruin'); k.box(0.05, 0.08, 0.016, -0.03, 0.03, -0.04, 'ruin');
            k.box(0.016, 0.04, 0.07, 0.05, 0.01, 0, 'ruin');
            k.cyl(0.045, 0.05, 0.1, -0.045, 0.04, 0.02, 'ruin', 9);
            for (let i = 0; i < 5; i++) k.poly(0.008 + (i % 3) * 0.004, -0.02 + i * 0.018, 0.0, 0.03 - (i % 2) * 0.05, 'ruin');
            return k.done();
        }
        return null;
    }
}
