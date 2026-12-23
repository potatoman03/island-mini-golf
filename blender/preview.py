"""Contact sheet of every prop: blender -b --python preview.py -- out.png"""
import math, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import bpy
from mathutils import Vector
import model, props
sc = model.reset()
items = [(k, v) for k, v in props.BUILDERS.items()] + [(k, getattr(props, k)) for k in
    ("sails", "hanging_log", "spinner", "snail", "cannon", "cannon_barrel", "bumper", "balloon")]
if os.environ.get("ONLY"):
    items = [i for i in [*items, *props.PARTS.items()] if i[0] in os.environ["ONLY"].split(",")]
cols = 6
for i, (n, f) in enumerate(items):
    m = model.Model(i)
    f(m)
    o = m.finish(n)
    z = {"sails": 3.3, "hanging_log": 3.1, "cannon_barrel": .7, "balloon": 2.8}.get(n, 0)
    o.location = ((i % cols) * 6.2 - 15, (i // cols) * 7.0 - 8, z)
    print(n, len(o.data.polygons))
bpy.ops.mesh.primitive_plane_add(size=300)
g = bpy.data.materials.new("g"); g.use_nodes = True
g.node_tree.nodes["Principled BSDF"].inputs[0].default_value = model.PAL["grass"]
bpy.context.object.data.materials.append(g)
l = bpy.data.lights.new("s", "SUN"); l.energy = 4.5; l.color = (1, .78, .5); l.angle = .02
lo = bpy.data.objects.new("s", l); sc.collection.objects.link(lo)
lo.rotation_euler = Vector((.75, -.2, -.5)).to_track_quat("-Z", "Y").to_euler()
w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (.5, .62, .9, 1)
w.node_tree.nodes["Background"].inputs[1].default_value = .7
c = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", c); sc.collection.objects.link(co); sc.camera = co
co.location = (0, -36, 22); c.lens = 38
co.rotation_euler = (Vector((0, 2, 0)) - co.location).to_track_quat("-Z", "Y").to_euler()
sc.cycles.samples = 48; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1900, 1200
sc.render.filepath = sys.argv[-1]
bpy.ops.render.render(write_still=True)
