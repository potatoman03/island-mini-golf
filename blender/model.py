"""Small modelling toolkit on top of bmesh: rounded, chunky, vertex-coloured parts."""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise


def lin(hexstr):
    """sRGB hex -> linear rgba."""
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


PAL = {k: lin(v) for k, v in dict(
    cream="#f6e7c8", plaster="#f3dfba", red="#d2513a", redd="#a93a2b", teal="#3f8f8a", teald="#2c6a6b",
    wood="#a8703f", woodd="#7a4c2a", woodl="#cf9a5f", bark="#7d5637", stone="#c9b697", stoned="#9c8a72",
    stonel="#e2d3b6", rock="#a58a70", rockd="#7b6354", rockl="#c8ab88", moss="#7f9a3c", white="#fff6e6",
    yellow="#f4bd3f", orange="#e98b35", pink="#ef9aa9", straw="#dcb464", dark="#33251d", iron="#4a4744",
    glow="#ffd98a", navy="#33506f", leaf="#6f9e34", grass="#8bb53c", brass="#d9a441", snail="#e8c79a",
    shell="#c8643f", shelll="#eaa066",
).items()}


class Model:
    def __init__(self, seed=0):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new("Col")
        self.rng = random.Random(seed)
        self.stack = [Matrix.Identity(4)]

    def push(self, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
        s = scale if hasattr(scale, "__len__") else (scale,) * 3
        self.stack.append(self.stack[-1] @ Matrix.LocRotScale(Vector(loc), Euler(rot), Vector(s)))

    def pop(self):
        self.stack.pop()

    def _merge(self, bm, color, jitter=0.0, shade=None):
        """Transform a temp bmesh by the stack and append it with a colour."""
        c = PAL[color] if isinstance(color, str) else color
        j = 1 + self.rng.uniform(-jitter, jitter)
        c = tuple(min(1, x * j) for x in c[:3]) + (1.0,)
        bm.transform(self.stack[-1])
        if self.stack[-1].determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        vmap = {v: self.bm.verts.new(v.co) for v in bm.verts}
        for f in bm.faces:
            try:
                nf = self.bm.faces.new([vmap[v] for v in f.verts])
            except ValueError:
                continue
            nf.smooth = True
            for lp in nf.loops:
                lp[self.col] = shade(lp.vert.co, c) if shade else c
        bm.free()

    @staticmethod
    def _place(bm, loc, rot):
        bm.transform(Matrix.LocRotScale(Vector(loc), Euler(rot), None))

    def box(self, size, loc, color, rot=(0, 0, 0), bevel=0.04, seg=2, taper=1.0, jitter=0.06, wobble=0.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1.0
            v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
            if wobble:
                v.co += Vector([self.rng.uniform(-wobble, wobble) for _ in range(3)])
        b = min(bevel, min(size) * 0.45)
        if b > 0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=seg, profile=0.6, affect="EDGES")
        self._place(bm, loc, rot)
        self._merge(bm, color, jitter)

    def lathe(self, prof, loc, color, seg=20, rot=(0, 0, 0), jitter=0.04, cap=True, squash=1.0):
        bm = bmesh.new()
        rings = []
        for r, z in prof:
            if r < 1e-5:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg),
                                            r * squash * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(a) == 1 and len(b) == 1:
                    continue
                if len(a) == 1:
                    bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1:
                    bm.faces.new((a[i], a[j], b[0]))
                else:
                    bm.faces.new((a[i], a[j], b[j], b[i]))
        if cap:
            if len(rings[0]) > 1:
                bm.faces.new(rings[0][::-1])
            if len(rings[-1]) > 1:
                bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._place(bm, loc, rot)
        self._merge(bm, color, jitter)

    def cyl(self, r, h, loc, color, r2=None, seg=16, bevel=0.03, rot=(0, 0, 0), jitter=0.05):
        """Cylinder with its base at loc."""
        r2 = r if r2 is None else r2
        b = min(bevel, h * 0.4, max(r, 0.001) * 0.6, max(r2, 0.001) * 0.6)
        self.lathe([(r - b, 0), (r - b * 0.3, b * 0.3), (r, b), (r2, h - b), (r2 - b * 0.3, h - b * 0.3), (r2 - b, h)],
                   loc, color, seg, rot, jitter)

    def blob(self, r, loc, color, sub=3, amp=0.0, freq=1.0, rot=(0, 0, 0), jitter=0.05):
        """Noise-displaced sphere; r may be a scalar or an xyz triple."""
        r = r if hasattr(r, "__len__") else (r, r, r)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        off = Vector([self.rng.uniform(-50, 50) for _ in range(3)])
        for v in bm.verts:
            n = v.co.normalized()
            d = 1 + amp * noise.fractal(n * freq + off, 1.0, 2.0, 3) if amp else 1
            v.co = Vector((n.x * r[0], n.y * r[1], n.z * r[2])) * d
        self._place(bm, loc, rot)
        self._merge(bm, color, jitter)

    def rock(self, r, loc, color="rock", sub=3, rot=None):
        """Faceted boulder: icosphere clipped by random planes, moss on top."""
        r = r if hasattr(r, "__len__") else (r, r * 0.9, r * 0.75)
        rng = self.rng
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
        planes = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 0.9))).normalized(), rng.uniform(0.66, 0.88))
                  for _ in range(13)]
        for v in bm.verts:
            for n, d in planes:
                k = v.co.dot(n) - d
                if k > 0:
                    v.co -= n * k * 0.94
            v.co = Vector((v.co.x * r[0], v.co.y * r[1], v.co.z * r[2]))
        self._place(bm, loc, rot or (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 6.28)))
        base = PAL[color] if isinstance(color, str) else color
        zmid = (self.stack[-1] @ Vector(loc)).z

        def shade(p, c):
            u = (p.z - zmid) / r[2]
            t = max(0, min(1, u * 0.7 + 0.45))
            k = mix(tuple(x * 0.72 for x in c), mix(base, PAL["rockl"], 0.35), t)
            m = noise.noise(p * 2.3) * 0.7 + u - 0.62
            return (*mix(k, PAL["moss"], max(0, min(0.75, m * 3)))[:3], 1.0)
        self._merge(bm, base, 0.08, shade)

    def tube(self, pts, rad, color, seg=8, jitter=0.05, cap=True):
        """Swept tube; rad is a scalar or a per-point list."""
        pts = [Vector(p) for p in pts]
        rad = rad if hasattr(rad, "__len__") else [rad] * len(pts)
        bm = bmesh.new()
        rings = []
        ref = Vector((0, 0, 1))
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if abs(t.dot(ref)) > 0.95:
                ref = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
            u = t.cross(ref).normalized()
            ref = u.cross(t).normalized()
            rings.append([bm.verts.new(p + (u * math.cos(a) + ref * math.sin(a)) * rad[i])
                          for a in (2 * math.pi * k / seg for k in range(seg))])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                bm.faces.new((a[i], a[j], b[j], b[i]))
        if cap:
            bm.faces.new(rings[0][::-1])
            bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self._merge(bm, color, jitter)

    def prism(self, poly, depth, color, loc=(0, 0, 0), rot=(0, 0, 0), bevel=0.03, jitter=0.05):
        """Polygon in XZ extruded along Y (centred)."""
        bm = bmesh.new()
        a = [bm.verts.new((x, -depth / 2, z)) for x, z in poly]
        b = [bm.verts.new((x, depth / 2, z)) for x, z in poly]
        bm.faces.new(a)
        bm.faces.new(b[::-1])
        for i in range(len(poly)):
            j = (i + 1) % len(poly)
            bm.faces.new((a[j], a[i], b[i], b[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, profile=0.6, affect="EDGES")
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        self._place(bm, loc, rot)
        self._merge(bm, color, jitter)

    def finish(self, name, sharp=38):
        me = bpy.data.meshes.new(name)
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        me.set_sharp_from_angle(angle=math.radians(sharp))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(vcol_material())
        return ob


def vcol_material(name="VCol", rough=0.82):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Specular IOR Level"].default_value = 0.3
    a = nt.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    nt.links.new(a.outputs["Color"], b.inputs["Base Color"])
    return m


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    bpy.ops.preferences.addon_enable(module="cycles")
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind
        except TypeError:
            continue
        prefs.get_devices()
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            sc.cycles.device = "GPU"
            print("Cycles device:", kind)
            break
    sc.view_settings.view_transform = "Standard"
    return sc
