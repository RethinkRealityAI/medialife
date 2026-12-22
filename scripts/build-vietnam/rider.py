# Meshy rider -> rider.glb: heading +x, length 1, wheels on y=0; both wheels are separate nodes that spin about z.
# python rider.py in.glb out.glb
import bpy, sys, math, bmesh
from mathutils import Matrix, Vector
src, out = sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == 'MESH'][0]
mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = Matrix(); o.data.transform(mw)
for x in list(bpy.data.objects):
    if x is not o: bpy.data.objects.remove(x)
V = o.data.vertices; lo = Vector([min(v.co[i] for v in V) for i in range(3)]); hi = Vector([max(v.co[i] for v in V) for i in range(3)])
L = hi.y - lo.y; s = 1 / L
# blender front is -y; make it +x (gltf +x), up z, right side of the bike to -y (gltf +z)
o.data.transform(Matrix.Rotation(math.radians(90), 4, 'Z') @ Matrix.Scale(s, 4) @ Matrix.Translation(-Vector((0, (lo.y + hi.y) / 2, lo.z))))
V = o.data.vertices
# wheels: axle found by fitting the lowest tyre arc near each end
R = 0.139
def axle(sign):
    end = max(sign * v.co.x for v in V if v.co.z < 0.18 and abs(v.co.y) < 0.03)
    return end
fx = axle(1); rx = None
low = [v.co.x for v in V if v.co.z < 0.012 and v.co.x < 0]; rx = sum(low) / len(low); low = [v.co.x for v in V if v.co.z < 0.012 and v.co.x > 0]; ff = sum(low) / len(low)
top = fx - ff; print('front axle x', ff, 'radius from front end', top, 'rear axle x', rx)
R = top
# red paint inside the wheel circle belongs to the mudguard: it must not spin with the tyre
import numpy as np
img = [i for i in bpy.data.images if i.size[0] and i.colorspace_settings.name == 'sRGB'][0]; iw, ih = img.size; px = np.array(img.pixels[:], np.float32).reshape(ih, iw, 4)
uv = o.data.uv_layers.active.name
def red(f, lay):
    u = sum(l[lay].uv.x for l in f.loops) / len(f.loops); v = sum(l[lay].uv.y for l in f.loops) / len(f.loops)
    c = px[int(v * ih) % ih, int(u * iw) % iw]; return c[0] > 0.35 and c[1] < c[0] * 0.5
for name, cx in (('WheelF', ff), ('WheelR', rx)):
    bm = bmesh.new(); bm.from_mesh(o.data); lay = bm.loops.layers.uv[uv]
    sel = [f for f in bm.faces if all(((v.co.x - cx) ** 2 + (v.co.z - R) ** 2) ** .5 < R * 1.004 and abs(v.co.y) < 0.042 for v in f.verts) and not red(f, lay)]
    print(name, len(sel))
    bm2 = bm.copy(); keep = {f.index for f in sel}; bm.faces.ensure_lookup_table(); bm2.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=sel, context='FACES'); bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep], context='FACES')
    me = o.data.copy(); me.name = name; bm2.to_mesh(me); bm.to_mesh(o.data); bm.free(); bm2.free()
    me.transform(Matrix.Translation((-cx, 0, -R))); w = bpy.data.objects.new(name, me); w.location = (cx, 0, R); bpy.context.scene.collection.objects.link(w)
    if len(sys.argv) > 3: w.rotation_euler.y = 0.7
o.name = 'Rider'
for i in bpy.data.images: i.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_image_format='JPEG', export_jpeg_quality=86, export_animations=False)
