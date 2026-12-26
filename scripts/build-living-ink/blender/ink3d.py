"""Shared Blender helpers for the 3D pieces of Living Ink (pip bpy 5.3, Python 3.13; headless, no .blend needed).

Space: 1 unit = 1 art pixel. x = art x, y = MINUS art y (up), z = out of the skin (0 = skin). So the piece sits exactly on its drawing.
A script builds objects, tags each with `use(obj, piece, material)` and calls `export(OUT)`. Material names: see FINISH / solidMat in
tattoo.js ('BONE', '@.gloss', '#ffcc00.metal', '$gem.gem'). Objects sharing a piece and a material are joined on export."""
import bpy, bmesh, math, json, sys, os, subprocess, cv2, numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from skimage.measure import marching_cubes

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
ART = os.path.join(REPO, 'public/labs/living-ink/art')
_tagged = []

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); _tagged.clear()

class Art:
    """The cut-up drawing: art.mask('BONE', 'NOSE'), art.group('S'), art.dist(mask) (signed px, + inside), art.ink (0 black .. 1 clean)."""
    def __init__(s, id):
        s.id = id; s.dir = f'{ART}/{id}'; s.def_ = json.load(open(s.dir + '/tattoo.json')); s.lab = cv2.imread(s.dir + '/parts.png', 0); s.ink = cv2.imread(s.dir + '/ink.webp', 0).astype(np.float32) / 255
        s.h, s.w = s.lab.shape; s.part = {p['name']: p for p in s.def_['parts']}
    def mask(s, *names, close=0):
        m = np.isin(s.lab, [s.part[n]['id'] for n in names]).astype(np.uint8)
        if close: k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close * 2 + 1,) * 2); m = cv2.morphologyEx(np.pad(m, close * 2), cv2.MORPH_CLOSE, k)[close * 2:-close * 2, close * 2:-close * 2]
        return m
    def group(s, g, close=0): return s.mask(*[p['name'] for p in s.def_['parts'] if p['group'] == g], close=close)
    def c(s, n): return s.part[n]['c']

def dist(mask, blur=2.5):
    """signed distance to the edge of a mask, + inside, smoothed"""
    m = np.pad(mask.astype(np.uint8), 2); d = cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
    return cv2.GaussianBlur(d[2:-2, 2:-2], (0, 0), blur)

def outline(mask, eps=1.5):
    """outer contours of a mask as lists of (x, -y)"""
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return [[(float(x), -float(y)) for x, y in cv2.approxPolyDP(c, eps, True)[:, 0]] for c in cs if len(c) > 8]

def mesh(name, verts, faces):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def field(name, f, lo, hi, step):
    """marching cubes of f(X, Y, Z) > 0 (numpy arrays in, array out). lo, hi: corners of the box."""
    ax = [np.arange(a - step, b + step * 2, step, dtype=np.float32) for a, b in zip(lo, hi)]; G = np.meshgrid(*ax, indexing='ij'); v = f(*G).astype(np.float32)
    V, F, _, _ = marching_cubes(v, 0.0, spacing=(step,) * 3); V += np.float32([a[0] for a in ax]); return mesh(name, V, F)      # winding is fixed in tidy()

def _at(img, X, Y):
    """sample an image given in art pixels at model x, y"""
    return cv2.remap(img.astype(np.float32), X.reshape(X.shape[0], -1).astype(np.float32), -Y.reshape(Y.shape[0], -1).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).reshape(X.shape)

def puff(name, mask, radius=30, height=30, back=.35, top=None, step=5, z=0, pad=None):
    """A drawn shape as a solid with rounded edges. radius: how far in from the edge it keeps rounding (big = pillow, small = slab);
    height: how tall the rounded edge gets; top: extra height map in px (full art size; negative = carved in: sockets, grooves); back: how
    much of it bulges behind; z: lift the lot."""
    H, W = mask.shape; ys, xs = np.where(mask > 0); d = dist(mask); r = min(radius, float(d.max())); h = height * r / radius if r < radius * .5 else height
    T = np.zeros((H, W), np.float32) if top is None else cv2.GaussianBlur(top.astype(np.float32), (0, 0), 2)
    T = np.where(T > 0, T * np.clip(d / max(r, 1), 0, 1), T); hi = h + max(0, float(T[mask > 0].max())) + step * 2; m = pad or step * 2
    def f(X, Y, Z):
        dd, t = _at(d, X, Y), _at(T, X, Y); up = np.maximum(h + t, h * .12); zz = np.where(Z > 0, Z / up, Z / (h * back)) * r; return r - np.sqrt(np.maximum(r - dd, 0) ** 2 + zz ** 2)
    o = field(name, f, (xs.min() - m, -ys.max() - m, -h * back - step), (xs.max() + m, -ys.min() + m, hi), step); o.location.z = z; return o

def smin(a, b, k):
    """smooth union of two 'solid is positive' fields"""
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)
def ball(X, Y, Z, c, r):
    """ellipsoid as a positive-inside field; r a number or (rx, ry, rz)"""
    r = np.float32(r if np.ndim(r) else (r,) * 3); q = np.sqrt(((X - c[0]) / r[0]) ** 2 + ((Y - c[1]) / r[1]) ** 2 + ((Z - c[2]) / r[2]) ** 2); return (1 - q) * r.min()

def slab(name, poly, depth, bevel=0, segs=3, z=0, holes=()):
    """a clean straight-edged polygon (list of (x, y) in model space) with a bevelled rim"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    for q in (poly, *holes):
        s = cu.splines.new('POLY'); s.points.add(len(q) - 1); s.use_cyclic_u = True
        for p, (x, y) in zip(s.points, q): p.co = (x, y, 0, 1)
    cu.extrude = max(depth / 2 - bevel, .01); cu.bevel_depth = bevel; cu.bevel_resolution = segs; cu.offset = -bevel; o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o); o = to_mesh(o); o.location.z = z + depth / 2; return o

def tube(name, pts, r, sides=10, cyclic=False, radii=None):
    """a smooth tube through points; radii: per-point factor"""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = max(0, sides // 4 - 1); cu.use_fill_caps = True; cu.resolution_u = 6
    s = cu.splines.new('NURBS' if False else 'BEZIER'); s.bezier_points.add(len(pts) - 1); s.use_cyclic_u = cyclic
    for i, (b, p) in enumerate(zip(s.bezier_points, pts)): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'; b.radius = radii[i] if radii else 1
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o); return to_mesh(o)

def to_mesh(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); n = bpy.data.objects.new(o.name, me); n.matrix_world = o.matrix_world.copy(); bpy.context.scene.collection.objects.link(n); bpy.data.objects.remove(o); return n

def mod(o, kind, **kw):
    """add a modifier and apply it: mod(o, 'SUBSURF', levels=2), mod(o, 'BOOLEAN', object=b, operation='DIFFERENCE')..."""
    m = o.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(m, k, v)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me; return o

def smooth(o, n=6, f=.5): return mod(o, 'SMOOTH', iterations=n, factor=f)

def tidy(o, tris=None, angle=50):
    """apply the transform, fix normals, decimate to about `tris`, shade smooth with creases over `angle` degrees (0 = flat facets)"""
    bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world = Matrix(); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.02); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(o.data); n = len(bm.faces); bm.free()
    if tris and n > tris: mod(o, 'DECIMATE', ratio=tris / n)
    for p in o.data.polygons: p.use_smooth = angle > 0
    if angle: o.data.set_sharp_from_angle(angle=math.radians(angle))
    return o

def use(o, piece, material, tris=None, angle=50):
    """this object is part of P_<piece>, painted as <material>"""
    tidy(o, tris, angle); _tagged.append((o, piece, material)); return o

def occlusion(o, tree, rays=24, reach=90, floor=None):
    """vertex colour = how open each point is; the soft contact shadows that make it look solid"""
    me = o.data; rng = np.random.RandomState(1); U = rng.normal(size=(rays * 2, 3)); U /= np.linalg.norm(U, axis=1)[:, None]; dirs = [Vector(u) for u in U]; val = np.ones(len(me.vertices), np.float32)
    for i, v in enumerate(me.vertices):
        n = v.normal; p = v.co + n * .8; hit = tot = 0.
        for d in dirs:
            if d.dot(n) < 0: d = -d
            w = d.dot(n); tot += w; q = tree.ray_cast(p, d, reach)
            if q[0] is not None: hit += w * (1 - q[3] / reach) ** .7
        val[i] = 1 - hit / tot
    if 'Color' in me.color_attributes: me.color_attributes.remove(me.color_attributes['Color'])
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.stack([val, val, val, np.ones_like(val)], 1).ravel()); me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0

def export(id, reach=90, rays=24):
    """join per piece and material, bake occlusion (within each piece), write art/<id>/model.glb, meshopt-compressed"""
    groups, mats = {}, {}
    for o, p, m in _tagged: groups.setdefault(p, {}).setdefault(m, []).append(o)
    keep = []; total = 0
    for p, ms in groups.items():
        root = bpy.data.objects.new('P_' + p, None); bpy.context.scene.collection.objects.link(root); keep.append(root); objs = []
        for m, os_ in ms.items():
            bpy.ops.object.select_all(action='DESELECT')
            for o in os_: o.select_set(True)
            bpy.context.view_layer.objects.active = os_[0]
            if len(os_) > 1: bpy.ops.object.join()
            o = os_[0]; o.data.materials.clear(); mats.setdefault(m, None) or mats.__setitem__(m, bpy.data.materials.new(m)); o.data.materials.append(mats[m]); [setattr(q, 'material_index', 0) for q in o.data.polygons]; o.name = p + '_' + str(len(objs)); o.parent = root; objs.append(o)
        V, F = [], []
        for o in objs:
            b = len(V); V += [v.co.copy() for v in o.data.vertices]; F += [tuple(b + i for i in q.vertices) for q in o.data.polygons]
        tree = BVHTree.FromPolygons(V, F); n = 0
        for o in objs: occlusion(o, tree, rays, reach); n += len(o.data.polygons)
        keep += objs; total += n; print(f'  P_{p}: {n} tris', list(ms))
    bpy.ops.object.select_all(action='DESELECT')
    for o in keep: o.select_set(True)
    out = f'{ART}/{id}/model.glb'; raw = f'/tmp/{id}-raw.glb'
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', use_selection=True, export_yup=False, export_animations=False, export_normals=True, export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
    subprocess.run([f'{REPO}/node_modules/.bin/gltf-transform', 'meshopt', raw, out, '--level', 'high'], check=True, capture_output=True); print(id, total, 'tris', os.path.getsize(out) // 1024, 'KB')
