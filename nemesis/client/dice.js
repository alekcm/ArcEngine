// dice.js — the big die in the middle of the screen (real 3D: a black D10 for noise and a red D10 for
// combat). There is no twelve-face die in this game: the Noise die is always this d10.
import * as Snd from './sound.js';
//
// Two situations show it:
//   * the engine asks the acting player to roll (prompt.kind === 'dice'): everyone sees the die,
//     the acting player clicks it;
//   * a roll result arrived (view.lastRoll.n changed): the die tumbles for a moment on every
//     screen and then lands with the result face toward the camera.
// The dice are Babylon meshes on a small transparent canvas: pentagonal trapezohedra (10 kite faces)
// and, for the original Battle die, a cube. Every face carries its own painted surface.
const B = () => window.BABYLON;

// The Noise die is one ten-face die: four pairs of numbers, one Danger (claw marks) and one Silence
// (a drawn cross). Mirrors NOISE_DIE on the server.
const NOISE_FACES = ['1', '1', '2', '2', '3', '3', '4', '4', 'danger', 'silence'];
const COMBAT_FACES = ['crit', '2', '3', '3', '4', '4', '5', '5', '5', '6'];
// The Battle Suit's printed Blue Combat die: two 2s, three 3s, two 4s, one 5, one 6 and a Critical.
const BLUE_FACES = ['crit', '2', '2', '3', '3', '3', '4', '4', '5', '6'];
// The ORIGINAL game's Battle die (Nemesis 2018, p. 18): a six-sided die with five printed results.
// Mirrors ORIGINAL_COMBAT_DIE on the server.
const ORIGINAL_FACES = ['miss', 'small', 'small', 'adult', 'one', 'two'];
// The printed artwork of that die, cut out of the publisher's sheet
// (Nemesis/Оригинальная игра/7970430C…_Dice_Combat(Rounded).png), in the same order as
// ORIGINAL_FACES: one arc, the second arc, the two joined arcs, one target, two targets. The miss face
// is printed as bare red, so it carries no artwork and stays empty here as well.
const ORIGINAL_ART = [
    '', 'orig-arc-a.png', 'orig-arc-b.png', 'orig-double-arc.png', 'orig-target.png', 'orig-double-target.png',
];
// Absolute, like every other art path in the client: the page is served from /client/, so a relative
// 'client/art/…' resolved to /client/client/art/… and every cut-out 404'd. The cube then kept its
// hand-drawn fallback, and the fallback for «one target» / «two targets» was the printed number
// written out as a word («one»), which is what the table saw on the red cube.
const ART_DIR = '/client/art/dice/';
const artCache = new Map();
// Face painters that still show the hand-drawn fallback: they are re-run as soon as a cut-out of the
// printed sheet arrives, so the cube never keeps a substitute symbol once the real one is in.
const artPainters = new Set();

/** The printed symbol for a face, or null while it is still loading (and in the test sandbox, where
 *  there is no real Image and the hand-drawn symbol stays on the face). */
function dieArt(file) {
    if (!file) return null;
    const known = artCache.get(file);
    if (known) return known.done ? known.img : null;
    const rec = { done: false, img: null };
    artCache.set(file, rec);
    const Img = typeof window !== 'undefined' ? window.Image : null;
    if (typeof Img !== 'function') { rec.done = true; return null; }
    try {
        const img = new Img();
        img.onload = () => {
            rec.img = img; rec.done = true;
            for (const paint of Array.from(artPainters)) { try { paint(); } catch { artPainters.delete(paint); } }
        };
        img.onerror = () => { rec.done = true; };
        img.src = ART_DIR + file;
    } catch { rec.done = true; }
    // A cached image may already have loaded during the same call (a data/file URL or a warm cache),
    // so hand it back instead of making the face wait for a repaint that will never come.
    return rec.done ? rec.img : null;
}
const ROLL_MS = 1400, SHOW_MS = 2000;
const CANVAS = 240;

// The line under the die says only what the throw did: hit or miss, and how many wounds it deals.
// Which intruder a face can hurt is a rule question that belongs to the room, not to the caption —
// the old line spelled the whole target list out under the cube («1 рана (Личинка/Ползун/Охотник)»).
function faceText(v) {
    if (v === 'miss') return 'Промах';
    if (v === 'small') return 'Попадание · 1 рана';
    if (v === 'adult') return 'Попадание · 1 рана';
    if (v === 'one') return 'Попадание · 1 рана';
    if (v === 'two') return 'Попадание · 2 раны';
    if (v === 'crit') return 'КРИТ';
    if (v === 'silence') return 'Тишина';
    if (v === 'danger') return 'Опасность';
    if (v === 'encounter') return 'Встреча';
    return String(v);
}
/** Short glyph printed on the die face. Nothing here is a word: the printed faces of the classic
 *  Battle die are drawn marks (arcs and crosshair targets), so a face that has no digit falls through
 *  to a painted symbol instead of printing «one» / «two» in Arial. */
function faceGlyph(v) {
    if (v === 'silence') return '';
    if (v === 'danger') return '!';
    if (v === 'crit' || v === 'encounter' || v === 'miss' || v === 'small' || v === 'adult') return '';   // painted
    if (v === 'one' || v === 'two') return '';
    return String(v);
}
function dieTitle(die) {
    if (die === 'noise') return 'Кубик шума';
    if (die === 'blue') return 'Синий боевой кубик';
    if (die === 'combatOriginal') return 'Боевой кубик';
    return 'Боевой кубик';
}

// Faces are painted, not typeset: a skull and an alien head drawn with arcs keep the die readable
// on any machine (the emoji font used to decide what a Critical looked like) and match the
// hand-drawn icon set of the HUD.
/** Drawn cross for the silent face: a letter-like glyph would have come from the device font. */
function paintCross(ctx, cx, cy, r, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max(4, r * 0.22); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); ctx.restore();
}

function paintSkull(ctx, cx, cy, r, color) {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = r * 0.13;
    ctx.beginPath(); ctx.arc(cx, cy - r * 0.1, r * 0.62, Math.PI, 0); ctx.lineTo(cx + r * 0.42, cy + r * 0.5);
    ctx.lineTo(cx - r * 0.42, cy + r * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#16161c';
    ctx.beginPath(); ctx.arc(cx - r * 0.26, cy - r * 0.12, r * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + r * 0.26, cy - r * 0.12, r * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - r * 0.1, cy + r * 0.1, r * 0.2, r * 0.22);
    ctx.strokeStyle = color; ctx.beginPath(); ctx.moveTo(cx - r * 0.28, cy + r * 0.62); ctx.lineTo(cx + r * 0.28, cy + r * 0.62); ctx.stroke();
    ctx.restore();
}
/** The crosshair of the classic Battle die: a ring with a cross inside it and four notches on the
 *  outside. One ring for a single hit, two rings for a double. It stands in for the printed cut-out
 *  until that image is in (and stays if the file ever fails), so no face is left blank. */
function paintTarget(ctx, cx, cy, r, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color;
    ctx.lineWidth = Math.max(3, r * 0.2); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2); ctx.stroke();
    // the cross inside the ring
    const k = r * 0.44;
    ctx.beginPath();
    ctx.moveTo(cx - k, cy - k); ctx.lineTo(cx + k, cy + k);
    ctx.moveTo(cx + k, cy - k); ctx.lineTo(cx - k, cy + k);
    ctx.stroke();
    // four notches, one on each side
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * r * 0.78, cy + dy * r * 0.78);
        ctx.lineTo(cx + dx * r * 1.02, cy + dy * r * 1.02);
        ctx.stroke();
    }
    ctx.restore();
}

function paintAlien(ctx, cx, cy, r, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.8);
    ctx.bezierCurveTo(cx + r * 0.9, cy - r * 0.7, cx + r * 0.8, cy + r * 0.55, cx, cy + r * 0.8);
    ctx.bezierCurveTo(cx - r * 0.8, cy + r * 0.55, cx - r * 0.9, cy - r * 0.7, cx, cy - r * 0.8);
    ctx.fill();
    ctx.fillStyle = '#16161c';
    ctx.beginPath(); ctx.ellipse(cx - r * 0.24, cy - r * 0.05, r * 0.2, r * 0.29, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + r * 0.24, cy - r * 0.05, r * 0.2, r * 0.29, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

/** The yaw (about the die's long axis) that points a face normal at the camera. */
function yawToShowFace(normal) { return Math.PI - Math.atan2(normal.x, normal.z); }
function positiveAngle(angle) { const turn = Math.PI * 2; return (angle % turn + turn) % turn; }

/** Build the attack D10 as ten explicit kite faces. Each face carries its own geometry and texture,
 *  rather than discovering planes from a combined mesh and floating a separate number over them. */
export function d10Faces(kind = 'combat') {
    const Bx = B(), R = 1, y0 = 0.105;
    const H = y0 * (Math.cos(Math.PI / 5) + 1) / (1 - Math.cos(Math.PI / 5));
    const upper = [], lower = [];
    for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2, b = a + Math.PI / 5;
        upper.push(new Bx.Vector3(R * Math.cos(a), y0, R * Math.sin(a)));
        lower.push(new Bx.Vector3(R * Math.cos(b), -y0, R * Math.sin(b)));
    }

    const faces = [];
    const addFace = vertices => {
        const center = vertices.reduce((sum, v) => sum.add(v), Bx.Vector3.Zero()).scale(1 / vertices.length);
        const normal = Bx.Vector3.Cross(vertices[1].subtract(vertices[0]), vertices[2].subtract(vertices[0])).normalize();
        if (Bx.Vector3.Dot(normal, center) < 0) normal.scaleInPlace(-1);
        const upHint = Math.abs(normal.y) > 0.92 ? new Bx.Vector3(0, 0, 1) : new Bx.Vector3(0, 1, 0);
        const right = Bx.Vector3.Cross(normal, upHint).normalize();
        const up = Bx.Vector3.Cross(right, normal).normalize();
        let inradius = Infinity;
        for (let i = 0; i < vertices.length; i++) {
            const midpoint = vertices[i].add(vertices[(i + 1) % vertices.length]).scale(0.5);
            inradius = Math.min(inradius, midpoint.subtract(center).length());
        }
        faces.push({ vertices, center, normal, right, up, inradius });
    };

    for (let k = 0; k < 5; k++) {
        const k1 = (k + 1) % 5, k4 = (k + 4) % 5;
        addFace([new Bx.Vector3(0, H, 0), upper[k], lower[k], upper[k1]]);
        addFace([new Bx.Vector3(0, -H, 0), lower[k], upper[k], lower[k4]]);
    }

    // Attach values around the long axis, not in triangle-emission order. Keep the first (critical)
    // face as the anchor so its established result pose does not jump to another side of the die.
    const first = faces[0];
    faces.sort((a, b) => positiveAngle(yawToShowFace(a.normal)) - positiveAngle(yawToShowFace(b.normal)));
    const anchor = faces.indexOf(first);
    const ordered = anchor > 0 ? faces.slice(anchor).concat(faces.slice(0, anchor)) : faces;
    const values = kind === 'blue' ? BLUE_FACES : kind === 'noise' ? NOISE_FACES : COMBAT_FACES;
    return ordered.map((face, i) => ({ ...face, value: values[i % values.length] }));
}

/** Geometry for one printed kite face. UVs use the same upright tangent frame as a flat label,
 *  but the label is rasterized into the face material itself and cannot drift independently. */
export function d10FaceVertexData(face) {
    const Bx = B(), labelSize = face.inradius * 1.7;
    const positions = [], normals = [], uvs = [];
    for (const vertex of face.vertices) {
        positions.push(vertex.x, vertex.y, vertex.z);
        normals.push(face.normal.x, face.normal.y, face.normal.z);
        const offset = vertex.subtract(face.center);
        uvs.push(0.5 + Bx.Vector3.Dot(offset, face.right) / labelSize,
                 0.5 + Bx.Vector3.Dot(offset, face.up) / labelSize);
    }
    const winding = Bx.Vector3.Cross(face.vertices[1].subtract(face.vertices[0]), face.vertices[2].subtract(face.vertices[0]));
    const indices = Bx.Vector3.Dot(winding, face.normal) >= 0
        ? [0, 1, 2, 0, 2, 3]
        : [0, 2, 1, 0, 3, 2];
    const data = new (Bx.VertexData)();
    data.positions = positions; data.indices = indices; data.normals = normals; data.uvs = uvs;
    return data;
}

/** The original Battle die is a cube: six square faces, one value each, in the printed order. */
export function d6Faces() {
    const Bx = B(), h = 0.62;
    const dirs = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
    return dirs.map((d, i) => {
        const n = new Bx.Vector3(d[0], d[1], d[2]);
        const upHint = Math.abs(n.y) > 0.9 ? new Bx.Vector3(0, 0, 1) : new Bx.Vector3(0, 1, 0);
        const right = Bx.Vector3.Cross(n, upHint).normalize();
        const up = Bx.Vector3.Cross(right, n).normalize();
        const c = n.scale(h);
        return {
            center: c, normal: n, right, up, inradius: h, value: ORIGINAL_FACES[i % ORIGINAL_FACES.length],
            vertices: [
                c.add(right.scale(h)).add(up.scale(h)), c.add(right.scale(h)).add(up.scale(-h)),
                c.add(right.scale(-h)).add(up.scale(-h)), c.add(right.scale(-h)).add(up.scale(h)),
            ],
        };
    });
}

/** Group a flat-shaded mesh's triangles into planar faces: [{center, normal, right, inradius}]. */
export function extractFaces(mesh) {
    const P = mesh.getVerticesData(B().VertexBuffer.PositionKind), I = mesh.getIndices();
    const V = i => new (B().Vector3)(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    const faces = [];
    for (let t = 0; t < I.length; t += 3) {
        const a = V(I[t]), b = V(I[t + 1]), c = V(I[t + 2]);
        const n = B().Vector3.Cross(b.subtract(a), c.subtract(a)).normalize();
        if (B().Vector3.Dot(n, a) < 0) n.scaleInPlace(-1);
        let f = faces.find(f => B().Vector3.Dot(f.normal, n) > 0.999);
        if (!f) { f = { normal: n, verts: [] }; faces.push(f); }
        for (const v of [a, b, c]) if (!f.verts.some(w => w.subtract(v).length() < 1e-4)) f.verts.push(v);
    }
    for (const f of faces) {
        f.center = f.verts.reduce((s, v) => s.add(v), B().Vector3.Zero()).scale(1 / f.verts.length);
        // order the vertices around the centre so "right" and the inradius are stable
        const ref = f.verts[0].subtract(f.center).normalize(), ref2 = B().Vector3.Cross(f.normal, ref);
        f.verts.sort((p, q) => Math.atan2(B().Vector3.Dot(p.subtract(f.center), ref2), B().Vector3.Dot(p.subtract(f.center), ref)) - Math.atan2(B().Vector3.Dot(q.subtract(f.center), ref2), B().Vector3.Dot(q.subtract(f.center), ref)));
        let inr = 1e9;
        for (let i = 0; i < f.verts.length; i++) { const m = f.verts[i].add(f.verts[(i + 1) % f.verts.length]).scale(0.5); inr = Math.min(inr, m.subtract(f.center).length()); }
        f.inradius = inr;
        // Label axes of the face. "Up" of the printed number is the world up projected onto the face
        // (the ship's forward axis on the top/bottom faces, where the world up lies in the face);
        // "right" follows from it. The old code took "right" from an arbitrary vertex, which tilted
        // the numbers, and crossed it with the normal in the other order — every face printed upside
        // down, which is what the mirrored-looking dice on the table were. The axis triple
        // (right, up, -normal) must stay a rotation: a mirrored basis would flip the glyphs.
        const upHint = Math.abs(f.normal.y) > 0.92 ? new (B().Vector3)(0, 0, 1) : new (B().Vector3)(0, 1, 0);
        f.right = B().Vector3.Cross(f.normal, upHint).normalize();
        f.up = B().Vector3.Cross(f.right, f.normal).normalize();
    }
    return faces;
}

export class DiceUI {
    constructor(el, onRoll) {
        this.el = el; this.onRoll = onRoll;
        this.lastSeen = null; this.rolling = false; this.pendingResult = null; this.hideTimer = null;
        el.innerHTML = '<div class="dice-title"></div><div class="dice-stage"><canvas class="dice-canvas" width="' + CANVAS + '" height="' + CANVAS + '"></canvas></div><div class="dice-hint"></div>';
        this.canvas = el.querySelector('.dice-canvas'); this.title = el.querySelector('.dice-title'); this.hint = el.querySelector('.dice-hint');
        this.canvas.onclick = () => { if (this.clickable) { this.clickable = false; this.startSpin(); this.onRoll(); } };
        this.die = 'noise'; this.anim = null;
        this.init3d();
    }

    init3d() {
        if (!B()) return;
        const engine = new (B().Engine)(this.canvas, true, { alpha: true, premultipliedAlpha: false, antialias: true });
        const scene = new (B().Scene)(engine); scene.clearColor = new (B().Color4)(0, 0, 0, 0); scene.autoClear = true;
        const cam = new (B().FreeCamera)('dc', new (B().Vector3)(0, 0, -4.6), scene); cam.setTarget(B().Vector3.Zero()); cam.fov = 0.6;
        const h = new (B().HemisphericLight)('dh', new (B().Vector3)(0.3, 1, -0.6), scene); h.intensity = 0.8; h.groundColor = new (B().Color3)(0.25, 0.2, 0.2);
        const d = new (B().DirectionalLight)('dd', new (B().Vector3)(-0.5, -1, 0.7), scene); d.intensity = 0.8;
        this.engine = engine; this.scene = scene;
        this.dice = { noise: this.makeDie(scene, 'noise'), combat: this.makeDie(scene, 'combat'), blue: this.makeDie(scene, 'blue'), combatOriginal: this.makeDie(scene, 'combatOriginal') };
        this.dice.combat.root.setEnabled(false); this.dice.blue.root.setEnabled(false); this.dice.combatOriginal.root.setEnabled(false);
        this.t = 0;
        engine.runRenderLoop(() => { if (this.el.classList.contains('hidden')) return; this.t += engine.getDeltaTime() / 1000; this.tick(); scene.render(); });
    }

    /** Every die is a face-textured polyhedron: the ten kite faces of a d10, or the six faces of the
     *  original Battle die. Nothing is overlaid on a body mesh any more. */
    makeDie(scene, kind) {
        return this.makeAttackDie(scene, kind, new (B().TransformNode)('die_' + kind, scene));
    }

    /** The combat D10 is made from ten individually textured kite surfaces. There are no detached
     *  glyph planes: every symbol is baked into the same face mesh that carries the red die body. */
    makeAttackDie(scene, kind, root) {
        const body = new (B().TransformNode)('d10_body_' + kind, scene);
        body.parent = root; body.scaling.setAll(0.95);
        const faces = kind === 'combatOriginal' ? d6Faces() : d10Faces(kind);
        const baseColor = kind === 'blue' ? '#1d6fb8' : kind === 'noise' ? '#16161c' : '#b8262c';
        faces.forEach((face, i) => {
            const mesh = new (B().Mesh)('d10_face_' + i, scene);
            d10FaceVertexData(face).applyToMesh(mesh);
            // These triangles wind outward, opposite to Babylon's built-in primitives. In the
            // left-handed dice scene the default culling would hide the near faces and show the
            // numbers on the inside of the far faces instead of the rolled result.
            mesh.sideOrientation = scene.useRightHandedSystem
                ? B().Material.CounterClockWiseSideOrientation : B().Material.ClockWiseSideOrientation;
            mesh.parent = body; mesh.isPickable = false;

            const texture = new (B().DynamicTexture)('d10_face_texture_' + i, { width: 128, height: 128 }, scene, true);
            texture.wrapU = B().Texture.CLAMP_ADDRESSMODE; texture.wrapV = B().Texture.CLAMP_ADDRESSMODE;
            /** Paint (or repaint) this face. The original Battle die takes its symbols from the printed
             *  sheet; every other die keeps the drawn glyphs. */
            const paint = () => {
                const ctx = texture.getContext();
                ctx.fillStyle = baseColor; ctx.fillRect(0, 0, 128, 128);
                if (kind === 'combatOriginal') {
                    const img = dieArt(ORIGINAL_ART[i % ORIGINAL_ART.length]);
                    if (img && typeof ctx.drawImage === 'function') {
                        ctx.drawImage(img, 0, 0, 128, 128);
                        artPainters.delete(paint);
                        texture.update();
                        return true;
                    }
                }
                const glyph = faceGlyph(face.value);
                ctx.fillStyle = '#f7f2ea'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                if (kind === 'noise' && face.value === 'danger') {
                    // Claw marks, as printed on the d10.
                    ctx.strokeStyle = '#f7f2ea'; ctx.lineWidth = 8; ctx.lineCap = 'round';
                    for (let s = 0; s < 3; s++) { ctx.beginPath(); ctx.moveTo(40 + s * 24, 32); ctx.quadraticCurveTo(52 + s * 24, 64, 36 + s * 24, 98); ctx.stroke(); }
                } else if (face.value === 'crit') {
                    paintSkull(ctx, 64, 66, 44, '#f7f2ea');
                } else if (face.value === 'miss') {
                    // The miss face of the printed Battle die is bare red: nothing is printed on it.
                    ctx.fillStyle = baseColor; ctx.fillRect(0, 0, 128, 128);
                } else if (face.value === 'one' || face.value === 'two') {
                    // A target (one) or two targets (two): the printed sheet's own symbols, drawn by
                    // hand until the cut-out is loaded.
                    if (face.value === 'one') paintTarget(ctx, 64, 64, 46, '#f7f2ea');
                    else { paintTarget(ctx, 44, 44, 30, '#f7f2ea'); paintTarget(ctx, 88, 88, 30, '#f7f2ea'); }
                } else if (face.value === 'small' || face.value === 'adult') {
                    // One printed claw: the wound that only some intruders can suffer.
                    ctx.strokeStyle = '#f7f2ea'; ctx.lineWidth = 11; ctx.lineCap = 'round';
                    ctx.beginPath(); ctx.moveTo(64, 22); ctx.quadraticCurveTo(88, 64, 64, 106); ctx.stroke();
                    if (face.value === 'adult') { ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(42, 30); ctx.quadraticCurveTo(60, 64, 42, 98); ctx.stroke(); }
                } else if (kind === 'noise' && face.value === 'silence') {
                    paintCross(ctx, 64, 66, 34, '#f7f2ea');
                } else {
                    ctx.font = 'bold 86px Arial';
                    if (glyph) ctx.fillText(glyph, 64, 70);
                    if (/^[69]$/.test(glyph)) ctx.fillRect(44, 112, 40, 6);
                }
                texture.update();
                return false;
            };
            const drawn = paint();
            // Only a face that is still waiting for its cut-out is queued for the repaint, so a face
            // that already shows the printed symbol is never painted twice.
            if (kind === 'combatOriginal' && !drawn && ORIGINAL_ART[i % ORIGINAL_ART.length]) artPainters.add(paint);

            const material = new (B().StandardMaterial)('d10_face_material_' + i, scene);
            material.diffuseTexture = texture; material.diffuseColor = B().Color3.White();
            material.specularColor = new (B().Color3)(0.5, 0.5, 0.5); material.specularPower = 32;
            material.backFaceCulling = true;
            mesh.material = material;
            face.mesh = mesh;
        });
        root.rotationQuaternion = B().Quaternion.Identity();
        return { root, body, faces };
    }

    /** Called on every state update. `opts.title` lets the client rename the die (an unexplored room
     *  must stay "???" until its tile has been turned over). */
    update(view, me, playerName, opts) {
        const pr = view.prompt;
        const roll = view.lastRoll;
        if (this.lastSeen === null) this.lastSeen = roll ? roll.n : 0;   // nothing to replay on (re)connect
        if (roll && roll.n !== this.lastSeen) {
            this.lastSeen = roll.n;
            this.showResult(roll, playerName(roll.player));
        }
        const dicePrompt = pr && pr.kind === 'dice';
        if (dicePrompt && !this.rolling) {
            this.clearHide();
            const mine = !pr.waiting && pr.player === me;
            this.setDie(pr.die);
            this.title.textContent = (opts && opts.title) || pr.title || dieTitle(pr.die);
            this.hint.textContent = mine ? 'Нажмите на кубик, чтобы бросить' : playerName(pr.player) + ' бросает ' + dieTitle(pr.die).toLowerCase() + '…';
            this.el.classList.toggle('mine', mine); this.clickable = mine;
            this.idle = true; this.anim = null;
            this.show();
        } else if (!dicePrompt && !this.rolling && !this.hideTimer) this.hide();
    }

    setDie(die) {
        this.die = die; this.dieKey = die;
        this.el.classList.toggle('combat', die === 'combat' || die === 'combatOriginal'); this.el.classList.toggle('noise', die === 'noise');
        this.el.classList.toggle('blue', die === 'blue');
        this.el.classList.toggle('original', die === 'combatOriginal');
        if (this.dice) for (const k of Object.keys(this.dice)) this.dice[k].root.setEnabled(k === this.dieKey);
    }
    cur() { return this.dice ? (this.dice[this.dieKey || this.die] || this.dice[this.die]) : null; }
    show() { this.el.classList.remove('hidden'); if (this.engine) this.engine.resize(); }
    hide() { this.el.classList.add('hidden'); this.el.classList.remove('mine', 'landed'); this.clickable = false; }
    isVisible() { return !this.el.classList.contains('hidden'); }
    clearHide() { if (this.hideTimer) { clearTimeout(this.hideTimer); this.hideTimer = null; } }

    /** Present the chosen face square-on to the camera, with its printed up axis vertical. The
     *  D10's long body axis is allowed to lean naturally; forcing it upright was the pose that kept
     *  producing the same narrow, top-heavy view. */
    targetFor(f) {
        const Bx = B();
        const m = Bx.Matrix.Identity();
        Bx.Matrix.FromXYZAxesToRef(f.right, f.up, f.normal.scale(-1), m);
        return Bx.Quaternion.FromRotationMatrix(m.transpose());
    }

    startSpin() {
        this.rolling = true; this.clearHide(); Snd.play('dice');
        this.el.classList.remove('landed'); this.el.classList.add('spinning');
        this.show();
        this.hint.textContent = 'Бросок…';
        const d = this.cur();
        this.idle = false;
        this.anim = { t0: this.t, from: d ? d.root.rotationQuaternion.clone() : null, to: null, axis: new (B().Vector3)(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), turns: 3 + Math.random() * 2 };
        setTimeout(() => this.finishSpin(), ROLL_MS);
    }
    finishSpin() {
        this.el.classList.remove('spinning');
        this.rolling = false;
        if (this.pendingResult) { const r = this.pendingResult; this.pendingResult = null; this.land(r.roll, r.who); }
        else this.hint.textContent = 'Ждём результат…';
    }
    /** A result arrived: if the actor's own spin is running, land when it ends; otherwise spin first. */
    showResult(roll, who) {
        if (this.rolling) { this.pendingResult = { roll, who }; return; }
        this.setDie(roll.die);
        this.title.textContent = dieTitle(roll.die) + (who ? ' — ' + who : '');
        this.pendingResult = { roll, who };
        this.startSpin();
    }
    land(roll, who) {
        this.setDie(roll.die);
        const d = this.cur();
        if (d) {
            const f = d.faces.find(f => f.value === String(roll.value)) || d.faces[0];
            d.root.rotationQuaternion = this.targetFor(f);
        }
        this.anim = null; this.idle = false;
        this.title.textContent = dieTitle(roll.die) + (who ? ' — ' + who : '');
        this.hint.textContent = 'Результат: ' + faceText(roll.value);
        Snd.play('diceLand');
        this.el.classList.add('landed');
        this.clearHide();
        this.hideTimer = setTimeout(() => { this.hideTimer = null; this.hide(); if (this.afterHide) this.afterHide(); }, SHOW_MS);
        if (this.onLanded) setTimeout(() => this.onLanded(), 500);
    }

    /** Per-frame: idle wobble, tumbling spin that settles on the pending result. */
    tick() {
        const d = this.cur(); if (!d) return;
        const Q = B().Quaternion;
        if (this.anim) {
            const a = this.anim, p = Math.min(1, (this.t - a.t0) / (ROLL_MS / 1000));
            const e = 1 - Math.pow(1 - p, 3);
            // settle target: the pending result face if known, else keep tumbling toward a random pose
            if (!a.to && this.pendingResult) { const f = d.faces.find(f => f.value === String(this.pendingResult.roll.value)) || d.faces[0]; a.to = this.targetFor(f); }
            const base = a.to ? Q.Slerp(a.from, a.to, e) : a.from;
            const spin = Q.RotationAxis(a.axis, (1 - e) * a.turns * Math.PI * 2);
            d.root.rotationQuaternion = spin.multiply(base);
            d.root.position.y = Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p) * 0.5;
            d.root.scaling.setAll(1 + 0.25 * Math.sin(p * Math.PI));
            if (p >= 1 && !a.to) { a.from = d.root.rotationQuaternion.clone(); a.t0 = this.t; a.turns = 0.5; }   // waiting for the server: keep drifting slowly
        } else if (this.idle) {
            // Every die stands on its long axis while it idles; the roll animation above still
            // tumbles freely.
            const pitch = 0;
            const roll = 0;
            d.root.rotationQuaternion = Q.RotationYawPitchRoll(this.t * 0.9, pitch, roll);
            d.root.position.y = Math.sin(this.t * 2) * 0.05; d.root.scaling.setAll(1);
        } else { d.root.position.y = 0; d.root.scaling.setAll(1.1); }
    }
}
