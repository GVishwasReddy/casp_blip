"""Builds the CLASP Dot exterior and writes public/models/clasp.glb and tools/device/clasp.blend.

Run from the site folder:  blender --background --factory-startup --python tools/device/build.py

Add  -- some/folder/clasp.glb  to write the GLB somewhere else. The .blend is written next to this script.

Shapes are described in design units u, the same ones src/scene/model.js uses: the body is 66 u across = 48 mm.
Axes while modelling are the site's: x right, y up, z towards the viewer. Files are written in metres.
  body + lug, button : distance fields, meshed, thinned out, then every vertex is put back on the exact surface and
                       given the exact normal, so the soft joints and edges shade cleanly with few triangles
  bezel, glass, port : outlines with rounded corners, swept around a circle or a slot
  link, ring         : round wire; flat wire wound twice, with the step where the coils cross over
  maps               : finish (moulded plastic) and steel (hairlines, faint wear): red, green = surface slope, blue = gloss variation;
                       smudge (glass): green = roughness; shade: soft shadow in gaps and corners, baked with Cycles
"""
import json, math, os, re, struct, sys, tempfile
import bpy
import numpy as np
import openvdb

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(os.path.dirname(HERE))
GLB = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else os.path.join(SITE, 'public', 'models', 'clasp.glb')
BLEND = os.path.join(HERE, 'clasp.blend')
U = 0.048 / 66  # metres per design unit

R = 33.0                 # body radius
BACK, SEAM = -6.0, 2.1   # back and front of the body; the bezel starts just above SEAM
MID = -1.5               # height of the button and port on the side wall
SCREEN_R, SCREEN_Z = 28.0, 5.3
GLASS_R = 29.05
LUG_Z, HOLE_Y, HOLE_R = -1.2, 36.5, 2.3
LINK_R, LINK_W = 3.7, 0.85        # link: ring radius, wire radius
RING_R, RING_TALL = 7.0, 1.6      # split ring: radius to the middle of the wire, wire height
BTN_A = 0.12             # the button's angle on the edge

# ---------------------------------------------------------------- distance fields
length = np.hypot
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k              # cubic, so highlights run through a joint without a kink
    return np.minimum(a, b) - h * h * h * k / 6
def smax(a, b, k): return -smin(-a, -b, k)
def slot2d(a, b, half, r): return length(np.maximum(np.abs(a) - half, 0), b) - r
def slab(d, h, half, r):  # flat shape d given a thickness, with rounded edges
    w0, w1 = d + r, np.abs(h) - half + r
    return np.minimum(np.maximum(w0, w1), 0) + length(np.maximum(w0, 0), np.maximum(w1, 0)) - r

def body_sdf(x, y, z):
    r = length(x, y)
    mid, half = (SEAM + BACK) / 2, (SEAM - BACK) / 2
    d = slab(r - R, z - mid, half, np.where(z < mid, 2.4, 0.28))
    dome = 330.0                                             # the back is very slightly domed and rolls into the side
    d = smax(d, np.sqrt(r * r + (z - BACK - dome) ** 2) - dome, 2.6)
    qx, qy = np.abs(x) - 7.3 + 4.4, np.abs(y - 34.4) - 6.0 + 4.4
    tab = np.minimum(np.maximum(qx, qy), 0) + length(np.maximum(qx, 0), np.maximum(qy, 0)) - 4.4
    # a true arc of radius 7 joins the tab to a disc set well inside the body, so the two surfaces cross cleanly and nothing bulges
    disc = r - R + 3.0; tab = np.maximum(7.0, np.minimum(tab, disc)) - length(np.maximum(7.0 - tab, 0), np.maximum(7.0 - disc, 0))
    d = smin(d, slab(tab, z - LUG_Z, 1.75, 0.85), 2.6)
    d = smax(d, HOLE_R - length(x, y - HOLE_Y), 1.5)
    c, s = math.cos(BTN_A), math.sin(BTN_A)
    pocket = np.maximum(slot2d(y * c - x * s, z - MID, 1.95, 1.55), 31.6 - (x * c + y * s))
    d = smax(d, -pocket, 0.5)
    port = np.maximum(slot2d(x, z - MID, 3.15, 1.9), 27.0 + y)
    return smax(d, -port, 0.6)

def button_sdf(x, y, z):
    c, s = math.cos(BTN_A), math.sin(BTN_A)
    return slab(slot2d(y * c - x * s, z - MID, 1.95, 1.33), x * c + y * s - 32.9, 1.1, 0.45)

def gradient(f, p, e=1e-3):
    g = np.stack([f(*(p + e * a).T) - f(*(p - e * a).T) for a in np.eye(3)], 1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)

def mesh_sdf(name, f, lo, hi, voxel, tris, drop=None):
    lo, hi = np.array(lo, float), np.array(hi, float)
    ax = [np.arange(a, b, voxel) for a, b in zip(lo, hi)]
    grid = openvdb.FloatGrid(4 * voxel)
    grid.copyFromArray(np.clip(f(*np.meshgrid(*ax, indexing='ij')), -4 * voxel, 4 * voxel).astype(np.float32))
    pts, quads = grid.convertToQuads(0.0)
    pts = np.array(pts, float) * voxel + lo
    faces = np.concatenate([quads[:, [0, 1, 2]], quads[:, [0, 2, 3]]]).astype(int)
    if drop is not None: faces = faces[~drop(pts[faces].mean(1))]
    me = bpy.data.meshes.new(name); me.from_pydata(pts.tolist(), [], faces.tolist())
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('thin', 'DECIMATE'); mod.ratio = min(1, tris / len(faces)); mod.use_collapse_triangulate = True
    m = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.calc_loop_triangles()
    v = np.array([x.co for x in m.vertices], float); t = np.array([x.vertices for x in m.loop_triangles], int)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    settle_on = lambda p: [p := p - gradient(f, p) * np.clip(f(*p.T), -voxel, voxel)[:, None] for _ in range(4)][-1]
    v = settle_on(v)
    for _ in range(6): v, t = refine(f, v, t, settle_on)
    return orient(v, gradient(f, v), t)

def refine(f, v, t, settle_on, off=0.009, tilt=1.35):
    """Splits every edge that cuts more than `off` u (0.007 mm) away from the true surface, so no flats show on the outline,
    or whose blended normal is more than `tilt` degrees out on the way, so light runs over it without ripples."""
    e = np.sort(np.stack([t, np.roll(t, -1, 1)], -1), -1); edges, inv = np.unique(e.reshape(-1, 2), axis=0, return_inverse=True); inv = inv.reshape(-1, 3)
    mid = v[edges].mean(1); cut = np.abs(f(*mid.T)) > off
    g, long_ = gradient(f, v)[edges], np.linalg.norm(v[edges[:, 0]] - v[edges[:, 1]], axis=1) > 0.22
    for w in (0.2, 0.5, 0.8):
        q = g[:, 0] * (1 - w) + g[:, 1] * w; q /= np.linalg.norm(q, axis=1, keepdims=True); p = v[edges[:, 0]] * (1 - w) + v[edges[:, 1]] * w
        cut |= ((gradient(f, p) * q).sum(1) < math.cos(math.radians(tilt))) & long_
    at = np.where(cut, len(v) + np.cumsum(cut) - 1, -1)[inv]; v = np.concatenate([v, settle_on(mid[cut])]); out = []
    for (a, b, c), (x, y, z) in zip(t.tolist(), at.tolist()):  # x, y, z: new points on ab, bc, ca, or -1
        while x < 0 and (y >= 0 or z >= 0): a, b, c, x, y, z = b, c, a, y, z, x
        if x < 0: out.append((a, b, c))
        elif y >= 0 and z >= 0: out += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
        elif y >= 0: out += [(x, b, y), (a, x, y), (a, y, c)]
        elif z >= 0: out += [(a, x, z), (x, b, c), (x, c, z)]
        else: out += [(a, x, c), (x, b, c)]
    return v, np.array(out)

# ---------------------------------------------------------------- swept outlines
def orient(v, n, t):  # make every triangle face the way its normals point, drop empty ones
    c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    flip = (c * n[t].sum(1)).sum(1) < 0
    t = t.copy(); t[flip] = t[flip][:, ::-1]
    return v, n, t[np.linalg.norm(c, axis=1) > 1e-9]

def outline(corners, side=1, segs=6):
    """corners: (a, h, radius). Returns points and normals; side picks which side of the path is outside."""
    P = [np.array(c[:2], float) for c in corners]; out = []
    unit = lambda q: q / np.linalg.norm(q)
    nor = lambda d: np.array([d[1], -d[0]]) * side
    for i, p in enumerate(P):
        if i == 0: out.append((p, nor(unit(P[1] - p)))); continue
        if i == len(P) - 1: out.append((p, nor(unit(p - P[i - 1])))); continue
        d0, d1, rad = unit(p - P[i - 1]), unit(P[i + 1] - p), corners[i][2]
        turn = math.atan2(d0[0] * d1[1] - d0[1] * d1[0], d0 @ d1)
        a = p - d0 * rad * math.tan(abs(turn) / 2)
        c = a + np.array([-d0[1], d0[0]]) * rad * math.copysign(1, turn)
        for k in range(segs + 1):
            w = turn * k / segs; cs, sn = math.cos(w), math.sin(w)
            rot = lambda q: np.array([q[0] * cs - q[1] * sn, q[0] * sn + q[1] * cs])
            out.append((c + rot(a - c), nor(rot(d0))))
    return np.array([o[0] for o in out]), np.array([o[1] for o in out])

def sweep(prof, nor, centre, out, axis):
    """prof (offset, height) carried around a closed loop of centres and outward directions."""
    m, k = len(prof), len(out)
    v = centre[:, None] + out[:, None] * prof[None, :, :1] + axis * prof[None, :, 1:]
    n = out[:, None] * nor[None, :, :1] + axis * nor[None, :, 1:]
    i, j = np.meshgrid(np.arange(k), np.arange(m - 1), indexing='ij'); i2 = (i + 1) % k
    a, b, c, d = i * m + j, i2 * m + j, i2 * m + j + 1, i * m + j + 1
    t = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    return orient(v.reshape(-1, 3), n.reshape(-1, 3), t)

def lathe(prof, nor, seg=192):
    a = np.arange(seg) / seg * 2 * math.pi
    out = np.stack([np.cos(a), np.sin(a), 0 * a], 1)
    return sweep(np.array(prof, float), np.array(nor, float), out * 0, out, np.array([0, 0, 1.0]))

def slot_loop(half, seg=14):  # a slot on the bottom edge; height runs outwards (-y)
    c, o = [], []
    for sx, a0 in ((1, -math.pi / 2), (-1, math.pi / 2)):
        for k in range(seg + 1):
            a = a0 + math.pi * k / seg
            c.append((sx * half, 0, MID)); o.append((math.cos(a), 0, math.sin(a)))
    return np.array(c, float), np.array(o, float), np.array([0, -1.0, 0])

def merge(*parts):
    v, n, t, k = [], [], [], 0
    for a, b, c in parts: v.append(a); n.append(b); t.append(c + k); k += len(a)
    return np.concatenate(v), np.concatenate(n), np.concatenate(t)

def glass():  # gently domed, with a rolled edge standing just proud of the bezel
    edge, top, roll, run = 5.95, 6.75, 0.6, 1.3               # the edge curve drops by roll over a width of run
    r1 = GLASS_R - run; big = (r1 * r1 + (top - edge) ** 2) / (2 * (top - edge)); a1 = math.asin(r1 / big)
    A = np.linspace(0, a1, 5)
    P = [(big * math.sin(a), top - big + big * math.cos(a)) for a in A]; N = [(math.sin(a), math.cos(a)) for a in A]
    k0 = math.atan2(math.sin(a1) * roll, math.cos(a1) * run)  # start on the ellipse where its slope meets the dome
    s0, z0 = P[-1][0] - run * math.sin(k0), P[-1][1] - roll * math.cos(k0); w = (GLASS_R - s0) / run
    for a in np.linspace(k0, math.pi / 2, 12)[1:]:
        q = np.array([math.sin(a) / (run * w), math.cos(a) / roll]); q /= np.linalg.norm(q)
        P.append((s0 + run * w * math.sin(a), z0 + roll * math.cos(a))); N.append(tuple(q))
    P.append((P[-1][0], SCREEN_Z - 0.1)); N.append((1, 0))
    return lathe(P, N)

def link():  # round wire across the hole; its lowest inner point is the origin. Also returns coordinates along and around the wire
    a = np.arange(20) / 20 * 2 * math.pi; a = np.append(a, 2 * math.pi)
    N = np.stack([np.cos(a), np.sin(a)], 1); P = N * LINK_W + [LINK_R, 0]
    v, n, t = lathe(P, N, 96)
    turn = lambda q: np.stack([q[:, 2], q[:, 1], -q[:, 0]], 1)
    i, j = np.meshgrid(np.arange(97), np.arange(21), indexing='ij'); uv = np.stack([i / 48, j / 20], -1).reshape(-1, 2)
    v, n = v.reshape(96, 21, 3), n.reshape(96, 21, 3); v, n = (np.concatenate([q, q[:1]]).reshape(-1, 3) for q in (v, n))
    t = np.where((t.max(1, keepdims=True) // 21 == 95) & (t // 21 == 0), t + 96 * 21, t)  # close the loop on the extra row
    return turn(v) + [0, LINK_R - LINK_W, 0], turn(n), t, uv

def ring():
    """Flat wire, two coils side by side. Its lowest inner point is the origin, so it can swing there."""
    big, tall, wide, rad = RING_R, RING_TALL, 0.98, 0.42
    total, gap, bend = 4 * math.pi, 0.06, 1.25
    a = np.linspace(0, total - bend - gap, 216)
    s = np.clip((a - (2 * math.pi - bend)) / bend, 0, 1); s = s * s * s * (s * (6 * s - 15) + 10)
    ax = (s - 0.5) * (wide + 0.05)
    pc, nc = [], []
    for sx, sy, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for k in range(4):
            w = (q + k / 3) * math.pi / 2
            nc.append((math.cos(w), math.sin(w))); pc.append((sx * (tall / 2 - rad) + rad * math.cos(w), sy * (wide / 2 - rad) + rad * math.sin(w)))
    pc.append(pc[0]); nc.append(nc[0]); pc, nc = np.array(pc), np.array(nc); k, m = len(a), len(pc)
    around = np.append(0, np.cumsum(np.linalg.norm(np.diff(pc, axis=0), axis=1))); around /= around[-1]
    th = a + math.radians(40)                                # where the coils cross over: upper right
    out = np.stack([np.cos(th), np.sin(th), 0 * th], 1); z = np.array([0, 0, 1.0])
    v = out[:, None] * (big + pc[None, :, :1]) + z * (ax[:, None, None] + pc[None, :, 1:])
    n = np.broadcast_to(out[:, None] * nc[None, :, :1] + z * nc[None, :, 1:], v.shape)
    i, j = np.meshgrid(np.arange(k - 1), np.arange(m - 1), indexing='ij'); j2 = j + 1
    A, B, C, D = i * m + j, (i + 1) * m + j, (i + 1) * m + j2, i * m + j2
    t = np.concatenate([np.stack([A, B, C], -1).reshape(-1, 3), np.stack([A, C, D], -1).reshape(-1, 3)])
    parts = [orient(v.reshape(-1, 3), n.reshape(-1, 3), t)]
    for e, sg in ((0, -1), (k - 1, 1)):                      # the two cut ends of the wire, their edges broken with a small radius
        tan = -sg * np.array([out[e][1], -out[e][0], 0]); br = 0.24; rows = np.linspace(0, math.pi / 2, 5)
        ev = np.concatenate([v[e] - n[e] * br * (1 - math.cos(w)) + tan * br * math.sin(w) for w in rows])
        en = np.concatenate([n[e] * math.cos(w) + tan * math.sin(w) for w in rows])
        et = [f for i_ in range(4) for j_ in range(m - 1) for f in ((i_ * m + j_, i_ * m + j_ + 1, i_ * m + m + j_ + 1), (i_ * m + j_, i_ * m + m + j_ + 1, i_ * m + m + j_))]
        parts.append(orient(ev, en, np.array(et + [(4 * m, 4 * m + q, 4 * m + q + 1) for q in range(1, m - 1)])))
    v, n, t = merge(*parts); wire = np.stack(np.broadcast_arrays(a[:, None] * big / 11, around[None]), -1).reshape(-1, 2)
    return v + [0, big - tall / 2, 0], n, t, np.concatenate([wire, np.tile([0, 0], (10 * m, 1))])

def pinholes():  # four small dots on the lower left edge
    out = []
    for i in range(4):
        a = 0.42 + i * 0.06; o = np.array([-math.sin(a), -math.cos(a), 0]); s = np.array([o[1], -o[0], 0]); w = np.arange(14) / 14 * 2 * math.pi
        rim = o * (R + 0.02) + 0.36 * (np.cos(w)[:, None] * s + np.sin(w)[:, None] * [0, 0, 1.0]) + [0, 0, MID]
        out.append(orient(np.concatenate([[rim.mean(0)], rim]), np.tile(o, (15, 1)), np.array([(0, k + 1, (k + 1) % 14 + 1) for k in range(14)])))
    return merge(*out)

# ---------------------------------------------------------------- maps
def noise(rng, h, w):
    """Tiling noise; band(lo, hi, along) keeps features between two sizes, stretched along x."""
    fx, fy = np.meshgrid(np.fft.fftfreq(w) * w, np.fft.fftfreq(h) * h)
    def band(lo, hi, along=1.0, p=2):
        f = np.hypot(fx * along, fy)
        q = np.fft.ifft2(np.fft.fft2(rng.standard_normal((h, w))) * np.exp(-(f / hi) ** 2) * (1 - np.exp(-(f / lo) ** p))).real
        return q / q.std()
    return band

def save_map(name, rgb, quality):
    h, w = rgb.shape[:2]; img = bpy.data.images.new(name, w, h); img.colorspace_settings.name = 'Non-Color'
    img.pixels = np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], -1)[::-1].ravel().tolist()  # row 0 on top, as in glTF
    path = os.path.join(tempfile.mkdtemp(), name + '.jpg'); img.filepath_raw = path; img.file_format = 'JPEG'
    img.save(quality=quality); img.pack(); data = open(path, 'rb').read()
    img.filepath_raw = '//' + name + '.jpg'
    for p in img.packed_files: p.filepath = '//' + name + '.jpg'
    return img, data

def slope_map(h, gloss, spread):
    dx, dy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0); k = spread / max(dx.std(), dy.std())
    return np.stack([0.5 - dx * k, 0.5 - dy * k, gloss], -1)

def finish_map(n=512):  # one tile is 16 u = 11.6 mm: blasted-mould grain under 0.1 mm across, no direction
    band = noise(np.random.default_rng(4), n, n)
    grain = np.tanh(0.8 * band(105, 170, p=8)) + 0.3 * band(60, 120, p=8)
    return save_map('finish', slope_map(grain, 0.5 + 0.06 * band(3, 9) + 0.04 * band(60, 150), 0.075), 78)

def steel_map(w=512, h=256):  # one tile is 11 u along the wire and once around it
    rng = np.random.default_rng(9); band = noise(rng, h, w)
    lines = band(20, 90, 26) + 0.5 * band(6, 30, 14)
    y, x = np.mgrid[0:h, 0:w]; marks = np.zeros((h, w))
    for _ in range(12):                                      # a few short, faint handling marks
        x0, y0, a, half, depth = rng.uniform(0, w), rng.uniform(0, h), rng.normal(0, 0.5), rng.uniform(10, 46), rng.uniform(0.3, 1)
        dx, dy = (x - x0 + w / 2) % w - w / 2, (y - y0 + h / 2) % h - h / 2
        u, v = dx * math.cos(a) + dy * math.sin(a), dy * math.cos(a) - dx * math.sin(a)
        marks += depth * np.exp(-(v / 0.8) ** 2) * np.clip(1 - np.abs(u) / half, 0, 1)
    wear = np.clip(band(1, 4), -1.5, 2.5)
    return save_map('steel', slope_map(lines - 2 * marks, 0.5 + 0.05 * lines + 0.09 * wear + 0.12 * np.clip(marks, 0, 1), 0.022), 84)

def smudge_map(n=512):  # over the whole glass once; green is roughness, 1 = the material's own value
    band = noise(np.random.default_rng(12), n, n)
    wipe = band(2, 9, 0.6) * 0.6 + band(1, 4) * 0.6 + band(30, 90, 5) * 0.18
    g = np.clip(0.7 + 0.07 * wipe, 0.4, 1)
    return save_map('smudge', np.stack([0 * g + 1, g, 0 * g], -1), 80)

# ---------------------------------------------------------------- parts
hidden = lambda c: (c[:, 2] > SEAM - 0.05) & (length(c[:, 0], c[:, 1]) < 32.1)  # under the bezel
bv, bn, bt = mesh_sdf('body', body_sdf, (-34.2, -34.2, -7), (35, 42, 3.2), 0.15, 7500, hidden)
is_lug = bv[bt].mean(1)[:, 1] > 34.0
PARTS = {}  # name: (vertices, normals, triangles, material)
PARTS['body'] = (bv, bn, bt[~is_lug], 'body')
PARTS['lug'] = (bv, bn, bt[is_lug], 'body')
PARTS['button'] = (*mesh_sdf('button', button_sdf, (30, -2, -4.2), (35, 10, 1.4), 0.07, 1000, lambda c: c[:, 0] * math.cos(BTN_A) + c[:, 1] * math.sin(BTN_A) < 31.95), 'body')
BEZEL = [[(29.3, 5.0, 0), (29.33, 5.72, 0.1), (29.72, 6.06, 0.26), (31.3, 5.98, 5.0), (R, 5.35, 1.0), (R, SEAM + 0.3, 0.24), (32.2, SEAM + 0.3, 0)], dict(side=-1, segs=5)]
PARTS['bezel'] = (*lathe(*outline(BEZEL[0], **BEZEL[1])), 'body')
PARTS['seam'] = (*lathe([(32.3, 2.7), (32.3, 1.9)], [(1, 0), (1, 0)], 96), 'dark')
PARTS['border'] = (*lathe([(SCREEN_R - 0.3, SCREEN_Z - 0.04), (29.6, SCREEN_Z - 0.04)], [(0, 1), (0, 1)], 128), 'dark')
PARTS['glass'] = (*glass(), 'glass')
a = np.arange(160) / 160 * 2 * math.pi
sv = np.concatenate([[(0, 0, SCREEN_Z)], np.stack([SCREEN_R * np.cos(a), SCREEN_R * np.sin(a), 0 * a + SCREEN_Z], 1)])
PARTS['screen'] = (*orient(sv, np.tile([0, 0, 1.0], (161, 1)), np.array([(0, i + 1, (i + 1) % 160 + 1) for i in range(160)])), 'screen')
c, o, down = slot_loop(3.15)
lip = outline([(1.87, 27.2, 0), (1.87, 32.0, 0.12), (1.58, 32.0, 0.12), (1.58, 31.4, 0.01), (1.58, 30.6, 0.01), (1.58, 27.2, 0)], segs=3)
PARTS['port'] = (*sweep(*lip, c, o, down), 'metal')
floor = sweep(np.array([(-0.0, 27.6), (1.7, 27.6)]), np.array([(0, 1), (0, 1)], float), c, o, down)
tongue = sweep(*outline([(0.4, 27.5, 0), (0.4, 31.2, 0.12), (0, 31.2, 0)], segs=3), *slot_loop(2.4))
PARTS['port_inside'] = (*merge(floor, tongue), 'dark')
PARTS['pinholes'] = (*pinholes(), 'dark')
UVS = {}  # name: texture coordinates
for name, make in (('link', link), ('ring', ring)):
    *shape, UVS[name] = make(); PARTS[name] = (*shape, 'metal')
UVS['screen'] = PARTS['screen'][0][:, :2] / (2 * SCREEN_R) + 0.5       # the whole circle inscribed in the face image; v runs upwards, as the page's canvas texture expects
UVS['glass'] = PARTS['glass'][0][:, :2] / (2 * GLASS_R) + 0.5
hang = HOLE_Y + HOLE_R  # top of the hole rests on the link's lowest inner point
PIVOT = {'link': (0, hang, LUG_Z), 'ring': (0, hang + 2 * (LINK_R - LINK_W), LUG_Z)}

# ---------------------------------------------------------------- soft shadow in gaps and corners
def settle(px):
    """Light smoothing inside each piece, then the pieces are grown over the empty space so none of it shows at small sizes."""
    on = (px >= 0).astype(float); val = np.where(on > 0, px, 0)
    def blur(a):
        for ax in (0, 1): a = (np.roll(a, 1, ax) + 2 * a + np.roll(a, -1, ax)) / 4
        return a
    for _ in range(3): val = np.where(on > 0, blur(val) / np.maximum(blur(on), 1e-6), 0)
    for _ in range(14):                                       # first a clean border of each piece's own edge value
        near_, w = blur(val * on), blur(on); grow = (on == 0) & (w > 0)
        val, on = np.where(grow, near_ / np.maximum(w, 1e-6), val), np.where(grow, 1.0, on)
    levels = [(val, on)]                                      # averages at half size, a quarter, ...
    while levels[-1][0].shape[0] > 1:
        v, w = levels[-1]; n = v.shape[0] // 2; sw = w.reshape(n, 2, n, 2).sum((1, 3)); sv = (v * w).reshape(n, 2, n, 2).sum((1, 3))
        levels.append((sv / np.maximum(sw, 1e-9), np.minimum(sw, 1)))
    out = levels[-1][0]
    for v, w in levels[-2::-1]: out = np.where(w > 0, v, np.repeat(np.repeat(out, 2, 0), 2, 1))
    return out

PAINTED = ['body', 'lug', 'button', 'bezel']
def strips(v, t, names):
    """Corner coordinates (u units) for the faces that run round the device: they are unrolled as four clean strips each.
    Returns them with a mask; the other faces are left to the automatic unwrap."""
    c = v[t].mean(1); r = length(c[:, 0], c[:, 1]); wall = (r > 32.75) & (c[:, 2] > -3.2)
    near = lambda a, half: np.abs((np.arctan2(c[:, 1], c[:, 0]) - a + math.pi) % (2 * math.pi) - math.pi) < half
    wall &= ~(near(BTN_A, 0.125) | near(-math.pi / 2, 0.18) | near(math.pi / 2, 0.42))
    body = (names == 'body') | (names == 'lug'); ring_ = names == 'bezel'
    use = (body & (wall | (c[:, 2] > 1.72))) | ring_
    p = v[t]; pr = length(p[..., 0], p[..., 1])
    along = np.where(p[..., 2] > 1.9, p[..., 2] + (R - pr), p[..., 2])  # up the wall, then on over the lip
    prof = outline(BEZEL[0], **BEZEL[1])[0]; run = np.append(0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1)))
    along = np.where(ring_[:, None], run[(t - t[ring_].min()) % len(prof)], along)
    q = np.floor(((np.arctan2(c[:, 1], c[:, 0]) + 0.3) % (2 * math.pi)) / (math.pi / 2)); mid = (q + 0.5) * math.pi / 2 - 0.3
    th = (np.arctan2(p[..., 1], p[..., 0]) - mid[:, None] + math.pi) % (2 * math.pi) - math.pi
    return np.stack([th * R + q[:, None] * 60, along + ring_[:, None] * 30], -1), use

def fold_crumbs(t, uv, size, least=90):
    """Pieces too small to hold a clean pixel take one spot of the big piece they touch."""
    _, key = np.unique(np.concatenate([t.reshape(-1, 1), np.rint(uv.reshape(-1, 2) * 65535)], 1), axis=0, return_inverse=True)
    key = key.reshape(-1, 3); up = np.arange(key.max() + 1)
    while True:                                               # spread the lowest label through each piece
        low = up[key].min(1); new = up.copy(); np.minimum.at(new, key.ravel(), np.repeat(low, 3))
        if (new == up).all(): break
        up = new
    piece = up[key[:, 0]]; e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]
    area = np.bincount(piece, np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2 * size * size, len(up))[piece]
    uv, small, spot = uv.copy(), area < least, {}
    for f in np.flatnonzero(~small):
        for k in range(3): spot.setdefault(t[f, k], uv[f].mean(0))
    todo = list(np.flatnonzero(small))
    while todo:
        left = []
        for f in todo:
            hit = next((spot[x] for x in t[f] if x in spot), None)
            if hit is None: left.append(f); continue
            uv[f] = hit
            for x in t[f]: spot.setdefault(x, hit)
        if len(left) == len(todo): break
        todo = left
    return uv, int(small.sum())

def bake_shade(size=1024, samples=1024, reach=9.0):
    """Unwraps the painted parts onto one image and bakes ambient occlusion with Cycles. The ring swings, so it is left out."""
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
    def add(name, parts):
        v, _, t = merge(*[PARTS[p][:3] for p in parts]); n = np.concatenate([PARTS[p][1] for p in parts])
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t.tolist()); me.shade_smooth(); me.normals_split_custom_set_from_vertices(n.tolist())
        ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); return ob
    ob = add('painted', PAINTED); add('rest', ['seam', 'border', 'port', 'port_inside', 'screen'])
    bpy.context.view_layer.objects.active = ob; ob.select_set(True); me = ob.data
    v, _, t = merge(*[PARTS[p][:3] for p in PAINTED]); names = np.concatenate([[p] * len(PARTS[p][2]) for p in PAINTED])
    flat, use = strips(v, t, names); lay = me.uv_layers.new(name='UVMap'); got = np.empty(len(t) * 6)
    me.polygons.foreach_set('select', ~use); me.update()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    lay = me.uv_layers.active; lay.data.foreach_get('uv', got); got = got.reshape(-1, 3, 2)
    got[use] = flat[use] / 300 + 2; lay.data.foreach_set('uv', got.ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.006, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    lay = me.uv_layers.active; got = np.empty(len(t) * 6); lay.data.foreach_get('uv', got); got, crumbs = fold_crumbs(t, got.reshape(-1, 3, 2), size)
    print('UNWRAP', int(use.sum()), 'faces in strips,', crumbs, 'folded, range', got.min(), got.max())
    img = bpy.data.images.new('shade', size, size, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    img.pixels = [-1.0] * (size * size * 4)                   # stays -1 where nothing is baked
    m = bpy.data.materials.new('bake'); m.use_nodes = True; node = m.node_tree.nodes.new('ShaderNodeTexImage'); node.image = img
    m.node_tree.nodes.active = node; ob.data.materials.append(m)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.render.bake.margin = 0; sc.render.bake.use_clear = False
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try: prefs.compute_device_type = kind; prefs.get_devices()
        except TypeError: continue
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices: d.use = d.type == kind
            sc.cycles.device = 'GPU'; break
    if sc.world is None: sc.world = bpy.data.worlds.new('world')
    sc.world.light_settings.distance = reach
    bpy.ops.object.bake(type='AO')
    px = settle(np.array(img.pixels[:]).reshape(size, size, 4)[..., 0])[..., None]
    uv = got
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    bpy.data.images.remove(img); bpy.data.materials.remove(m)
    k = 0                                                     # give each part its corners back, split where the unwrap is cut
    for name in PAINTED:
        v, n, t, mat = PARTS[name]; c = uv[k:k + len(t)].reshape(-1, 2); k += len(t)
        key, inv = np.unique(np.concatenate([t.reshape(-1, 1), np.rint(c * 65535)], 1), axis=0, return_inverse=True)
        own = key[:, 0].astype(int); PARTS[name] = (v[own], n[own], inv.reshape(-1, 3), mat); UVS[name] = np.stack([key[:, 1] / 65535, 1 - key[:, 2] / 65535], 1)
    return save_map('shade', np.repeat(px[::-1], 3, -1), 90)

# ---------------------------------------------------------------- Blender scene (the .blend) and GLB
MAPS = {'finish': finish_map(), 'steel': steel_map(), 'smudge': smudge_map(), 'shade': bake_shade()}
LOOK = {'body': (.012, 0, .55), 'dark': (.002, 0, .4), 'glass': (.0, 0, .03), 'screen': (.0, 0, .5), 'metal': (.6, 1, .28)}
MATS = {}
for k, (g, met, ro) in LOOK.items():
    m = MATS[k] = bpy.data.materials.new(k); m.use_nodes = True
    s = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
    s.inputs['Base Color'].default_value = (g, g, g, 1); s.inputs['Metallic'].default_value = met; s.inputs['Roughness'].default_value = ro
    if k == 'glass': s.inputs['Alpha'].default_value = 0.08
    for name in {'body': ['finish', 'shade'], 'metal': ['steel'], 'glass': ['smudge']}.get(k, []): m.node_tree.nodes.new('ShaderNodeTexImage').image = MAPS[name][0]

nodes, meshes, views, accs, blob, report = [], [], [], [], bytearray(), {}
Q = max(np.abs(p[0]).max() for p in PARTS.values()) * U  # one scale for all parts
def view(raw, **extra):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), **extra}); blob.extend(raw); return len(views) - 1
def small(n):  # 8-bit normals, enough for the thin wire
    return np.concatenate([np.rint(n * 127), np.zeros((len(n), 1))], 1).astype('i1')
def accessor(arr, comp, kind, normalized=False, minmax=False):
    if kind == 'SCALAR': bv_ = view(arr.tobytes(), target=34963)
    else: bv_ = view(arr.tobytes(), target=34962, byteStride=arr.itemsize * arr.shape[1])
    acc = {'bufferView': bv_, 'componentType': comp, 'count': len(arr), 'type': kind}
    if normalized: acc['normalized'] = True
    if minmax: acc['min'], acc['max'] = arr[:, :3].min(0).tolist(), arr[:, :3].max(0).tolist()
    accs.append(acc); return len(accs) - 1
pad = lambda a: np.concatenate([np.rint(a * 32767), np.zeros((len(a), 1))], 1).astype('<i2')  # 16-bit xyz + padding
mat_ids = list(LOOK)
B = lambda q: np.stack([q[:, 0], -q[:, 2], q[:, 1]], 1)      # to Blender's z-up
for name, (v, n, t, mat) in PARTS.items():
    used, inv = np.unique(t, return_inverse=True); v, n, t = v[used], n[used], inv.reshape(-1, 3)
    shade = np.ones(len(v)) if name in ('body', 'lug', 'button') else None
    if name == 'port': shade = np.clip(1 - (32.0 - np.abs(v[:, 1])) / 1.5, 0.03, 1) ** 2
    v = v * U; pos = np.array(PIVOT.get(name, (0, 0, 0)), float) * U
    me = bpy.data.meshes.new(name)
    me.from_pydata(B(v).tolist(), [], t.tolist()); me.materials.append(MATS[mat]); me.shade_smooth()
    me.normals_split_custom_set_from_vertices(B(n).tolist())
    ob = bpy.data.objects.new(name, me); ob.location = (pos[0], -pos[2], pos[1]); bpy.context.collection.objects.link(ob)
    attr = {'POSITION': accessor(pad(v / Q), 5122, 'VEC3', True, True), 'NORMAL': accessor(pad(n), 5122, 'VEC3', True) if mat != 'metal' else accessor(small(n), 5120, 'VEC3', True)}
    if shade is not None:  # plain white on the painted parts (the shade map does the work), depth on the port
        g = np.rint(shade * 255); attr['COLOR_0'] = accessor(np.stack([g, g, g, 0 * g + 255], 1).astype('u1'), 5121, 'VEC4', True)
    if name in UVS:
        uv = UVS[name][used]
        attr['TEXCOORD_0'] = accessor(np.rint(uv * 65535).astype('<u2'), 5123, 'VEC2', True) if name in PAINTED else accessor(uv.astype('<f4'), 5126, 'VEC2')
        layer = me.uv_layers.new(name='UVMap'); layer.data.foreach_set('uv', (uv if name == 'screen' else uv * [1, -1] + [0, 1])[np.array([l.vertex_index for l in me.loops])].ravel())
    idx = accessor(t.reshape(-1).astype('<u2' if len(v) < 65536 else '<u4'), 5123 if len(v) < 65536 else 5125, 'SCALAR')
    meshes.append({'name': name, 'primitives': [{'attributes': attr, 'indices': idx, 'material': mat_ids.index(mat)}]})
    node = {'name': name, 'mesh': len(meshes) - 1}
    if pos.any(): node['translation'] = (pos / Q).tolist()
    nodes.append(node); report[name] = len(t)
nodes.append({'name': 'clasp', 'children': list(range(len(nodes))), 'scale': [Q] * 3})
image_views = [view(b) for _, b in MAPS.values()]; tex = {k: {'index': i} for i, k in enumerate(MAPS)}
materials = []
for k, (g, met, ro) in LOOK.items():
    m = {'name': k, 'pbrMetallicRoughness': {'baseColorFactor': [g, g, g, 0.08 if k == 'glass' else 1], 'metallicFactor': met, 'roughnessFactor': ro}}
    if k == 'glass': m['alphaMode'] = 'BLEND'
    if k == 'body': m['normalTexture'], m['occlusionTexture'] = tex['finish'], tex['shade']  # finish is projected from three sides in the page; shade uses the coordinates
    if k == 'metal': m['normalTexture'] = tex['steel']
    if k == 'glass': m['pbrMetallicRoughness']['metallicRoughnessTexture'] = tex['smudge']
    materials.append(m)
while len(blob) % 4: blob.append(0)
doc = {
    'asset': {'version': '2.0', 'generator': 'tools/device/build.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
    'scene': 0, 'scenes': [{'nodes': [len(nodes) - 1]}], 'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views, 'materials': materials,
    'images': [{'name': k, 'mimeType': 'image/jpeg', 'bufferView': b} for k, b in zip(MAPS, image_views)], 'samplers': [{'wrapS': 10497, 'wrapT': 10497, 'minFilter': 9987, 'magFilter': 9729}],
    'textures': [{'source': i, 'sampler': 0} for i in range(len(MAPS))], 'buffers': [{'byteLength': len(blob)}],
}
js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
os.makedirs(os.path.dirname(GLB), exist_ok=True)
with open(GLB, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)
for m in list(bpy.data.meshes):
    if not m.users: bpy.data.meshes.remove(m)
bpy.context.scene.unit_settings.length_unit = 'MILLIMETERS'
bpy.context.scene.render.filepath = '//'
bpy.context.preferences.filepaths.save_version = 0
for ob in bpy.data.objects: ob.select_set(False)
bpy.ops.outliner.orphans_purge(do_recursive=True)

def save_clean(path):
    """Blender stores the folder a file was saved from. Save, blank every absolute path, then compress."""
    import zstandard
    raw_path = os.path.join(tempfile.mkdtemp(), 'clasp.blend'); bpy.ops.wm.save_as_mainfile(filepath=raw_path, compress=False)
    raw = open(raw_path, 'rb').read()
    raw = re.sub(rb'(?:[A-Za-z]:[\\\\/]|/(?:home|Users|tmp|var|private)/)[\x20-\x7e]{3,1023}', lambda m: b'\0' * len(m[0]), raw)
    for left in {os.path.dirname(raw_path), os.path.expanduser('~')}:  # and tails of old paths left behind shorter new ones
        for i in range(4, len(left) - 5): raw = raw.replace(left[i:].encode(), b'\0' * len(left[i:].encode()))
    raw = re.sub(rb'[\x20-\x7e]?(?:[\\\\/]\w+)*[\\\\/](?:Temp|tmp)[\\\\/][\x20-\x7e]*', lambda m: b'\0' * len(m[0]), raw)
    with open(path, 'wb') as f: f.write(zstandard.ZstdCompressor(level=15).compress(raw))
save_clean(BLEND)
print('TRIANGLES', sum(report.values()), report, 'map bytes', {k: len(b) for k, (_, b) in MAPS.items()}, 'GLB bytes', os.path.getsize(GLB), 'BLEND bytes', os.path.getsize(BLEND))
