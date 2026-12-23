"""Renders volumetric golden-hour cloud sprites: blender -b --python build_sky.py -- <out_dir>"""
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import model

OUT = sys.argv[-1]
for idx, seed in enumerate((4, 9, 17)):
    sc = model.reset()
    rng = random.Random(seed)
    mb = bpy.data.metaballs.new("m")
    mb.resolution = 0.05
    ob = bpy.data.objects.new("m", mb)
    sc.collection.objects.link(ob)
    for _ in range(80):
        x = max(-2.5, min(2.5, rng.gauss(0, 1.15)))
        k = 1 - (abs(x) / 3.1) ** 1.5
        e = mb.elements.new()
        e.co = (x, rng.gauss(0, 0.45), -0.55 + rng.random() * 1.75 * k ** 1.6)
        e.radius = rng.uniform(0.35, 0.8) * (0.45 + 0.6 * k)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    o = bpy.data.objects.new("cloud", me)
    sc.collection.objects.link(o)
    for scale, strength in ((0.55, 0.5), (0.2, 0.2), (0.09, 0.07)):
        t = bpy.data.textures.new("t", "CLOUDS")
        t.noise_scale = scale
        d = o.modifiers.new("d", "DISPLACE")
        d.texture, d.strength, d.texture_coords = t, strength, "GLOBAL"
    mt = bpy.data.materials.new("vol")
    mt.use_nodes = True
    nt = mt.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    v = nt.nodes.new("ShaderNodeVolumeScatter")
    v.inputs["Color"].default_value = (0.99, 0.985, 0.98, 1)
    v.inputs["Density"].default_value = 4.5
    v.inputs["Anisotropy"].default_value = 0.35
    nt.links.new(v.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    me.materials.append(mt)
    s = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN"))
    s.data.energy, s.data.color, s.data.angle = 7.5, (1, 0.74, 0.46), 0.05
    s.rotation_euler = Vector((0.75, 0.35, -0.55)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(s)
    w = bpy.data.worlds.new("w")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.72, 0.68, 0.9, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.85
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
    cam.location = (0, -20, 0.25)
    cam.rotation_euler = (1.5708, 0, 0)
    cam.data.type, cam.data.ortho_scale = "ORTHO", 8.6
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.cycles.samples, sc.cycles.volume_bounces, sc.cycles.max_bounces = 192, 12, 14
    sc.cycles.use_denoising = True
    r = sc.render
    r.film_transparent, r.resolution_x, r.resolution_y = True, 768, 384
    r.image_settings.color_mode = "RGBA"
    r.filepath = os.path.join(OUT, f"cloud{idx}.png")
    bpy.ops.render.render(write_still=True)
