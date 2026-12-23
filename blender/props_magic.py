"""Props for Geyser Springs, Pinball Falls and Cloud Castle. Same conventions as props.py: ground at z=0, facing -Y."""
import math

from model import lin, mix

TAU = math.tau
P = {k: lin(v) for k, v in dict(
    sinter="#f3e2c4", ochre="#e8a94a", rust="#c9683a", pool="#3fc4c0", poolc="#8fe6dc", deep="#14707e", duck="#ffc62e", bill="#ee7a2b",
    cedar="#b9764a", cedard="#7f4b31", tile="#2f7f83", cyp="#3c8a63", cypl="#68ad6a",
    navy="#2e3466", violet="#7a55b8", hot="#ef4f86", mint="#4fc7ae", gold="#f7c04a", chrome="#cfd6e4", chromed="#8e97ad", bulb="#fff0b0",
    wall="#f7eee6", wallb="#e3d4dc", roof="#8a74cf", roofd="#6d5ab4", banner="#f07ba4", sky="#8fc4ee", dragon="#58b79b", belly="#f4e3a6",
    horn="#fff0d2", magic="#b58cf0", cloud="#fffaf4", cloudb="#e9ddf2", amethyst="#a873e8", rose="#f59bc4", door="#6a4a7e",
).items()}


def ring(m, r, z, rad, color, seg=28, n=6, x=0, y=0):
    m.tube([(x + r * math.cos(TAU * i / seg), y + r * math.sin(TAU * i / seg), z) for i in range(seg + 1)], rad, color, seg=n, cap=False)


def star(m, r, depth, color, loc, rot=(0, 0, 0)):
    pts = [((r if i % 2 == 0 else r * 0.46) * math.sin(TAU * i / 10), (r if i % 2 == 0 else r * 0.46) * math.cos(TAU * i / 10)) for i in range(10)]
    m.prism(pts, depth, color, loc=loc, rot=rot, bevel=min(0.04, depth * 0.3), jitter=0)


def sign(m, n):
    m.cyl(0.08, 1.25, (-0.42, 0, -0.1), "woodd", r2=0.07, seg=8, rot=(0, -0.03, 0))
    m.cyl(0.08, 1.2, (0.42, 0, -0.1), "woodd", r2=0.07, seg=8, rot=(0, 0.04, 0))
    m.box((1.3, 0.1, 0.36), (0, -0.09, 0.98), "woodl", rot=(0, 0.02, 0), bevel=0.04)
    m.box((1.22, 0.1, 0.36), (0.02, -0.09, 0.6), "wood", rot=(0, -0.02, 0), bevel=0.04)
    m.cyl(0.29, 0.07, (0, -0.13, 0.8), "cream", seg=24, rot=(math.pi / 2, 0, 0))

    def loop(x, z, r, a0=0, a1=TAU):
        return [(x + r * math.sin(a0 + (a1 - a0) * i / 16), z + r * math.cos(a0 + (a1 - a0) * i / 16)) for i in range(17)]

    strokes = {
        5: [[(0.09, 0.15), (-0.07, 0.15), (-0.08, 0.02)] + loop(-0.005, -0.055, 0.095, -0.6, 3.9)],
        7: [[(-0.1, 0.15), (0.1, 0.15), (0.0, -0.03), (-0.03, -0.15)]],
        8: [loop(0, 0.075, 0.075), loop(0, -0.075, 0.09)],
    }[n]
    for st in strokes:
        m.tube([(x, -0.21, 0.8 + z) for x, z in st], 0.028, "red", seg=6)
    m.blob((0.16, 0.14, 0.1), (-0.42, 0, 0.0), "leaf", sub=2, amp=0.3, freq=3)
    m.blob((0.2, 0.15, 0.11), (0.45, -0.05, 0.0), "leaf", sub=2, amp=0.3, freq=3)


# ---------------------------------------------------------------- Geyser Springs
def vent(m, dep=0.35, dish=1.8, rim="ochre"):
    """Hot-spring rings lying in a dish of the lane, so the ball rolls over them and settles in the middle."""
    def f(r):
        return dep * (1 - max(0, 1 - r / dish) ** 1.3) + 0.02

    for a, b, c in ((0.0, 0.2, "deep"), (0.2, 0.36, "pool"), (0.36, 0.5, "poolc"), (0.5, 0.64, "gold"), (0.64, 0.78, rim), (0.78, 0.93, "rust"), (0.93, 1.02, "sinter")):
        m.lathe([(a, f(a)), ((a + b) / 2, f((a + b) / 2) + 0.006), (b, f(b))], (0, 0, 0), P[c], seg=36, jitter=0.02, cap=False)
    m.lathe([(1.02, f(1.02)), (1.05, f(1.05) - 0.06)], (0, 0, 0), P["sinter"], seg=36, jitter=0, cap=False)
    for i in range(12):
        a, r = TAU * i / 12 + m.rng.uniform(-0.15, 0.15), m.rng.uniform(0.86, 0.96)
        m.blob((0.07, 0.05, 0.025), (r * math.cos(a), r * math.sin(a), f(r)), P["sinter"], sub=1)


def ventflat(m):
    vent(m, 0.0)


def supervent(m):
    vent(m, 0.0, rim="hot")


def pool_tier(m, r, z, h, squash, x, y):
    m.lathe([(r * 1.12, z - h), (r * 1.08, z - h * 0.45), (r, z - 0.1), (r * 1.03, z), (r * 0.95, z + 0.04), (r * 0.88, z - 0.05)], (x, y, 0), P["sinter"], seg=26, cap=False, squash=squash)
    m.lathe([(r * 0.91, z - 0.035), (r * 0.6, z - 0.03), (0, z - 0.03)], (x, y, 0), P["pool"], seg=26, cap=False, squash=squash)
    m.lathe([(r * 0.55, z - 0.022), (0, z - 0.022)], (x, y, 0), P["poolc"], seg=20, cap=False, squash=squash, jitter=0.02)
    for i in range(14):
        a = TAU * i / 14 + m.rng.uniform(-0.1, 0.1)
        m.blob((0.12, 0.12, h * 0.55), (x + r * 1.05 * math.cos(a), y + r * 1.05 * squash * math.sin(a), z - h * 0.55), P["ochre" if i % 3 == 0 else "sinter"], sub=2, amp=0.25, freq=2)


def travertine(m):
    """Stacked mineral pools."""
    for r, z, h, x, y in ((1.35, 0.3, 0.5, 0.25, -0.55), (1.1, 0.68, 0.62, -0.35, 0.2), (0.85, 1.08, 0.7, 0.3, 0.65), (0.55, 1.5, 0.8, -0.1, 1.05)):
        pool_tier(m, r, z, h, 0.8, x, y)


def duck_model(m):
    m.blob((0.95, 0.72, 0.5), (0, 0, 0.26), P["duck"], sub=4, jitter=0)
    m.blob((0.34, 0.36, 0.3), (-0.82, 0, 0.52), P["duck"], sub=3, jitter=0, rot=(0, -0.7, 0))
    m.blob(0.5, (0.55, 0, 1.0), P["duck"], sub=4, jitter=0)
    m.blob((0.27, 0.27, 0.075), (1.03, 0, 0.93), P["bill"], sub=3, jitter=0, rot=(0, -0.12, 0))
    m.blob((0.2, 0.2, 0.05), (1.0, 0, 0.84), P["bill"], sub=3, jitter=0, rot=(0, 0.15, 0))
    for s in (-1, 1):
        m.blob((0.5, 0.14, 0.27), (-0.1, s * 0.66, 0.42), mix(P["duck"], P["ochre"], 0.35), sub=3, jitter=0, rot=(s * 0.2, 0.2, 0))
        m.blob(0.095, (0.9, s * 0.26, 1.14), "white", sub=2, jitter=0)
        m.blob(0.062, (0.965, s * 0.28, 1.15), "dark", sub=2, jitter=0)


def duck(m):
    duck_model(m)
    # A folded towel, because this is a spa.
    m.box((0.42, 0.5, 0.1), (0.5, 0, 1.52), "white", bevel=0.045, jitter=0)
    m.box((0.36, 0.46, 0.08), (0.5, 0, 1.6), P["rose"], bevel=0.035, jitter=0)


def duckling(m):
    m.push(scale=0.42)
    duck_model(m)
    m.pop()


def curved_roof(m, w, d, z, h, color, rows=7):
    """Bath-house roof with flicked-up eaves."""
    for s in (-1, 1):
        for k in range(rows):
            t0, t1 = k / rows, (k + 1) / rows
            y0, y1 = s * d / 2 * (1 - t0), s * d / 2 * (1 - t1)
            z0, z1 = z + h * t0 ** 1.55, z + h * t1 ** 1.55
            n = max(3, int(w / 0.32))
            for i in range(n):
                x = -w / 2 + w * (i + 0.5) / n
                lift = 0.16 * abs(x / (w / 2)) ** 4 * (1 - t0)
                m.box((w / n * 1.02, math.hypot(y1 - y0, z1 - z0) * 1.35, 0.07), (x, (y0 + y1) / 2, (z0 + z1) / 2 + lift), color,
                      rot=(-s * math.atan2(z1 - z0, abs(y1 - y0)), 0, 0), bevel=0.025, seg=1, jitter=0.14)
    m.tube([(-w / 2 - 0.1, 0, z + h + 0.12), (-w / 4, 0, z + h + 0.03), (w / 4, 0, z + h + 0.03), (w / 2 + 0.1, 0, z + h + 0.12)], 0.1, P["cedard"], seg=8)


def bathhouse(m):
    m.box((3.0, 2.5, 0.3), (0, 0, 0.1), "stoned", bevel=0.06)
    m.box((3.3, 0.7, 0.12), (0, -1.45, 0.22), P["cedar"], bevel=0.03)
    m.box((2.6, 2.1, 1.5), (0, 0, 1.0), "plaster", bevel=0.03)
    for x in (-1.3, -0.45, 0.45, 1.3):
        for y in (-1.06, 1.06):
            m.box((0.13, 0.13, 1.6), (x, y, 1.02), P["cedard"], bevel=0.02)
    for y in (-1.08, 1.08):
        m.box((2.8, 0.1, 0.12), (0, y, 1.72), P["cedard"], bevel=0.02)
        m.box((2.8, 0.08, 0.1), (0, y, 0.55), P["cedard"], bevel=0.02)
    for x in (-0.88, 0.88):
        m.box((0.7, 0.05, 0.85), (x, -1.06, 1.12), "glow", bevel=0.01, jitter=0)
        for i in range(1, 4):
            m.box((0.03, 0.08, 0.85), (x - 0.35 + 0.175 * i, -1.07, 1.12), P["cedar"], bevel=0.008)
        m.box((0.7, 0.08, 0.03), (x, -1.07, 1.12), P["cedar"], bevel=0.008)
    for i in range(3):
        x = -0.28 + 0.28 * i
        m.box((0.27, 0.03, 0.62), (x, -1.13, 1.38), P["tile"], bevel=0.012, rot=(0.05 * (i - 1), 0, 0))
        m.tube([(x + 0.05 * math.sin(k), -1.155, 1.2 + 0.09 * k) for k in range(5)], 0.018, "white", seg=5)
    curved_roof(m, 3.5, 3.1, 1.7, 1.15, P["tile"])
    m.box((0.7, 0.7, 0.5), (0, 0, 2.95), "plaster", bevel=0.03)
    curved_roof(m, 1.2, 1.2, 3.15, 0.42, P["tile"], rows=3)
    for s in (-1, 1):
        m.tube([(s * 1.55, -1.35, 1.75), (s * 1.55, -1.35, 1.55)], 0.015, "iron", seg=5)
        m.lathe([(0.05, 0), (0.17, 0.05), (0.2, 0.2), (0.17, 0.35), (0.05, 0.4)], (s * 1.55, -1.35, 1.15), "red", seg=14, jitter=0)
    m.cyl(0.24, 0.3, (1.5, -1.5, 0.28), P["cedar"], r2=0.27, seg=14)


def hottub(m):
    """Round cedar tub with a duck in it."""
    n = 22
    for i in range(n):
        a = TAU * i / n
        m.box((0.31, 0.1, 0.95), (1.05 * math.cos(a), 1.05 * math.sin(a), 0.44), P["cedar"], rot=(0, 0, a + math.pi / 2), bevel=0.02, jitter=0.16)
    for z in (0.18, 0.7):
        m.lathe([(1.1, -0.04), (1.135, -0.03), (1.135, 0.03), (1.1, 0.04)], (0, 0, z), "brass", seg=30, cap=False, jitter=0)
    m.cyl(1.02, 0.05, (0, 0, 0.7), P["pool"], seg=30, jitter=0)
    for i in range(3):
        m.box((0.7, 0.32, 0.18), (0, -1.75 + 0.28 * i, 0.06 + 0.2 * i), P["cedard"], bevel=0.03)
    m.push((0.2, 0.25, 0.7), (0, 0, 2.4), 0.3)
    duck_model(m)
    m.pop()
    m.tube([(1.0, 0.7, 0), (1.0, 0.7, 1.5), (0.6, 0.45, 1.4)], 0.07, "leaf", seg=8)


def cypress(m):
    m.cyl(0.13, 0.7, (0, 0, -0.1), "bark", seg=9)
    for i in range(9):
        t = i / 8
        r = 0.62 * math.sin(math.pi * (0.16 + 0.8 * t)) ** 0.8 * (1 - 0.35 * t)
        m.blob((r, r, 0.55), (m.rng.uniform(-0.04, 0.04), m.rng.uniform(-0.04, 0.04), 0.75 + 3.4 * t), mix(P["cyp"], P["cypl"], 0.15 + 0.6 * t), sub=3, amp=0.28, freq=3.2)


# ---------------------------------------------------------------- Pinball Falls
def star_post(m):
    m.cyl(0.24, 0.14, (0, 0, -0.03), P["chromed"], seg=18)
    m.cyl(0.075, 1.9, (0, 0, 0.05), P["chrome"], seg=12)
    ring(m, 0.13, 0.9, 0.05, P["hot"], seg=16)
    ring(m, 0.13, 1.1, 0.05, P["mint"], seg=16)
    star(m, 0.42, 0.17, P["gold"], (0, 0, 2.2))


def arrows(m):
    """Three lit arrows pointing down the slope (+Y)."""
    for i, c in enumerate(("hot", "gold", "mint")):
        y = i * 0.75 - 0.75
        m.push((0, y, 0.45 - y * 0.3), (-math.pi / 2 - 0.3, 0, 0))
        m.prism([(-0.42, 0.26), (0, -0.34), (0.42, 0.26), (0.16, 0.26), (0, 0.05), (-0.16, 0.26)], 0.1, P[c], bevel=0.03, jitter=0)
        m.pop()
        m.cyl(0.05, 0.6, (0, y, -0.15 - y * 0.3), P["chromed"], seg=8)


def pinballs(m):
    for x, y, z, r in ((-0.55, -0.3, 0.5, 0.55), (0.6, -0.25, 0.5, 0.55), (0.05, 0.62, 0.5, 0.55), (0.03, 0.02, 1.34, 0.52)):
        m.blob(r, (x, y, z), P["chrome"], sub=4, jitter=0.02)
        ring(m, r * 1.005, z, 0.025, P["chromed"], seg=30, x=x, y=y)


def plunger(m):
    """The giant spring plunger that would launch the ball."""
    m.box((1.0, 2.8, 0.28), (0, 0, 0.1), P["violet"], bevel=0.07)
    for y in (-1.0, 0.85):
        m.box((0.9, 0.2, 0.95), (0, y, 0.5), P["navy"], bevel=0.05)
    m.cyl(0.13, 3.5, (0, -2.1, 0.64), P["chrome"], rot=(-math.pi / 2, 0, 0), seg=14)
    m.tube([(0.31 * math.cos(q), -0.85 + 1.6 * q / (TAU * 7), 0.64 + 0.31 * math.sin(q)) for q in (TAU * 7 * i / 126 for i in range(127))], 0.05, P["gold"], seg=7)
    m.lathe([(0, 0), (0.26, 0.02), (0.38, 0.12), (0.4, 0.24), (0.3, 0.38), (0.12, 0.44), (0, 0.45)], (0, -1.95, 0.64), P["hot"], rot=(math.pi / 2, 0, 0), seg=22, jitter=0)
    m.cyl(0.33, 0.16, (0, 1.28, 0.64), "red", rot=(-math.pi / 2, 0, 0), seg=20)


def scoreboard(m):
    """Pinball backglass at the foot of the slope. The game writes the live score on the dark panel."""
    for s in (-1, 1):
        m.box((0.34, 0.34, 2.2), (s * 1.9, 0, 0.9), P["navy"], bevel=0.05)
        m.blob(0.3, (s * 1.9, -0.05, 0.02), "leaf", sub=2, amp=0.3, freq=3)
    m.prism([(-2.6, 1.6), (2.6, 1.6), (2.75, 4.0), (1.7, 4.6), (0, 4.95), (-1.7, 4.6), (-2.75, 4.0)], 0.5, P["violet"], bevel=0.1, jitter=0)
    m.prism([(-2.35, 1.85), (2.35, 1.85), (2.48, 3.88), (1.6, 4.36), (0, 4.66), (-1.6, 4.36), (-2.48, 3.88)], 0.1, P["navy"], loc=(0, -0.26, 0), bevel=0.02, jitter=0)
    m.box((3.0, 0.1, 0.82), (0, -0.33, 2.36), "dark", bevel=0.04, jitter=0)
    star(m, 0.62, 0.16, P["gold"], (0, -0.36, 3.6))
    star(m, 0.3, 0.12, P["hot"], (-1.35, -0.34, 3.45), rot=(0, 0.3, 0))
    star(m, 0.3, 0.12, P["mint"], (1.35, -0.34, 3.45), rot=(0, -0.3, 0))
    edge = [(-2.48, 1.72), (2.48, 1.72), (2.62, 3.95), (1.66, 4.48), (0, 4.8), (-1.66, 4.48), (-2.62, 3.95), (-2.48, 1.72)]
    for (xa, za), (xb, zb) in zip(edge, edge[1:]):
        n = max(2, round(math.hypot(xb - xa, zb - za) / 0.42))
        for i in range(n):
            m.blob(0.075, (xa + (xb - xa) * i / n, -0.29, za + (zb - za) * i / n), P["bulb"], sub=2, jitter=0)


def flipper(m, length=2.5):
    """Hinged at the origin, reaching along +X."""
    m.cyl(0.24, 0.42, (0, 0, 0), P["hot"], seg=22, bevel=0.05, jitter=0)
    m.cyl(0.13, 0.12, (0, 0, 0.4), P["chrome"], seg=16, jitter=0)
    a, b = 0.21, 0.13
    pts = [(a * math.cos(q), a * math.sin(q)) for q in (math.pi / 2 + math.pi * i / 10 for i in range(11))]
    pts += [(length + b * math.cos(q), b * math.sin(q)) for q in (-math.pi / 2 + math.pi * i / 10 for i in range(11))]
    m.prism(pts, 0.3, P["wall"], loc=(0, 0, 0.21), rot=(-math.pi / 2, 0, 0), bevel=0.05, jitter=0)
    m.tube([(x, y, 0.2) for x, y in pts + pts[:1]], 0.06, P["hot"], seg=7, jitter=0, cap=False)


def popper(m, r=0.42):
    """Pop bumper: skirt, ring and a cap with a star."""
    m.lathe([(r * 1.02, 0.0), (r * 0.98, 0.06), (r * 0.62, 0.12), (r * 0.6, 0.3)], (0, 0, -0.03), P["chrome"], seg=28, jitter=0)
    m.lathe([(r * 0.62, 0.1), (r * 0.66, 0.36), (r * 0.62, 0.5)], (0, 0, 0), P["wall"], seg=28, jitter=0)
    ring(m, r * 0.84, 0.3, 0.055, P["mint"], seg=30, n=8)
    m.lathe([(r * 0.6, 0.5), (r * 1.04, 0.52), (r * 1.08, 0.58), (r * 1.0, 0.68), (r * 0.72, 0.76), (0, 0.79)], (0, 0, 0), P["hot"], seg=30, jitter=0)
    star(m, r * 0.62, 0.06, P["gold"], (0, 0, 0.79), rot=(-math.pi / 2, 0, 0))
    for i in range(10):
        a = TAU * i / 10
        m.blob(0.035, (r * 1.04 * math.cos(a), r * 1.04 * math.sin(a), 0.6), P["bulb"], sub=1, jitter=0)


# ---------------------------------------------------------------- Cloud Castle
def spire(m, r, z, h, color, rows=9):
    for k in range(rows):
        ra, rb = r * (1 - k / rows) ** 1.12, r * (1 - (k + 1) / rows) ** 1.12
        m.lathe([(ra * 1.05, 0), (ra * 1.02, h / rows * 0.18), (rb + 0.01, h / rows * 1.04)], (0, 0, z + h * k / rows), color, seg=20, jitter=0.07)
    m.cyl(0.03, 0.7, (0, 0, z + h - 0.08), P["gold"], seg=8)
    m.blob(0.09, (0, 0, z + h + 0.05), P["gold"], sub=2, jitter=0)


def slit(m, r, a, z, h=0.42):
    m.push((r * math.cos(a), r * math.sin(a), z), (0, 0, a + math.pi / 2))
    m.box((0.24, 0.08, h), (0, 0, 0), "glow", bevel=0.03, jitter=0)
    m.box((0.36, 0.12, 0.07), (0, 0, -h / 2 - 0.03), P["wallb"], bevel=0.02)
    m.tube([(0.17 * math.cos(q), 0, h / 2 - 0.05 + 0.17 * math.sin(q)) for q in (math.pi * i / 8 for i in range(9))], 0.045, P["wallb"], seg=6)
    m.pop()


def round_tower(m, r, h, roof, loc, base=-0.8, banner="banner"):
    m.push(loc)
    rows = int((h - base) / 0.42)
    dz = (h - base) / rows
    for k in range(rows):
        rr = r * (1.05 - 0.05 * k / rows)
        m.lathe([(rr - 0.03, 0), (rr, 0.035), (rr, dz - 0.03), (rr - 0.03, dz)], (0, 0, base + dz * k), P["wall"] if k % 3 else P["wallb"], seg=22, jitter=0.035)
    for k, z in ((1.16, h - 0.12), (1.22, h + 0.12)):
        m.lathe([(r * k - 0.05, 0), (r * k, 0.05), (r * k, 0.2), (r * k - 0.05, 0.24)], (0, 0, z), P["wallb"], seg=22, jitter=0.02)
    for i in range(9):
        a = TAU * i / 9
        m.box((0.3, 0.2, 0.32), (r * 1.13 * math.cos(a), r * 1.13 * math.sin(a), h + 0.5), P["wall"], rot=(0, 0, a + math.pi / 2), bevel=0.035)
    spire(m, r * 1.08, h + 0.34, r * 2.3, roof)
    m.prism([(0.02, 0.17), (0.62, 0.02), (0.02, -0.13)], 0.025, P[banner], loc=(0, 0, h + 0.34 + r * 2.3 + 0.42), bevel=0.005, jitter=0)
    for a, z in ((-1.57, h * 0.72), (-0.5, h * 0.45), (-2.6, h * 0.5), (1.57, h * 0.68)):
        slit(m, r * 1.02, a, z)
    m.pop()


def curtain(m, x0, y0, x1, y1, h):
    """Crenellated wall between two points."""
    L = math.hypot(x1 - x0, y1 - y0)
    m.push((x0, y0, 0), (0, 0, math.atan2(y1 - y0, x1 - x0)))
    n = max(2, round(L / 0.7))
    rows = int(h / 0.4) + 2
    for k in range(rows):
        for i in range(n):
            u = (i + 0.5 + (0.25 if k % 2 else -0.25)) / n * L
            m.box((L / n * 0.99, 0.46, 0.4), (min(L - 0.2, max(0.2, u)), 0, -0.6 + 0.4 * k), P["wall"] if m.rng.random() > 0.25 else P["wallb"], bevel=0.04, jitter=0.05)
    n = max(2, round(L / 0.62))
    for i in range(n):
        m.box((0.36, 0.5, 0.36), ((i + 0.5) / n * L, 0, -0.6 + 0.4 * rows), P["wall"], bevel=0.045, jitter=0.05)
    m.pop()


def arch(m, w, h, y, depth, color, keystone, n=11, thick=0.26, x=0.0):
    """Voussoir arch and jambs around an opening of half-width w and springing height h."""
    r = w * 1.13
    for i in range(n):
        a = math.pi * (i + 0.5) / n
        m.push((x + r * math.cos(a), y, h + r * math.sin(a)), (0, -a + math.pi / 2, 0))
        m.box((math.pi * r / n * 1.08, depth, thick), (0, 0, 0), keystone if i == n // 2 else color, bevel=0.035, jitter=0.05)
        m.pop()
    k = max(2, round(h / 0.34))
    for s in (-1, 1):
        for i in range(k):
            m.box((thick, depth, h / k * 0.98), (x + s * r, y, h * (i + 0.5) / k), color, bevel=0.035, jitter=0.06)


DOORS = (-2.2, 0.0, 2.2)


def castle(m):
    """Built around course point (0, -1): the gate is at y=-4.2 and the door wall at y=3.95 in here."""
    gy, wy = -4.2, 3.95
    for s in (-1, 1):
        round_tower(m, 0.98, 4.4, P["roof"], (s * 2.95, gy, 0))
        round_tower(m, 1.15, 5.3, P["banner"], (s * 4.7, wy + 0.1, 0), banner="gold")
        curtain(m, s * 4.12, gy + 0.6, s * 4.12, wy - 0.7, 0.85)
        for y in (-2.4, 0.2, 2.6):
            m.tube([(s * 3.9, y, 0.75), (s * 3.62, y, 0.8)], 0.03, "iron", seg=5)
            m.blob((0.07, 0.07, 0.13), (s * 3.6, y, 0.95), "glow", sub=2, jitter=0)
    # Gatehouse over the opening
    for k in range(4):
        for i in range(5):
            m.box((0.79, 1.0, 0.4), (-1.6 + 0.8 * i, gy, 3.15 + 0.4 * k), P["wall"] if (i + k) % 3 else P["wallb"], bevel=0.04, jitter=0.05)
    for i in range(6):
        for y in (-0.42, 0.42):
            m.box((0.36, 0.2, 0.36), (-1.65 + 0.66 * i, gy + y, 4.9), P["wall"], bevel=0.045)
    for y in (-0.56, 0.56):
        m.tube([(1.95 * math.cos(q), gy + y, 2.0 + 1.05 * math.sin(q)) for q in (math.pi * i / 18 for i in range(19))], 0.16, P["gold"], seg=8, jitter=0)
    star(m, 0.4, 0.12, P["gold"], (0, gy - 0.56, 3.85))
    for s in (-1, 1):
        m.prism([(-0.3, 0.75), (0.3, 0.75), (0.3, -0.6), (0, -0.85), (-0.3, -0.6)], 0.05, P["banner"], loc=(s * 1.3, gy - 0.56, 3.85), bevel=0.01, jitter=0)
        star(m, 0.15, 0.05, P["gold"], (s * 1.3, gy - 0.6, 3.9))
    # Door wall with three arched openings
    for k in range(10):
        z = -0.6 + 0.4 * k
        for i in range(13):
            x = -3.85 + 7.7 * (i + 0.5) / 13
            if z < 1.9 and any(abs(x - q) < 0.66 for q in DOORS):
                continue
            m.box((0.6, 0.5, 0.4), (x, wy, z), P["wall"] if m.rng.random() > 0.25 else P["wallb"], bevel=0.04, jitter=0.05)
    for q in DOORS:
        arch(m, 0.72, 1.12, wy - 0.24, 0.34, P["roofd"], P["gold"], x=q)
        m.box((1.36, 0.06, 1.9), (q, wy + 0.16, 0.9), P["door"], bevel=0.01, jitter=0)
    for i in range(12):
        m.box((0.36, 0.54, 0.36), (-3.6 + 7.2 * i / 11, wy, 3.4), P["wall"], bevel=0.045)
    # Bell gable over the middle door
    m.prism([(-1.0, 3.2), (1.0, 3.2), (0.85, 4.6), (0, 5.4), (-0.85, 4.6)], 0.5, P["wall"], loc=(0, wy, 0), bevel=0.06)
    m.prism([(-0.36, 3.75), (0.36, 3.75), (0.36, 4.35), (0, 4.75), (-0.36, 4.35)], 0.56, P["door"], loc=(0, wy, 0), bevel=0.01)
    m.lathe([(0.26, 0), (0.22, 0.08), (0.15, 0.3), (0.06, 0.38), (0, 0.4)], (0, wy - 0.26, 3.86), P["gold"], seg=16, jitter=0)
    m.blob(0.06, (0, wy - 0.26, 3.85), "brass", sub=1)
    star(m, 0.24, 0.1, P["gold"], (0, wy, 5.6))


def portcullis(m, w=1.62, h=2.75):
    """The spikes at z=0 are the lowest point; it slides straight up."""
    n = 7
    xs = [-w + 0.12 + (2 * w - 0.24) * i / (n - 1) for i in range(n)]
    for x in xs:
        m.box((0.13, 0.13, h - 0.2), (x, 0, 0.2 + (h - 0.2) / 2), P["cedard"], bevel=0.02)
        m.lathe([(0, 0), (0.09, 0.2), (0.09, 0.26)], (x, 0, 0), P["gold"], seg=8, jitter=0)
    for z in (0.42, 1.05, 1.68, 2.31):
        m.box((2 * w - 0.06, 0.16, 0.13), (0, 0, z), "wood", bevel=0.025)
        for x in xs:
            m.blob(0.045, (x, -0.085, z), P["gold"], sub=1, jitter=0)


def portal(m, a="magic"):
    """Free-standing arch the ball pops out of, facing +Y. The game fills it with light."""
    arch(m, 0.78, 1.0, 0, 0.36, P["wall"], P["gold"])
    m.tube([(1.12 * math.cos(q), 0, 1.0 + 1.12 * math.sin(q)) for q in (math.pi * i / 18 for i in range(19))], 0.07, P[a], seg=8, jitter=0)
    for s in (-1, 1):
        m.box((0.5, 0.56, 0.24), (s * 0.9, 0, 0.0), P["wallb"], bevel=0.05)
        m.blob(0.13, (s * 1.12, 0, 1.0), P[a], sub=2, jitter=0)
    star(m, 0.26, 0.12, P[a], (0, 0, 2.36))


def portalgold(m):
    portal(m, "gold")


def rainbow(m):
    n = 36
    for i, c in enumerate(("#ef6f6c", "#f7a35c", "#f9d65c", "#86cf7a", "#6fb8e8", "#a98be0")):
        r = 5.6 - i * 0.3
        m.tube([(r * math.cos(math.pi * k / n), 0, -0.3 + r * 0.92 * math.sin(math.pi * k / n)) for k in range(n + 1)], 0.17, lin(c), seg=9, jitter=0)
    for s in (-1, 1):
        for x, y, z, r in ((4.8, 0, 0.3, 0.85), (5.7, 0.1, 0.2, 0.7), (3.9, -0.1, 0.15, 0.65), (4.9, -0.6, 0.1, 0.6), (5.2, 0.5, 0.35, 0.6)):
            m.blob((r, r * 0.8, r * 0.75), (s * x, y, z), P["cloud"], sub=3, amp=0.12, freq=1.5, jitter=0.02)


def cloudbank(m):
    for _ in range(9):
        a, d = m.rng.uniform(0, TAU), 1.25 * math.sqrt(m.rng.random())
        r = 0.75 - 0.32 * d / 1.25 + m.rng.uniform(-0.05, 0.1)
        m.blob((r, r * 0.9, r * 0.78), (d * 1.25 * math.cos(a), d * 0.85 * math.sin(a), 0.16 + r * 0.35), mix(P["cloud"], P["cloudb"], m.rng.uniform(0, 0.4)), sub=3, amp=0.12, freq=1.6, jitter=0.01)


def crystals(m):
    m.rock((0.8, 0.65, 0.3), (0, 0, 0.0), P["wallb"], sub=2)
    for i in range(8):
        mid = i == 7
        a, d = TAU * i / 7, 0.0 if mid else 0.42
        h, r = (1.75, 0.23) if mid else (m.rng.uniform(0.6, 1.15), m.rng.uniform(0.1, 0.16))
        m.lathe([(r * 0.8, 0), (r, h * 0.7), (0, h)], (d * math.cos(a), d * math.sin(a), 0.05), P[("amethyst", "rose", "sky")[i % 3]], seg=6,
                rot=(0, 0, 0) if mid else (-0.45 * math.sin(a), 0.45 * math.cos(a), 0))


def moon(m):
    m.cyl(0.62, 0.2, (0, 0, -0.05), P["wallb"], seg=20)
    m.cyl(0.42, 0.22, (0, 0, 0.14), P["wall"], seg=20)
    # Outer circle minus an offset inner circle, meeting at the two horns.
    R, r, c = 0.95, 0.74, 0.42
    x = (R * R - r * r + c * c) / (2 * c)
    a, b = math.acos(x / R), math.acos((x - c) / r)
    pts = [(R * math.cos(q), R * math.sin(q)) for q in (a + (TAU - 2 * a) * i / 26 for i in range(27))]
    pts += [(c + r * math.cos(q), r * math.sin(q)) for q in (-b - (TAU - 2 * b) * i / 20 for i in range(1, 20))]
    m.prism(pts, 0.3, P["gold"], loc=(0, 0, 1.4), rot=(0, 0.25, 0), bevel=0.05, jitter=0)
    star(m, 0.3, 0.16, P["rose"], (0.5, 0, 1.5))
    m.tube([(0.5, 0, 1.75), (0.45, 0, 2.05)], 0.014, "iron", seg=5)


def chest(m):
    m.box((1.1, 0.72, 0.46), (0, 0, 0.23), "wood", bevel=0.04)
    for x in (-0.42, 0, 0.42):
        m.box((0.11, 0.77, 0.49), (x, 0, 0.23), P["gold"], bevel=0.02)
    m.push((0, 0.36, 0.46), (-0.95, 0, 0))
    m.cyl(0.36, 1.1, (-0.55, -0.36, 0), "wood", rot=(0, math.pi / 2, 0), seg=18)
    m.pop()
    for _ in range(60):
        a, d = m.rng.uniform(0, TAU), math.sqrt(m.rng.random())
        m.cyl(0.07, 0.025, (0.45 * d * math.cos(a), 0.26 * d * math.sin(a), 0.47 + 0.16 * (1 - d)), P["gold"], seg=10, rot=(m.rng.uniform(-0.6, 0.6), m.rng.uniform(-0.6, 0.6), 0), bevel=0.004)
    for i, c in enumerate(("hot", "sky", "mint")):
        m.lathe([(0, -0.07), (0.075, 0), (0.05, 0.05), (0, 0.05)], (-0.2 + 0.2 * i, -0.1, 0.68), P[c], seg=6, jitter=0)


def dragon(m):
    """Curled up and fast asleep. The game adds the smoke rings."""
    body = P["dragon"]
    n = 46
    pts, rad = [], []
    for i in range(n):
        t = i / (n - 1)
        a, r = -0.5 + t * 5.2, 1.6 - 0.14 * t
        fat = math.sin(math.pi * (0.03 + 0.95 * t) ** 0.75)
        pts.append((r * math.cos(a), r * 0.86 * math.sin(a), 0.3 + 0.3 * fat))
        rad.append(0.09 + 0.58 * fat ** 1.1)
    m.tube(pts, rad, body, seg=18, jitter=0)
    for i in range(2, n - 2, 2):
        t = i / (n - 1)
        s = 0.1 + 0.24 * math.sin(math.pi * t)
        m.push((pts[i][0], pts[i][1], pts[i][2] + rad[i] * 0.93), (0, 0, -0.5 + t * 5.2 + math.pi / 2))
        m.lathe([(s * 0.75, -0.06), (0, s * 1.15)], (0, 0, 0), P["banner"], seg=6, squash=0.4, jitter=0.03)
        m.pop()
    hx, hy = 1.5, -1.35
    m.tube([pts[-4], pts[-1], ((pts[-1][0] + hx - 0.6) / 2, (pts[-1][1] + hy) / 2 - 0.1, 0.42), (hx - 0.6, hy, 0.4)], [0.3, 0.32, 0.34, 0.36], body, seg=14, jitter=0)
    m.push((hx - 0.55, hy - 0.05, 0.42), (0, 0, -0.25))
    m.blob((0.55, 0.46, 0.42), (0, 0, 0), body, sub=4, jitter=0)
    m.blob((0.46, 0.33, 0.25), (0.52, 0, -0.12), body, sub=4, jitter=0)
    m.blob((0.4, 0.3, 0.1), (0.5, 0, -0.27), P["belly"], sub=3, jitter=0)
    for s in (-1, 1):
        m.blob((0.075, 0.06, 0.06), (0.86, s * 0.14, 0.04), body, sub=2, jitter=0)
        m.tube([(0.2 + 0.17 * math.cos(q), s * 0.43, 0.13 - 0.09 * math.sin(q)) for q in (math.pi * i / 8 for i in range(9))], 0.028, "dark", seg=5)
        m.tube([(-0.2, s * 0.2, 0.32), (-0.4, s * 0.3, 0.6), (-0.62, s * 0.34, 0.76)], [0.1, 0.07, 0.02], P["horn"], seg=8)
        m.lathe([(0.02, 0), (0.12, 0.12), (0.0, 0.38)], (-0.2, s * 0.42, 0.12), P["banner"], seg=8, squash=0.4, rot=(-s * 1.1, -0.4, 0), jitter=0)
    m.pop()
    # Folded wings
    for x, y, z, rz in ((0.2, 0.9, 0.95, 2.2), (-0.9, 0.3, 0.95, 3.4)):
        m.push((x, y, z), (0.25, -0.15, rz))
        m.prism([(0, 0), (0.5, 0.55), (1.1, 0.5), (1.65, 0.0), (1.2, 0.05), (0.95, -0.16), (0.65, 0.02), (0.35, -0.2)], 0.07, P["banner"], bevel=0.02, jitter=0.03)
        for q in ((0.5, 0.55), (1.1, 0.5), (1.65, 0.0)):
            m.tube([(0, 0, 0), (q[0], 0, q[1])], 0.05, body, seg=6, jitter=0)
        m.pop()


def puff(m, r=0.42):
    """Springy cloud bumper with a sleepy face."""
    for i in range(7):
        a = TAU * i / 7
        m.blob((r * 0.52, r * 0.52, r * 0.5), (r * 0.52 * math.cos(a), r * 0.52 * math.sin(a), r * 0.55), P["cloudb"], sub=3, jitter=0.01)
    m.blob((r * 0.82, r * 0.82, r * 0.85), (0, 0, r * 0.95), P["cloud"], sub=4, jitter=0)
    for s in (-1, 1):
        m.tube([(s * 0.13 + 0.06 * math.cos(q), -r * 0.8 + 0.02 * abs(math.cos(q)), 0.47 - 0.045 * math.sin(q)) for q in (math.pi * i / 6 for i in range(7))], 0.016, "dark", seg=5, jitter=0)
        m.blob((0.05, 0.02, 0.03), (s * 0.23, -r * 0.72, 0.39), P["rose"], sub=2, jitter=0)


def register(builders, footprint, parts, floats, flush):
    builders.update(vent=vent, ventflat=ventflat, supervent=supervent, travertine=travertine, duck=duck, duckling=duckling, bathhouse=bathhouse,
                    hottub=hottub, cypress=cypress, starpost=star_post, arrows=arrows, pinballs=pinballs, plunger=plunger, scoreboard=scoreboard,
                    castle=castle, portal=portal, portalgold=portalgold, rainbow=rainbow, cloudbank=cloudbank, magiccrystals=crystals, moon=moon,
                    chest=chest, dragon=dragon, sign5=lambda m: sign(m, 5), sign7=lambda m: sign(m, 7), sign8=lambda m: sign(m, 8))
    footprint.update(vent=0.0, ventflat=0.0, supervent=0.0, travertine=1.9, duck=0.0, duckling=0.0, bathhouse=2.4, hottub=1.7, cypress=0.7,
                     starpost=0.5, arrows=1.0, pinballs=1.3, plunger=1.8, scoreboard=2.6, castle=5.6, portal=0.0, portalgold=0.0, rainbow=3.4,
                     cloudbank=1.6, magiccrystals=1.0, moon=0.9, chest=0.9, dragon=2.5, sign5=0.9, sign7=0.9, sign8=0.9)
    parts.update(flipper=flipper, popper=popper, portcullis=portcullis, puff=puff)
    floats.update(("duck", "duckling"))
    flush.update(("vent", "ventflat", "supervent", "duck", "duckling", "castle", "portal", "portalgold"))
