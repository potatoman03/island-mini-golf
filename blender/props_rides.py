"""Scenery and vehicles for the ride holes: Airmail Bay (biplane) and Runaway Mine (mine cart).

Importing this module adds its props to props.BUILDERS and props.FOOTPRINT. Vehicles face +Y with the ground at z=0.
"""
import math

import numpy as np
from mathutils import Matrix, Vector

import props
from model import PAL, lin, mix

TAU = math.tau
COPPER, SAND, TERRA, SAGE = lin("#d8864e"), lin("#f0dcae"), lin("#c8693f"), lin("#6f9c5a")


# ------------------------------------------------------------------ biplane
def plane_body(m):
    """Chubby toy biplane, 2.5 m long, open cockpit where the ball sits."""
    ring = [(-1.25, 0.09, 0.74), (-0.8, 0.2, 0.7), (-0.35, 0.31, 0.66), (0.15, 0.37, 0.64), (0.6, 0.38, 0.64), (0.95, 0.34, 0.64)]
    m.push((0, 0, 0), (-math.pi / 2, 0, 0))
    for a, b in zip(ring, ring[1:]):
        m.push((0, 0, 0))
        n = 18
        import bmesh
        bm = bmesh.new()
        rows = [[bm.verts.new((r * math.cos(TAU * i / n), -z - r * 1.08 * math.sin(TAU * i / n), y)) for i in range(n)] for y, r, z in (a, b)]
        for i in range(n):
            j = (i + 1) % n
            ang = TAU * (i + 0.5) / n
            # Leave the top open around the cockpit.
            if b[0] <= 0.16 and a[0] >= -0.36 and math.sin(ang) > 0.55:
                continue
            bm.faces.new((rows[0][i], rows[1][i], rows[1][j], rows[0][j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        m._merge(bm, "red", 0)
        m.pop()
    m.pop()
    m.blob((0.27, 0.3, 0.12), (0, -0.1, 0.62), "dark", sub=2, jitter=0)
    m.tube([(0.24 * math.cos(a), -0.1 + 0.29 * math.sin(a), 0.955 - 0.05 * math.sin(a) ** 2) for a in (TAU * i / 20 for i in range(21))], 0.04, "woodl", seg=7, cap=False)
    m.lathe([(0.35, 0), (0.41, 0.03), (0.41, 0.2), (0.33, 0.3), (0.14, 0.33), (0, 0.33)], (0, 0.88, 0.64), "yellow", seg=22, rot=(-math.pi / 2, 0, 0), jitter=0)
    for i in range(7):
        a = TAU * i / 7
        m.cyl(0.05, 0.12, (0.3 * math.cos(a), 1.12, 0.64 + 0.3 * math.sin(a)), "iron", rot=(-math.pi / 2, 0, 0), seg=8)
    # Cream stripe and tail
    m.lathe([(0.352, -0.05), (0.362, 0), (0.368, 0.05)], (0, 0.08, 0.645), "cream", seg=18, rot=(-math.pi / 2, 0, 0), jitter=0, cap=False, squash=1.08)
    m.box((1.0, 0.36, 0.055), (0, -1.12, 0.76), "yellow", bevel=0.025, jitter=0)
    m.box((1.0, 0.1, 0.058), (0, -1.28, 0.76), "red", bevel=0.02, jitter=0)
    m.prism([(-0.22, 0), (0.2, 0), (-0.02, 0.5), (-0.24, 0.5)], 0.055, "yellow", loc=(0, -1.12, 0.78), rot=(0, 0, math.pi / 2), jitter=0)
    # Wings
    for z, y, w in ((0.5, 0.42, 2.7), (1.42, 0.5, 3.0)):
        m.box((w, 0.62, 0.075), (0, y, z), "yellow", bevel=0.035, seg=3, jitter=0)
        for s in (-1, 1):
            m.box((0.34, 0.63, 0.08), (s * (w / 2 - 0.36), y, z), "red", bevel=0.03, jitter=0)
            m.blob((0.17, 0.31, 0.038), (s * w / 2, y, z), "yellow", sub=2, jitter=0)
    for s in (-1, 1):
        for x in (0.62, 1.12):
            for y in (0.26, 0.68):
                m.tube([(s * x, y, 0.52), (s * x * 1.03, y + 0.06, 1.4)], 0.024, "woodd", seg=6)
        for y in (0.3, 0.66):
            m.tube([(s * 0.24, y, 0.9), (s * 0.34, y + 0.04, 1.4)], 0.022, "woodd", seg=6)
        m.tube([(s * 0.62, 0.48, 0.52), (s * 1.12, 0.52, 1.4)], 0.009, "iron", seg=4)
        m.tube([(s * 1.12, 0.48, 0.52), (s * 0.62, 0.52, 1.4)], 0.009, "iron", seg=4)
        # Undercarriage
        m.tube([(s * 0.2, 0.5, 0.36), (s * 0.42, 0.56, 0.17)], 0.032, "woodd", seg=6)
        m.lathe([(0.04, -0.05), (0.13, -0.06), (0.165, -0.03), (0.165, 0.03), (0.13, 0.06), (0.04, 0.05)], (s * 0.45, 0.56, 0.165), "dark", seg=16, rot=(0, math.pi / 2, 0), jitter=0)
        m.cyl(0.07, 0.13, (s * 0.45 - 0.065, 0.56, 0.165), "cream", rot=(0, math.pi / 2, 0), seg=10)
    m.tube([(-0.45, 0.56, 0.165), (0.45, 0.56, 0.165)], 0.022, "iron", seg=6)
    m.tube([(0, -1.05, 0.62), (0, -1.2, 0.06)], 0.026, "woodd", seg=6)
    # An envelope painted on each side, and a mail sack strapped behind the seat
    for s in (-1, 1):
        m.box((0.02, 0.36, 0.23), (s * 0.375, 0.62, 0.68), "white", bevel=0.008, jitter=0)
        m.tube([(s * 0.39, 0.45, 0.785), (s * 0.392, 0.62, 0.67), (s * 0.39, 0.79, 0.785)], 0.011, "teal", seg=5)
    m.blob((0.15, 0.2, 0.13), (0, -0.62, 0.95), "straw", sub=2, amp=0.12, freq=2)
    m.tube([(-0.17, -0.62, 0.86), (0, -0.62, 1.09), (0.17, -0.62, 0.86)], 0.016, "red", seg=5)


def plane_prop(m):
    """Propeller around the Y axis, hub at the origin."""
    for s in (0, 1):
        m.push((0, 0, 0), (0, math.pi * s, 0))
        m.box((0.14, 0.04, 0.6), (0, 0, 0.34), "woodl", rot=(0, 0, 0.35), bevel=0.018, taper=0.75, jitter=0)
        m.box((0.115, 0.044, 0.12), (0, 0, 0.6), "red", rot=(0, 0, 0.35), bevel=0.015, jitter=0)
        m.pop()
    m.lathe([(0.1, -0.04), (0.11, 0.02), (0.07, 0.12), (0, 0.17)], (0, 0, 0), "cream", seg=14, rot=(-math.pi / 2, 0, 0), jitter=0)


def parachute(m):
    """Opens above the ball, which is at the origin."""
    import bmesh
    n, cols = 10, ["red", "cream"]
    for g in range(n):
        bm = bmesh.new()
        rows = []
        for k in range(6):
            e = math.pi / 2 * k / 5
            rows.append([bm.verts.new((0.78 * math.cos(e) * math.cos(TAU * (g + q / 3) / n) * (1 - 0.05 * math.sin(math.pi * q / 3)),
                                       0.78 * math.cos(e) * math.sin(TAU * (g + q / 3) / n) * (1 - 0.05 * math.sin(math.pi * q / 3)), 1.25 + 0.52 * math.sin(e))) for q in range(4)])
        inner = [[bm.verts.new((v.co.x * 0.96, v.co.y * 0.96, v.co.z - 0.03)) for v in r] for r in rows]
        for R_, f in ((rows, 1), (inner, -1)):
            for a, b in zip(R_, R_[1:]):
                for i in range(3):
                    q = (a[i], a[i + 1], b[i + 1], b[i])
                    bm.faces.new(q if f == 1 else q[::-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        m._merge(bm, cols[g % 2], 0)
        a = TAU * g / n
        if g % 2 == 0:
            m.tube([(0.77 * math.cos(a), 0.77 * math.sin(a), 1.25), (0.1 * math.cos(a), 0.1 * math.sin(a), 0.12)], 0.009, "straw", seg=4)
    m.blob(0.06, (0, 0, 1.78), "yellow", sub=2)


# ------------------------------------------------------------------ mine cart and rails
def cart_body(m):
    """Plank tub on four iron wheels; the rails' top is at z=0."""
    for s in (-1, 1):
        for k in range(3):
            m.box((0.05, 0.92 + 0.06 * k, 0.15), (s * (0.3 + 0.03 * k), 0, 0.27 + 0.15 * k), "wood", rot=(0, s * 0.2, 0), bevel=0.018, jitter=0.12)
            m.box((0.62 + 0.06 * k, 0.05, 0.15), (0, s * (0.43 + 0.03 * k), 0.27 + 0.15 * k), "wood", rot=(-s * 0.2, 0, 0), bevel=0.018, jitter=0.12)
        for y in (-0.3, 0, 0.3):
            m.box((0.03, 0.07, 0.5), (s * 0.375, y, 0.42), "iron", rot=(0, s * 0.2, 0), bevel=0.01)
        m.tube([(s * 0.39, -0.52, 0.66), (s * 0.39, 0.52, 0.66)], 0.034, "brass", seg=8)
        m.tube([(-0.39, s * 0.52, 0.66), (0.39, s * 0.52, 0.66)], 0.034, "brass", seg=8)
        for y in (-0.28, 0.28):
            m.lathe([(0.02, -0.035), (0.12, -0.035), (0.15, -0.045), (0.15, -0.02), (0.125, 0.0), (0.12, 0.03), (0.02, 0.03)], (s * 0.32, y, 0.125), "iron", seg=16,
                    rot=(0, -s * math.pi / 2, 0), jitter=0)
            m.blob(0.045, (s * 0.37, y, 0.125), "brass", sub=1)
        for c in (-1, 1):
            m.blob(0.05, (s * 0.39, c * 0.52, 0.66), "brass", sub=1)
    m.box((0.56, 0.84, 0.05), (0, 0, 0.2), "woodd", bevel=0.015)
    # Lantern on the nose
    m.cyl(0.085, 0.06, (0, 0.56, 0.44), "brass", rot=(-math.pi / 2, 0, 0), seg=12)
    m.blob((0.07, 0.05, 0.07), (0, 0.61, 0.44), "glow", sub=2, jitter=0)


def frames(track):
    """Per-sample position, forward, side and up along a dense track."""
    P, U = track[:, :3], track[:, 3:]
    F = np.gradient(P, axis=0)
    F /= np.linalg.norm(F, axis=1)[:, None]
    S = np.cross(F, U)
    S /= np.linalg.norm(S, axis=1)[:, None]
    return P, F, S, np.cross(S, F)


def rails(m, track, floor, loop_xy):
    """Rails, sleepers, a spine and timber trestles down to the ground."""
    P, F, S, U = frames(track)
    pick = np.unique(np.r_[np.arange(0, len(P), 4), len(P) - 1])
    for s in (-1, 1):
        m.tube((P + S * 0.3 * s - U * 0.03)[pick], 0.034, "iron", seg=6, jitter=0)
    m.tube((P - U * 0.2)[pick], 0.075, COPPER, seg=8, jitter=0)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    for q in np.arange(0.2, d[-1] - 0.1, 0.46):
        i = int(np.searchsorted(d, q))
        m.stack.append(m.stack[-1] @ Matrix((S[i], F[i], U[i])).transposed().to_4x4())
        m.stack[-1].translation = Vector(P[i])
        m.box((0.86, 0.17, 0.09), (0, 0, -0.105), "wood", bevel=0.02, jitter=0.2)
        m.pop()
    for q in np.arange(1.3, d[-1], 1.9):
        i = int(np.searchsorted(d, q))
        if U[i][2] < 0.75:
            continue
        g = floor(P[i][0], P[i][1])
        top = P[i][2] - 0.2
        if top - g < 0.35:
            continue
        a = math.atan2(F[i][1], F[i][0]) - math.pi / 2
        m.push((P[i][0], P[i][1], 0), (0, 0, a))
        h = top - g
        sp = 0.34 + 0.13 * h
        for s in (-1, 1):
            m.tube([(s * 0.34, 0, top), (s * sp, 0, g - 0.25)], 0.075, "woodd", seg=7, jitter=0.12)
        m.box((0.95, 0.15, 0.14), (0, 0, top - 0.03), "woodd", bevel=0.025)
        n = max(1, int(h / 1.5))
        for k in range(n):
            z0, z1 = g + h * k / n, g + h * (k + 1) / n
            w0, w1 = 0.34 + (sp - 0.34) * (top - z0) / h, 0.34 + (sp - 0.34) * (top - z1) / h
            m.tube([(-w0, 0.05, z0 + 0.08), (w1, 0.05, z1 - 0.1)], 0.04, "wood", seg=6, jitter=0.12)
            m.tube([(w0, -0.05, z0 + 0.08), (-w1, -0.05, z1 - 0.1)], 0.04, "wood", seg=6, jitter=0.12)
        m.pop()
    # The loop hangs between two tall braced frames.
    x, y, z, r = loop_xy
    top = z + 2 * r + 0.55
    for s in (-1, 1):
        yy = y + s * 1.55
        for t in (-1, 1):
            g = floor(x + t * 1.7, yy)
            m.tube([(x + t * 0.35, yy, top), (x + t * 1.7, yy, g - 0.3)], 0.11, "woodd", seg=8, jitter=0.1)
        for k in (0.28, 0.58):
            zz, w = top - (top - z + 1) * k, 0.35 + 1.35 * k * 0.66
            m.box((w * 2 + 0.3, 0.12, 0.14), (x, yy, zz), "wood", bevel=0.025)
        m.box((1.1, 0.2, 0.2), (x, yy, top), "wood", bevel=0.04)
        m.blob(0.15, (x, yy, top + 0.22), "red", sub=2)
    m.tube([(x, y - 1.7, top - 0.1), (x, y + 1.7, top - 0.1)], 0.1, "woodd", seg=8)
    m.tube([(x, y, top - 0.1), (x, y, z + 2 * r + 0.18)], 0.06, "iron", seg=6)
    # Buffer stop behind the cart's parking spot
    p, f = P[0] - F[0] * 0.62, F[0]
    m.push((p[0], p[1], p[2]), (0, 0, math.atan2(f[1], f[0]) - math.pi / 2))
    for s in (-1, 1):
        m.box((0.1, 0.1, 0.42), (s * 0.44, 0, 0.0), "woodd", bevel=0.02)
        m.blob(0.07, (s * 0.44, 0, 0.24), "red", sub=2)
    m.pop()


# ------------------------------------------------------------------ Airmail Bay scenery
def palm(m, h=3.4, s=1):
    r = m.rng
    lean, a0 = r.uniform(0.4, 0.95), r.uniform(0, TAU)
    c = [(lean * (t ** 1.8) * math.cos(a0), lean * (t ** 1.8) * math.sin(a0), h * t - 0.15) for t in (i / 7 for i in range(8))]
    m.tube(c, [0.2, 0.15, 0.135, 0.125, 0.115, 0.11, 0.105, 0.11], mix(PAL["woodl"], PAL["stone"], 0.4), seg=9)
    for i in range(1, 7):
        x, y, z = c[i]
        m.lathe([(0.12, -0.03), (0.155 - 0.005 * i, 0.03), (0.11, 0.05)], (x, y, z), "wood", seg=9, cap=False, jitter=0.12)
    x, y, z = c[-1]
    import bmesh
    n = 9
    for k in range(n):
        a = TAU * k / n + r.uniform(-0.2, 0.2)
        ln, up = r.uniform(1.35, 1.75), r.uniform(0.35, 0.75)
        bm = bmesh.new()
        rows = []
        for i in range(8):
            t = i / 7
            d, zz = ln * t * (1 - 0.12 * t), up * math.sin(t * 2.1) - 1.05 * t ** 2.2
            w = 0.3 * math.sin(math.pi * min(1, t * 0.93 + 0.07)) ** 0.7 * (1 if i % 2 else 0.68)
            rows.append([bm.verts.new((d, q * w, zz - abs(q) * w * 0.45)) for q in (-1, 0, 1)])
        for A, B in zip(rows, rows[1:]):
            for i in range(2):
                bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
        under = bmesh.ops.duplicate(bm, geom=list(bm.faces))["geom"]
        bmesh.ops.reverse_faces(bm, faces=[g for g in under if isinstance(g, bmesh.types.BMFace)])
        for v in under:
            if isinstance(v, bmesh.types.BMVert):
                v.co.z -= 0.02
        bm.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(a, 4, "Z"))
        m._merge(bm, r.choice([lin("#6fae3f"), lin("#86bf48"), lin("#5a9a3e")]), 0.1)
    for k in range(3):
        a = TAU * k / 3 + a0
        m.blob(0.11, (x + 0.15 * math.cos(a), y + 0.15 * math.sin(a), z - 0.1), "woodd", sub=2)


def tower(m):
    """Little striped control tower with a glass cab."""
    props.stone_ring(m, 0.95, 0.12, 0.28, 11, "stone")
    for k in range(5):
        z0 = 0.24 + k * 0.52
        ra, rb = 0.86 - k * 0.045, 0.86 - (k + 1) * 0.045
        m.lathe([(ra, 0), (rb, 0.52)], (0, 0, z0), "teal" if k % 2 else "cream", seg=22, jitter=0)
    m.box((0.5, 0.1, 0.85), (0, -0.85, 0.66), "red", bevel=0.03)
    m.box((0.62, 0.12, 0.09), (0, -0.86, 1.13), "woodd", bevel=0.02)
    props.window(m, 0.3, 0.36, (0, -0.76, 1.95))
    z = 2.84
    m.lathe([(0.6, 0), (1.2, 0.12), (1.2, 0.22), (0.6, 0.22)], (0, 0, z), "wood", seg=24)
    n = 8
    for i in range(16):
        a = TAU * i / 16
        m.box((0.05, 0.05, 0.36), (1.12 * math.cos(a), 1.12 * math.sin(a), z + 0.38), "white", bevel=0.01)
    m.tube([(1.12 * math.cos(TAU * i / 32), 1.12 * math.sin(TAU * i / 32), z + 0.57) for i in range(33)], 0.03, "red", seg=6, cap=False)
    m.lathe([(0.74, 0), (0.88, 0.75)], (0, 0, z + 0.22), "glow", seg=n, jitter=0)
    for i in range(n):
        a = TAU * i / n
        m.tube([(0.75 * math.cos(a), 0.75 * math.sin(a), z + 0.2), (0.9 * math.cos(a), 0.9 * math.sin(a), z + 1.0)], 0.04, "woodd", seg=5)
    props.shingle_cone(m, 1.18, 0.08, z + 0.92, z + 1.7, 5, "red", seg=20)
    m.cyl(0.025, 0.7, (0, 0, z + 1.6), "iron", seg=6)
    m.blob(0.08, (0, 0, z + 2.32), "yellow", sub=2)


def windsock(m):
    m.cyl(0.06, 3.0, (0, 0, -0.1), "white", r2=0.045, seg=8)
    m.blob(0.08, (0, 0, 2.94), "brass", sub=2)
    for k in range(5):
        r0, r1 = 0.24 - k * 0.03, 0.24 - (k + 1) * 0.03
        m.lathe([(r0, 0), (r1, 0.32), (r1 - 0.015, 0.32), (r0 - 0.015, 0)], (0.05 + k * 0.31, 0, 2.7 - 0.035 * k * k), "orange" if k % 2 == 0 else "white", seg=14,
                rot=(0, math.pi / 2 + 0.07 * k, 0), cap=False, jitter=0)


def parcels(m):
    """Mail waiting for the next flight."""
    items = [((0.62, 0.5, 0.46), (0, 0, 0.23), 0.1, "wood", "cream"), ((0.44, 0.4, 0.34), (0.62, 0.05, 0.17), -0.3, "woodl", "red"), ((0.4, 0.34, 0.3), (-0.02, 0.0, 0.61), 0.5, "woodl", "teal"),
             ((0.5, 0.42, 0.4), (-0.6, 0.22, 0.2), 0.35, "wood", "red"), ((0.28, 0.26, 0.24), (0.58, 0.05, 0.46), 0.2, "cream", "pink")]
    for (sx, sy, sz), loc, a, c, rib in items:
        m.push(loc, (0, 0, a))
        m.box((sx, sy, sz), (0, 0, 0), c, bevel=0.03)
        m.box((0.06, sy * 1.02, sz * 1.02), (0, 0, 0), rib, bevel=0.01)
        m.box((sx * 1.02, 0.06, sz * 1.02), (0, 0, 0), rib, bevel=0.01)
        m.blob((0.07, 0.035, 0.05), (-0.055, 0, sz / 2 + 0.03), rib, sub=1)
        m.blob((0.07, 0.035, 0.05), (0.055, 0, sz / 2 + 0.03), rib, sub=1)
        m.pop()
    for x, y in ((-0.25, -0.5), (0.3, -0.48)):
        m.blob((0.23, 0.2, 0.22), (x, y, 0.18), "straw", sub=2, amp=0.15, freq=1.5)
        m.lathe([(0.1, 0), (0.05, 0.06), (0.11, 0.14)], (x, y, 0.35), "straw", seg=10)
        m.lathe([(0.058, 0), (0.066, 0.02), (0.058, 0.04)], (x, y, 0.39), "red", seg=10)


def mailbox(m):
    m.box((0.11, 0.11, 0.95), (0, 0, 0.42), "woodd", bevel=0.02)
    pts = [(-0.17, 0), (0.17, 0)] + [(0.17 * math.cos(a), 0.2 + 0.17 * math.sin(a)) for a in (math.pi * i / 10 for i in range(11))]
    m.prism(pts, 0.56, "teal", loc=(0, 0, 0.88), bevel=0.02, jitter=0)
    m.prism([(x * 0.86, z * 0.9 + 0.02) for x, z in pts], 0.03, "white", loc=(0, -0.29, 0.88), bevel=0.006, jitter=0)
    m.box((0.03, 0.05, 0.3), (0.19, -0.05, 1.16), "red", bevel=0.01)
    m.box((0.03, 0.18, 0.11), (0.19, -0.1, 1.29), "red", bevel=0.01)
    for i in range(9):
        a = TAU * i / 9
        m.blob(0.07, (0.2 * math.cos(a), 0.2 * math.sin(a), 0.03), m.rng.choice(["pink", "yellow", "leaf", "white", "leaf"]), sub=1)


def parasol(m):
    """Beach parasol, deckchair, and a sandcastle nobody has knocked over yet."""
    m.push((0, 0, 0), (0.1, 0.05, 0))
    m.cyl(0.035, 2.05, (0, 0, -0.1), "white", seg=8)
    import bmesh
    n = 10
    for g in range(n):
        bm = bmesh.new()
        rows = [[bm.verts.new((r * math.cos(TAU * (g + q / 2) / n), r * math.sin(TAU * (g + q / 2) / n), z - (0.05 if q == 1 else 0) * r)) for q in range(3)]
                for r, z in ((1.12, 1.62), (0.75, 1.82), (0.35, 1.95), (0.02, 2.0))]
        for a, b in zip(rows, rows[1:]):
            for i in range(2):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        dup = bmesh.ops.duplicate(bm, geom=list(bm.faces))["geom"]
        bmesh.ops.reverse_faces(bm, faces=[f for f in dup if isinstance(f, bmesh.types.BMFace)])
        for v in dup:
            if isinstance(v, bmesh.types.BMVert):
                v.co.z -= 0.025
        m._merge(bm, "cream" if g % 2 else "orange", 0)
    m.blob(0.06, (0, 0, 2.03), "red", sub=2)
    m.pop()
    m.push((0.75, -0.35, 0), (0, 0, 0.5))
    for s in (-1, 1):
        m.tube([(s * 0.3, -0.5, 0.02), (s * 0.3, 0.5, 0.82)], 0.028, "woodl", seg=6)
        m.tube([(s * 0.3, 0.42, 0.02), (s * 0.3, -0.42, 0.42)], 0.028, "woodl", seg=6)
    for i in range(6):
        t = (i + 0.5) / 6
        m.box((0.54, 0.2, 0.025), (0, -0.4 + 0.86 * t, 0.3 + 0.5 * t ** 1.5 - 0.12 * math.sin(math.pi * t)), "teal" if i % 2 else "white", rot=(0.25 + 0.6 * t, 0, 0), bevel=0.008, jitter=0)
    m.pop()
    m.push((-0.8, -0.5, 0))
    sand = lin("#e8c98c")
    for x, y in ((-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2)):
        m.cyl(0.1, 0.3, (x, y, -0.02), sand, r2=0.085, seg=10, bevel=0.015)
        m.lathe([(0.1, 0), (0, 0.13)], (x, y, 0.28), sand, seg=10)
    m.box((0.42, 0.42, 0.24), (0, 0, 0.1), sand, bevel=0.02)
    m.cyl(0.012, 0.34, (0, 0, 0.2), "woodd", seg=5)
    m.box((0.13, 0.012, 0.09), (0.07, 0, 0.49), "red", bevel=0.003)
    m.pop()


def runway(m):
    """Plank strip the biplane leaves from, running out past the cliff edge along +Y."""
    n = 17
    for i in range(n):
        y = -1.55 + i * 0.4
        m.box((1.7, 0.385, 0.11), (0, y, 0.165), "woodl", bevel=0.02, jitter=0.16)
        if 1 < i < n - 1 and i % 2:
            m.box((0.11, 0.3, 0.02), (0, y, 0.225), "white", bevel=0.004, jitter=0)
    for s in (-1, 1):
        m.box((0.13, n * 0.4, 0.16), (s * 0.7, 1.65, 0.05), "woodd", bevel=0.03)
        for i in range(5):
            y = -1.4 + i * 1.55
            m.cyl(0.05, 0.3, (s * 0.93, y, 0.1), "woodd", seg=8)
            m.blob(0.08, (s * 0.93, y, 0.45), "glow", sub=2, jitter=0)
        m.tube([(s * 0.7, 2.6, -1.3), (s * 0.7, 4.7, 0.02)], 0.075, "woodd", seg=7)


# ------------------------------------------------------------------ Runaway Mine scenery
def minemouth(m):
    """Timber portal with rock heaped over it; the rails run through along Y at about z=0.95."""
    for y in (-0.9, 0.0, 0.9):
        for s in (-1, 1):
            m.box((0.22, 0.24, 2.5), (s * 0.86, y, 1.15), "woodd", rot=(0, s * 0.06, 0), bevel=0.04, wobble=0.01)
        m.box((2.3, 0.28, 0.26), (0, y, 2.45), "wood", bevel=0.05)
    for i in range(7):
        m.box((0.3, 2.0, 0.09), (-0.9 + i * 0.3, 0, 2.62), "wood", bevel=0.02, jitter=0.18)
    for s in (-1, 1):
        for x, y, z, r in ((1.45, -0.55, 0.45, 0.78), (1.5, 0.6, 0.5, 0.85), (2.05, 0.05, 0.25, 0.7), (1.35, -0.2, 1.5, 0.62), (1.3, 0.65, 1.65, 0.62), (0.8, 0.1, 2.7, 0.62)):
            m.rock((r, r * 0.95, r * 0.9), (s * (x + m.rng.uniform(-0.06, 0.06)), y, z), TERRA, sub=3)
    m.rock((0.75, 0.7, 0.5), (0.05, 0.25, 2.98), TERRA, sub=3)
    # Sign and lamps
    m.box((1.1, 0.07, 0.42), (0, -1.13, 2.52), "cream", rot=(0, 0.03, 0), bevel=0.03)
    m.push((0, -1.19, 2.52), (0, 0.03, 0))
    for s in (-1, 1):
        m.tube([(-0.16 * s, 0, -0.12), (0.13 * s, 0, 0.11)], 0.022, "woodd", seg=6)
        m.tube([(0.03 * s, -0.01, 0.16), (0.14 * s, -0.01, 0.12), (0.19 * s, -0.01, 0.01)], 0.026, "iron", seg=6)
    m.pop()
    for s in (-1, 1):
        m.tube([(s * 0.8, -1.02, 2.2), (s * 0.8, -1.25, 2.15)], 0.018, "iron", seg=5)
        m.box((0.13, 0.13, 0.19), (s * 0.8, -1.25, 1.98), "glow", bevel=0.02, jitter=0)
        m.box((0.17, 0.17, 0.04), (s * 0.8, -1.25, 2.1), "iron", bevel=0.01)


def headframe(m):
    """Winding tower over the old shaft."""
    h = 4.4
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube([(x * 0.85, y * 0.85, -0.1), (x * 0.4, y * 0.4, h)], 0.1, "woodd", seg=7)
    for k in range(3):
        z0, z1 = h * k / 3 + 0.1, h * (k + 1) / 3
        w = lambda z: 0.85 - 0.45 * z / h
        for a in range(4):
            m.push((0, 0, 0), (0, 0, a * math.pi / 2))
            m.box((w(z1) * 2.1, 0.09, 0.11), (0, -w(z1), z1), "wood", bevel=0.02)
            m.tube([(-w(z0), -w(z0), z0), (w(z1), -w(z1), z1)], 0.035, "wood", seg=5)
            m.pop()
    m.push((0, 0, h + 0.35), (0, 0, 0))
    m.lathe([(0.62, -0.06), (0.7, -0.07), (0.66, 0), (0.7, 0.07), (0.62, 0.06)], (0, 0, 0), "red", seg=26, rot=(math.pi / 2, 0, 0), cap=False, jitter=0)
    for k in range(6):
        a = TAU * k / 6
        m.tube([(0, 0, 0), (0.63 * math.cos(a), 0, 0.63 * math.sin(a))], 0.03, "iron", seg=5)
    m.cyl(0.1, 0.5, (0, 0.25, 0), "brass", rot=(math.pi / 2, 0, 0), seg=12)
    m.pop()
    for y in (-0.28, 0.28):
        m.box((1.0, 0.1, 0.12), (0, y, h + 0.02), "woodd", bevel=0.02)
        m.tube([(-0.4, y, h), (0, y, h + 0.38), (0.4, y, h)], 0.045, "woodd", seg=6)
    m.tube([(0.66, 0, h + 0.35), (0.3, 0, 2.2), (0.3, 0, 0.9)], 0.014, "dark", seg=5)
    m.cyl(0.2, 0.36, (0.3, 0, 0.55), "iron", r2=0.25, seg=14)
    for i in range(6):
        m.blob(0.09, (0.3 + 0.12 * math.cos(i), 0.12 * math.sin(i), 0.92), "yellow", sub=1, jitter=0.15)
    props.stone_ring(m, 0.62, 0.12, 0.26, 10, "stone", depth=0.24)
    m.cyl(0.5, 0.05, (0, 0, 0.12), "dark", seg=16)


def watertower(m):
    for x in (-1, 1):
        for y in (-1, 1):
            m.tube([(x * 0.72, y * 0.72, -0.1), (x * 0.52, y * 0.52, 2.2)], 0.085, "woodd", seg=7)
    for a in range(4):
        m.push((0, 0, 0), (0, 0, a * math.pi / 2))
        m.tube([(-0.7, -0.7, 0.3), (0.54, -0.54, 2.0)], 0.032, "wood", seg=5)
        m.box((1.3, 0.08, 0.1), (0, -0.61, 1.15), "wood", bevel=0.02)
        m.pop()
    m.box((1.55, 1.55, 0.12), (0, 0, 2.24), "wood", bevel=0.03)
    n = 16
    for i in range(n):
        a = TAU * i / n
        m.push((0.74 * math.cos(a), 0.74 * math.sin(a), 2.95), (0, 0, a + math.pi / 2))
        m.box((TAU * 0.74 / n * 1.02, 0.08, 1.3), (0, 0, 0), "woodl", bevel=0.02, jitter=0.18)
        m.pop()
    for z in (2.5, 2.95, 3.4):
        m.lathe([(0.78, -0.03), (0.81, 0), (0.78, 0.03)], (0, 0, z), "iron", seg=24, cap=False)
    props.shingle_cone(m, 0.98, 0.06, 3.52, 4.2, 5, "teal", seg=18)
    m.tube([(0, -0.7, 2.55), (0, -1.05, 2.5), (0, -1.15, 2.1)], 0.07, "iron", seg=8)


def goldcart(m):
    """Retired cart on a stub of rail, heaped with gold."""
    for s in (-1, 1):
        m.tube([(s * 0.3, -1.2, 0.1), (s * 0.3, 1.2, 0.1)], 0.034, "iron", seg=6)
    for i in range(6):
        m.box((0.86, 0.17, 0.09), (0, -1.05 + i * 0.42, 0.02), "wood", bevel=0.02, jitter=0.2)
    m.push((0, 0, 0.13), (0, 0, 0))
    cart_body(m)
    for i in range(60):
        x, y = m.rng.uniform(-0.29, 0.29), m.rng.uniform(-0.42, 0.42)
        m.rock(m.rng.uniform(0.08, 0.15), (x, y, 0.64 + 0.22 * (1 - (x / 0.4) ** 2 - (y / 0.55) ** 2)), m.rng.choice(["yellow", "brass", "yellow", "glow"]), sub=1)
    m.pop()


def crates(m):
    """Barrels, a crate and a bundle of very friendly dynamite."""
    for x, y, c in ((-0.45, 0.1, "wood"), (0.05, 0.4, "woodl")):
        m.lathe([(0.24, 0), (0.29, 0.18), (0.31, 0.36), (0.29, 0.54), (0.24, 0.72), (0.2, 0.7), (0, 0.68)], (x, y, 0), c, seg=16)
        for z in (0.12, 0.6):
            m.lathe([(0.27, -0.03), (0.295, 0), (0.27, 0.03)], (x, y, z), "iron", seg=16, cap=False)
    m.box((0.6, 0.5, 0.44), (0.42, -0.25, 0.22), "woodl", rot=(0, 0, 0.2), bevel=0.025)
    for i in range(7):
        a = TAU * i / 6
        r = 0.09 if i < 6 else 0
        m.cyl(0.045, 0.34, (0.42 + r * math.cos(a), -0.42 + r * math.sin(a) * 0.9, 0.5), "red", rot=(0.0, 0, 0), seg=8, bevel=0.01)
        m.tube([(0.42 + r * math.cos(a), -0.42 + r * math.sin(a) * 0.9, 0.82), (0.44, -0.42, 0.98)], 0.008, "straw", seg=4)
    m.tube([(0.42 + 0.14 * math.cos(TAU * i / 14), -0.42 + 0.13 * math.sin(TAU * i / 14), 0.67) for i in range(15)], 0.018, "cream", seg=5, cap=False)
    m.tube([(-0.5, -0.5, 0.05), (-0.25, -0.15, 0.7)], 0.03, "woodd", seg=6)
    m.tube([(-0.45, -0.02, 0.62), (-0.24, -0.14, 0.72), (-0.02, -0.28, 0.66)], [0.012, 0.035, 0.012], "iron", seg=6)


def cactus(m):
    r = m.rng
    s = r.uniform(0.75, 1.15)
    c = mix(SAGE, lin("#4f8a4a"), r.random())
    m.push((0, 0, 0), (0, 0, r.uniform(0, TAU)), s)
    m.tube([(0, 0, -0.1), (0, 0, 0.6), (0.02, 0, 1.3), (0.02, 0, 1.55), (0.02, 0, 1.66)], [0.17, 0.2, 0.19, 0.13, 0.04], c, seg=10, jitter=0)
    for side, z, up in ((1, 0.62, 0.62), (-1, 0.85, 0.5)):
        m.tube([(side * 0.12, 0, z), (side * 0.36, 0, z + 0.04), (side * 0.45, 0, z + 0.22), (side * 0.45, 0, z + up), (side * 0.45, 0, z + up + 0.1)], [0.1, 0.115, 0.12, 0.09, 0.03], c, seg=9, jitter=0)
    for i in range(3):
        m.blob((0.07, 0.07, 0.05), (0.02 + 0.08 * math.cos(i * 2.1), 0.08 * math.sin(i * 2.1), 1.64), "pink", sub=1)
    m.blob((0.07, 0.07, 0.05), (0.45, 0, 1.36), "pink", sub=1)
    for k in range(10):
        a = TAU * k / 10
        m.tube([(0.198 * math.cos(a), 0.198 * math.sin(a), 0.1), (0.205 * math.cos(a), 0.205 * math.sin(a), 0.7), (0.02 + 0.18 * math.cos(a), 0.18 * math.sin(a), 1.4)], 0.011, mix(c, PAL["cream"], 0.45), seg=3, jitter=0)
    m.pop()


def hoodoo(m):
    """Balanced desert rock: bands of colour with a wide cap."""
    r = m.rng
    z, w = -0.2, r.uniform(0.62, 0.8)
    n = r.randint(5, 7)
    cols = [lin("#c8693f"), lin("#e09a62"), lin("#b4573a"), lin("#ebb681")]
    x = y = 0
    for k in range(n):
        h = r.uniform(0.34, 0.52)
        ww = w * (1 - 0.09 * k) if k < n - 1 else w * 0.95
        x, y = x + r.uniform(-0.06, 0.06), y + r.uniform(-0.06, 0.06)
        m.blob((ww, ww * r.uniform(0.85, 1), h * 0.72), (x, y, z + h / 2), cols[k % 4], sub=3, amp=0.22, freq=1.3)
        z += h * 0.86
    m.rock(0.3, (w * 1.05, 0.2, 0.05), TERRA, sub=2)


def crystals(m):
    r = m.rng
    c = r.choice([lin("#8e6fd1"), lin("#4fc0c9"), lin("#f2b84a"), lin("#e67fa8")])
    for k in range(6):
        a = TAU * k / 6 + r.uniform(-0.3, 0.3)
        d, h, w = (0, 0.95, 0.15) if k == 0 else (0.22, r.uniform(0.35, 0.7), r.uniform(0.08, 0.12))
        m.push((d * math.cos(a), d * math.sin(a), -0.08), (-0.45 * math.sin(a) * (k > 0), 0.45 * math.cos(a) * (k > 0), r.uniform(0, 3)), 1)
        m.lathe([(w * 0.8, 0), (w, h * 0.7), (0, h)], (0, 0, 0), mix(c, PAL["white"], r.uniform(0, 0.35)), seg=6, jitter=0.12)
        m.pop()
    m.rock(0.2, (0.05, 0, 0.0), TERRA, sub=2)


def campfire(m):
    props.stone_ring(m, 0.42, 0.07, 0.2, 9, "stone", depth=0.2)
    for k in range(5):
        a = TAU * k / 5
        m.tube([(0.3 * math.cos(a), 0.3 * math.sin(a), 0.05), (0.03 * math.cos(a), 0.03 * math.sin(a), 0.38)], 0.05, "bark", seg=6)
    for r, h, c in ((0.17, 0.55, "orange"), (0.11, 0.42, "yellow")):
        m.lathe([(r * 0.6, 0), (r, 0.12), (r * 0.5, h * 0.6), (0, h)], (0, 0, 0.12), c, seg=8, jitter=0)
    for a in (0.6, 2.7):
        m.push((1.0 * math.cos(a), 1.0 * math.sin(a), 0.14), (0, 0, a + math.pi / 2))
        m.cyl(0.16, 1.0, (-0.5, 0, 0), "bark", rot=(0, math.pi / 2, 0), seg=10, bevel=0.03)
        m.pop()


props.BUILDERS.update(tower=tower, windsock=windsock, parcels=parcels, mailbox=mailbox, parasol=parasol, runway=runway, palm=palm,
                      minemouth=minemouth, headframe=headframe, watertower=watertower, goldcart=goldcart, crates=crates, cactus=cactus,
                      hoodoo=hoodoo, crystals=crystals, campfire=campfire, sign4=lambda m: props.sign(m, 4), sign6=lambda m: props.sign(m, 6))
props.FOOTPRINT.update(tower=1.5, windsock=0.6, parcels=1.1, mailbox=0.6, parasol=1.6, runway=0.0, palm=0.7, minemouth=2.3, headframe=1.5,
                       watertower=1.4, goldcart=1.3, crates=0.9, cactus=0.5, hoodoo=0.9, crystals=0.5, campfire=1.3, sign4=0.9, sign6=0.9)
VEHICLES = dict(plane=dict(ride_body=plane_body, ride_prop=plane_prop, ride_chute=parachute), cart=dict(ride_body=cart_body))
