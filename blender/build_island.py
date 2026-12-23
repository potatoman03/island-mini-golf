"""Sculpts one island, bakes its light in Cycles, and writes the GLB, textures and physics data.

blender -b --python build_island.py -- <hole> <out_dir>
"""
import json
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
import numpy as np
import shapely
from mathutils import Euler, Matrix, Vector, noise
from PIL import Image, ImageFilter
from scipy.interpolate import PchipInterpolator
from scipy.spatial import Delaunay
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

import model
import props
import props_rides
import rides
from courses import CUP_R, HOLES
from model import PAL, Model, lin, mix

HOLE, OUT = int(sys.argv[-2]), sys.argv[-1]
QUICK = bool(os.environ.get("QUICK"))  # rough textures and light, for layout work
H = HOLES[HOLE]
os.makedirs(OUT, exist_ok=True)
rng = random.Random(H["seed"])
nrng = np.random.default_rng(H["seed"])
CURB_W, CURB_H = 0.3, 0.27

THEMES = dict(
    meadow=dict(grass=("#7fae3a", "#a3c24a", "#5f9236"), fair=("#8cc63f", "#7bb638"), green=("#a5d850", "#98cc48"),
                leaves=["#7cab33", "#93b93c", "#5f9a37", "#a9bf45", "#e9a3b4"], pines=["#4f8a45", "#5b954a"], rock="#a98f77"),
    autumn=dict(grass=("#93a83c", "#b9b64a", "#74943a"), fair=("#93c342", "#82b33b"), green=("#aad652", "#9dca4b"),
                leaves=["#e0862f", "#eaa83a", "#cf5b33", "#b9ad3f", "#d9742c"], pines=["#5a8443", "#6b8f48"], rock="#a3836c"),
    sunset=dict(grass=("#79a94a", "#9fbf59", "#5a8f49"), fair=("#86c450", "#76b447"), green=("#a0d65f", "#93ca57"),
                leaves=["#f0a0b5", "#f4b6c2", "#e88aa6", "#8fb647", "#f7c9b0"], pines=["#4a8a58", "#5b9860"], rock="#ab8d80"),
    bay=dict(grass=("#79b944", "#a2d056", "#5aa04a"), fair=("#86c945", "#74bb3f"), green=("#a3dc58", "#92cf50"), shore=("#efdba9", 1.9),
             leaves=["#5fa844", "#79b94a", "#f08a9c", "#f6b74f", "#ee6f5b"], pines=["#4a9464", "#57a06c"], rock="#cdb08a"),
    canyon=dict(grass=("#a5a84a", "#bdb458", "#87953f"), fair=("#8fc445", "#7fb53d"), green=("#aad858", "#9acb4d"), shore=("#dd9a60", 1.1), dirt="#d9925a",
                leaves=["#8f9c46", "#a7ab52", "#c9a545", "#d98b45", "#7b9148"], pines=["#5f8f5a", "#6f9a5c"], rock="#c67347"),
)
TH = H.get("theme") or THEMES[H["palette"]]


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fbm(x, y, f, seed, octaves=4):
    """Vectorised value noise in [-1, 1]."""
    out, amp, tot = np.zeros_like(x, float), 1.0, 0.0
    tab = np.random.default_rng(seed).uniform(-1, 1, (256, 256))
    for _ in range(octaves):
        u, v = x * f + 1000, y * f + 1000
        i, j = np.floor(u).astype(int), np.floor(v).astype(int)
        a, b = u - i, v - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        i, j, i1, j1 = i & 255, j & 255, (i + 1) & 255, (j + 1) & 255
        out += amp * ((tab[i, j] * (1 - a) + tab[i1, j] * a) * (1 - b) + (tab[i, j1] * (1 - a) + tab[i1, j1] * a) * b)
        tot += amp
        amp *= 0.5
        f *= 2.03
    return out / tot


# ------------------------------------------------------------------ plan
def path_polygon(path):
    parts = []
    for (x0, y0, _, w0), (x1, y1, _, w1) in zip(path, path[1:]):
        d = np.array([x1 - x0, y1 - y0])
        n = np.array([-d[1], d[0]]) / np.hypot(*d)
        a, b = np.array([x0, y0]), np.array([x1, y1])
        parts.append(Polygon([a + n * w0, b + n * w1, b - n * w1, a - n * w0]).buffer(1e-4))
    for a, b, c in zip(path, path[1:], path[2:]):
        t0, t1 = math.atan2(b[1] - a[1], b[0] - a[0]), math.atan2(c[1] - b[1], c[0] - b[0])
        if abs(math.sin(t1 - t0)) > 0.8:
            parts.append(box(b[0] - b[3], b[1] - b[3], b[0] + b[3], b[1] + b[3]))
        elif abs(math.sin(t1 - t0)) > 0.02:
            parts.append(Point(b[0], b[1]).buffer(b[3] - 0.002, 24))
    return unary_union(parts)


def polys(g):
    return list(g.geoms) if isinstance(g, MultiPolygon) else [g]


fair = unary_union([path_polygon(p) for p in H["paths"] + H.get("spurs", [])] + [Point(x, y).buffer(r, 32) for x, y, _, r in H["discs"]])
fair = fair.buffer(0.3, 12).buffer(-0.3, join_style="mitre").buffer(0.01).simplify(0.008)
for (cx, cy), d1, d2 in H["chops"]:
    n = np.array([d1[0] - d2[0], d1[1] - d2[1]]) / math.sqrt(2)
    t = np.array([-n[1], n[0]])
    c = np.array([cx, cy]) + n * 0.15
    fair = fair.difference(Polygon([c + t * 3, c + t * 3 + n * 4, c - t * 3 + n * 4, c - t * 3]))

SEGS = []
for p in H["paths"] + H.get("spurs", []):
    s = [0]
    for a, b in zip(p, p[1:]):
        s.append(s[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    z = PchipInterpolator(s, [q[2] for q in p])
    for i, (a, b) in enumerate(zip(p, p[1:])):
        SEGS.append((a, b, s[i], s[i + 1], z))
CUP = H["cup"]


def along(x, y):
    """Nearest path point: signed distance outside the lane, height and arc length."""
    best, hz, arc = np.full(x.shape, 1e9), np.zeros(x.shape), np.zeros(x.shape)
    for a, b, s0, s1, z in SEGS:
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = np.clip(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1)
        d = np.hypot(x - a[0] - t * dx, y - a[1] - t * dy) - (a[3] + (b[3] - a[3]) * t)
        m = d < best
        s = s0 + (s1 - s0) * t
        best, hz, arc = np.where(m, d, best), np.where(m, z(s), hz), np.where(m, s, arc)
    if H.get("straight"):
        arc = np.clip(y - SEGS[0][0][1], 0, SEGS[-1][3])
        hz = SEGS[0][4](arc)
    return best, hz, arc


def lane_height(x, y):
    dp, hp, _ = along(x, y)
    w = np.exp(-4 * np.maximum(dp, 0)) + 1e-9
    h = hp * w
    for cx, cy, z, r in H["discs"]:
        dd = np.hypot(x - cx, y - cy) - r
        q = np.exp(-4 * np.maximum(dd, 0)) * (0.02 + 2 * ss(0, 1.6, -dd))
        h, w = h + z * q, w + q
    h = h / w
    for cx, cy, r, dep in H["bowls"]:
        h = h - dep * np.maximum(0, 1 - np.hypot(x - cx, y - cy) / r) ** 1.3
    for cx, cy, r, up in H["bumps"]:
        h = h + up * (1 - ss(0, r, np.hypot(x - cx, y - cy)))
    for cx, cy, rx, ry in H["sand"]:
        h = h - 0.09 * (1 - ss(0.55, 1.05, np.hypot((x - cx) / rx, (y - cy) / ry)))
    for b in H["bridges"]:
        u = np.clip((x - b["x0"]) / (b["x1"] - b["x0"]), 0, 1)
        h = h + b["arch"] * np.sin(np.pi * u) ** 2 * (np.abs(y - b["y"]) < b["w"] + 1.2)
    return h


bridge = unary_union([box(b["x0"], b["y"] - b["w"] - 0.4, b["x1"], b["y"] + b["w"] + 0.4) for b in H["bridges"]])
turf = fair.difference(bridge) if H["bridges"] else fair

foot = [Point(x, y).buffer(props.FOOTPRINT.get(n, 0.8) * s) for n, x, y, _, s in H["props"]]
base = unary_union([fair.buffer(1.0)] + foot + [Point(p["x"], p["y"]).buffer(p["rx"]) for p in H["ponds"]])
if H.get("ride", {}).get("kind") == "cart":  # keep solid ground under the trestles
    base = base.union(LineString([p[:2] for p in H["ride"]["climb"] + H["ride"]["out"]]).buffer(0.8))
outline = base.buffer(H["margin"], 16).buffer(3).buffer(-3 - 0.8)


def ragged(poly):
    """Wobble an outline so the cliff edge looks natural."""
    ext, pts = Polygon(poly.exterior).exterior, []
    L = ext.length
    n = int(L / 0.32)
    for i in range(n):
        p = ext.interpolate(i / n * L)
        q = ext.interpolate((i / n * L + 0.5) % L)
        d = np.array([q.x - p.x, q.y - p.y])
        d /= np.hypot(*d) + 1e-9
        k = 0.75 * noise.fractal(Vector((p.x * 0.16, p.y * 0.16, HOLE)), 1, 2, 3) + 0.16 * noise.noise(Vector((p.x * 0.9, p.y * 0.9, 5)))
        pts.append((p.x + d[1] * k, p.y - d[0] * k))
    return Polygon(pts).buffer(0)


# A hole can span several separate islands: "islands" says how many outlines to keep.
ISLES = [ragged(g) for g in sorted(polys(outline), key=lambda g: -g.area)[: H.get("islands", 1)]]
outline = unary_union(ISLES)
RINGS = []
for g in ISLES:
    c = np.array(g.exterior.coords)[:-1]
    RINGS.append(c if g.exterior.is_ccw else c[::-1])
ring = np.vstack(RINGS)


def lift_at(x, y):
    """Base height of the island under each point."""
    h = np.zeros(np.shape(x))
    for lx, ly, lr, up in H.get("lifts", []):
        h = np.where(np.hypot(np.asarray(x) - lx, np.asarray(y) - ly) < lr, up, h)
    return h


STREAMS = []
for st in H["streams"]:
    P = [np.array(p, float) for p in st["pts"]]
    P[0] = P[1] + (P[0] - P[1]) * 3
    P[-1] = P[-2] + (P[-1] - P[-2]) * 3
    s = np.r_[0, np.cumsum([np.hypot(*(b - a)) for a, b in zip(P, P[1:])])]
    f = PchipInterpolator(s, np.array(P))
    line = LineString(f(np.linspace(0, s[-1], 160)))
    cut = line.intersection(outline)
    if cut.geom_type != "LineString":
        cut = max(cut.geoms, key=lambda g: g.length)
    STREAMS.append(dict(st, line=cut))


FLUMES = []
for fl in H.get("flumes", []):
    P = np.array(fl["pts"], float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    FLUMES.append((LineString(PchipInterpolator(s, P)(np.linspace(0, s[-1], 80))), fl["w"]))


def dist(geom, x, y):
    return shapely.distance(geom, shapely.points(x, y))


def wetness(x, y):
    """0 on dry land, 1 in the middle of a stream or pond; also the carve depth."""
    k, dep = np.zeros(x.shape), np.zeros(x.shape)
    for st in STREAMS:
        d = dist(st["line"], x, y) + 0.25 * fbm(x, y, 0.8, 7)
        t = 1 - ss(st["w"] * 0.7, st["w"] * 1.5, d)
        k, dep = np.maximum(k, t), np.maximum(dep, t * st["depth"])
    for p in H["ponds"]:
        d = np.hypot((x - p["x"]) / p["rx"], (y - p["y"]) / p["ry"]) + 0.12 * fbm(x, y, 0.7, 8)
        t = 1 - ss(0.75, 1.25, d)
        k, dep = np.maximum(k, t), np.maximum(dep, t * p["depth"])
    return k, dep


def ground(x, y, inside=None):
    """Sculpted terrain height. Inside the lanes it is the playing surface."""
    d = dist(turf, x, y)
    hl = lane_height(x, y)
    e = dist(outline.boundary, x, y)
    nat = lift_at(x, y) + 0.12 + 0.22 * fbm(x, y, 0.16, 21)
    for cx, cy, r, up in H["hills"]:
        nat = nat + up * (1 - ss(0, 1, np.hypot(x - cx, y - cy) / r))
    if H.get("rise"):
        nat = nat + np.interp(y, *zip(*H["rise"]))
    width = 2.0 + 0.95 * np.abs(hl - lift_at(x, y))
    t = ss(0.3, 1, d / width)
    mound = np.minimum(hl, 9) - 0.05
    h = mound * (1 - t) + nat * t
    wet, dep = wetness(x, y)
    h = h - dep * (ss(0.0, 0.55, d) if not H["bridges"] else np.where(dist(bridge, x, y) < 0.4, 1, ss(0.0, 0.55, d)))
    for ln, w in FLUMES:
        h = h - 0.34 * (1 - ss(w * 0.6, w * 1.35, dist(ln, x, y))) * ss(0.1, 0.6, d)
    h = h - 0.2 * (1 - ss(0, 1.1, e)) ** 2
    if H["bridges"]:
        h = np.where(shapely.contains_xy(bridge, x, y), np.minimum(h, hl - 0.16), h)
    if inside is None:
        inside = shapely.contains_xy(turf, x, y)
    return np.where(inside, hl, h)


# ------------------------------------------------------------------ meshes
sc = model.reset()


def add_mesh(name, V, F, cols=None, uv=None, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F])
    idx = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", idx)
    if cols is not None:
        c = np.c_[np.asarray(cols)[:, :3], np.ones(len(cols))].astype(np.float32)
        me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER").data.foreach_set("color", c[idx].ravel())
    if uv is not None:
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uv, np.float32)[idx].ravel())
    me.polygons.foreach_set("use_smooth", [smooth] * len(me.polygons))
    me.materials.append(mat or model.vcol_material())
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


x0, y0, x1, y1 = outline.bounds
x0, y0, x1, y1 = x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 0.5
SIZE = max(x1 - x0, y1 - y0)


def uv_of(x, y):
    return np.c_[(np.asarray(x) - x0) / SIZE, (np.asarray(y) - y0) / SIZE]


def sample_ring(poly, step):
    pts = []
    for g in polys(poly):
        for r in [g.exterior, *g.interiors]:
            c = np.array(r.coords)
            for a, b in zip(c, c[1:]):
                k = max(1, int(np.hypot(*(b - a)) / step))
                pts += [a + (b - a) * i / k for i in range(k)]
    return np.array(pts)


gx, gy = np.meshgrid(np.arange(x0, x1, 0.36), np.arange(y0, y1, 0.36))
P = np.c_[gx.ravel(), gy.ravel()] + nrng.uniform(-0.1, 0.1, (gx.size, 2))
P = P[shapely.contains_xy(outline.buffer(-0.16), *P.T) & (dist(turf, *P.T) > 0.14)]
fx, fy = np.meshgrid(np.arange(x0, x1, 0.2), np.arange(y0, y1, 0.2))
Q = np.c_[fx.ravel(), fy.ravel()]
Q = Q[shapely.contains_xy(turf.buffer(-0.08), *Q.T) & (np.hypot(Q[:, 0] - CUP[0], Q[:, 1] - CUP[1]) > CUP_R + 0.1)]
edge_in = sample_ring(turf.buffer(-0.004, join_style="mitre"), 0.2)
edge_out = sample_ring(turf.buffer(0.03, join_style="mitre"), 0.2)
edge_out = edge_out[shapely.contains_xy(outline, *edge_out.T)]
ca = np.arange(40) / 40 * math.tau
cup_ring = np.c_[CUP[0] + CUP_R * np.cos(ca), CUP[1] + CUP_R * np.sin(ca)]
ALL = np.vstack([ring, P, Q, edge_in, edge_out, cup_ring, [CUP]])
T = Delaunay(ALL).simplices
cen = ALL[T].mean(1)
keep = shapely.contains_xy(outline, *cen.T) & (np.hypot(cen[:, 0] - CUP[0], cen[:, 1] - CUP[1]) > CUP_R * 0.985)
T = T[keep]
Z = ground(*ALL.T)
a, b, c = (ALL[T[:, i]] for i in range(3))
flip = np.cross(b - a, c - a) < 0
T[flip] = T[flip][:, ::-1]
gmat = bpy.data.materials.new("Ground")
gmat.use_nodes = True
ground_ob = add_mesh("ground", np.c_[ALL, Z], T, uv=uv_of(*ALL.T), mat=gmat)

# --- cliff: rings shrinking towards a keel, stepped into strata
V, C, F = [], [], []
ringsN = 34
rockc, dark, light, moss = np.array(lin(TH["rock"])), np.array(PAL["rockd"]), np.array(PAL["rockl"]), np.array(lin(TH["grass"][2]))
start = 0
for isle, rg in zip(ISLES, RINGS):
    nr, v0 = len(rg), len(V)
    rim = Z[start:start + nr]
    start += nr
    cx, cy = isle.centroid.x, isle.centroid.y
    R0 = math.sqrt(isle.area / math.pi)
    DEPTH = R0 * 1.05
    for k in range(ringsN):
        t = (k / (ringsN - 1)) ** 1.35
        for i, (px, py) in enumerate(rg):
            n3 = Vector((px * 0.13, py * 0.13, HOLE * 9 + t * 2.2))
            big = noise.fractal(n3, 1, 2, 4)
            rid = 1 - abs(noise.noise(Vector((px * 0.42, py * 0.42, t * 3 + HOLE)))) * 2
            hgt = DEPTH * (0.8 + 0.5 * noise.noise(Vector((px * 0.1, py * 0.1, 3))))
            sh = (1 - t) ** 0.8 * (1 - 0.1 * ss(0, 0.05, t))
            strata = 0.03 * math.sin(t * 46 + big * 5) * ss(0.02, 0.12, t)
            sh = sh * (1 + ss(0.02, 0.2, t) * (0.2 * big + 0.09 * rid) + strata)
            z = rim[i] * (1 - ss(0, 0.45, t)) - hgt * t + ss(0.03, 0.2, t) * 0.7 * noise.noise(Vector((px * 0.5, py * 0.5, t * 9)))
            V.append((cx + (px - cx) * sh, cy + (py - cy) * sh, z))
            s = 0.5 + 0.5 * math.sin(z * 2.1 + big * 4)
            col = rockc * (0.72 + 0.5 * s) * (1 - 0.35 * t) + light * 0.16 * max(0, rid)
            g = float(np.clip(1.25 - t * 26 + big * 1.4, 0, 1))
            C.append(col * (1 - g) + moss * g * 0.8)
    for k in range(ringsN - 1):
        for i in range(nr):
            j = (i + 1) % nr
            F.append((v0 + k * nr + i, v0 + (k + 1) * nr + i, v0 + (k + 1) * nr + j, v0 + k * nr + j))
cx, cy = (outline.centroid.x, outline.centroid.y) if len(ISLES) == 1 else ((outline.bounds[0] + outline.bounds[2]) / 2, (outline.bounds[1] + outline.bounds[3]) / 2)
R0 = math.sqrt(outline.area / math.pi) if len(ISLES) == 1 else SIZE * 0.4
cliff = add_mesh("cliff", V, F, C)
cliff.data.set_sharp_from_angle(angle=math.radians(32))

# --- water surface
wet_shape = []
for st in STREAMS:
    wet_shape.append((st["line"].buffer(st["w"] * 1.45, cap_style="flat"), st["level"]))
for p in H["ponds"]:
    e = shapely.affinity.scale(Point(p["x"], p["y"]).buffer(1.25, 24), p["rx"], p["ry"])
    wet_shape.append((e, p["level"]))
water_poly = unary_union([w for w, _ in wet_shape]).intersection(outline.buffer(0.12))
if not H["bridges"]:
    water_poly = water_poly.difference(turf.buffer(0.05))
LEVEL = wet_shape[0][1]
wg = np.arange(0, SIZE, 0.4)
wp = np.array([(x0 + a, y0 + b) for a in wg for b in wg])
wp = wp[shapely.contains_xy(water_poly.buffer(-0.15), *wp.T)]
WA = np.vstack([wp, sample_ring(water_poly, 0.35)])
WT = Delaunay(WA).simplices
wc = WA[WT].mean(1)
WT = WT[shapely.contains_xy(water_poly, *wc.T)]
a, b, c = (WA[WT[:, i]] for i in range(3))
fl = np.cross(b - a, c - a) < 0
WT[fl] = WT[fl][:, ::-1]
wmat = bpy.data.materials.new("Water")
WL = LEVEL + lift_at(*WA.T)
wdepth = np.clip((WL - ground(*WA.T)) / 0.5, 0, 1)
water = add_mesh("water", np.c_[WA, WL], WT, np.c_[wdepth, wdepth, wdepth], uv_of(*WA.T), wmat)

fmat = bpy.data.materials.new("Falls")
FALLS = []
for q, fa in enumerate(H["falls"]):
    ln = np.array(STREAMS[fa["stream"]]["line"].coords)
    p, back = (ln[-1], ln[-4]) if fa["end"] == -1 else (ln[0], ln[3])
    d = (p - back) / np.hypot(*(p - back))
    s = np.array([-d[1], d[0]])
    V, U, F = [], [], []
    top = LEVEL + float(lift_at(*(p - d * 0.6)))
    rows, cols = 26, 9
    for i in range(rows):
        t = i / (rows - 1)
        drop = fa["drop"] * t ** 1.6
        out = -0.5 + 0.55 * min(1, t * 7) + 0.42 * math.sqrt(drop)
        for j in range(cols):
            v = j / (cols - 1) * 2 - 1
            w = fa["w"] * (0.78 + 0.3 * t)
            c = p + d * (out + 0.16 * (1 - v * v)) + s * v * w
            V.append((c[0], c[1], top + 0.02 - drop))
            U.append((j / (cols - 1), t))
    for i in range(rows - 1):
        for j in range(cols - 1):
            k = i * cols + j
            F.append((k, k + cols, k + cols + 1, k + 1))
    add_mesh(f"falls{q}", V, F, None, U, fmat)
    FALLS.append(dict(x=float(p[0]), y=float(p[1]), z=top, dx=float(d[0]), dy=float(d[1]), w=fa["w"], drop=fa["drop"]))

# --- flumes: ribbons of water laid over the channels carved in the hillsides
for q, (ln, w) in enumerate(FLUMES):
    n, cols = int(ln.length / 0.25) + 1, 7
    V, U, F = [], [], []
    for i in range(n):
        s = i / (n - 1) * ln.length
        p, a, b = ln.interpolate(s), ln.interpolate(max(0, s - 0.1)), ln.interpolate(min(ln.length, s + 0.1))
        d = np.array([b.x - a.x, b.y - a.y])
        d /= np.hypot(*d)
        row = np.array([(p.x - d[1] * w * k, p.y + d[0] * w * k) for k in np.linspace(-1, 1, cols)])
        z = float(ground(*row[2:5].T).max()) + 0.07
        for j, (x, y) in enumerate(row):
            V.append((x, y, max(z, LEVEL + 0.03)))
            U.append((j / (cols - 1), s))
    for i in range(n - 1):
        for j in range(cols - 1):
            k = i * cols + j
            F.append((k, k + 1, k + cols + 1, k + cols))
    add_mesh(f"flume{q}", V, F, None, U, fmat)

# --- curbs: individually cut stones that follow the lane edge
open_boxes = unary_union([box(x - hx, y - hy, x + hx, y + hy) for x, y, hx, hy in H["open_edges"]])
edges = unary_union([LineString(r.coords) for g in polys(fair) for r in [g.exterior, *g.interiors]])
if H["open_edges"]:
    edges = edges.difference(open_boxes)
stone_edges = edges.difference(bridge.buffer(0.02)) if H["bridges"] else edges
stone_edges = shapely.ops.linemerge(stone_edges) if stone_edges.geom_type != "LineString" else stone_edges
WALLS = shapely.ops.linemerge(edges) if edges.geom_type != "LineString" else edges


def lines(g):
    return [l for l in (g.geoms if hasattr(g, "geoms") else [g]) if l.length > 0.05]


m = Model(H["seed"])
for ln in lines(stone_edges):
    closed = ln.is_ring
    pts = np.array(ln.coords)
    # Break at real corners so stones never cut across them.
    runs, cur = [], [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        cur.append(b)
        u, v = b - a, c - b
        if abs(np.cross(u, v)) > 0.42 * np.hypot(*u) * np.hypot(*v):
            runs.append(cur)
            cur = [b]
    runs.append(cur + [pts[-1]])
    for r in runs:
        r = LineString(r)
        k = max(1, round(r.length / 0.62))
        for i in range(k):
            a, b = r.interpolate(i / k * r.length), r.interpolate((i + 1) / k * r.length)
            mx, my = (a.x + b.x) / 2, (a.y + b.y) / 2
            ang, ln2 = math.atan2(b.y - a.y, b.x - a.x), math.hypot(b.x - a.x, b.y - a.y)
            nx, ny = -math.sin(ang), math.cos(ang)
            if fair.contains(Point(mx + nx * 0.1, my + ny * 0.1)):
                nx, ny = -nx, -ny
            za, zb = (float(lane_height(np.array([q.x - nx * 0.02]), np.array([q.y - ny * 0.02]))[0]) for q in (a, b))
            m.box((ln2 * 0.985, CURB_W, CURB_H + 0.3), (mx + nx * CURB_W / 2, my + ny * CURB_W / 2, (za + zb) / 2 + CURB_H - (CURB_H + 0.3) / 2),
                  mix(PAL["stonel"], PAL["cream"], 0.45), rot=(m.rng.uniform(-0.02, 0.02), -math.atan2(zb - za, ln2), ang), bevel=0.055, jitter=0.1, wobble=0.006)
    # Cornerstones fill the notch on the outside of each convex corner.
    loop = np.vstack([pts, pts[1]]) if closed else pts
    for a, b, c in zip(loop, loop[1:], loop[2:]):
        u, v = (b - a) / np.hypot(*(b - a)), (c - b) / np.hypot(*(c - b))
        if abs(np.cross(u, v)) < 0.42:
            continue
        out = u - v
        out /= np.hypot(*out)
        if fair.contains(Point(*(b + out * 0.12))):
            continue
        half = 1 / math.sqrt((1 + float(u @ v)) / 2) * CURB_W / 2
        q = b + out * half
        z = float(lane_height(np.array([b[0]]), np.array([b[1]]))[0])
        m.box((CURB_W * 1.12, CURB_W * 1.12, CURB_H + 0.34), (q[0], q[1], z + CURB_H + 0.03 - (CURB_H + 0.34) / 2), mix(PAL["stonel"], PAL["cream"], 0.45),
              rot=(0, 0, math.atan2(out[1], out[0]) + math.pi / 4), bevel=0.055, jitter=0.08)
    if not closed:
        for q in (pts[0], pts[-1]):
            for b in H["open_edges"]:
                if math.hypot(q[0] - b[0], q[1] - b[1]) < 3:
                    zz = float(lane_height(np.array([q[0]]), np.array([q[1]]))[0])
                    v = 1 if q[1] > b[1] else -1
                    m.cyl(0.22, 0.75, (q[0], q[1] + v * 0.18, zz - 0.3), "stonel", seg=12, bevel=0.05)
                    m.blob(0.16, (q[0], q[1] + v * 0.18, zz + 0.52), "red", sub=2)
m.finish("curbs", sharp=50)

if H["bridges"]:
    m = Model(5)
    for b in H["bridges"]:
        k = 13
        for i in range(k):
            xa = b["x0"] + (b["x1"] - b["x0"]) * i / k
            xb = b["x0"] + (b["x1"] - b["x0"]) * (i + 1) / k
            za, zb = lane_height(np.array([xa, xb]), np.full(2, b["y"]))
            m.box(((xb - xa) * 0.97, b["w"] * 2 + 0.75, 0.12), ((xa + xb) / 2, b["y"], (za + zb) / 2 - 0.058), "wood",
                  rot=(0, -math.atan2(zb - za, xb - xa), 0), bevel=0.018, jitter=0.16)
        xs = np.linspace(b["x0"] - 0.15, b["x1"] + 0.15, 12)
        zs = lane_height(xs, np.full(12, b["y"]))
        for s in (-1, 1):
            y = b["y"] + s * (b["w"] + 0.14)
            m.tube([(x, y, z + 0.17) for x, z in zip(xs, zs)], 0.13, "woodl", seg=10)
            m.tube([(x, y + s * 0.02, z + 0.74) for x, z in zip(xs, zs)], 0.06, "woodl", seg=8)
            m.tube([(x, y, z - 0.24) for x, z in zip(xs, zs)], 0.13, "woodd", seg=8)
            for x, z in list(zip(xs, zs))[1::3]:
                m.box((0.12, 0.12, 1.05), (x, y + s * 0.03, z + 0.36), "woodd", bevel=0.025)
                m.blob(0.085, (x, y + s * 0.03, z + 0.92), "brass", sub=1)
    m.finish("bridge", sharp=45)


def gz(x, y):
    return float(ground(np.array([float(x)]), np.array([float(y)]))[0])


taken = []
for i, (name, x, y, rot, s) in enumerate(H["props"]):
    m = Model(i + 40)
    z = LEVEL + float(lift_at(x, y)) - 0.02 if name in props.FLOATS else gz(x, y)
    m.push((x, y, z - (0.05 if name not in props.FLUSH else 0)), (0, 0, rot), s)
    props.BUILDERS[name](m)
    m.pop()
    m.finish(f"prop_{name}", sharp=40)
    taken.append((x, y, props.FOOTPRINT.get(name, 0.8) * s))

RIDE = None
if H.get("ride"):
    RIDE, track = rides.build(H["ride"])
    if track is not None:
        m = Model(77)
        e0, e1 = H["ride"]["climb"][-1], H["ride"]["out"][0]
        props_rides.rails(m, track, gz, ((e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2, e0[2], H["ride"]["loop"]))
        m.finish("prop_track", sharp=45)
        taken += [(x, y, 0.75) for x, y, *_ in track[::12]]
    for name, f in props_rides.VEHICLES[RIDE["kind"]].items():
        m = Model(78)
        f(m)
        m.finish(name, sharp=45).location.z = 60  # parked out of sight of the light bake

for i, name in enumerate(H.get("parts", [])):
    m = Model(i + 90)
    props.PARTS[name](m)
    m.finish(f"part_{name}", sharp=45).location = (600 + 40 * i, 0, 0)

# ------------------------------------------------------------------ planting
INST = []


def place(kind, x, y, s=1.0, tint=None, rot=None, z=None, sink=0.0):
    INST.append(dict(k=kind, p=[round(x, 3), round(y, 3), round((gz(x, y) if z is None else z) - sink, 3)],
                     r=round(rng.uniform(0, math.tau) if rot is None else rot, 3), s=round(s, 3), c=tint))


def free(x, y, r):
    return all(math.hypot(x - a, y - b) > r + c for a, b, c in taken)


CAN = H.get("cannon")
tee_view = box(H["tee"][0] - 2.6, H["tee"][1] - 9, H["tee"][0] + 2.6, H["tee"][1] + 3)


def spot(clear, r, edge, tries=400, near=None):
    for _ in range(tries):
        if near:
            a = rng.uniform(0, math.tau)
            d = near[2] * math.sqrt(rng.random())
            x, y = near[0] + d * math.cos(a), near[1] + d * math.sin(a)
        else:
            x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if not outline.contains(Point(x, y)) or outline.boundary.distance(Point(x, y)) < edge:
            continue
        if fair.distance(Point(x, y)) < clear or not free(x, y, r):
            continue
        if clear > 0.7 and tee_view.contains(Point(x, y)):
            continue
        if wetness(np.array([x]), np.array([y]))[0][0] > 0.02:
            continue
        return x, y
    return None


taken += H.get("clearings", [])
m = Model(H["seed"])
for kind, count, clear, r in H.get("decor", []):
    for _ in range(count):
        q = spot(clear, r, 0.7)
        if q:
            m.push((*q, gz(*q) - 0.04), (0, 0, 0), rng.uniform(0.8, 1.15))
            props.BUILDERS[kind](m)
            m.pop()
            taken.append((*q, r))
if H.get("decor"):
    m.finish("prop_decor", sharp=40)

area = outline.area
TREES = ["treeA", "treeA", "treeB", "treeC", "pine", "pine"]
for _ in range(int(area / 26 * H["tree_density"])):
    q = spot(1.5, 0.95, 0.8)
    if not q:
        break
    k = rng.choice(TREES)
    s = rng.uniform(0.72, 1.12) * (0.8 if fair.distance(Point(q)) < 2.4 else 1)
    place(k, *q, s, rng.choice(TH["pines"] if k == "pine" else TH["leaves"]), sink=0.05)
    taken.append((*q, 0.85 * s))
for _ in range(int(area / 20)):
    q = spot(0.75, 0.35, 0.4)
    if q:
        place("bush", *q, rng.uniform(0.55, 1.05), rng.choice(TH["leaves"][:4]), sink=0.06)
        taken.append((*q, 0.4))
for _ in range(int(area / 26)):
    q = spot(0.6, 0.3, 0.3)
    if q:
        place("rocks", *q, rng.uniform(0.5, 1.5), sink=0.03)
        taken.append((*q, 0.3))
for _ in range(int(area / 30)):
    c = spot(0.6, 0.2, 0.4)
    if c:
        k, tint = rng.choice([("daisy", "#ffffff"), ("tulip", "#ee5a4e"), ("tulip", "#f7b733"), ("poppy", "#f0633f"), ("poppy", "#ef8fb1"), ("daisy", "#ffe9f0")])
        for _ in range(rng.randint(5, 11)):
            q = spot(0.42, 0.02, 0.2, 20, (*c, 1.1))
            if q:
                place(k, *q, rng.uniform(0.8, 1.25), tint)
for _ in range(10):
    q = spot(0.7, 0.2, 0.4)
    if q:
        place("shrooms", *q, rng.uniform(0.8, 1.4))
for st in STREAMS:
    for _ in range(90):
        p = st["line"].interpolate(rng.uniform(0.8, st["line"].length - 0.8))
        a = rng.uniform(0, math.tau)
        x, y = p.x + st["w"] * 1.25 * math.cos(a), p.y + st["w"] * 1.25 * math.sin(a)
        z = gz(x, y) - float(lift_at(x, y))
        if fair.distance(Point(x, y)) < 0.55 or not free(x, y, 0.0) or not outline.contains(Point(x, y)):
            continue
        if LEVEL - 0.2 < z < LEVEL + 0.25:
            place("reed", x, y, rng.uniform(0.7, 1.2), "#9db84a")
        elif z >= LEVEL and rng.random() < 0.35:
            place("rocks", x, y, rng.uniform(0.4, 0.9), sink=0.05)
for p in H["ponds"]:
    for _ in range(7):
        x, y = p["x"] + rng.uniform(-0.7, 0.7) * p["rx"], p["y"] + rng.uniform(-0.7, 0.7) * p["ry"]
        if gz(x, y) - float(lift_at(x, y)) < LEVEL - 0.12 and free(x, y, 0.1) and fair.distance(Point(x, y)) > 0.6:
            place("lily", x, y, rng.uniform(0.7, 1.2), z=LEVEL + float(lift_at(x, y)))
lanterns = []
for g in polys(turf):
    ln = LineString(g.buffer(0.62).exterior.coords)
    k = int(ln.length / 6.5)
    for i in range(k):
        p = ln.interpolate((i + 0.5) / k * ln.length)
        if H.get("theme") and abs(p.x - H["tee"][0]) < 1.2 and p.y < H["tee"][1]:
            continue  # not between the camera and the tee
        if free(p.x, p.y, 0.05) and outline.buffer(-0.3).contains(p) and fair.distance(p) > 0.5 and wetness(np.array([p.x]), np.array([p.y]))[0][0] < 0.05:
            place("lantern", p.x, p.y, 0.95, rot=0)
            lanterns.append(p)

# ------------------------------------------------------------------ painted albedo
RES = 256 if QUICK else 4096
u, v = np.meshgrid((np.arange(RES) + 0.5) / RES * SIZE + x0, (RES - np.arange(RES) - 0.5) / RES * SIZE + y0)
fu, fv = u.ravel(), v.ravel()
lin3 = lambda h: np.array(lin(h)[:3])
inside = shapely.contains_xy(turf, fu, fv)
n1, n2, n3 = fbm(fu, fv, 0.22, 31), fbm(fu, fv, 1.3, 32), fbm(fu, fv, 6.0, 33, 3)
g0, g1, g2 = (lin3(c) for c in TH["grass"])
t1, t2 = ss(-0.25, 0.4, n1 + n2 * 0.3), ss(0.0, 0.45, -n1 + n2 * 0.5)
img = g0 + (g1 - g0) * t1[:, None] * 0.8
img = img + (g2 - img) * (t2 * 0.7)[:, None]
small = 512
su, sv = np.meshgrid((np.arange(small) + 0.5) / small * SIZE + x0, (small - np.arange(small) - 0.5) / small * SIZE + y0)
sh = ground(su.ravel(), sv.ravel()).reshape(small, small)
gyy, gxx = np.gradient(sh, SIZE / small)
up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((RES, RES), Image.BICUBIC)).ravel()
if "dirt" in TH:
    dk = ss(-0.02, 0.3, -n1 * 0.8 + n2 * 0.45)[:, None] * 0.85
    img = img + (lin3(TH["dirt"]) * (0.95 + 0.12 * n3[:, None]) - img) * dk
slope = up(np.hypot(gxx, gyy))
rockk = ss(0.95, 1.5, slope + n2 * 0.4)[:, None]
img = img + (lin3(TH["rock"]) * (0.95 + 0.25 * n3[:, None]) - img) * rockk
wetk = up(wetness(su.ravel(), sv.ravel())[0].reshape(small, small))
hh = up(sh - lift_at(su, sv))
sandk = (ss(0.12, -0.02, hh - LEVEL) if False else 1 - ss(-0.02, 0.14, hh - LEVEL + n2 * 0.05)) * (wetk > 0.03)
img = img + (lin3("#d9bd86") * (0.9 + 0.15 * n3[:, None]) - img) * sandk[:, None]
if "shore" in TH:
    col, wide = TH["shore"]
    ed = up(dist(outline.boundary, su.ravel(), sv.ravel()).reshape(small, small))
    k = 1 - ss(wide - 0.35, wide + 0.25, ed + n1 * 1.5 + n2 * 0.4)
    img = img + (lin3(col) * (0.94 + 0.12 * n3[:, None]) - img) * k[:, None]
# Fairway: mowing stripes along the lane, checker on the green
_, _, arc = along(fu[inside], fv[inside])
f0, f1 = (lin3(c) for c in TH["fair"])
st = ss(-0.12, 0.12, np.sin(arc * math.pi / 1.3))[:, None]
fc = f0 + (f1 - f0) * st
q0, q1 = (lin3(c) for c in TH["green"])
for gx_, gy_, gr in H["greens"]:
    d = np.hypot(fu[inside] - gx_, fv[inside] - gy_)
    k = ss(0.05, -0.05, 0) if False else 1 - ss(gr - 0.62, gr - 0.56, d + 0.0)
    ch = ss(-0.1, 0.1, np.sin(fu[inside] * math.pi / 0.9) * np.sin(fv[inside] * math.pi / 0.9))[:, None]
    fc = fc + (q0 + (q1 - q0) * ch - fc) * k[:, None]
for sx, sy, rx, ry in H["sand"]:
    d = np.hypot((fu[inside] - sx) / rx, (fv[inside] - sy) / ry) + 0.05 * n2[inside]
    k = 1 - ss(0.93, 0.99, d)
    ripple = 0.06 * np.sin((fu[inside] * 0.7 + fv[inside]) * 26 + n2[inside] * 4)
    fc = fc + (lin3("#efd6a0") * (1 + ripple[:, None]) - fc) * k[:, None]
    lip = np.exp(-((d - 1.0) / 0.035) ** 2)[:, None]
    fc = fc * (1 - 0.35 * lip)
tx, ty = H["tee"]
mat_ = (np.abs(fu[inside] - tx) < 0.62) & (np.abs(fv[inside] - ty) < 0.62)
fc = np.where(mat_[:, None], lin3("#4f9a6b"), fc)
line = mat_ & (np.maximum(np.abs(fu[inside] - tx), np.abs(fv[inside] - ty)) > 0.54)
fc = np.where(line[:, None], lin3("#fff3d6"), fc)
fc = fc * (1 + 0.05 * n3[inside][:, None] + 0.05 * n2[inside][:, None])
img = img * (1 + 0.12 * n3[:, None])
img[inside] = fc
srgb = np.where(img <= 0.0031308, img * 12.92, 1.055 * np.clip(img, 1e-6, None) ** (1 / 2.4) - 0.055)
alb = Image.fromarray((np.clip(srgb, 0, 1).reshape(RES, RES, 3) * 255).astype(np.uint8))
alb.save(os.path.join(OUT, f"albedo{HOLE}.png"))
if os.environ.get("ALBEDO_ONLY"):
    sys.exit(0)

# ------------------------------------------------------------------ light bake
nt = gmat.node_tree
bs = nt.nodes["Principled BSDF"]
bs.inputs["Roughness"].default_value = 0.95
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(os.path.join(OUT, f"albedo{HOLE}.png"))
nt.links.new(tex.outputs["Color"], bs.inputs["Base Color"])
wmat.use_nodes = True
wb = wmat.node_tree.nodes["Principled BSDF"]
wb.inputs["Base Color"].default_value = lin("#3aa6a8")
wb.inputs["Roughness"].default_value = 0.08
fmat.use_nodes = True
fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#dff3f2")

with bpy.data.libraries.load(os.path.join(HERE, "build", "kit.blend")) as (src, dst):
    dst.objects = list(src.objects)
kit = {o.name: o for o in dst.objects if o}
leaf = bpy.data.materials.get("Leaf")
leaf.use_nodes = True
lt = leaf.node_tree
li = lt.nodes.new("ShaderNodeTexImage")
li.image = bpy.data.images.load(os.path.join(OUT, "leaf.png"))
oi = lt.nodes.new("ShaderNodeObjectInfo")
vc = lt.nodes.new("ShaderNodeVertexColor")
vc.layer_name = "Col"
mx = lt.nodes.new("ShaderNodeMix")
mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
mx.inputs[0].default_value = 1
lt.links.new(oi.outputs["Color"], mx.inputs[6])
lt.links.new(vc.outputs["Color"], mx.inputs[7])
lt.links.new(mx.outputs[2], lt.nodes["Principled BSDF"].inputs["Base Color"])
lt.links.new(li.outputs["Alpha"], lt.nodes["Principled BSDF"].inputs["Alpha"])
tintm = leaf.copy()
tintm.name = "Tint"
for l in list(tintm.node_tree.links):
    if l.to_socket.name == "Alpha":
        tintm.node_tree.links.remove(l)
for k in ("pine_solid", "daisy", "tulip", "poppy", "reed"):
    pass
kit["pine_solid"].data.materials[0] = tintm
PARTS = dict(treeA=["treeA_trunk", "treeA_leaf"], treeB=["treeB_trunk", "treeB_leaf"], treeC=["treeC_trunk", "treeC_leaf"],
             pine=["pine_trunk", "pine_solid"], bush=["bush_leaf"])
helpers = []


def inst(part, loc, rot=(0, 0, 0), s=1.0, tint=None):
    o = bpy.data.objects.new("inst", kit[part].data)
    o.location, o.rotation_euler, o.scale = loc, rot, (s, s, s)
    if tint:
        o.color = lin(tint)
    sc.collection.objects.link(o)
    helpers.append(o)
    return o


for q in INST:
    for part in PARTS.get(q["k"], [q["k"]]):
        inst(part, q["p"], (0, 0, q["r"]), q["s"], q["c"])
for x, y, r in H["bumpers"]:
    inst("bumper", (x, y, gz(x, y)), s=r / 0.42)
bpy.context.view_layer.update()

SUN = Vector((0.80, 0.28, -0.50)).normalized()  # travel direction of the light
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.color, sun.data.angle = 4.2, (1.0, 0.74, 0.44), 0.03
sun.rotation_euler = SUN.to_track_quat("-Z", "Y").to_euler()
sc.collection.objects.link(sun)
w = bpy.data.worlds.new("sky")
sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.62, 0.70, 0.95, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = 1.0

LM = 64 if QUICK else 1024
lm = bpy.data.images.new("lm", LM, LM, float_buffer=True)
node = nt.nodes.new("ShaderNodeTexImage")
node.image = lm
nt.nodes.active = node
for o in sc.objects:
    o.select_set(o is ground_ob)
bpy.context.view_layer.objects.active = ground_ob
sc.cycles.samples = 4 if QUICK else 256
sc.render.bake.margin = 6


def bake(direct, indirect):
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={k for k, on in (("DIRECT", direct), ("INDIRECT", indirect)) if on})
    a = np.empty(LM * LM * 4, np.float32)
    lm.pixels.foreach_get(a)
    return a.reshape(LM, LM, 4)[..., :3].copy()


flumes = [o for o in sc.objects if o.name.startswith("flume")]
for o in [cliff, *flumes]:
    o.hide_render = True  # thin water, and cliffs folding over the edge of a deep gorge, would bake the ground beneath black
sun.hide_render = True
sky = bake(True, True)
sun.hide_render = False
bounce = bake(False, True)
for o in [cliff, *flumes]:
    o.hide_render = False
bounce -= 0  # sun + sky bounce; the sky's own second bounce is negligible
light = np.clip(sky * 0.85 + bounce * 0.9, 0, 2) / 2
blur = []
for ch in range(3):
    im = Image.fromarray((np.clip(light[::-1, :, ch], 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
    blur.append(im.filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(0.8)))
Image.merge("RGB", blur).save(os.path.join(OUT, f"light{HOLE}.png"))

# Vertex occlusion for the static stonework and props, baked in place
aow = bpy.data.worlds.new("ao")
sc.world = aow
aow.light_settings.distance = 1.1
sc.cycles.samples = 1 if QUICK else 48
sc.render.bake.target = "VERTEX_COLORS"
statics = [o for o in sc.objects if o.type == "MESH" and (o.name in ("curbs", "bridge", "cliff") or o.name.startswith(("prop_", "ride_", "part_")))]
for ob in statics:
    me = ob.data
    ao = me.color_attributes.new("AO", "FLOAT_COLOR", "CORNER")
    me.color_attributes.active_color = ao
    for o in sc.objects:
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO")
    n = len(me.loops)
    a, c = np.empty(n * 4, np.float32), np.empty(n * 4, np.float32)
    me.color_attributes["AO"].data.foreach_get("color", a)
    me.color_attributes["Col"].data.foreach_get("color", c)
    a, c = a.reshape(-1, 4), c.reshape(-1, 4)
    c[:, :3] *= 0.3 + 0.7 * np.clip(a[:, :1], 0, 1)
    me.color_attributes["Col"].data.foreach_set("color", c.ravel())
    me.color_attributes.remove(me.color_attributes["AO"])
    me.color_attributes.active_color = me.color_attributes["Col"]

for o in sc.objects:
    if o.name.startswith("ride_"):
        o.location.z = 0

# ------------------------------------------------------------------ data
CELL = H.get("cell", 0.125)
nx, ny = int(SIZE / CELL) + 1, int(SIZE / CELL) + 1
hx, hy = np.meshgrid(x0 + np.arange(nx) * CELL, y0 + np.arange(ny) * CELL)
lane = lane_height(hx.ravel(), hy.ravel())
terr = ground(hx.ravel(), hy.ravel())
off = ~shapely.contains_xy(outline, hx.ravel(), hy.ravel())
q16 = lambda a: np.clip(np.round(a / 0.0002), -32767, 32767).astype("<i2")
terr = np.where(off, -6.5, terr)
q16(lane).tofile(os.path.join(OUT, f"height{HOLE}.bin"))
with open(os.path.join(OUT, f"height{HOLE}.bin"), "ab") as f:
    q16(terr).tofile(f)
r3 = lambda pts: [[round(float(a), 3) for a in p] for p in pts]
data = dict(
    hole=HOLE, name=H["name"], par=H["par"], origin=[x0, y0], size=SIZE, cell=CELL, grid=[nx, ny],
    tee=H["tee"], aim=H["aim"], cup=[*CUP, float(lane_height(np.array([CUP[0]]), np.array([CUP[1]]))[0])], cupR=CUP_R, level=LEVEL,
    fairway=[r3(g.exterior.coords) for g in polys(fair)],
    walls=[r3(l.coords) for l in lines(WALLS)], curbH=CURB_H, curbW=CURB_W,
    path=[r3(p) for p in H["paths"]], sand=H["sand"], greens=H["greens"], bumpers=H["bumpers"], movers=H["movers"],
    solids=H["solids"], cannon=H.get("cannon"), ride=RIDE, lifts=H.get("lifts", []), clearings=H.get("clearings", []), gadgets=H.get("gadgets"), falls=FALLS, instances=INST, outline=r3(ring[::3]), center=[cx, cy], radius=R0,
    theme=TH, props=[[p[0], *p[1:3]] for p in H["props"]],
)
json.dump(data, open(os.path.join(OUT, f"course{HOLE}.json"), "w"), separators=(",", ":"))

for o in sc.objects:
    if o.name.startswith("part_"):
        o.location = (0, 0, 0)
    o.select_set(o.type == "MESH" and o not in helpers)
nt.links.clear()  # textures are wired up at runtime
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"island{HOLE}.glb"), export_format="GLB", use_selection=True, export_yup=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                          export_image_format="NONE", export_animations=False)

# ------------------------------------------------------------------ beauty preview
for o in sc.objects:
    o.hide_render = o.name.startswith("part_")
nt.links.new(tex.outputs["Color"], bs.inputs["Base Color"])
nt.links.new(bs.outputs[0], nt.nodes["Material Output"].inputs[0])
sc.world = w
if RIDE:
    p, q = Vector(RIDE["path"][0][:3]), Vector(RIDE["path"][4][:3])
    for o in sc.objects:
        if o.name.startswith("ride_"):
            o.location, o.rotation_euler = p, (0, 0, math.atan2(q.y - p.y, q.x - p.x) - math.pi / 2)
            o.hide_render = o.name == "ride_chute"
        if o.name == "ride_prop":
            o.location = p + Vector((0, 1.3, 0.64))
for mv in H["movers"]:
    part = dict(rotor="sails", pendulum="log", spinner="spinner", snail="snail")[mv["kind"]]
    inst(part, (mv["x"], mv["y"], mv["z"]), (0, 0.5 if mv["kind"] == "rotor" else 0, 0))
inst("flagpole", (CUP[0], CUP[1], data["cup"][2]))
inst("cup", (CUP[0], CUP[1], data["cup"][2]))
if CAN:
    inst("cannon", (CAN["x"], CAN["y"], 0))
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
sc.cycles.samples = 16 if QUICK else 64
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 1000
for tag, pos, tgt, lens in (
    ("wide", (cx - R0 * 0.6, cy - R0 * 3.0, R0 * 1.7), (cx, cy, -R0 * 0.25), 40),
    ("tee", (tx + 1.6, ty - 7.5, gz(tx, ty) + 5.2), (tx + 1, ty + 7, 0), 32),
):
    cam.location, cam.data.lens = pos, lens
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = os.path.join(HERE, "build", f"hole{HOLE}_{tag}.png")
    bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "build", f"island{HOLE}.blend"))
print("ISLAND DONE", HOLE, len(INST), "instances; area", round(area))
