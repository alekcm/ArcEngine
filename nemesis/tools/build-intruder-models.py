#!/usr/bin/env python3
"""Build the table miniatures of the base-game Intruders and of the Chytrids.

    python3 nemesis/tools/build-intruder-models.py [key ...]

Needs UnityPy, numpy, pillow, scipy, scikit-image, xatlas and fast-simplification (install them
outside the repository; the game itself stays dependency-free and only loads the results).

* larva / adult x3 / drone / queen - the sculpts supplied in Nemesis/Модельки/*.unity3d. Their only
  texture is a grey photo scan, so the paint job (dark chitin, bone blades, steel base) is laid over
  it here, in the manner of the painted Carnomorph and Voidseeder miniatures.
* stinkhorn / deathcap / chyQueen - the sculpts supplied in Nemesis/dlc/Хитриды. Unity stores a
  normal map with X in the ALPHA channel and a constant red one; it has to be repacked, otherwise
  every normal leans sideways and the figure falls apart into flat shards.
* crawler - the repository holds no sculpt of it, only its photo in the rulebook. It is modelled
  here as a distance field after that photo.
* carcass / sleeper - the dead Intruder on the deck and the one in the containment cell, modelled the
  same way as the Adult's body in two more poses. They have no deck base: they lie on the room's own.

Every model is written upright, facing +Z, in Unity's own handedness (UnityPy's OBJ export mirrors X).
"""
import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2]
SCULPTS = ROOT / 'Nemesis/Модельки'
CHYTRIDS = ROOT / 'Nemesis/dlc/Хитриды'
OUT = ROOT / 'nemesis/client/art/intruders/models'
OUT_CHY = ROOT / 'nemesis/client/art/chytrids/models'
SIZE = 2048

STEEL = ['#07090f', '#1b2536', '#3c4d66', '#8596ab']
BONE = ['#4a3a2c', '#a08a6a', '#d9cba6', '#fff6dc']

# key: bundle, yaw (degrees) that turns the face to +Z, table height, height of the deck base as a
# share of the figure, palette of the hide, palette of the soft parts (recesses and belly).
# The scenery of a sculpt is painted as steel: `props` are boxes (x0 y0 z0 x1 y1 z1) of wreckage,
# `scrap` is the height of loose plates on the deck, `limbs` are capsules (a, b, r) of living parts
# standing in either of them.
INTRUDERS = {
    'larva':  dict(file='larva',    yaw=90,  height=0.95, base=0.27, hide=['#2a1218', '#7d4a45', '#c79a82', '#f3dcc0'], soft=['#2b060c', '#7c1f26', '#c4574c', '#f0a58c']),
    'adult':  dict(file='adult 1',  yaw=90,  height=2.55, base=0.045, hide=['#04080d', '#1a3441', '#4b7381', '#c6ded6'], soft=['#1a0408', '#5e1720', '#a8423c', '#e6a184'],
                   props=[(-.52, 0, .08, -.24, 1.25, .46)], scrap=.33,
                   limbs=[((0, .13, .44), (-.05, .42, .25), .10), ((.02, .13, -.55), (.05, .35, -.42), .12), ((.05, .35, -.42), (.2, .6, -.1), .13)]),
    'adult2': dict(file='adult 2',  yaw=180, height=2.45, base=0.05, hide=['#04080d', '#1a3441', '#4b7381', '#c6ded6'], soft=['#1a0408', '#5e1720', '#a8423c', '#e6a184'],
                   props=[(.15, 0, .22, .46, .58, .5)], scrap=.31,
                   limbs=[((-.3, .12, -.42), (-.22, .22, -.53), .10), ((-.22, .22, -.55), (-.3, .5, 0), .14), ((.2, .12, .1), (.23, .3, -.1), .10), ((.23, .3, -.1), (.27, .6, .2), .11)]),
    'adult3': dict(file='adult 3',  yaw=0,   height=1.75, base=0.085, hide=['#04080d', '#1a3441', '#4b7381', '#c6ded6'], soft=['#1a0408', '#5e1720', '#a8423c', '#e6a184']),
    'drone':  dict(file='drone',    yaw=180, height=2.85, base=0.045, hide=['#0b0705', '#3d2616', '#80583a', '#dcb98c'], soft=['#170508', '#5e1a1c', '#a34a36', '#e2a37a']),
    'queen':  dict(file='Королева', yaw=180, height=3.6, base=0.075, hide=['#120a16', '#4c3f55', '#9c91a0', '#f0e8e0'], soft=['#1d040c', '#6d1626', '#b5434a', '#eda394'],
                   props=[(-.4, .8, -.45, .95, 1.22, .28), (.42, 0, -.36, .98, 1.6, .42), (-.95, 0, -.8, .75, .6, .8)]),
}
CHY = {
    'stinkhorn': dict(file='Отросток', height=1.7, yaw=0, scrap=.21, props=[(-.2, 0, -.62, .55, .38, -.3)],
                      limbs=[((-.27, .15, .24), (.04, .2, .36), .21), ((.04, .2, .36), (.17, .2, -.1), .20)]),
    'deathcap':  dict(file='Шляпка',   height=2.2, yaw=0, props=[(-.82, 0, -.32, -.38, 1.9, .05)]),
    'chyQueen':  dict(file='Королева', height=3.0, yaw=0),
}


# --- small helpers -------------------------------------------------------------------------------
def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def ramp(t, stops):
    """Gradient map: brightness 0..1 -> four paint tones."""
    xs = np.linspace(0, 1, len(stops))
    cs = np.stack([rgb(s) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, c]) for c in range(3)], -1).astype(np.float32)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, freq, seed=0):
    """Smooth value noise in space, 0..1."""
    grid = np.random.default_rng(seed).random((32, 32, 32), np.float32)
    return ndimage.map_coordinates(grid, ((p * freq + 7.3) % 32).T, order=1, mode='grid-wrap')


def turn(v, deg):
    a = np.radians(deg)
    x, y, z = v.T
    return np.stack([x * np.cos(a) + z * np.sin(a), y, z * np.cos(a) - x * np.sin(a)], 1)


def read_obj(text):
    v, vt, vn, f = [], [], [], []
    for line in text.splitlines():
        p = line.split()
        if not p:
            continue
        if p[0] == 'v': v.append(p[1:4])
        elif p[0] == 'vt': vt.append(p[1:3])
        elif p[0] == 'vn': vn.append(p[1:4])
        elif p[0] == 'f': f.append([int(t.split('/')[0]) - 1 for t in p[1:4]])
    return [np.array(v, np.float64), np.array(vt, np.float64), np.array(vn, np.float64), np.array(f)]


def load_bundle(path):
    """The largest mesh of a bundle with the mirroring of the OBJ export undone, and its textures."""
    import UnityPy
    env = UnityPy.load(str(path))
    meshes = [o.read() for o in env.objects if o.type.name == 'Mesh']
    v, vt, vn, f = read_obj(max(meshes, key=lambda m: m.m_VertexData.m_VertexCount).export())
    v[:, 0] *= -1; vn[:, 0] *= -1
    textures = {o.read().m_Name: o.read().image for o in env.objects if o.type.name == 'Texture2D'}
    return v, vt, vn, f[:, ::-1], textures


def seat(v, vn, yaw, height):
    v, vn = turn(v, yaw), turn(vn, yaw)
    k = height / np.ptp(v[:, 1])
    v = v * k
    v[:, 1] -= v[:, 1].min()
    return v, vn


def centre(v, y):
    """Put the deck base (everything below y) in the middle, not the bounding box of the claws."""
    low = v[v[:, 1] < y]
    v[:, [0, 2]] -= (low[:, [0, 2]].max(0) + low[:, [0, 2]].min(0)) / 2
    return v


def write_obj(path, v, vt, vn, f):
    out = io.StringIO()
    np.savetxt(out, v, 'v %.4f %.4f %.4f')
    np.savetxt(out, vt, 'vt %.5f %.5f')
    np.savetxt(out, vn, 'vn %.3f %.3f %.3f')
    i = f + 1
    np.savetxt(out, np.stack([i[:, 0]] * 3 + [i[:, 1]] * 3 + [i[:, 2]] * 3, 1), 'f %d/%d/%d %d/%d/%d %d/%d/%d')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text('# built by nemesis/tools/build-intruder-models.py\n' + out.getvalue(), encoding='utf-8')


def raster(vt, f, attrs, w, h):
    """Interpolate vertex attributes over the UV layout. Returns the coverage mask and the maps."""
    px = np.stack([vt[:, 0] * w - .5, (1 - vt[:, 1]) * h - .5], 1)
    mask = np.zeros((h, w), bool)
    out = np.zeros((h, w, attrs.shape[1]), np.float32)
    for tri in f:
        a, b, c = px[tri]
        lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0)
        hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int), [w - 1, h - 1])
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-12 or (hi < lo).any():
            continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
        u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d
        t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d
        e = 1e-3
        ok = (u >= -e) & (t >= -e) & (u + t <= 1 + e)
        yy, xx = y[ok], x[ok]
        uu, tt = u[ok][:, None], t[ok][:, None]
        out[yy, xx] = attrs[tri[0]] * (1 - uu - tt) + attrs[tri[1]] * uu + attrs[tri[2]] * tt
        mask[yy, xx] = True
    return mask, out


def bleed(img, mask):
    """Extend the islands into the empty texels, so mipmaps do not pull a dark seam in."""
    idx = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True)
    return img[idx[0], idx[1]]


def surface(v, f, n):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(1)
    t = rng.choice(len(f), n, p=area / area.sum())
    r = rng.random((n, 2)); r[r.sum(1) > 1] = 1 - r[r.sum(1) > 1]
    return a[t] + (b - a)[t] * r[:, :1] + (c - a)[t] * r[:, 1:], area.sum()


def occlusion(v, vn, f, dirs=96, res=220):
    """Ambient occlusion per vertex: how much of the sky each one sees."""
    pts, _ = surface(v, f, 500000)
    size = np.ptp(v, 0).max() * 1.05
    i = np.arange(dirs) + .5
    y = 1 - 1.75 * i / dirs
    a = i * 2.399963
    r = np.sqrt(1 - y * y)
    lit = np.zeros(len(v)); total = np.full(len(v), 1e-6)
    for d in np.stack([np.cos(a) * r, y, np.sin(a) * r], 1):
        s = np.cross(d, [0, 0, 1.0] if abs(d[2]) < .9 else [1.0, 0, 0]); s /= np.linalg.norm(s)
        basis = np.stack([s, np.cross(d, s)], 1)
        def cell(p):
            q = np.clip(((p @ basis - v.mean(0) @ basis) / size + .5) * res, 0, res - 1).astype(int)
            return q[:, 0] * res + q[:, 1]
        depth = np.full(res * res, -np.inf)
        np.maximum.at(depth, cell(pts), pts @ d)
        w = np.maximum(vn @ d, 0) * (1.0 if d[1] > 0 else .5)
        lit += w * ((v + vn * size * .008) @ d > depth[cell(v)] - size * .012)
        total += w
    return lit / total


def extremity(v, f, radius):
    """1 on thin tips (blades, claws, spines), 0 on the body: how little surface lies around."""
    pts, area = surface(v, f, 60000)
    tree = cKDTree(pts)
    share = np.array([len(x) for x in tree.query_ball_point(v, radius)]) * area / 60000
    return share / (np.pi * radius ** 2)


def detail(tex, blur=40):
    """The scan's own relief, levelled: local contrast without its large bright and dark areas."""
    g = np.asarray(tex.convert('L').resize((SIZE, SIZE)), np.float32) / 255
    low = ndimage.gaussian_filter(g, blur)
    dev = np.sqrt(ndimage.gaussian_filter((g - low) ** 2, blur)) + .04
    return np.clip(.5 + (g - low) / dev * .2, 0, 1), g


def save_jpg(path, img, quality=84):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(path, quality=quality)


# --- base-game Intruders -------------------------------------------------------------------------
def build_intruder(key):
    c = INTRUDERS[key]
    v, vt, vn, f, textures = load_bundle(SCULPTS / (c['file'] + '.unity3d'))
    v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)            # the bundles are Z-up
    vn = np.stack([vn[:, 0], vn[:, 2], -vn[:, 1]], 1)
    v, vn = seat(v, vn, c['yaw'], c['height'])
    deck = c['base'] * c['height']
    v = centre(v, deck)
    write_obj(OUT / (key + '.obj'), v, vt, vn, f)

    ao = occlusion(v, vn, f)
    thin = extremity(v, f, c['height'] * .1)
    mask, m = raster(vt, f, np.concatenate([v, vn, ao[:, None], thin[:, None]], 1), SIZE, SIZE)
    relief, grey = detail(next(iter(textures.values())))
    p, n, ao, thin = m[mask][:, :3], m[mask][:, 3:6], m[mask][:, 6], m[mask][:, 7]
    g, raw = relief[mask], grey[mask]
    tone = np.clip(.50 * g + .30 * raw + .34 * ao - .12, 0, 1)
    rgbmap = paint_intruder(key, c, p, n, ao, thin, g, raw, tone, deck)
    img = np.zeros((SIZE, SIZE, 3), np.float32)
    img[mask] = rgbmap
    save_jpg(OUT / (key + '.jpg'), bleed(img, mask))


def scenery(c, p, deck):
    """1 where the sculpt shows the deck, wreckage or plates, 0 on the creature."""
    s = step(deck * 1.12, deck * .98, p[:, 1])
    e = .015
    for x0, y0, z0, x1, y1, z1 in c.get('props', []):
        inside = np.minimum.reduce([p[:, 0] - x0, x1 - p[:, 0], p[:, 1] - y0, y1 - p[:, 1], p[:, 2] - z0, z1 - p[:, 2]])
        s = np.maximum(s, step(-e, e, inside))
    if 'scrap' in c:
        low = step(c['scrap'] + e, c['scrap'] - e, p[:, 1])
        for a, b, r in c['limbs']:
            a, b = np.array(a), np.array(b)
            t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
            low = np.minimum(low, step(r - e, r + e, np.linalg.norm(p - a - t[:, None] * (b - a), axis=1)))
        s = np.maximum(s, low)
    return s


def paint_intruder(key, c, p, n, ao, thin, g, raw, tone, deck):
    H = c['height']
    # painted miniatures exaggerate the relief: dark wash in the grooves, dry-brushed edges
    tone = np.clip(tone + (g - .5) * .55, 0, 1)
    hide, soft, bone = (ramp(tone, x) for x in (c['hide'], c['soft'], BONE))
    steel = ramp(np.clip(tone * .85 - .06, 0, 1), STEEL)
    # soft tissue shows in the recesses and on the underside, broken up by noise
    k = step(.66, .30, ao) * .85 + step(-.1, -.8, n[:, 1]) * .35
    k = np.clip(k * (.55 + .9 * noise(p / H, 14, 3)), 0, .92)[:, None]
    col = hide * (1 - k) + soft * k
    # blades, claws and spines run out into bone
    b = (step(.95, .5, thin) * step(deck * 1.05, deck * 1.6, p[:, 1]))[:, None]
    col = col * (1 - b) + bone * b
    s = scenery(c, p, deck)[:, None]
    return col * (1 - s) + steel * s


# --- a deck base for the figures whose own base is missing ---------------------------------------
BASE = 512                      # texels of the base; it takes a column to the right of the figure


def deck_relief(u):
    """Perforated deck plates with two seams, as cast on the supplied minis. u is -1..1 on the disc."""
    x, z = u[..., 0], u[..., 1]
    r = np.hypot(x, z)
    cell = 1 / 17
    hx, hz = (x / cell) % 1 - .5, (z / cell) % 1 - .5
    h = 1 - .75 * step(.36, .22, np.hypot(hx, hz)) * step(.93, .90, r)
    for d in (np.abs(x), np.abs(z)):
        h = np.where(d < .055, 1, h)
        h -= .8 * step(.016, .006, d)
    return h * step(1.0, .965, r)


def deck_base(radius, top, sides=48):
    """Disc: positions, normals, UVs inside its own square, faces. A bevel catches the light."""
    a = np.arange(sides + 1) * 2 * np.pi / sides
    ring = np.stack([np.cos(a), np.sin(a)], 1)
    v, n, t = [np.zeros((1, 3)) + [0, top, 0]], [np.array([[0, 1.0, 0]])], [np.array([[.5, .56]])]
    for r, y, nr, ny, tr in [(.97, top, .2, 1, .97), (1, top * .75, 1, .35, 1), (1, 0, 1, 0, 1.12)]:
        k = np.full((sides + 1, 1), 1.0)
        v.append(np.concatenate([ring[:, :1] * r * radius, k * y, ring[:, 1:] * r * radius], 1))
        n.append(np.concatenate([ring[:, :1] * nr, k * ny, ring[:, 1:] * nr], 1) / np.hypot(nr, ny))
        t.append(ring * tr * .39 + [.5, .56])
    f = []
    for i in range(sides):
        f.append((0, 1 + i, 2 + i))
        for q in range(2):
            p0, p1 = 1 + q * (sides + 1) + i, 1 + (q + 1) * (sides + 1) + i
            f += [(p0, p1, p0 + 1), (p1, p1 + 1, p0 + 1)]
    return np.concatenate(v), np.concatenate(t), np.concatenate(n), np.array(f)


def outward(v, vn, f):
    """Wind the faces the way Unity and Babylon expect: against the geometric normal."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    same = (np.cross(b - a, c - a) * vn[f].mean(1)).sum(1).mean() > 0
    return f[:, ::-1] if same else f


def join(body, base):
    """One mesh out of the figure and its base; the atlas is SIZE + BASE wide."""
    w = SIZE + BASE
    v, vt, vn, f = body
    bv, bt, bn, bf = base
    vt = np.stack([vt[:, 0] * SIZE / w, vt[:, 1]], 1)
    bt = np.stack([(SIZE + bt[:, 0] * BASE) / w, 1 - (1 - bt[:, 1]) * BASE / SIZE], 1)
    return np.concatenate([v, bv]), np.concatenate([vt, bt]), np.concatenate([vn, bn]), np.concatenate([f, outward(bv, bn, bf) + len(v)])


def base_uv_disc():
    """Disc coordinates (-1..1) of every texel of the base square."""
    x, y = np.meshgrid((np.arange(BASE) + .5) / BASE, 1 - (np.arange(BASE) + .5) / BASE)
    return np.stack([(x - .5) / .39, (y - .56) / .39], -1)


def normal_map(h, strength):
    """Tangent-space normals of a height map (V grows upwards)."""
    dy, dx = np.gradient(h)
    n = np.stack([-dx * strength, dy * strength, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True) * 127.5 + 127.5


# --- Chytrids ------------------------------------------------------------------------------------
FUNGUS = [['#07140b', '#24562c', '#5f9a3f', '#cfe08c'], ['#0c1408', '#46591d', '#94a03a', '#ece49a']]


def build_chytrid(key):
    c = CHY[key]
    import UnityPy
    v, vt, vn, f, textures = load_bundle(CHYTRIDS / (c['file'] + '.unity3d'))
    env = UnityPy.load(str(CHYTRIDS / (c['file'] + '.unity3d')))
    stand = [m for m in (o.read() for o in env.objects if o.type.name == 'Mesh') if 'Base' in m.m_Name and m.m_VertexData.m_VertexCount < 2000][0]
    sv = read_obj(stand.export())[0]
    k = c['height'] / np.ptp(v[:, 1])
    radius = np.ptp(sv[:, 0]) / 2 * k
    sv[:, 0] *= -1
    v = v - [(sv[:, 0].max() + sv[:, 0].min()) / 2, v[:, 1].min(), (sv[:, 2].max() + sv[:, 2].min()) / 2]
    v, vn = turn(v * k, c['yaw']), turn(vn, c['yaw'])
    top = .1
    v[:, 1] += top * .85
    mesh = join((v, vt, vn, f), deck_base(radius, top))
    write_obj(OUT_CHY / (key + '.obj'), *mesh)

    # Unity's DXT5nm layout: X is in alpha, Y in green, Z is implied
    nm = np.asarray(next(t for n, t in textures.items() if 'NMap' in n).convert('RGBA'), np.float32)
    nx, ny = nm[..., 3] / 127.5 - 1, nm[..., 1] / 127.5 - 1
    nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
    # the relief for the wash: grooves and edges are where the normals diverge
    rough = np.gradient(nx, axis=1) - np.gradient(ny, axis=0)
    fine = ndimage.gaussian_filter(rough, 1.2) * 5 + ndimage.gaussian_filter(rough, 5) * 14
    ao = occlusion(v, vn, f)
    thin = extremity(v, f, c['height'] * .06)
    mask, m = raster(vt, f, np.concatenate([v, vn, ao[:, None], thin[:, None]], 1), SIZE, SIZE)
    p, n, ao, thin = m[mask][:, :3], m[mask][:, 3:6], m[mask][:, 6], m[mask][:, 7]
    g = np.clip(fine[mask], -.5, .5)
    tone = np.clip(.02 + .60 * ao + .42 * g + .12 * p[:, 1] / c['height'], 0, 1)
    mix = step(.35, .68, .6 * noise(p / c['height'], 7, 5) + .4 * noise(p / c['height'], 19, 6))
    mix = np.clip(mix * .38 + step(.75, .35, thin) * .8, 0, 1)[:, None]
    col = ramp(tone, FUNGUS[0]) * (1 - mix) + ramp(tone, FUNGUS[1]) * mix
    s = (scenery(c, p, 0.0001) * (.55 + .45 * step(.35, .55, noise(p / c['height'], 11, 7))))[:, None]
    col = col * (1 - s) + ramp(tone * .8, STEEL) * s
    body = np.zeros((SIZE, SIZE, 3), np.float32); body[mask] = col

    # the mycelium leaves the figure and spreads over the deck plates
    u = base_uv_disc()
    plate = deck_relief(u)
    xz = u.reshape(-1, 2) * radius
    foot = v[v[:, 1] < top + c['height'] * .07][:, [0, 2]]
    away = cKDTree(foot).query(xz)[0].reshape(BASE, BASE) / radius
    q = np.concatenate([xz[:, :1], np.zeros((len(xz), 1)), xz[:, 1:]], 1) / radius
    lumps = (.5 * noise(q, 5, 8) + .3 * noise(q, 13, 9) + .2 * noise(q, 29, 10)).reshape(BASE, BASE)
    growth = step(-.03, .05, lumps - .30 - away * 1.15)
    height = plate * .5 * (1 - growth) + growth * (.8 + lumps * 1.6)
    steel = ramp(np.clip(.16 + plate * .30, 0, 1), STEEL)
    moss = ramp(np.clip(lumps * 1.5 - .35, 0, 1), FUNGUS[0])
    deck = steel * (1 - growth[..., None]) + moss * growth[..., None]

    atlas = np.zeros((SIZE, SIZE + BASE, 3), np.float32); normal = np.zeros_like(atlas) + [127.5, 127.5, 255]
    atlas[:, :SIZE] = bleed(body, mask); atlas[:BASE, SIZE:] = deck
    normal[:, :SIZE] = np.stack([nx, ny, nz], -1) * 127.5 + 127.5; normal[:BASE, SIZE:] = normal_map(height, 5)
    save_jpg(OUT_CHY / (key + '.jpg'), atlas); save_jpg(OUT_CHY / (key + '-normal.jpg'), normal, 88)


# --- the crawler ---------------------------------------------------------------------------------
class Field:
    """A signed distance grid that grows by smooth unions of round cones."""
    def __init__(self, lo, hi, cell):
        self.lo, self.cell = np.array(lo, float), cell
        self.n = np.ceil((np.array(hi) - lo) / cell).astype(int)
        self.d = np.full(self.n, .2, np.float32)
        self.smooth = []                    # (centre, axes) of the domes that carry no sinew
        self.bone = []                      # (path, reach) of blades that run out into bone

    def cone(self, a, b, ra, rb, k=.03, flat=None, squash=1.0):
        """Capsule from a to b; `flat` is the direction in which it is thinned by `squash`."""
        a, b = np.array(a, float), np.array(b, float)
        pad = max(ra, rb) + k + .02
        i0 = np.maximum(((np.minimum(a, b) - pad - self.lo) / self.cell).astype(int), 0)
        i1 = np.minimum(((np.maximum(a, b) + pad - self.lo) / self.cell).astype(int) + 1, self.n)
        s = tuple(slice(x, y) for x, y in zip(i0, i1))
        p = np.stack(np.meshgrid(*[np.arange(x, y) * self.cell + l for x, y, l in zip(i0, i1, self.lo)], indexing='ij'), -1)
        ab = b - a
        t = np.clip((p - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
        q = p - a - t[..., None] * ab
        if flat is not None:
            w = np.array(flat, float); w /= np.linalg.norm(w)
            q = q + (q @ w)[..., None] * w * (1 / squash - 1)
        d = np.linalg.norm(q, axis=-1) - (ra + (rb - ra) * t)
        if flat is not None:
            d = d * (.5 + .5 * squash)
        old = self.d[s]
        h = np.clip(.5 + .5 * (old - d) / k, 0, 1)
        self.d[s] = old * (1 - h) + d * h - k * h * (1 - h)

    def curve(self, pts, radii, k=.02, flat=None, squash=1.0, n=14, strands=0):
        """Tapering tube through control points; `strands` lays that many sinews along it."""
        pts = np.array(pts, float); x = np.arange(len(pts))
        from scipy.interpolate import PchipInterpolator, CubicSpline
        t = np.linspace(0, len(pts) - 1, n)
        q, r = CubicSpline(x, pts)(t), PchipInterpolator(x, radii)(t)
        core = .84 if strands else 1.0
        for i in range(n - 1):
            self.cone(q[i], q[i + 1], r[i] * core, r[i + 1] * core, k, flat, squash)
        axis = np.gradient(q, axis=0); axis /= np.linalg.norm(axis, axis=1, keepdims=True) + 1e-9
        side = np.cross(axis, [.31, .22, .92]); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        for j in range(strands):
            a = j * 2 * np.pi / strands + t * .35
            w = q + (side * np.cos(a)[:, None] + np.cross(axis, side) * np.sin(a)[:, None]) * r[:, None] * .84
            swell = .42 * r * (.35 + .65 * np.sin(np.pi * np.linspace(.08, .92, n)))
            for i in range(n - 1):
                self.cone(w[i], w[i + 1], swell[i], swell[i + 1], .004)
        return q, r


def sculpt_crawler():
    F = Field([-.95, .04, -1.0], [1.35, 1.3, 1.0], .0055)
    T = .1
    # trunk: pressed to the deck, the chest higher than the pelvis
    F.curve([(0, .30, -.50), (0, .37, -.28), (0, .47, -.02), (0, .53, .20)], [.10, .125, .15, .14], .05)
    F.cone((-.10, .29, -.42), (.10, .29, -.42), .105, .105, .06)                       # pelvis
    F.cone((-.17, .50, .16), (.17, .50, .16), .10, .10, .06)                           # shoulders
    for i in range(6):                                                                 # ribs
        z, y = .15 - i * .072, .47 - i * .026
        for s in (-1, 1):
            w = np.interp(z, [-.28, -.02, .20], [.125, .15, .14])
            F.curve([(s * .04, y + w * .92, z), (s * w * .98, y + .03, z + .012), (s * w * .80, y - .10, z + .05)], [.013, .024, .012], .007, n=8)
    for s in (-1, 1):                                                                  # shoulder blades, loins, collar
        F.curve([(s * .06, .66, .20), (s * .12, .655, .08), (s * .15, .58, -.06)], [.02, .046, .010], .010, n=8)
        F.curve([(s * .05, .47, -.24), (s * .10, .44, -.36), (s * .13, .36, -.46)], [.018, .042, .016], .010, n=8)
        F.curve([(s * .04, .66, .24), (s * .12, .62, .26), (s * .16, .53, .25)], [.018, .026, .014], .008, n=7)
    for i in range(11):                                                                # spine plates
        t = i / 10
        z = .24 - t * .76
        y = np.interp(z, [-.52, -.28, -.02, .24], [.40, .49, .615, .66])
        F.cone((0, y - .03, z + .015), (0, y + .045 + .02 * (i % 2), z - .04), .034, .008, .012)
        for s in (-1, 1):
            F.cone((s * .055, y - .03, z), (s * .085, y + .012, z - .02), .026, .010, .014)
    # head: a long smooth dome carried low, the jaw tucked under it
    F.curve([(0, .55, .22), (0, .56, .34), (0, .535, .46)], [.085, .075, .07], .04)
    F.curve([(0, .735, .27), (0, .725, .42), (0, .645, .58), (0, .555, .66)], [.085, .118, .108, .062], .03, n=12)
    for s in (-1, 1):
        F.curve([(s * .075, .67, .40), (s * .085, .60, .52), (s * .045, .53, .645)], [.03, .028, .016], .018, n=7)
    F.curve([(0, .55, .46), (0, .495, .56), (0, .475, .65)], [.055, .045, .022], .018, n=6)
    for s in (-1, 1):                                                                  # rim of the dome and brow ridges
        F.curve([(s * .070, .69, .235), (s * .112, .685, .36), (s * .104, .635, .50), (s * .055, .565, .635)], [.010, .016, .016, .008], .006, n=12)
        F.curve([(s * .030, .80, .24), (s * .045, .838, .36), (s * .040, .775, .54)], [.004, .010, .003], .008, n=10)
    for i in range(4):
        for s in (-1, 1):
            x, z = s * (.045 - i * .008), .555 + i * .034
            F.cone((x, .53 - i * .008, z), (x, .497 - i * .008, z + .004), .009, .003, .005)

    def scythe(sh, el, wr, tip, up, r=1.0):
        """Arm that ends in a blade: sinewy upper arm, bladed forearm."""
        sh, el, wr = (np.array(x, float) for x in (sh, el, wr))
        F.curve([sh, (sh * .55 + el * .45) + [0, .015, 0], el], [.07 * r, .062 * r, .04 * r], .03, n=9, strands=7)
        F.cone(el, el, .053 * r, .053 * r, .02)
        F.curve([el, (el * .6 + wr * .4) + np.array(up) * .03, wr], [.044 * r, .058 * r, .036 * r], .022, n=9, strands=6)
        F.cone(wr, wr, .046 * r, .046 * r, .015)
        spur = wr + (wr - np.array(tip[0])) * .55
        F.cone(wr, spur, .034 * r, .005, .015)
        side = np.cross(np.array(tip[0]) - wr, np.array(tip[-1]) - np.array(tip[0])); side = side / (np.linalg.norm(side) + 1e-9)
        F.curve([wr, *tip], [.05 * r] + list(np.linspace(.082, .006, len(tip)) * r), .012, side, .30, n=18)
        back = np.array([wr, *tip])
        lift = np.cross(side, np.gradient(back, axis=0)); lift /= np.linalg.norm(lift, axis=1, keepdims=True) + 1e-9
        for o, w in ((.050, .017), (-.012, .010)):                                     # the thick back of the blade and a rib
            F.curve(back + lift * o * np.linspace(1, .1, len(back))[:, None] * r, np.linspace(w, .003, len(back)) * r, .008, n=18)

    # the raised scythe arches over the right side, the other one lies along the edge of the deck
    scythe((.18, .53, .17), (.40, .80, .02), (.80, .98, .16), [(.98, .84, .28), (1.09, .60, .40), (1.10, .33, .50)], (0, 1, 0), 1.12)
    scythe((-.18, .53, .17), (-.50, .60, .16), (-.60, T + .06, .30), [(-.42, T + .055, .52), (-.20, T + .05, .66), (.06, T + .03, .74)], (-1, 0, 0), 1.0)
    # the second, walking pair: sharp elbows, clawed hands on the plates
    for s, hz, hx in ((1, .46, .36), (-1, .30, .30)):
        el, wr = (s * .36, .50, .20 if s > 0 else -.02), (s * hx, T + .055, hz)
        F.curve([(s * .14, .44, .12), (s * .27, .48, .13), el], [.055, .048, .032], .025, n=8, strands=6)
        F.cone(el, (s * .42, .60, el[2] - .06), .032, .006, .015)
        F.curve([el, (s * (.36 + hx) / 2 + s * .02, .31, (el[2] + hz) / 2), wr], [.034, .041, .026], .018, n=8, strands=5)
        for j in (-1, 0, 1):
            F.curve([wr, (wr[0] + j * .045, T + .05, hz + .06), (wr[0] + j * .075, T + .005, hz + .15 - abs(j) * .03)], [.022, .018, .005], .01, n=6)
    # hind legs folded beside the pelvis, knees above the back
    for s in (-1, 1):
        hip, knee, heel = (s * .12, .30, -.40), (s * .37, .47, -.20), (s * .36, T + .10, -.48)
        F.curve([hip, (s * .26, .42, -.31), knee], [.085, .088, .048], .035, n=9, strands=8)
        F.cone(knee, (s * .41, .57, -.16), .038, .006, .018)
        for i in range(4):
            F.cone((s * (.21 + i * .04), .49 - .004 * i, -.35 + i * .04), (s * (.215 + i * .042), .53, -.36 + i * .04), .018, .009, .01)
        F.curve([knee, (s * .39, .31, -.37), heel], [.046, .045, .028], .02, n=8, strands=6)
        F.curve([heel, (s * .37, T + .035, -.38), (s * .37, T + .03, -.26)], [.03, .027, .022], .016, n=6)
        for j in (-1, 0, 1):
            F.cone((s * .37 + j * .02, T + .035, -.27), (s * .37 + j * .055, T + .003, -.16), .017, .005, .008)
        # twin tails: beaded, spilling over the rear edge and ending in a spike
        q, r = F.curve([(s * .06, .32, -.48), (s * .14, .24, -.62), (s * .27, T + .10, -.72), (s * .30, T + .22, -.86)], [.06, .05, .04, .03], .014, n=11)
        for i in range(1, 11):
            F.cone(q[i], q[i] + (q[i] - q[i - 1]) * .35, r[i] * 1.32, r[i] * .7, .008)
            F.cone(q[i], q[i] + [0, r[i] * 2.1, 0], r[i] * .5, .004, .008)
        F.curve([q[-1], (s * .28, T + .36, -.90), (s * .20, T + .50, -.88)], [.036, .034, .004], .01, (1, 0, .3), .5, n=8)
    F.smooth.append((np.array([0, .72, .44]), np.eye(3)))
    return F

# --- the dead and the sleeping one ---------------------------------------------------------------
def head(F, rot, at, gape=0.0):
    """The Adult's long dome. Its own frame looks along +Z with the crown up; `rot` holds the frame's
    axes as columns, `at` is the nape, `gape` drops the jaw."""
    rot, at = np.array(rot, float), np.array(at, float)
    def w(pts):
        return np.array(pts, float) @ rot.T + at
    F.curve(w([(0, .115, .02), (0, .115, .17), (0, .03, .34), (0, -.065, .43)]), [.095, .122, .108, .058], .03, n=12)
    F.curve(w([(0, -.06, -.02), (0, -.055, .10), (0, -.08, .24)]), [.085, .075, .06], .04)
    for s in (-1, 1):
        F.curve(w([(s * .075, .05, .15), (s * .085, -.02, .28), (s * .045, -.085, .41)]), [.03, .028, .016], .018, n=7)
        F.curve(w([(s * .070, .07, 0), (s * .112, .065, .12), (s * .104, .015, .26), (s * .055, -.055, .40)]), [.010, .017, .017, .008], .006, n=12)
        F.curve(w([(s * .030, .18, .01), (s * .045, .222, .12), (s * .040, .165, .30)]), [.004, .010, .003], .008, n=10)
    F.curve(w([(0, -.07, .22), (0, -.12 - gape * .5, .33), (0, -.14 - gape, .42)]), [.058, .045, .022], .018, n=6)
    for i in range(5):
        for s in (-1, 1):
            z = .30 + i * .03
            x = s * (.048 - i * .006)
            F.cone(*w([(x, -.085, z), (x, -.13, z + .006)]), .011, .003, .005)
            F.cone(*w([(x, -.125 - gape * (.45 + i * .14), z), (x, -.085 - gape * (.45 + i * .14), z + .006)]), .010, .003, .005)
    F.smooth.append((w([(0, .10, .18)])[0], rot))


def blade(F, wr, pts, side, r=1.0):
    """The scythe of a forearm: a flat curved blade with a thick back and a spur behind the wrist."""
    path = np.array([wr, *pts], float)
    side = np.array(side, float); side /= np.linalg.norm(side)
    F.cone(path[0], path[0] + (path[0] - path[1]) * .5, .034 * r, .005, .015)
    q, w = F.curve(path, [.05 * r] + list(np.linspace(.082, .006, len(pts)) * r), .012, side, .30, n=18)
    F.bone.append((q, w * 1.15 + .012))
    back = np.cross(side, np.gradient(path, axis=0)); back /= np.linalg.norm(back, axis=1, keepdims=True) + 1e-9
    for o, w in ((.050, .017), (-.012, .010)):
        F.curve(path + back * o * np.linspace(1, .1, len(path))[:, None] * r, np.linspace(w, .003, len(path)) * r, .008, n=18)


def limb(F, a, b, c, r, spur=None):
    """Two sinewy segments with a knob, and an optional thorn, on the joint."""
    a, b, c = (np.array(x, float) for x in (a, b, c))
    F.curve([a, a * .5 + b * .5 + [0, .02, 0], b], [r, r * .95, r * .58], .03, n=9, strands=7)
    F.cone(b, b, r * .74, r * .74, .02)
    F.curve([b, b * .55 + c * .45 + [0, .012, 0], c], [r * .60, r * .74, r * .46], .02, n=9, strands=6)
    if spur is not None:
        F.cone(b, b + np.array(spur, float), r * .5, .006, .015)


def claws(F, wr, way, spread, r=.022, drop=0.0):
    """Three hooked fingers; `way` is where they point, `spread` lies across the palm."""
    wr, way, spread = (np.array(x, float) for x in (wr, way, spread))
    for j in (-1, 0, 1):
        F.curve([wr, wr + way * .5 + spread * j * .7 + [0, .015, 0], wr + way * (1 - .12 * abs(j)) + spread * j + [0, -drop, 0]], [r, r * .85, r * .22], .01, n=7)


def tail(F, pts, radii, n=14, spike=None):
    """Beaded tail; the last bead carries a flat spike."""
    q, r = F.curve(pts, radii, .014, n=n)
    for i in range(1, n):
        F.cone(q[i], q[i] + (q[i] - q[i - 1]) * .35, r[i] * 1.32, r[i] * .7, .008)
        F.cone(q[i], q[i] + [0, r[i] * 2.0, 0], r[i] * .5, .004, .008)
    if spike is not None:
        q, w = F.curve([q[-1], *spike], [r[-1] * 1.1, r[-1] * 1.15, .004], .01, (0, 1, 0), .5, n=8)
        F.bone.append((q, w * 1.15 + .012))


def puddle(F, blots):
    """What has run out of it: flat drops (x, z, radius) grown together, a finger thick."""
    for x, z, r in blots:
        F.cone((x, 0, z), (x + .01, 0, z), r, r, .02, (0, 1, 0), .022 / r)


def sculpt_carcass():
    """A dead Adult on its back: the rib cage burst open, limbs thrown out, the head rolled aside.
    It lies along Z, head first, and stays low so that it never hides the figures behind it."""
    F = Field([-1.0, -.02, -1.45], [1.05, .75, 1.15], .0055)
    # what is left of the trunk: a trough of flesh between the ribs
    F.curve([(0, .15, -.46), (0, .15, -.24), (0, .13, .02), (0, .15, .26)], [.105, .11, .12, .10], .05)
    F.cone((-.11, .15, -.42), (.11, .15, -.42), .10, .10, .05)
    F.cone((-.17, .16, .24), (.17, .16, .24), .095, .095, .05)
    rng = np.random.default_rng(4)
    for i in range(15):                                                                # innards
        x, z = rng.uniform(-.08, .08), rng.uniform(-.24, .20)
        F.cone((x, .235, z), (x + rng.uniform(-.05, .05), .25, z + rng.uniform(-.07, .07)), .042, .034, .008)
    F.curve([(.03, .27, -.10), (.16, .30, -.16), (.29, .16, -.20), (.36, .045, -.12), (.46, .035, -.17)], [.026, .028, .026, .028, .016], .008, n=16)
    for i in range(7):                                                                 # ribs, some of them snapped
        z = .22 - i * .075
        w = np.interp(i, [0, 2, 6], [.20, .245, .16])
        for s in (-1, 1):
            cut = (i, s) in ((2, 1), (3, 1), (5, -1))
            pts = [(s * .06, .10, z), (s * w, .17, z + .01), (s * w * 1.06, .33, z + .03), (s * w * .62, .47 - i * .012, z + .06)]
            F.curve(pts[:3] if cut else pts, [.026, .030, .012] if cut else [.026, .030, .024, .006], .010, n=12)
    for s in (-1, 1):                                                                  # torn plates of the chest folded outwards
        F.curve([(s * .22, .27, .20), (s * .33, .30, .06), (s * .32, .22, -.12)], [.03, .07, .02], .015, (s, .9, 0), .30, n=9)
    # head rolled on its cheek, so that the long profile and the open jaw show from above
    ang = np.radians(26)
    fwd = np.array([np.sin(ang), -.03, np.cos(ang)]); fwd /= np.linalg.norm(fwd)
    crown = np.cross(fwd, [0.0, 1, .1]); crown /= np.linalg.norm(crown)               # towards -X
    crown = crown + [0, .30, 0]; crown -= fwd * (crown @ fwd); crown /= np.linalg.norm(crown)
    side = np.cross(crown, fwd)
    F.curve([(0, .16, .22), (.03, .16, .34), (.075, .155, .44)], [.085, .07, .075], .04, n=8, strands=6)
    head(F, np.stack([side, crown, fwd], 1), (.075, .155, .44), .10)
    # scythes: one flung out flat, the other arm bent over the head end
    limb(F, (.20, .18, .22), (.50, .15, .10), (.66, .09, .36), .066, (.10, .02, -.08))
    blade(F, (.66, .09, .36), [(.76, .075, .54), (.74, .06, .78), (.60, .045, .98)], (0, 1, .05))
    limb(F, (-.20, .18, .22), (-.44, .30, .34), (-.62, .10, .12), .066, (-.03, .11, .05))
    blade(F, (-.62, .10, .12), [(-.74, .08, -.06), (-.78, .06, -.30), (-.68, .045, -.52)], (0, 1, .05))
    # the small arms have curled up over the chest, as a dead insect's do
    limb(F, (.15, .22, .14), (.30, .44, .16), (.17, .55, .04), .042, (.06, .05, .03))
    claws(F, (.17, .55, .04), (-.12, -.04, -.03), (.0, .02, .05), .021, .05)
    limb(F, (-.15, .20, .10), (-.36, .22, -.02), (-.42, .06, -.22), .042, (-.06, .05, .02))
    claws(F, (-.42, .06, -.22), (-.02, -.01, -.15), (.055, 0, 0), .021, .02)
    # hind legs: one knee still up, the other leg stretched on the deck
    limb(F, (.12, .17, -.44), (.36, .40, -.56), (.44, .08, -.80), .078, (.05, .10, .02))
    F.curve([(.44, .08, -.80), (.52, .06, -.92), (.55, .04, -1.0)], [.034, .028, .024], .015, n=6)
    claws(F, (.55, .04, -1.0), (.05, -.01, -.12), (.05, 0, .01), .02)
    limb(F, (-.12, .16, -.44), (-.36, .13, -.66), (-.32, .06, -.98), .078, (-.09, .05, .0))
    F.curve([(-.32, .06, -.98), (-.36, .05, -1.10), (-.41, .04, -1.17)], [.034, .028, .024], .015, n=6)
    claws(F, (-.41, .04, -1.17), (-.08, -.01, -.10), (.04, 0, -.03), .02)
    tail(F, [(.05, .13, -.50), (.09, .07, -.72), (.02, .055, -.94), (.14, .05, -1.14)], [.062, .05, .04, .028], spike=[(.22, .045, -1.22), (.34, .03, -1.27)])
    tail(F, [(-.05, .13, -.50), (-.08, .07, -.68), (-.16, .055, -.86), (-.10, .05, -1.08)], [.062, .05, .04, .028], spike=[(-.08, .045, -1.20), (-.13, .03, -1.33)])
    puddle(F, [(.05, .05, .34), (.30, -.10, .26), (.46, -.18, .20), (-.24, -.02, .22), (-.10, -.34, .22), (.28, .26, .20), (.40, .52, .12), (.66, -.32, .07), (.80, -.20, .045), (-.52, -.12, .10), (-.30, .52, .06)])
    F.d = np.maximum(F.d, -(np.arange(F.n[1]) * F.cell + F.lo[1])[None, :, None]).astype(np.float32)
    return F


def sculpt_sleeper():
    """An Adult asleep in the containment cell: curled into a ring, the dome on its own hips, the
    scythes folded along the back and the twin tails wrapped around everything."""
    F = Field([-1.08, -.02, -1.08], [1.08, .95, 1.08], .0055)
    def at(deg, r, y):
        return np.array([r * np.cos(np.radians(deg)), y, r * np.sin(np.radians(deg))])
    ring = [at(238, .46, .26), at(272, .50, .33), at(308, .52, .40), at(345, .52, .44), at(22, .48, .42)]
    q, r = F.curve(ring, [.155, .145, .165, .195, .175], .05, n=16)
    F.cone(at(14, .34, .40), at(14, .66, .40), .13, .13, .07)                          # shoulders
    F.cone(at(240, .34, .24), at(240, .60, .24), .13, .13, .07)                        # hips
    for deg in range(292, 377, 13):                                                    # ribs down both flanks
        c, w = at(deg, .52, np.interp(deg, [290, 345, 376], [.37, .44, .43])), np.interp(deg, [290, 345, 376], [.165, .20, .185])
        out = at(deg, 1, 0)
        for s in (-1, 1):
            F.curve([c + [0, w * .9, 0] + out * s * .04, c + out * s * w * .99 + [0, .04, 0], c + out * s * w * .84 - [0, w * .75, 0]], [.020, .036, .014], .006, n=9)
    for off, y in ((.62, .80), (-.62, .80), (.95, .30), (-.95, .30)):                  # sinews from the hips to the last rib
        F.curve([at(a, np.interp(a, [238, 272, 300], [.46, .50, .52]) + off * w, h + y * w) for a, h, w in ((236, .26, .165), (258, .30, .16), (278, .345, .165), (298, .38, .175))], [.022, .034, .030, .010], .010, n=10)
    for i in range(15):                                                                # plates along the spine
        t = i / 14 * (len(q) - 1); j = min(int(t), len(q) - 2)
        c = q[j] + (q[j + 1] - q[j]) * (t - j); w = r[j] + (r[j + 1] - r[j]) * (t - j)
        back = q[j] - q[j + 1]; back /= np.linalg.norm(back)
        side = np.cross(back, [0, 1.0, 0])
        F.cone(c + [0, w - .01, 0], c + [0, w + .055 + .03 * (i % 2), 0] + back * .055, .042, .008, .014)
        for s in (-1, 1):
            F.cone(c + [0, w * .88, 0] + side * s * .07, c + [0, w * 1.02, 0] + side * s * .115 + back * .03, .032, .010, .016)
    # neck and head go on along the ring; the chin rests on the hips and the tails
    F.curve([at(20, .47, .43), at(40, .50, .42), at(56, .52, .36)], [.15, .10, .085], .04, n=8, strands=7)
    tip = at(118, .47, .22); nape = at(54, .53, .37)
    fwd = tip - nape; fwd /= np.linalg.norm(fwd)
    crown = np.array([0, 1.0, 0]) + at(86, .42, 0); crown -= fwd * (crown @ fwd); crown /= np.linalg.norm(crown)
    side = np.cross(crown, fwd)
    head(F, np.stack([side, crown, fwd], 1) * 1.22, nape, .0)
    # outer scythe: elbow over the shoulder, the blade laid back along the flank
    limb(F, at(14, .64, .46), at(38, .84, .52), at(8, .90, .34), .075, (.05, .11, .05))
    blade(F, at(8, .90, .34), [at(350, .91, .28), at(325, .92, .21), at(300, .90, .13)], at(335, 1, .35), 1.12)
    # inner scythe: folded over the knees in the middle of the ring
    limb(F, at(14, .36, .46), at(70, .20, .56), at(200, .10, .46), .070, (.0, .11, .03))
    blade(F, at(200, .10, .46), [at(225, .24, .47), at(236, .44, .53), at(244, .66, .50)], (.35, 1, .1), 1.0)
    # small arms under the chin
    limb(F, at(20, .36, .32), at(62, .24, .30), at(100, .30, .12), .046)
    claws(F, at(100, .30, .12), at(150, .15, 0), at(60, .05, 0), .023, .05)
    limb(F, at(24, .62, .32), at(44, .78, .24), at(66, .74, .09), .046, (.05, .05, .03))
    claws(F, at(66, .74, .09), at(160, .15, 0), at(66, .05, 0), .023, .03)
    # hind legs drawn up
    limb(F, at(242, .60, .28), at(276, .82, .46), at(250, .86, .12), .088, at(276, .05, .12))
    F.curve([at(250, .86, .12), at(260, .90, .06), at(272, .88, .05)], [.038, .032, .026], .016, n=6)
    claws(F, at(272, .88, .05), at(5, .15, 0), at(272, .05, 0), .023, .01)
    limb(F, at(238, .34, .28), at(300, .20, .42), at(210, .22, .10), .084, (.05, .10, .0))
    # twin tails around the ring, past the face
    tail(F, [at(232, .50, .20), at(208, .74, .10), at(170, .86, .07), at(128, .88, .07), at(88, .90, .06)], [.085, .066, .056, .046, .034], n=22, spike=[at(74, .92, .06), at(56, .93, .04)])
    tail(F, [at(228, .44, .20), at(200, .56, .12), at(168, .66, .09), at(136, .69, .08), at(108, .70, .07)], [.080, .062, .052, .042, .030], n=18, spike=[at(96, .72, .10), at(82, .72, .07)])
    puddle(F, [(.05, .05, .55), (.45, -.35, .42), (-.35, -.40, .40), (-.45, .30, .40), (.40, .45, .42), (.82, -.05, .16), (-.86, -.10, .13), (.05, -.88, .13), (-.05, .92, .10), (-.72, -.62, .06), (.74, .66, .07)])
    F.d = np.maximum(F.d, -(np.arange(F.n[1]) * F.cell + F.lo[1])[None, :, None]).astype(np.float32)
    return F


def bone_edges(F, p):
    """How far each point lies along a blade: 0 on the body and at the wrist, 1 towards the tip."""
    k = np.zeros(len(p))
    for path, reach in F.bone:
        t, fine = np.arange(len(path)), np.linspace(0, len(path) - 1, 300)
        path, reach = np.stack([np.interp(fine, t, x) for x in path.T], 1), np.interp(fine, t, reach)
        d, i = cKDTree(path).query(p)
        k = np.maximum(k, step(.12, .60, i / 299) * step(1, .9, d / reach[i]))
    return k


def tint_carcass(col, p, n, tone):
    """Wet flesh inside the cage, bone ribs, and the acid it lies in."""
    cage = step(1.15, .7, np.linalg.norm((p - [0, .24, -.02]) / [.20, .15, .34], axis=1)) * step(.0, .3, n[:, 1])
    gut = step(.10, .06, np.abs(p[:, 0] - np.interp(p[:, 1], [.03, .16, .30], [.40, .29, .15]))) * step(-.05, -.09, p[:, 2]) * step(-.26, -.22, p[:, 2]) * step(.12, .16, p[:, 0])
    flesh = np.maximum(cage, gut)[:, None]
    col = col * (1 - flesh) + ramp(np.clip(tone * 1.5 - .15, 0, 1), ['#1c0307', '#64141a', '#ad423c', '#f0b49a']) * flesh
    r = np.abs(p[:, 0])
    rib = (step(.26, .31, p[:, 1]) * step(.10, .13, r) * step(.29, .27, r) * step(-.30, -.27, p[:, 2]) * step(.31, .29, p[:, 2]) * step(.50, .47, p[:, 1]))[:, None] * .8
    col = col * (1 - rib) + ramp(tone, BONE) * rib
    return acid(col, p, n, ['#0b1206', '#33481a', '#6f8c2c', '#c6d873'])


def tint_sleeper(col, p, n, tone):
    return acid(col, p, n, ['#121f10', '#3d5a34', '#7d9f5c', '#cfe2a0'])


def acid(col, p, n, stops):
    """The puddle: everything within a finger of the deck that faces up, darker towards the body."""
    k = (step(.036, .026, p[:, 1]) * step(.2, .6, n[:, 1] + step(.02, .01, p[:, 1])))[:, None]
    t = np.clip(.38 + .45 * (noise(p, 9, 5) - .5) + .25 * step(.018, .008, p[:, 1]), 0, 1)
    return col * (1 - k) + ramp(t, stops) * k


# Figures modelled here. `size` is the texture, `tint` paints what the common paint job cannot know.
SCULPTED = {
    'crawler': dict(sculpt=sculpt_crawler, height=1.15, tris=26000, size=SIZE, deck=(.66, .1)),
    'carcass': dict(sculpt=sculpt_carcass, height=1.3, tris=24000, size=1536, wash=.80, tint=tint_carcass),
    'sleeper': dict(sculpt=sculpt_sleeper, height=1.5, tris=26000, size=1536, wash=1.05, tint=tint_sleeper),
}


def build_sculpted(key):
    model = SCULPTED[key]; size = model['size']
    import fast_simplification
    import xatlas
    from skimage import measure
    F = model['sculpt']()
    # sinew: ridges a few millimetres deep, everywhere but on the smooth dome of the head
    g = np.stack(np.meshgrid(*[np.arange(n) * F.cell + l for n, l in zip(F.n, F.lo)], indexing='ij'), -1).astype(np.float32)
    near = np.abs(F.d) < .03
    q = g[near]
    dome = np.ones(len(q))
    for at, axes in F.smooth:
        dome = np.minimum(dome, step(.10, .20, np.linalg.norm((q - at) @ axes * [1, 1, .7], axis=1)))
    F.d[near] += ((noise(q * [1, .45, .8], 34, 11) - .5) * .005 + (noise(q, 70, 12) - .5) * .003) * dome
    v, f, _, _ = measure.marching_cubes(F.d, 0, spacing=(F.cell,) * 3)
    lab, _ = ndimage.label(F.d < 0)
    parts = np.bincount(lab.ravel()); parts[0] = 0
    if (parts > 40).sum() > 1:
        print('  loose parts:', parts[parts > 40])
    v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.uint32), target_count=model['tris'], agg=4)
    smooth = ndimage.gaussian_filter(F.d, .7)
    grad = np.stack(np.gradient(smooth), -1)

    def sample(vol, p):
        return ndimage.map_coordinates(vol, (p / F.cell).T, order=1, mode='nearest')

    def normals(p):
        n = np.stack([sample(grad[..., i], p) for i in range(3)], 1)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
    vmap, f, vt = xatlas.parametrize(v.astype(np.float32), f.astype(np.uint32), normals(v).astype(np.float32))
    v, f = v[vmap].astype(np.float64), f.astype(int)
    vn = normals(v)
    curve = ndimage.gaussian_laplace(F.d, 1.5) * 90 + ndimage.gaussian_laplace(F.d, 4) * 60
    local = v
    v = v + F.lo
    f = outward(v, vn, f)
    if 'deck' in model:
        write_obj(OUT / (key + '.obj'), *join((v, vt, vn, f), deck_base(*model['deck'])))
    else:
        write_obj(OUT / (key + '.obj'), v, vt, vn, f)
    print('  size', np.ptp(v, 0).round(3), 'triangles', len(f))

    c = dict(INTRUDERS['adult'], height=model['height'], props=[]); c.pop('scrap')
    ao = occlusion(v, vn, f)
    thin = extremity(v, f, .125)
    mask, m = raster(vt, f, np.concatenate([local, v, vn, ao[:, None], thin[:, None]], 1), size, size)
    m = m[mask]
    relief = np.clip(.5 + sample(curve, m[:, :3]), 0, 1)
    p, n, ao, thin = m[:, 3:6], m[:, 6:9], m[:, 9], m[:, 10]
    tone = np.clip(.42 * relief + .44 * np.maximum(ao, 0) ** 1.5 - .02, 0, 1)
    body = np.zeros((size, size, 3), np.float32)
    tone = tone * model.get('wash', 1)
    body[mask] = paint_intruder(key, c, p, n, ao, thin, relief, None, tone, .02)
    if 'tint' in model:
        edge = bone_edges(F, p)[:, None]
        body[mask] = model['tint'](body[mask] * (1 - edge) + ramp(tone * 1.15, BONE) * edge, p, n, tone)
    side = BASE if 'deck' in model else 0       # the base has its own column of the atlas
    plate = deck_relief(base_uv_disc())
    atlas = np.zeros((size, size + side, 3), np.float32)
    atlas[:, :size] = bleed(body, mask)
    if side:
        atlas[:BASE, size:] = ramp(np.clip(.12 + plate * .32, 0, 1), STEEL)
    save_jpg(OUT / (key + '.jpg'), atlas)

    # normal map: the full-resolution field seen from the tangent space of the reduced mesh
    a, b, d = (v[f[:, i]] for i in range(3)); ta, tb, td = (vt[f[:, i]] for i in range(3))
    e1, e2, u1, u2 = b - a, d - a, tb - ta, td - ta
    det = u1[:, 0] * u2[:, 1] - u2[:, 0] * u1[:, 1]
    det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]
    tan = (e1 * u2[:, 1:] - e2 * u1[:, 1:]) / det
    acc = np.zeros_like(v)
    for i in range(3):
        np.add.at(acc, f[:, i], tan / (np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9))
    _, tm = raster(vt, f, acc, size, size)
    n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)
    t = tm[mask]; t = t - (t * n).sum(1, keepdims=True) * n; t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
    flip = np.sign(((np.cross(vn[f[:, 0]], tan)) * ((e2 * u1[:, :1] - e1 * u2[:, :1]) / det)).sum(1)).mean()
    full = normals(m[:, :3])
    local_n = np.stack([(full * t).sum(1), (full * np.cross(n, t)).sum(1) * np.sign(flip), np.maximum((full * n).sum(1), .2)], 1)
    local_n /= np.linalg.norm(local_n, axis=1, keepdims=True)
    body = np.zeros((size, size, 3), np.float32) + [0, 0, 1]; body[mask] = local_n
    normal = np.zeros((size, size + side, 3), np.float32) + [127.5, 127.5, 255]
    normal[:, :size] = bleed(body, mask) * 127.5 + 127.5
    if side:
        normal[:BASE, size:] = normal_map(plate, 2.5)
    save_jpg(OUT / (key + '-normal.jpg'), normal, 88)


def main(keys):
    for key in keys or [*INTRUDERS, *CHY, *SCULPTED]:
        print(key, flush=True)
        build_sculpted(key) if key in SCULPTED else build_chytrid(key) if key in CHY else build_intruder(key)


if __name__ == '__main__':
    main(sys.argv[1:])
