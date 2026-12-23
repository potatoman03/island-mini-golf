"""Hero props. Every builder models around the origin with the ground at z=0, facing -Y."""
import math

from mathutils import Vector

from model import PAL, mix

TAU = math.tau


def shingle_cone(m, r0, r1, z0, z1, rows, color, seg=22):
    """Conical roof made of overlapping shingles."""
    for k in range(rows):
        t0, t1 = k / rows, (k + 1) / rows
        ra, rb = r0 + (r1 - r0) * t0, r0 + (r1 - r0) * t1
        za, zb = z0 + (z1 - z0) * t0, z0 + (z1 - z0) * t1
        n = max(7, int(seg * (0.35 + 0.65 * ra / r0)))
        slope = math.atan2(zb - za, ra - rb)
        ln = math.hypot(ra - rb, zb - za) * 1.35
        for i in range(n):
            a = TAU * (i + 0.5 * (k % 2)) / n
            rm = (ra + rb) / 2 + 0.02
            m.push((rm * math.cos(a), rm * math.sin(a), (za + zb) / 2), (0, 0, a + math.pi / 2))
            m.box((TAU * ra / n * 1.04, 0.07, ln), (0, 0, 0), color, rot=(-(math.pi / 2 - slope) + 0.1, 0, 0),
                  bevel=0.03, seg=1, jitter=0.16)
            m.pop()


def gable_roof(m, w, d, z, h, color, over=0.25, rows=6):
    """Shingled gable with the ridge along X."""
    half = d / 2 + over
    ang = math.atan2(h, half)
    ln = math.hypot(h, half)
    for s in (-1, 1):
        for k in range(rows):
            t = (k + 0.5) / rows
            y, zz = s * half * (1 - t), z + h * t - 0.02
            n = max(4, int((w + 2 * over) / 0.34))
            for i in range(n):
                x = -(w / 2 + over) + (w + 2 * over) * (i + 0.5) / n
                m.box(((w + 2 * over) / n * 1.03, ln / rows * 1.35, 0.07), (x, y, zz + 0.03), color,
                      rot=(-s * ang + s * 0.08, 0, 0), bevel=0.028, seg=1, jitter=0.16)
    m.tube([(-(w / 2 + over + 0.05), 0, z + h + 0.03), (w / 2 + over + 0.05, 0, z + h + 0.03)], 0.075, "woodd", seg=8)


def window(m, w, h, loc, rot=(0, 0, 0), shutters=None, planter=False):
    m.push(loc, rot)
    m.box((w, 0.05, h), (0, 0, 0), "glow", bevel=0.01, jitter=0)
    f = 0.06
    for x in (-w / 2, w / 2):
        m.box((f, 0.12, h + f), (x, -0.02, 0), "wood", bevel=0.015)
    for z in (-h / 2, h / 2):
        m.box((w + 2 * f, 0.13, f), (0, -0.025, z), "wood", bevel=0.015)
    m.box((0.035, 0.08, h), (0, -0.01, 0), "wood", bevel=0.01)
    m.box((w, 0.08, 0.035), (0, -0.01, 0), "wood", bevel=0.01)
    if shutters:
        for s in (-1, 1):
            m.box((w * 0.42, 0.05, h * 1.02), (s * (w / 2 + w * 0.27), -0.03, 0), shutters, bevel=0.02)
    if planter:
        m.box((w * 1.25, 0.2, 0.15), (0, -0.14, -h / 2 - 0.12), "woodd")
        for i in range(7):
            c = m.rng.choice(["pink", "yellow", "red", "white"])
            m.blob(0.07, (-w * 0.55 + w * 1.1 * i / 6, -0.15 + m.rng.uniform(-0.04, 0.04), -h / 2 + m.rng.uniform(0, 0.05)), c, sub=1)
        for i in range(8):
            m.blob(0.08, (-w * 0.55 + w * 1.1 * i / 7, -0.14, -h / 2 - 0.03), "leaf", sub=1)
    m.pop()


def stone_ring(m, r, z, h, n, color, taper=1.0, skip=None, depth=0.3):
    for i in range(n):
        a = TAU * (i + 0.5 * (round(z / h) % 2)) / n
        if skip and skip(a):
            continue
        m.push((r * math.cos(a), r * math.sin(a), z), (0, 0, a + math.pi / 2))
        m.box((TAU * r / n * 0.98, depth, h * 0.98), (0, 0, 0), color, bevel=0.05, seg=2, jitter=0.14, wobble=0.012)
        m.pop()


def windmill(m):
    """Tower straddling the lane; the ball rolls through the arch along Y."""
    zb = 1.75
    # Two stone piers with an arch between them.
    for s in (-1, 1):
        for k in range(5):
            z = 0.17 + k * 0.34
            for j in range(4):
                y = -1.5 + j * 1.0 + (0.12 if k % 2 else -0.12)
                m.box((1.22 - k * 0.03, 0.99, 0.35), (s * 1.24, y, z), "stone", bevel=0.07, jitter=0.16, wobble=0.012)
    for y in (-1.86, 1.86):
        for i in range(9):
            a = math.pi * (i + 0.5) / 9
            m.push((0.66 * math.cos(a) * 1.1, y, 0.98 + 0.66 * math.sin(a)), (0, -a + math.pi / 2, 0))
            m.box((0.27, 0.3, 0.36), (0, 0, 0.02), "stonel" if i != 4 else "yellow", bevel=0.05, jitter=0.08)
            m.pop()
        m.box((3.5, 0.24, 0.3), (0, y * 0.97, 1.62), "stoned", bevel=0.05)
    m.box((3.72, 3.95, 0.16), (0, 0, zb + 0.04), "woodd", bevel=0.05)
    m.box((3.5, 3.7, 0.12), (0, 0, zb + 0.16), "wood", bevel=0.04)
    # Balcony rail
    for s in (-1, 1):
        for i in range(6):
            t = -1.68 + i * 0.672
            for p in ((t, s * 1.78), (s * 1.68, t)):
                m.box((0.09, 0.09, 0.5), (p[0], p[1], zb + 0.46), "woodl", bevel=0.02)
        m.box((3.55, 0.09, 0.08), (0, s * 1.78, zb + 0.72), "wood", bevel=0.02)
        m.box((0.09, 3.6, 0.08), (s * 1.68, 0, zb + 0.72), "wood", bevel=0.02)
    # Tower
    z0, z1 = zb + 0.2, zb + 3.0
    m.lathe([(1.42, z0), (1.45, z0 + 0.08), (1.30, z0 + 0.9), (1.17, z0 + 1.8), (1.07, z1)], (0, 0, 0), "plaster", seg=28)
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        m.tube([(1.45 * math.cos(a), 1.45 * math.sin(a), z0), (1.09 * math.cos(a), 1.09 * math.sin(a), z1)], 0.055, "wood", seg=6)
    for zz, rr in ((z0 + 0.06, 1.47), (z0 + 1.45, 1.25), (z1, 1.13)):
        m.lathe([(rr - 0.03, -0.06), (rr + 0.04, -0.05), (rr + 0.04, 0.05), (rr - 0.03, 0.06)], (0, 0, zz), "woodd", seg=28)
    window(m, 0.46, 0.6, (0, -1.26, z0 + 0.88), planter=True, shutters="teal")
    window(m, 0.42, 0.55, (1.27, 0, z0 + 0.95), (0, 0, math.pi / 2), shutters="teal")
    window(m, 0.42, 0.55, (-1.27, 0, z0 + 0.95), (0, 0, -math.pi / 2), shutters="teal")
    shingle_cone(m, 1.5, 0.1, z1 - 0.05, z1 + 1.55, 8, "red")
    m.lathe([(0.12, 0), (0.15, 0.06), (0.05, 0.16), (0.09, 0.26), (0.0, 0.4)], (0, 0, z1 + 1.48), "brass", seg=12)
    # Axle housing for the sails (hub at y=-2.1, z=3.32)
    m.box((0.62, 1.15, 0.62), (0, -1.35, 3.32), "woodd", bevel=0.08)
    m.cyl(0.13, 0.55, (0, -1.8, 3.32), "iron", rot=(math.pi / 2, 0, 0))
    # Ivy
    for i in range(70):
        a = m.rng.gauss(2.3, 0.35)
        z = abs(m.rng.gauss(0, 1.0))
        r = 1.47 - z * 0.13
        m.blob((0.13, 0.13, 0.1), (r * math.cos(a), r * math.sin(a), z0 + z), "leaf", sub=1, jitter=0.25)


def sails(m, blades=4, length=3.2):
    """Rotor in the XZ plane, hub at the origin."""
    m.cyl(0.24, 0.3, (0, 0.12, 0), "brass", rot=(math.pi / 2, 0, 0))
    m.blob((0.18, 0.12, 0.18), (0, -0.2, 0), "red", sub=2)
    for k in range(blades):
        m.push((0, 0, 0), (0, TAU * k / blades, 0))
        m.box((0.13, 0.12, length), (0, 0, length / 2), "woodd", bevel=0.03)
        w, z0 = 0.62, 0.75
        for x in (0.06, w):
            m.box((0.05, 0.06, length - z0), (x, -0.02, (length + z0) / 2), "wood", bevel=0.015)
        for i in range(8):
            z = z0 + (length - z0) * i / 7
            m.box((w, 0.05, 0.05), (w / 2, -0.02, min(z, length - 0.03)), "wood", bevel=0.015)
        m.box((w - 0.05, 0.025, length - z0 - 0.05), (w / 2 + 0.03, 0.03, (length + z0) / 2), "cream", bevel=0.008)
        m.box((w - 0.05, 0.03, 0.34), (w / 2 + 0.03, 0.028, length - 0.27), "red", bevel=0.008)
        m.pop()


def cottage(m):
    w, d, h = 3.0, 2.3, 1.55
    for k in range(2):
        n = 8
        for i in range(n):
            x = -w / 2 + w * (i + 0.5) / n
            for y in (-d / 2, d / 2):
                m.box((w / n, 0.24, 0.22), (x, y, 0.1 + k * 0.2), "stone", bevel=0.045, jitter=0.15)
        for i in range(6):
            y = -d / 2 + d * (i + 0.5) / 6
            for x in (-w / 2, w / 2):
                m.box((0.24, d / 6, 0.22), (x, y, 0.1 + k * 0.2), "stone", bevel=0.045, jitter=0.15)
    m.box((w, d, h), (0, 0, 0.3 + h / 2), "plaster", bevel=0.03)
    for x in (-w / 2, w / 2):
        m.prism([(-d / 2, 0), (d / 2, 0), (0, 1.12)], 0.12, "plaster", loc=(x * 0.97, 0, 0.3 + h), rot=(0, 0, math.pi / 2))
        for y in (-d / 2, 0, d / 2):
            m.box((0.13, 0.13, h + (0.95 if y == 0 else 0)), (x, y, 0.3 + (h + (0.95 if y == 0 else 0)) / 2), "wood", bevel=0.025)
    for y in (-d / 2, d / 2):
        m.box((w + 0.1, 0.12, 0.13), (0, y, 0.3 + h - 0.05), "wood", bevel=0.025)
        m.box((w + 0.1, 0.12, 0.13), (0, y, 0.42), "wood", bevel=0.025)
    gable_roof(m, w, d, 0.3 + h - 0.12, 1.28, "teal", over=0.32)
    # Door
    m.box((0.72, 0.1, 1.25), (-0.55, -d / 2 - 0.05, 0.95), "red", bevel=0.03)
    for x in (-0.95, -0.15):
        m.box((0.1, 0.17, 1.36), (x, -d / 2 - 0.05, 0.98), "woodd", bevel=0.02)
    m.box((0.98, 0.18, 0.12), (-0.55, -d / 2 - 0.05, 1.66), "woodd", bevel=0.02)
    m.blob(0.045, (-0.32, -d / 2 - 0.13, 0.95), "brass", sub=1)
    m.box((1.1, 0.5, 0.14), (-0.55, -d / 2 - 0.32, 0.13), "stoned", bevel=0.05)
    window(m, 0.62, 0.62, (0.75, -d / 2 - 0.02, 1.2), planter=True, shutters="teal")
    window(m, 0.55, 0.55, (w / 2 + 0.02, 0.55, 1.2), (0, 0, math.pi / 2), shutters="teal")
    window(m, 0.55, 0.55, (-w / 2 - 0.02, 0.5, 1.2), (0, 0, -math.pi / 2), shutters="teal")
    for k in range(6):
        for s in ((-0.11, -0.1), (0.11, 0.1)):
            m.box((0.24, 0.42, 0.21), (0.95 + s[0], 0.42, 2.2 + k * 0.2), "stone", bevel=0.04, jitter=0.15)
    m.box((0.58, 0.56, 0.12), (0.95, 0.42, 3.36), "stoned", bevel=0.04)
    m.cyl(0.13, 0.26, (0.95, 0.42, 3.4), "redd")


def lighthouse(m):
    for k, (r, n) in enumerate(((1.55, 15), (1.48, 15), (1.42, 14))):
        stone_ring(m, r, 0.12 + 0.3 * k, 0.3, n, "stone", depth=0.45)
    m.cyl(1.4, 0.2, (0, 0, 0.85), "stoned", seg=24)
    rows = 7
    for k in range(rows):
        z0, z1 = 1.0 + k * 0.72, 1.0 + (k + 1) * 0.72
        r = lambda z: 1.14 - (z - 1.0) * 0.082
        m.lathe([(r(z0), z0), (r(z1), z1)], (0, 0, 0), "red" if k % 2 else "white", seg=30, jitter=0.02, cap=k == rows - 1)
    zt = 1.0 + rows * 0.72
    m.lathe([(0.75, 0), (1.02, 0.14), (1.05, 0.26), (0.98, 0.3)], (0, 0, zt), "navy", seg=28)
    for i in range(14):
        a = TAU * i / 14
        m.cyl(0.028, 0.42, (0.98 * math.cos(a), 0.98 * math.sin(a), zt + 0.28), "iron", seg=6)
    ring = [(0.98 * math.cos(TAU * i / 28), 0.98 * math.sin(TAU * i / 28), zt + 0.7) for i in range(29)]
    m.tube(ring, 0.032, "iron", seg=6, cap=False)
    m.cyl(0.52, 0.85, (0, 0, zt + 0.28), "glow", seg=20, jitter=0)
    for i in range(8):
        a = TAU * i / 8
        m.box((0.055, 0.055, 0.9), (0.54 * math.cos(a), 0.54 * math.sin(a), zt + 0.72), "iron", bevel=0.01)
    m.lathe([(0.78, 0), (0.8, 0.08), (0.5, 0.42), (0.16, 0.66), (0.06, 0.72), (0.09, 0.84), (0.0, 0.95)], (0, 0, zt + 1.15), "red", seg=24)
    m.box((0.66, 0.2, 1.15), (0, -1.12, 1.55), "navy", bevel=0.04)
    for x in (-0.38, 0.38):
        m.box((0.12, 0.26, 1.25), (x, -1.12, 1.6), "woodd", bevel=0.02)
    m.box((0.95, 0.3, 0.14), (0, -1.12, 2.24), "woodd", bevel=0.03)
    for z, a in ((3.0, -math.pi / 2), (4.5, -math.pi / 2 + 0.4), (3.7, -math.pi / 2 - 1.2)):
        rr = 1.14 - (z - 1) * 0.082
        window(m, 0.3, 0.42, (rr * math.cos(a), rr * math.sin(a), z), (0, 0, a + math.pi / 2))
    for k in range(3):
        m.box((1.0 - k * 0.12, 0.36, 0.3), (0, -1.75 + k * 0.2, 0.12 + k * 0.28), "stoned", bevel=0.05)


def sign(m, n):
    m.cyl(0.08, 1.25, (-0.42, 0, -0.1), "woodd", r2=0.07, seg=8, rot=(0, -0.03, 0))
    m.cyl(0.08, 1.2, (0.42, 0, -0.1), "woodd", r2=0.07, seg=8, rot=(0, 0.04, 0))
    m.box((1.3, 0.1, 0.36), (0, -0.09, 0.98), "woodl", rot=(0, 0.02, 0), bevel=0.04)
    m.box((1.22, 0.1, 0.36), (0.02, -0.09, 0.6), "wood", rot=(0, -0.02, 0), bevel=0.04)
    # Hole number drawn as ball-sized studs.
    m.cyl(0.29, 0.07, (0, -0.13, 0.8), "cream", seg=24, rot=(math.pi / 2, 0, 0))
    strokes = {
        1: [[(-0.07, 0.09), (0.01, 0.15), (0.01, -0.15)], [(-0.08, -0.15), (0.1, -0.15)]],
        2: [[(-0.1, 0.08), (-0.05, 0.15), (0.05, 0.15), (0.1, 0.07), (-0.1, -0.15), (0.11, -0.15)]],
        3: [[(-0.09, 0.13), (0.03, 0.15), (0.09, 0.08), (0.0, 0.01), (0.1, -0.06), (0.04, -0.15), (-0.09, -0.13)]],
        4: [[(0.05, -0.15), (0.05, 0.15), (-0.1, -0.05), (0.11, -0.05)]],
        6: [[(0.07, 0.15), (-0.03, 0.09), (-0.085, -0.01), (-0.085, -0.09), (-0.03, -0.15), (0.04, -0.15), (0.09, -0.1), (0.09, -0.04), (0.04, 0.01), (-0.03, 0.01), (-0.08, -0.04)]],
    }[n]
    for st in strokes:
        m.tube([(x, -0.21, 0.8 + z) for x, z in st], 0.028, "red", seg=6)
    m.blob((0.16, 0.14, 0.1), (-0.42, 0, 0.0), "leaf", sub=2, amp=0.3, freq=3)
    m.blob((0.2, 0.15, 0.11), (0.45, -0.05, 0.0), "leaf", sub=2, amp=0.3, freq=3)


def bench(m):
    for s in (-1, 1):
        m.tube([(s * 0.62, 0.22, 0), (s * 0.62, 0.2, 0.42), (s * 0.62, 0.32, 0.95)], 0.045, "iron", seg=6)
        m.tube([(s * 0.62, -0.22, 0), (s * 0.62, -0.2, 0.42), (s * 0.62, 0.2, 0.42)], 0.045, "iron", seg=6)
        m.tube([(s * 0.62, -0.24, 0.4), (s * 0.62, -0.26, 0.62), (s * 0.62, 0.22, 0.66)], 0.035, "iron", seg=6)
    for i in range(4):
        m.box((1.55, 0.11, 0.05), (0, -0.2 + i * 0.13, 0.46), "woodl", bevel=0.02)
    for i in range(3):
        m.box((1.55, 0.05, 0.12), (0, 0.24 + i * 0.03, 0.6 + i * 0.15), "woodl", rot=(-0.2, 0, 0), bevel=0.02)


def well(m):
    for k in range(3):
        stone_ring(m, 0.72, 0.12 + 0.25 * k, 0.25, 11, "stone", depth=0.26)
    m.lathe([(0.5, 0.76), (0.92, 0.76), (0.92, 0.86), (0.5, 0.86)], (0, 0, 0), "stoned", seg=20, cap=False)
    m.cyl(0.6, 0.05, (0, 0, 0.45), "teald", seg=20)
    for s in (-1, 1):
        m.box((0.12, 0.12, 1.45), (s * 0.74, 0, 1.4), "wood", bevel=0.025)
    m.cyl(0.07, 1.5, (-0.75, 0, 1.55), "woodl", rot=(0, math.pi / 2, 0), seg=8)
    m.cyl(0.115, 0.5, (-0.25, 0, 1.55), "straw", rot=(0, math.pi / 2, 0), seg=10)
    m.tube([(0, -0.02, 1.5), (0, -0.02, 1.12)], 0.018, "straw", seg=5)
    m.cyl(0.13, 0.24, (0, -0.02, 0.9), "wood", r2=0.16, seg=12)
    m.push((0, 0, 0))
    gable_roof(m, 1.6, 1.15, 2.05, 0.6, "red", over=0.12, rows=4)
    m.pop()


def barrow(m):
    m.push((0, 0, 0), (0, 0.06, 0))
    m.prism([(-0.55, 0.62), (0.6, 0.62), (0.4, 0.26), (-0.4, 0.26)], 0.62, "wood", bevel=0.03)
    m.box((1.02, 0.52, 0.06), (0.02, 0, 0.6), "dark", bevel=0.02)
    for y in (-0.27, 0.27):
        m.tube([(-1.15, y * 1.2, 0.55), (-0.4, y, 0.32), (0.75, y * 0.35, 0.2)], 0.032, "woodd", seg=6)
        m.box((0.06, 0.06, 0.3), (-0.4, y, 0.14), "woodd", bevel=0.015)
    m.lathe([(0.1, -0.03), (0.21, -0.04), (0.21, 0.04), (0.1, 0.03)], (0.78, 0, 0.2), "iron", seg=16, rot=(math.pi / 2, 0, 0))
    m.pop()
    for i in range(46):
        x, y = m.rng.uniform(-0.5, 0.55), m.rng.uniform(-0.26, 0.26)
        m.blob(m.rng.uniform(0.07, 0.11), (x, y, 0.68 + m.rng.uniform(0, 0.16) - abs(y) * 0.3),
               m.rng.choice(["leaf", "leaf", "pink", "yellow", "white", "red", "orange"]), sub=1, jitter=0.2)


def stone_arch(m):
    """Ruined freestanding arch, sat on the turf."""
    for s in (-1, 1):
        for k in range(5):
            m.box((0.5, 0.52, 0.36), (s * 1.0, 0, 0.16 + k * 0.35), "stone", bevel=0.07, jitter=0.16, wobble=0.02,
                  rot=(0, 0, m.rng.uniform(-0.05, 0.05)))
    for i in range(9):
        if i == 6:
            continue
        a = math.pi * (i + 0.5) / 9
        m.push((1.0 * math.cos(a), 0, 1.78 + 1.0 * math.sin(a)), (0, -a + math.pi / 2, 0))
        m.box((0.37, 0.5, 0.46), (0, 0, 0), "stonel", bevel=0.06, jitter=0.14, wobble=0.015)
        m.pop()
    m.rock(0.32, (1.7, -0.5, 0.05), "stone")
    m.rock(0.22, (0.9, -0.9, 0.0), "stone")
    for i in range(60):
        a = m.rng.uniform(1.4, 3.3)
        r = 1.0 + m.rng.uniform(-0.05, 0.25)
        z = 1.78 + r * math.sin(a) if a < math.pi else 1.78 - (a - math.pi) * 5
        m.blob(0.09, (r * math.cos(min(a, math.pi)), m.rng.uniform(-0.3, 0.3), z), "leaf", sub=1, jitter=0.25)


def picnic(m):
    n = 6
    for i in range(n):
        for j in range(n):
            m.box((0.3, 0.3, 0.02), ((i - n / 2 + 0.5) * 0.3, (j - n / 2 + 0.5) * 0.3, 0.05), "red" if (i + j) % 2 else "white",
                  bevel=0.004, seg=1, jitter=0.03)
    m.box((0.5, 0.34, 0.26), (0.35, 0.3, 0.2), "straw", bevel=0.05, taper=1.1)
    m.box((0.54, 0.19, 0.04), (0.35, 0.21, 0.35), "wood", rot=(0.12, 0, 0), bevel=0.015)
    m.tube([(0.12, 0.3, 0.3), (0.15, 0.3, 0.55), (0.35, 0.3, 0.63), (0.55, 0.3, 0.55), (0.58, 0.3, 0.3)], 0.022, "woodd", seg=6)
    m.cyl(0.055, 0.24, (-0.3, 0.35, 0.05), "teald", seg=10)
    m.cyl(0.02, 0.12, (-0.3, 0.35, 0.28), "teald", seg=8)
    m.cyl(0.16, 0.03, (-0.25, -0.2, 0.06), "cream", seg=16)
    for a in range(5):
        m.blob(0.05, (-0.25 + 0.07 * math.cos(a * 1.26), -0.2 + 0.07 * math.sin(a * 1.26), 0.12), "red", sub=1)
    m.lathe([(0, 0), (0.16, 0), (0.15, 0.08), (0.1, 0.13), (0, 0.15)], (0.3, -0.35, 0.06), "orange", seg=14)


def beehive(m):
    for x in (-0.25, 0.25):
        for y in (-0.2, 0.2):
            m.box((0.07, 0.07, 0.3), (x, y, 0.13), "woodd", bevel=0.015)
    m.box((0.8, 0.66, 0.07), (0, 0, 0.3), "wood")
    for k in range(6):
        r = 0.34 * math.cos((k / 6) ** 1.6 * 1.35)
        ring = [(r * math.cos(TAU * i / 20), r * math.sin(TAU * i / 20), 0.4 + k * 0.115) for i in range(21)]
        m.tube(ring, 0.078, "straw", seg=8, jitter=0.12, cap=False)
    m.blob((0.12, 0.12, 0.07), (0, 0, 1.06), "straw", sub=2)
    m.blob((0.085, 0.05, 0.075), (0, -0.4, 0.45), "dark", sub=2)


def birdhouse(m):
    m.cyl(0.065, 2.0, (0, 0, -0.1), "woodd", r2=0.05, seg=8)
    m.box((0.46, 0.42, 0.48), (0, 0, 2.05), "cream", bevel=0.025)
    for s in (-1, 1):
        m.prism([(-0.23, 0), (0.23, 0), (0, 0.26)], 0.05, "cream", loc=(0, s * 0.185, 2.28))
        m.box((0.44, 0.58, 0.05), (s * 0.155, 0, 2.43), "red", rot=(0, s * 0.8, 0), bevel=0.015)
    m.cyl(0.085, 0.03, (0, -0.2, 2.12), "dark", rot=(math.pi / 2, 0, 0), seg=14)
    m.cyl(0.018, 0.14, (0, -0.2, 1.96), "woodd", rot=(math.pi / 2, 0, 0), seg=6)


def boat(m):
    rows = []
    n = 13
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        w = 0.46 * max(0.02, 1 - abs(t) ** 2.6)
        rows.append((t * 1.15, w, 0.12 * t * t))
    for s in (-1, 1):
        for k in range(4):
            z, q = 0.02 + k * 0.1, 0.5 + 0.5 * (k / 3) ** 0.6
            m.tube([(x, s * w * q, z + l * (0.6 + k * 0.3)) for x, w, l in rows], 0.065, "teal" if k == 3 else "white", seg=6)
    m.box((1.7, 0.4, 0.05), (0, 0, 0.02), "wood", bevel=0.015)
    for x in (-0.45, 0.35):
        m.box((0.18, 0.78, 0.045), (x, 0, 0.3), "woodl", bevel=0.015)
    m.tube([(-0.7, -0.6, 0.55), (0.5, 0.35, 0.34)], 0.022, "woodl", seg=6)
    m.box((0.34, 0.13, 0.025), (-0.85, -0.72, 0.58), "woodl", rot=(0, 0.1, 0.67), bevel=0.01)


def logframe(m):
    """Goal-post frame over the lane; the swinging log is a separate mover."""
    for s in (-1, 1):
        x = s * 2.05
        m.cyl(0.16, 3.5, (x, 0, -0.15), "bark", r2=0.13, seg=10)
        m.tube([(x, 0.75, -0.1), (x, 0.1, 1.5)], 0.08, "bark", seg=7)
        m.tube([(x, -0.75, -0.1), (x, -0.1, 1.5)], 0.08, "bark", seg=7)
        for k in range(4):
            a = [(x + 0.16 * math.cos(q), 0.16 * math.sin(q), 3.1 + 0.06 * k) for q in (TAU * i / 12 for i in range(13))]
            m.tube(a, 0.03, "straw", seg=5, cap=False)
        m.lathe([(0, 0), (0.16, 0), (0.2, 0.05), (0.13, 0.28), (0, 0.32)], (s * 1.45, -0.02, 2.62), "glow", seg=10, jitter=0)
        m.tube([(s * 1.45, -0.02, 2.95), (s * 1.45, -0.02, 3.15)], 0.02, "iron", seg=5)
    m.tube([(-2.5, 0, 3.2), (-1, 0, 3.24), (1, 0, 3.2), (2.5, 0, 3.24)], 0.15, "bark", seg=10)
    m.blob((0.5, 0.2, 0.1), (-1.1, 0, 3.36), "moss", sub=2, amp=0.3, freq=3)


def hanging_log(m, length=2.72):
    """Pendulum around the origin: ropes and a log swinging along X."""
    for y in (-0.42, 0.42):
        m.tube([(0, y * 0.25, 0), (0, y, -length)], 0.03, "straw", seg=6)
    m.cyl(0.29, 1.3, (0, -0.65, -length - 0.0), "bark", rot=(-math.pi / 2, 0, 0), seg=14, bevel=0.06)
    for s in (-1, 1):
        for r, c in ((0.24, "woodl"), (0.16, "wood"), (0.08, "woodl")):
            m.cyl(r, 0.02 + (0.24 - r) * 0.1, (0, s * 0.645, -length), c, rot=(-s * math.pi / 2, 0, 0), seg=14, bevel=0.005)
    for y in (-0.42, 0.42):
        for k in range(3):
            a = [(0.31 * math.cos(q), y + (k - 1) * 0.055, -length + 0.31 * math.sin(q)) for q in (TAU * i / 14 for i in range(15))]
            m.tube(a, 0.03, "straw", seg=5, cap=False)
    m.blob((0.2, 0.3, 0.06), (0.02, 0.0, -length + 0.27), "moss", sub=2, amp=0.3, freq=3)


def spinner(m, length=1.75):
    """Carousel-style sweeper turning around Z."""
    m.cyl(0.4, 0.16, (0, 0, 0), "stoned", seg=20, bevel=0.05)
    m.cyl(0.2, 0.95, (0, 0, 0.1), "teal", seg=16, bevel=0.04)
    for k in range(3):
        m.lathe([(0.2, -0.03), (0.23, 0), (0.2, 0.03)], (0, 0, 0.35 + k * 0.22), "brass", seg=16, cap=False)
    m.lathe([(0.3, 0), (0.33, 0.04), (0.18, 0.2), (0.06, 0.3), (0.1, 0.4), (0.0, 0.5)], (0, 0, 1.04), "red", seg=18)
    for s in (0, 1):
        m.push((0, 0, 0), (0, 0, math.pi * s))
        n = 6
        for i in range(n):
            x0 = 0.18 + (length - 0.18) * i / n
            dx = (length - 0.18) / n
            m.cyl(0.13, dx * 1.01, (x0, 0, 0.2), "red" if i % 2 else "cream", rot=(0, math.pi / 2, 0), seg=14, bevel=0.012)
        m.blob(0.155, (length, 0, 0.2), "yellow", sub=2)
        m.tube([(0.1, 0, 0.98), (length * 0.8, 0, 0.32)], 0.025, "straw", seg=6)
        m.pop()


def snail(m):
    """Slow, cheerful obstacle. Faces +X, about 1.3 m long."""
    pts, rad = [], []
    for i in range(16):
        t = i / 15
        pts.append((-0.72 + 1.25 * t, 0, 0.1 + 0.05 * math.sin(t * 3) + max(0, t - 0.7) ** 1.5 * 2.0))
        rad.append(0.04 + 0.13 * math.sin(min(1, t * 1.6 + 0.05) * math.pi / 2))
    m.tube(pts, rad, "snail", seg=14, jitter=0)
    m.blob((0.21, 0.19, 0.19), (0.57, 0, 0.5), "snail", sub=3, jitter=0)
    for s in (-1, 1):
        m.tube([(0.6, s * 0.08, 0.62), (0.68, s * 0.12, 0.85), (0.7, s * 0.14, 0.93)], [0.035, 0.027, 0.025], "snail", seg=7, jitter=0)
        m.blob(0.07, (0.71, s * 0.14, 0.96), "white", sub=2, jitter=0)
        m.blob(0.04, (0.76, s * 0.15, 0.97), "dark", sub=2, jitter=0)
        m.blob((0.03, 0.045, 0.03), (0.73, s * 0.12, 0.45), "pink", sub=2, jitter=0)
    # Spiral shell
    turns, n = 2.6, 72
    c = Vector((-0.12, 0, 0.62))
    for side in (-1, 1):
        sp, sr = [], []
        for i in range(n):
            t = i / (n - 1)
            r = 0.46 * (1 - t) ** 0.9
            a = -1.1 + t * turns * TAU
            sp.append((c.x + r * math.cos(a) * 0.86, side * (0.06 + 0.16 * t), c.z + r * math.sin(a) * 0.86))
            sr.append(0.04 + 0.17 * (1 - t) ** 0.8)
        m.tube(sp, sr, mix(PAL["shell"], PAL["shelll"], 0.25), seg=12, jitter=0)
        m.tube([(p[0], p[1] + side * (q * 0.93), p[2]) for p, q in zip(sp, sr)], [q * 0.3 for q in sr], "shelll", seg=8, jitter=0)


def cannon(m):
    """Friendly barrel cannon. The ball rolls into the skirt at the front (-Y is the barrel's tail)."""
    for s in (-1, 1):
        m.lathe([(0.2, -0.07), (0.66, -0.08), (0.7, -0.04), (0.7, 0.04), (0.66, 0.08), (0.2, 0.07)], (s * 0.92, 0, 0.7), "wood",
                seg=24, rot=(0, math.pi / 2, 0))
        m.lathe([(0.67, -0.055), (0.735, -0.05), (0.735, 0.05), (0.67, 0.055)], (s * 0.92, 0, 0.7), "iron", seg=24, rot=(0, math.pi / 2, 0), cap=False)
        for k in range(8):
            a = TAU * k / 8
            m.box((0.19, 0.07, 0.5), (s * 0.92, 0.38 * math.cos(a), 0.7 + 0.38 * math.sin(a)), "woodl", rot=(a - math.pi / 2, 0, 0), bevel=0.02)
        m.lathe([(0, 0), (0.15, 0), (0.17, 0.06), (0.1, 0.16), (0, 0.18)], (s * 1.0, 0, 0.7), "brass", seg=14, rot=(0, s * math.pi / 2, 0))
    m.cyl(0.07, 1.9, (-0.95, 0, 0.7), "iron", rot=(0, math.pi / 2, 0), seg=10)


def cannon_barrel(m):
    """Barrel along +Z from the pivot; the game tilts it."""
    m.lathe([(0, -0.62), (0.12, -0.6), (0.14, -0.5), (0.08, -0.44), (0.3, -0.4), (0.44, -0.25), (0.48, 0.0), (0.45, 0.5), (0.4, 1.2),
             (0.42, 1.24), (0.42, 1.32), (0.36, 1.36), (0.37, 1.55), (0.47, 1.68), (0.48, 1.76), (0.42, 1.8), (0.3, 1.78), (0.29, 1.0), (0, 0.98)],
            (0, 0, 0), "red", seg=26, cap=False, jitter=0)
    for z, r in ((-0.02, 0.485), (0.55, 0.455), (1.28, 0.43)):
        m.lathe([(r, -0.05), (r + 0.04, -0.03), (r + 0.04, 0.03), (r, 0.05)], (0, 0, z), "brass", seg=26, cap=False, jitter=0)
    m.tube([(0, -0.42, -0.3), (0.02, -0.55, -0.42), (0.0, -0.6, -0.3)], 0.022, "straw", seg=6)


def bunting(m):
    """Festoon of flags on two poles spanning the tee."""
    w = 4.2
    for x in (0, w):
        m.cyl(0.06, 2.7, (x, 0, -0.2), "woodd", seg=8)
        m.blob(0.1, (x, 0, 2.55), "brass", sub=2)
    n = 11
    f = lambda t: (w * t, 0, 2.42 - 0.42 * math.sin(math.pi * t))
    m.tube([f(i / 20) for i in range(21)], 0.014, "cream", seg=5)
    for i in range(n):
        x, _, z = f((i + 0.5) / n)
        m.prism([(-0.14, 0), (0.14, 0), (0, -0.32)], 0.018, ["red", "cream", "teal", "yellow", "pink"][i % 5], loc=(x, 0, z), bevel=0.004)


def bumper(m, r=0.42):
    """Springy toadstool."""
    m.lathe([(r * 0.5, 0), (r * 0.42, 0.1), (r * 0.4, 0.3), (r * 0.48, 0.42)], (0, 0, -0.03), "cream", seg=18)
    m.lathe([(r * 0.45, 0.32), (r * 1.0, 0.3), (r * 1.06, 0.36), (r * 1.0, 0.5), (r * 0.72, 0.68), (r * 0.36, 0.78), (0, 0.81)],
            (0, 0, 0), "red", seg=26, jitter=0)
    for i, (el, n) in enumerate(((0.45, 7), (0.95, 5), (1.5, 1))):
        for k in range(n):
            a = TAU * k / n + i
            m.blob((r * 0.17, r * 0.17, 0.035), (r * 0.98 * math.cos(el) * math.cos(a), r * 0.98 * math.cos(el) * math.sin(a), 0.38 + 0.42 * math.sin(el)),
                   "white", sub=2, rot=(0, math.pi / 2 - el, a), jitter=0)


def flagpole(m):
    m.cyl(0.028, 2.5, (0, 0, 0), "white", seg=10, bevel=0.01)
    m.blob(0.06, (0, 0, 2.53), "brass", sub=2)


def balloon(m):
    """Hot-air balloon."""
    seg = 24
    prof = [(0.28, -1.75), (0.55, -1.4), (1.05, -0.75), (1.35, 0.0), (1.32, 0.45), (1.05, 0.98), (0.6, 1.28), (0, 1.38)]
    cols = ["red", "cream", "yellow", "cream", "teal", "cream"]
    import bmesh
    for g in range(12):
        bm = bmesh.new()
        rows = []
        for r, z in prof:
            rows.append([bm.verts.new((r * (1 + 0.035 * math.sin(math.pi * q / 4)) * math.cos(TAU * (g + q / 4) / 12),
                                       r * (1 + 0.035 * math.sin(math.pi * q / 4)) * math.sin(TAU * (g + q / 4) / 12), z)) for q in range(5)])
        for a, b in zip(rows, rows[1:]):
            for i in range(4):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        m._merge(bm, cols[g % 6], 0.02)
    for a in range(4):
        q = TAU * (a + 0.5) / 4
        m.tube([(0.28 * math.cos(q), 0.28 * math.sin(q), -1.75), (0.2 * math.cos(q), 0.2 * math.sin(q), -2.35)], 0.012, "woodd", seg=4)
    m.box((0.42, 0.42, 0.34), (0, 0, -2.5), "straw", bevel=0.05, taper=1.12)
    m.box((0.5, 0.5, 0.06), (0, 0, -2.33), "woodd", bevel=0.02)


BUILDERS = dict(windmill=windmill, cottage=cottage, lighthouse=lighthouse, bench=bench, well=well, barrow=barrow, arch=stone_arch,
                picnic=picnic, beehive=beehive, birdhouse=birdhouse, boat=boat, logframe=logframe, bunting=bunting,
                sign1=lambda m: sign(m, 1), sign2=lambda m: sign(m, 2), sign3=lambda m: sign(m, 3))
FOOTPRINT = dict(windmill=2.6, cottage=2.5, lighthouse=2.2, bench=1.1, well=1.3, barrow=1.1, arch=1.6, picnic=1.3, beehive=0.8,
                 birdhouse=0.6, boat=0.0, logframe=0.0, bunting=0.0, sign1=0.9, sign2=0.9, sign3=0.9)
PARTS = {}
FLOATS = {"boat"}
FLUSH = {"windmill", "logframe", "boat", "runway"}

import props_magic  # noqa: E402

props_magic.register(BUILDERS, FOOTPRINT, PARTS, FLOATS, FLUSH)
