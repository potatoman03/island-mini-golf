"""Builds the shared kit: foliage, flowers, grass, moving obstacles and golf bits.

blender -b --python build_kit.py -- <out_dir>
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise

import model
import props
from model import PAL, Model, lin, mix

OUT = sys.argv[-1]
os.makedirs(OUT, exist_ok=True)
sc = model.reset()
TAU = math.tau


def bake_ao(ob, strength=0.75, dist=0.6):
    """Bakes ambient occlusion with Cycles straight into the vertex colours."""
    me = ob.data
    ao = me.color_attributes.new("AO", "FLOAT_COLOR", "CORNER")
    me.color_attributes.active_color = ao
    w = bpy.data.worlds.get("ao") or bpy.data.worlds.new("ao")
    w.light_settings.distance = dist
    sc.world = w
    for o in sc.objects:
        o.hide_render = o is not ob
        o.select_set(o is ob)
    bpy.context.view_layer.objects.active = ob
    sc.cycles.samples = 64
    sc.render.bake.target = "VERTEX_COLORS"
    bpy.ops.object.bake(type="AO")
    n = len(me.loops)
    a, c = np.empty(n * 4, np.float32), np.empty(n * 4, np.float32)
    ao = me.color_attributes["AO"]
    ao.data.foreach_get("color", a)
    me.color_attributes["Col"].data.foreach_get("color", c)
    a, c = a.reshape(-1, 4), c.reshape(-1, 4)
    c[:, :3] *= (1 - strength) + strength * np.clip(a[:, :1], 0, 1)
    me.color_attributes["Col"].data.foreach_set("color", c.ravel())
    me.color_attributes.remove(ao)
    me.color_attributes.active_color = me.color_attributes["Col"]


def raw_mesh(name, verts, faces, cols, uvs=None, normals=None, mat=None):
    """Mesh from arrays; cols/uvs/normals are per vertex."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    idx = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get("vertex_index", idx)
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    ca.data.foreach_set("color", np.asarray(cols, np.float32)[idx].ravel())
    if uvs is not None:
        me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.asarray(uvs, np.float32)[idx].ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if normals is not None:
        me.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
    me.materials.append(mat or model.vcol_material())
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- foliage
def foliage(name, blobs, count, size, seed, squash=1.0):
    """Leaf cards spread over blob surfaces, shaded with the blobs' own rounded normals."""
    rng = random.Random(seed)
    V, F, C, U, N = [], [], [], [], []
    area = [b[1] ** 2 for b in blobs]
    zs = [b[0][2] - b[1] for b in blobs], [b[0][2] + b[1] for b in blobs]
    z0, z1 = min(zs[0]), max(zs[1])
    mid = Vector((0, 0, sum(b[0][2] for b in blobs) / len(blobs)))
    for _ in range(count):
        c, r = rng.choices(blobs, area)[0]
        c = Vector(c)
        d = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0.12, 1))).normalized()
        k = rng.uniform(0.7, 1.03)
        p = c + Vector((d.x, d.y, d.z * squash)) * r * k
        depth = min(((p - Vector(b[0])).length / b[1] for b in blobs))
        if depth < 0.62:
            continue
        nrm = (d * 0.65 + (p - mid).normalized() * 0.35).normalized()
        face = (d + Vector((rng.gauss(0, .5), rng.gauss(0, .5), rng.gauss(0, .5)))).normalized()
        q = face.to_track_quat("Z", "Y").to_matrix() @ Matrix.Rotation(rng.uniform(0, TAU), 3, "Z")
        s = size * rng.uniform(0.75, 1.25)
        h = (p.z - z0) / (z1 - z0)
        lum = (0.42 + 0.58 * min(1, max(0, (depth - 0.6) / 0.4))) * (0.55 + 0.45 * h) * rng.uniform(0.86, 1.12)
        i = len(V)
        for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            o = q @ Vector((x * s, y * s, 0.12 * s * (1 - abs(x) * 0.0)))
            V.append(tuple(p + o))
            N.append((nrm + (q @ Vector((x, y, 0))) * 0.22).normalized())
            U.append(((x + 1) / 2, (y + 1) / 2))
            C.append((lum, lum, lum, 1))
        F.append((i, i + 1, i + 2, i + 3))
    return raw_mesh(name, V, F, C, U, N, LEAF)


def tree(name, seed, height, crown, spread, cards, lean=0.15):
    rng = random.Random(seed)
    m = Model(seed)
    top = Vector((rng.uniform(-lean, lean), rng.uniform(-lean, lean), height))
    trunk = [(0, 0, -0.35), (0, 0, 0.02), (top.x * 0.2, top.y * 0.3, height * 0.35), (top.x * 0.6, top.y * 0.7, height * 0.7), tuple(top)]
    m.tube(trunk, [0.27, 0.2, 0.14, 0.11, 0.07], "bark", seg=9)
    for k in range(5):
        a = TAU * k / 5 + 0.4
        m.tube([(0.36 * math.cos(a), 0.36 * math.sin(a), -0.12), (0.15 * math.cos(a), 0.15 * math.sin(a), 0.06), (0.05 * math.cos(a), 0.05 * math.sin(a), 0.34)],
               [0.045, 0.08, 0.05], "bark", seg=6)
    blobs = [((top.x, top.y, height + crown * 0.35), crown)]
    n = 6
    for k in range(n):
        a = TAU * k / n + rng.uniform(-0.3, 0.3)
        r = spread * rng.uniform(0.8, 1.1)
        z = height + rng.uniform(-0.25, 0.35) * crown
        c = (top.x + r * math.cos(a), top.y + r * math.sin(a), z)
        blobs.append((c, crown * rng.uniform(0.55, 0.78)))
        m.tube([(top.x * 0.55, top.y * 0.6, height * 0.62), (c[0] * 0.55, c[1] * 0.55, height * 0.86), (c[0] * 0.85, c[1] * 0.85, z)],
               [0.08, 0.055, 0.03], "bark", seg=6)
    m.finish(name + "_trunk")
    foliage(name + "_leaf", blobs, cards, 0.3 + crown * 0.09, seed + 1, squash=0.86)


def pine(name, seed, height):
    """Layered conifer made of drooping skirts with ragged hems."""
    rng = random.Random(seed)
    m = Model(seed)
    m.tube([(0, 0, -0.3), (0, 0, 0.5), (0.03, 0, height * 0.8)], [0.2, 0.15, 0.05], "bark", seg=9)
    m.finish(name + "_trunk")
    V, F, C, N = [], [], [], []
    tiers = 6
    for t in range(tiers):
        f = t / (tiers - 1)
        z = height * (0.17 + 0.68 * f)
        R, h = (1.18 * (1 - f) ** 0.85 + 0.2), height * (0.27 - 0.09 * f)
        seg = 26
        ph = rng.uniform(0, 6)
        i0 = len(V)
        rings = 5
        for k in range(rings):
            q = k / (rings - 1)
            for s in range(seg):
                a = TAU * s / seg + ph
                star = 1 + (0.15 if s % 2 else -0.09) * q ** 1.4 + rng.uniform(-0.03, 0.03) * q
                r = R * (0.04 + 0.96 * q ** 0.85) * star
                zz = z + h * (1 - q) - 0.16 * q * q * (1.0 if s % 2 else 0.45)
                V.append((r * math.cos(a), r * math.sin(a), zz))
                N.append(Vector((math.cos(a), math.sin(a), 0.62)).normalized())
                lum = (0.5 + 0.5 * q ** 1.6) * (0.66 + 0.34 * f) * rng.uniform(0.93, 1.07)
                C.append((lum, lum, lum, 1))
        for k in range(rings - 1):
            for s in range(seg):
                a, b = i0 + k * seg + s, i0 + k * seg + (s + 1) % seg
                F.append((a, a + seg, b + seg, b))
    raw_mesh(name + "_solid", V, F, C, None, N)


def grass(name, blades, seed, h0, spread, width):
    """Tapered curved blades; colour stores the root-to-tip gradient."""
    rng = random.Random(seed)
    V, F, C, N = [], [], [], []
    for _ in range(blades):
        a, r = rng.uniform(0, TAU), spread * math.sqrt(rng.random())
        base = Vector((r * math.cos(a), r * math.sin(a), -0.02))
        f = rng.uniform(0, TAU)
        side, fwd = Vector((math.cos(f), math.sin(f), 0)), Vector((-math.sin(f), math.cos(f), 0))
        h, bend, w = h0 * rng.uniform(0.6, 1.2), rng.uniform(0.15, 0.6) * h0, width * rng.uniform(0.8, 1.2)
        i = len(V)
        for t in (0, 0.5):
            c = base + fwd * bend * t * t + Vector((0, 0, h * t))
            V += [tuple(c - side * w * (1 - t * 0.55)), tuple(c + side * w * (1 - t * 0.55))]
        V.append(tuple(base + fwd * bend + Vector((0, 0, h))))
        for t in (0, 0, .5, .5, 1):
            C.append((t, t, t, 1))
            N.append((fwd * -0.12 + Vector((0, 0, 1))).normalized())
        F += [(i, i + 1, i + 3, i + 2), (i + 2, i + 3, i + 4)]
    raw_mesh(name, V, F, C, None, N)


def flowers(name, seed, kind):
    rng = random.Random(seed)
    m = Model(seed)
    for _ in range(4):
        a, r = rng.uniform(0, TAU), rng.uniform(0.04, 0.24)
        x, y, h = r * math.cos(a), r * math.sin(a), rng.uniform(0.2, 0.36)
        tip = (x * 1.3, y * 1.3, h)
        m.tube([(x, y, -0.03), (x * 1.05, y * 1.05, h * 0.5), tip], 0.011, "leaf", seg=4, cap=False)
        m.push(tip, (rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), rng.uniform(0, 6)))
        if kind == "daisy":
            for k in range(7):
                q = TAU * k / 7
                m.blob((0.05, 0.026, 0.01), (0.056 * math.cos(q), 0.056 * math.sin(q), 0.004), "white", sub=1, rot=(0, -0.15, q), jitter=0.02)
            m.blob((0.03, 0.03, 0.02), (0, 0, 0.012), "yellow", sub=1)
        elif kind == "tulip":
            m.lathe([(0.0, -0.03), (0.045, 0.0), (0.055, 0.05), (0.034, 0.11)], (0, 0, 0), "white", seg=7, jitter=0.02)
        else:
            m.lathe([(0.015, -0.005), (0.055, 0.012), (0.085, 0.045)], (0, 0, 0), "white", seg=8, jitter=0.02)
            m.blob(0.022, (0, 0, 0.022), "dark", sub=1)
        m.pop()
    m.finish(name)


def leaf_texture(path):
    """Renders a round spray of leaves with Cycles to an alpha cut-out."""
    rng = random.Random(5)
    tmp = []
    V, F, C = [], [], []
    for k in range(64):
        ring = (k / 64) ** 0.6
        a = rng.uniform(0, TAU)
        p = Vector((0.68 * ring * math.cos(a), 0.68 * ring * math.sin(a), 0.2 - 0.3 * ring + k * 0.0005))
        ln, wd = rng.uniform(0.2, 0.29), rng.uniform(0.08, 0.115)
        rot = Euler((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), a + rng.uniform(-0.6, 0.6))).to_matrix()
        i, n = len(V), 8
        c = rng.uniform(0.7, 1.0)
        for s in range(n + 1):
            t = s / n
            w = wd * math.sin(math.pi * t ** 0.8) ** 0.8 if 0 < t < 1 else 0
            for y in (-w, 0, w):
                V.append(tuple(p + rot @ Vector((ln * (t - 0.4), y, abs(y) * 0.35))))
                C.append((c, c, c, 1) if y else (c * 0.8, c * 0.8, c * 0.8, 1))
        for s in range(n):
            for q in range(2):
                b = i + s * 3 + q
                F.append((b, b + 3, b + 4, b + 1))
    ob = raw_mesh("leafcard", V, F, C)
    for o in sc.objects:
        o.hide_render = o is not ob
    w = bpy.data.worlds.new("lw")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    sc.world = w
    l = bpy.data.objects.new("ls", bpy.data.lights.new("ls", "SUN"))
    l.data.energy = 1.6
    l.rotation_euler = (0.5, 0.4, 0)
    cam = bpy.data.objects.new("lc", bpy.data.cameras.new("lc"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", 2.0
    cam.location = (0, 0, 5)
    for o in (l, cam):
        sc.collection.objects.link(o)
    sc.camera = cam
    r = sc.render
    r.film_transparent, r.resolution_x, r.resolution_y, r.filepath = True, 256, 256, path
    r.image_settings.color_mode = "RGBA"
    sc.cycles.samples = 64
    bpy.ops.render.render(write_still=True)
    for o in (ob, l, cam):
        bpy.data.objects.remove(o)


LEAF = bpy.data.materials.new("Leaf")
LEAF.use_nodes = True
leaf_texture(os.path.join(OUT, "leaf.png"))
for o in list(sc.objects):
    bpy.data.objects.remove(o)

tree("treeA", 3, 1.9, 1.05, 0.95, 330)
tree("treeB", 8, 2.5, 0.9, 0.75, 300, lean=0.3)
tree("treeC", 15, 1.35, 0.82, 0.8, 230, lean=0.25)
pine("pine", 4, 3.9)
foliage("bush_leaf", [((0, 0, 0.2), 0.5), ((0.42, 0.1, 0.12), 0.36), ((-0.36, 0.16, 0.12), 0.34), ((0.05, -0.36, 0.08), 0.32)], 130, 0.24, 9, 0.85)
grass("grass", 9, 1, 0.27, 0.17, 0.018)
grass("reed", 8, 2, 0.75, 0.13, 0.016)
flowers("daisy", 1, "daisy")
flowers("tulip", 2, "tulip")
flowers("poppy", 3, "poppy")

m = Model(1)
m.cyl(0.05, 0.95, (0, 0, -0.1), "woodd", seg=8)
m.box((0.24, 0.24, 0.05), (0, 0, 0.86), "woodd", bevel=0.015)
m.box((0.16, 0.16, 0.22), (0, 0, 1.0), "glow", bevel=0.02, jitter=0)
for x in (-0.085, 0.085):
    for y in (-0.085, 0.085):
        m.box((0.028, 0.028, 0.24), (x, y, 1.0), "woodd", bevel=0.006)
m.lathe([(0.17, 0), (0.17, 0.03), (0.06, 0.13), (0.02, 0.15), (0, 0.19)], (0, 0, 1.11), "red", seg=4, rot=(0, 0, math.pi / 4))
m.finish("lantern")

m = Model(2)
for k in range(3):
    m.rock((0.34 - 0.08 * k, 0.28 - 0.05 * k, 0.24 - 0.05 * k), (0.32 * math.cos(k * 2.3) * (k > 0), 0.32 * math.sin(k * 2.3) * (k > 0), 0.03), sub=2)
m.finish("rocks")

m = Model(3)
for x, y, r in ((0, 0, 0.24), (0.4, 0.16, 0.17), (0.12, 0.42, 0.14)):
    pts = [(r * 1.04 * math.cos(a), r * 1.04 * math.sin(a)) for a in (0.25 + (TAU - 0.5) * i / 16 for i in range(17))]
    m.push((x, y, 0), (math.pi / 2, 0, r * 20))
    m.prism([(0, 0)] + pts, 0.018, "leaf", bevel=0)
    m.pop()
for k in range(12):
    q = TAU * k / 6 + (0.5 if k > 5 else 0)
    rr = 0.055 if k < 6 else 0.03
    m.blob((0.055, 0.028, 0.016), (rr * math.cos(q), rr * math.sin(q), 0.04 if k < 6 else 0.07), "pink", sub=1, rot=(0, -0.6 if k < 6 else -1.1, q))
m.blob(0.022, (0, 0, 0.065), "yellow", sub=1)
m.finish("lily")

m = Model(4)
for x, y, s in ((0, 0, 1), (0.2, 0.08, 0.65), (-0.1, 0.18, 0.5)):
    m.push((x, y, -0.02), (0.1 * x, 0.1, 0), 0.34 * s)
    props.bumper(m, 0.4)
    m.pop()
m.finish("shrooms")

props.sails(m := Model(5)); m.finish("sails")
props.hanging_log(m := Model(6)); m.finish("log")
props.spinner(m := Model(7), 1.45); m.finish("spinner")
props.snail(m := Model(8)); m.finish("snail", sharp=60)
props.cannon(m := Model(9)); m.finish("cannon")
props.cannon_barrel(m := Model(10)); m.finish("cannon_barrel", sharp=50)
props.bumper(m := Model(11)); m.finish("bumper", sharp=60)
props.balloon(m := Model(12)); m.finish("balloon")
props.flagpole(m := Model(13)); m.finish("flagpole")

m = Model(14)
R = 0.27
m.lathe([(R, 0.012), (R + 0.035, 0.012), (R + 0.035, -0.02), (R, -0.02)], (0, 0, 0), "white", seg=40, jitter=0, cap=False)
m.lathe([(R, 0.0), (R - 0.005, -0.46), (0, -0.46)], (0, 0, 0), "stoned", seg=40, jitter=0, cap=False)
m.finish("cup")

for ob in [o for o in sc.objects if o.type == "MESH"]:
    if ob.name in ("grass", "reed", "cup", "pine_solid") or ob.name.endswith("_leaf"):
        continue
    bake_ao(ob, 0.7, 1.2 if ob.name in ("balloon", "sails") else 0.5)

# Golf ball: real dimples, displaced on a dense sphere (normals only matter close up).
import bmesh
bm = bmesh.new()
bmesh.ops.create_icosphere(bm, subdivisions=5, radius=0.15)
nd = 150
gold = math.pi * (3 - math.sqrt(5))
dirs = [Vector((math.sqrt(1 - z * z) * math.cos(gold * i), math.sqrt(1 - z * z) * math.sin(gold * i), z))
        for i in range(nd) for z in (1 - 2 * (i + 0.5) / nd,)]
for v in bm.verts:
    n = v.co.normalized()
    ang = min(n.angle(d) for d in dirs)
    v.co = n * (0.15 - 0.0055 * max(0, 1 - (ang / 0.125) ** 2))
me = bpy.data.meshes.new("ball")
bm.to_mesh(me)
ca = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
ca.data.foreach_set("color", list(lin("#fffaf0")) * len(me.loops))
for p in me.polygons:
    p.use_smooth = True
me.materials.append(model.vcol_material())
sc.collection.objects.link(bpy.data.objects.new("ball", me))

for o in sc.objects:
    o.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(os.path.abspath(__file__)), "build", "kit.blend"))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "kit.glb"), export_format="GLB", export_yup=True, export_apply=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True,
                          export_materials="EXPORT", export_image_format="NONE", export_animations=False)
print("KIT DONE")
