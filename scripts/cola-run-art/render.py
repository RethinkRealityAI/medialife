"""Cola Run key art, modelled and rendered from our own files (no AI images, EVADE rule).

A blocky cabin living room, like the lobby and thumbnails on EVADE's Roblox page, with the same Bobo and Eclipse
can the game uses. One script, five pictures:

    pip install bpy
    python3 scripts/cola-run-art/render.py splash|intro|timeout|win|lounge [scale=1.0] [samples=96] [outdir]

Then scripts/cola-run-art/export.sh crops and writes the webp files in public/evade/cola-run/assets/.
Handwriting: Permanent Marker (Apache 2.0), pass its path in MARKER_TTF.
"""
import bpy, math, os, random, sys
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RUN = ROOT + "/public/roblox/activated-retail/models/catrun.glb"
REST = os.environ.get("BOBO_REST_GLB", "/mnt/project-files/Evade/Cat_Bobo_Evade/CatBobo_Anims.glb")
CAN = ROOT + "/public/evade/keychain/ar/eclipse-can.glb"
shot = sys.argv[1]
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 96
OUT = sys.argv[4] if len(sys.argv) > 4 else "/tmp/art"
rnd = random.Random(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
col = S.collection


def lin(h):
    c = [int(h[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


_m = {}
def mat(h, rough=0.7, emit=0.0):
    k = (h, rough, emit)
    if k not in _m:
        m = bpy.data.materials.new(h)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(h)
        b.inputs["Roughness"].default_value = rough
        if emit:
            b.inputs["Emission Color"].default_value = lin(h)
            b.inputs["Emission Strength"].default_value = emit
        _m[k] = m
    return _m[k]


def box(x, y, z, sx, sy, sz, h, bev=0.04, rz=0.0, rx=0.0, ry=0.0, rough=0.7, emit=0.0):
    """A block, centred on x/y, standing on z."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=(rx, ry, rz))
    o = bpy.context.object
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev:
        m = o.modifiers.new("b", "BEVEL")
        m.width = min(bev, min(sx, sy, sz) * 0.45)
        m.segments = 3
    o.data.materials.append(mat(h, rough, emit))
    return o


def cyl(x, y, z, r, d, h, rt=None, seg=24, rough=0.7, emit=0.0):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r if rt is None else rt, depth=d, location=(x, y, z + d / 2))
    o = bpy.context.object
    o.data.materials.append(mat(h, rough, emit))
    return o


def text(s, loc, size, h, rot):
    c = bpy.data.curves.new("t", "FONT")
    c.body = s
    c.size = size
    c.align_x = "CENTER"
    c.align_y = "CENTER"
    f = os.environ.get("MARKER_TTF")
    if f:
        c.font = bpy.data.fonts.load(f)
    o = bpy.data.objects.new("t", c)
    o.location = loc
    o.rotation_euler = rot
    c.materials.append(mat(h, 0.9))
    col.objects.link(o)


# ── the room ─────────────────────────────────────────────────────────────────────────────────────────────────
WOOD = ["#a27750", "#ad8159", "#977049", "#b58a62", "#9d734b"]
for i in range(-11, 12):  # floor boards, hand-laid (a little uneven)
    y = -13 + rnd.random() * 3
    while y < 9:
        L = 3.5 + rnd.random() * 3
        box(i * 0.9, y + L / 2, -0.2 + rnd.random() * 0.012, 0.88, L - 0.03, 0.2, rnd.choice(WOOD), 0.02, rough=0.45)
        y += L
WALL = ["#6b3f25", "#744628", "#653a21"]
for i in range(12):  # log wall
    box(0, 8.4, i * 0.95, 22, 0.5, 0.93, WALL[i % 3], 0.16)
box(0, 8.1, 0, 22, 0.2, 0.42, "#4a2a18")
# window with a snowy night
wx, wz = (3.6, 3.1)
box(wx, 8.12, wz - 0.25, 4.3, 0.3, 4.1, "#e9dcc3", 0.05)
box(wx, 8.0, wz, 3.8, 0.2, 3.6, "#24406e", 0.0, emit=0.55)
cyl(wx + 0.95, 7.88, wz + 2.35, 0.42, 0.02, "#f6efd2", emit=1.6).rotation_euler = (math.pi / 2, 0, 0)
for k in range(16):
    cyl(wx - 1.7 + rnd.random() * 3.4, 7.88, wz + 0.3 + rnd.random() * 3.1, 0.035 + rnd.random() * 0.03, 0.02, "#ffffff", seg=10, emit=0.9).rotation_euler = (math.pi / 2, 0, 0)
box(wx, 7.9, wz, 3.8, 0.12, 0.42, "#dfe8f5", 0.06, emit=0.25)
box(wx, 7.86, wz, 0.16, 0.2, 3.6, "#e9dcc3", 0.02)
box(wx, 7.86, wz + 1.75, 3.8, 0.2, 0.16, "#e9dcc3", 0.02)
# bookshelf
bx = -4.3
box(bx, 7.75, 0, 3.6, 1.0, 6.4, "#4b2c1b", 0.05)
BOOK = ["#b8433f", "#3f6fb5", "#5f9e4b", "#e0b04a", "#8c5aa0", "#d9cbb0", "#36526e", "#c26a35"]
for r in range(4):
    z = 0.35 + r * 1.5
    box(bx, 7.3, z, 3.2, 0.3, 1.25, "#2b180e", 0.0)
    x = bx - 1.5
    while x < bx + 1.35:
        w = 0.16 + rnd.random() * 0.16
        hgt = 0.75 + rnd.random() * 0.38
        if rnd.random() < 0.13:
            x += 0.35
            continue
        box(x + w / 2, 7.1, z, w - 0.015, 0.5, hgt, rnd.choice(BOOK), 0.015, ry=0.0 if rnd.random() < 0.8 else 0.12)
        x += w
# fairy lights along the wall
for k in range(15):
    t = k / 14
    x = -9 + 18 * t
    z = 7.55 - 0.45 * abs(math.sin(t * math.pi * 3))
    box(x, 7.95, z, 0.17, 0.17, 0.22, ["#ffcf4a", "#ff6a5a", "#7ad15e", "#6fb1ff"][k % 4], 0.05, emit=5)
# sofa
sx, sy = (5.6, 5.2)
RED = "#a8413b"
box(sx, sy, 0.3, 4.6, 2.0, 0.9, RED, 0.18)
box(sx, sy + 0.85, 0.3, 4.6, 0.7, 2.6, "#97362f", 0.2)
box(sx - 2.25, sy - 0.05, 0.3, 0.65, 2.1, 1.7, "#97362f", 0.2)
box(sx - 0.95, sy - 0.15, 1.15, 1.95, 1.7, 0.45, "#b64c44", 0.16)
box(sx + 1.0, sy - 0.15, 1.15, 1.95, 1.7, 0.45, "#b64c44", 0.16)
box(sx - 1.3, sy + 0.15, 1.6, 1.0, 0.4, 0.95, "#e3b653", 0.16, rx=-0.25, ry=0.15)
# lamp
lx, ly = (-7.0, 5.4)
box(lx, ly, 0, 1.4, 1.4, 1.5, "#5a3520", 0.05)
cyl(lx, ly, 1.5, 0.2, 0.9, "#c9a15a")
cyl(lx, ly, 2.3, 0.85, 1.05, "#ffdf9e", 0.55, emit=2.2)
# rug: plaid squares
RUG = (0.2, 0.6)
box(RUG[0], RUG[1], 0.0, 9.0, 6.4, 0.06, "#e9dcc3", 0.03, rough=0.95)
for i in range(9):
    for j in range(6):
        c = ["#a93f39", "#c9574c", "#7c2b2a"][(i % 2) + (j % 2)]
        box(RUG[0] - 4.0 + i * 1.0, RUG[1] - 2.5 + j * 1.0, 0.045, 0.99, 0.99, 0.03, c, 0.0, rough=0.95)
# moving box with marker writing
def carton(x, y, rz, label, k=1.0):
    box(x, y, 0, 2.0 * k, 1.7 * k, 1.45 * k, "#c08a55", 0.03, rz=rz, rough=0.9)
    box(x, y, 1.45 * k, 0.36 * k, 1.72 * k, 0.012, "#dcc08f", 0, rz=rz)
    n = Vector((math.sin(rz), -math.cos(rz), 0))
    p = Vector((x, y, 0.75 * k)) + n * (0.86 * k)
    text(label, p, 0.42 * k, "#2a1b10", (math.pi / 2, 0, rz))
# toy bricks with studs
def brick(x, y, z, h, rz=0.0, n=2):
    box(x, y, z, 0.5 * n, 0.5, 0.42, h, 0.03, rz=rz, rough=0.35)
    for i in range(n):
        d = (i - (n - 1) / 2) * 0.5
        cyl(x + math.cos(rz) * d, y + math.sin(rz) * d, z + 0.42, 0.14, 0.09, h, rough=0.35)


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


# ── cans ─────────────────────────────────────────────────────────────────────────────────────────────────────
_can = [o for o in load(CAN)]
canroot = [o for o in _can if o.name.startswith("EclipseCan")][0]
canroot.animation_data_clear()
for o in list(_can):
    if "Line" in o.name or "Fizz" in o.name or o.name.startswith(("Icosphere", "Silhouette", "Sphere", "Tab")):
        _can.remove(o)
        bpy.data.objects.remove(o)
for o in _can:
    o.animation_data_clear()
S.frame_set(0)
for o in _can:
    if o.name in ("EclipseCan", "Can_Tab"):  # upright, tab closed
        o.rotation_quaternion = (1, 0, 0, 0)
def can(x, y, z, k=1.0, rot=(0, 0, 0)):
    """x, y, z = the middle of the can; it is about k tall."""
    e = bpy.data.objects.new("can", None)
    col.objects.link(e)
    copies = {}
    for o in _can:
        c = o.copy()
        col.objects.link(c)
        copies[o] = c
    for o, c in copies.items():
        c.parent = copies.get(o.parent, e if o is canroot or o.parent not in copies else None)
        c.matrix_parent_inverse = o.matrix_parent_inverse.copy()
        c.hide_render = False
    copies[canroot].location = (0, 0, CANOFF)
    copies[canroot].scale = (1, 1, 1)
    e.location, e.scale, e.rotation_euler = (x, y, z), (k, k, k), rot
bpy.context.view_layer.update()
_b = [o.matrix_world @ Vector(c) for o in _can if o.name.startswith("Can_Body") for c in o.bound_box]
CANOFF = canroot.location.z - (min(p.z for p in _b) + max(p.z for p in _b)) / 2
for o in _can:
    o.hide_render = True


# ── Bobo ─────────────────────────────────────────────────────────────────────────────────────────────────────
def bobo(path, action, frame, loc, rz, k=1.0, tilt=0.0):
    obs = load(path)
    for o in list(obs):
        if o.name.startswith("Icosphere"):
            obs.remove(o)
            bpy.data.objects.remove(o)
    arm = [o for o in obs if o.type == "ARMATURE"][0]
    arm.animation_data_create()
    for t in arm.animation_data.nla_tracks:
        t.mute = True
    a = [x for x in bpy.data.actions if x.name.split(".")[0] == action][0]
    arm.animation_data.action = a
    if a.slots:
        arm.animation_data.action_slot = a.slots[0]
    S.frame_set(frame)
    e = bpy.data.objects.new("bobo", None)
    col.objects.link(e)
    for o in obs:
        if o.parent is None:
            o.parent = e
    e.location, e.rotation_euler, e.scale = loc, (tilt, 0, rz), (k, k, k)


def light(kind, loc, power, colour, size=1.0, at=None):
    d = bpy.data.lights.new("l", kind)
    d.energy = power
    d.color = lin(colour)[:3]
    if kind == "AREA":
        d.size = size
    elif kind != "SUN":
        d.shadow_soft_size = size
    o = bpy.data.objects.new("l", d)
    o.location = loc
    if at:
        o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    col.objects.link(o)


def camera(loc, at, lens, w, h):
    c = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    c.location = loc
    c.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    c.data.lens = lens
    c.data.sensor_fit = "VERTICAL" if h > w else "HORIZONTAL"
    col.objects.link(c)
    S.camera = c
    S.render.resolution_x, S.render.resolution_y = int(w * SCALE), int(h * SCALE)


light("AREA", (-5, -9, 9), 1750, "#fff1de", 5, (0, 0, 1))
light("AREA", (7, -6, 6), 380, "#ffe0bd", 4, (0, 1, 1))
light("POINT", (lx, ly - 0.2, 3.6), 260, "#ffb45e", 0.5)
light("AREA", (wx, 7.4, wz + 1.8), 260, "#8db7ff", 3, (0, 0, 0))
light("AREA", (0, 6.5, 8.5), 240, "#ffd9a0", 6, (0, 1, 0))

if shot == "splash":
    bobo(RUN, "Run", 7, (0.12, -1.0, 0.5), -0.3, 1.38, -0.24)
    can(-1.45, -2.4, 3.55, 1.0, (0.35, -0.45, 0.5))
    can(1.6, -1.6, 4.0, 1.0, (0.2, 0.5, -0.4))
    can(0.3, 1.8, 4.6, 0.9, (-0.3, -0.7, 0.2))
    can(1.2, -3.7, 0.29, 1.05, (0, math.pi / 2, 0.35))
    can(-1.35, -3.2, 0.6, 1.05, (0, 0, 0.2))
    can(2.1, 0.9, 0.6, 1.05, (0, 0, 0.1))
    carton(-2.6, 3.6, 0.3, "BOBO'S\nCANS", 0.95)
    camera((0.0, -14.2, 2.9), (0.0, 0, 2.55), 34, 1080, 2160)
elif shot == "intro":
    bobo(RUN, "Run", 2, (1.55, -1.0, 0.1), -0.75, 1.15)
    can(-1.25, -2.2, 1.0, 1.15, (0.25, -0.35, 0.3))
    can(-3.0, -0.4, 0.66, 1.15, (0, 0, 0.5))
    can(-2.2, 1.9, 2.4, 1.0, (0.2, 0.5, 0))
    can(4.4, -2.4, 0.34, 1.0, (0, math.pi / 2, -0.5))
    can(3.9, 1.7, 2.2, 0.95, (-0.2, 0.5, 0.4))
    carton(-4.6, 2.3, 0.3, "BOBO'S\nCANS", 0.95)
    brick(0.2, -3.0, 0.07, "#3f6fb5", 0.5)
    camera((0, -10.5, 2.6), (0, 0, 1.75), 40, 1600, 900)
elif shot == "timeout":
    bobo(REST, "Sleep", 200, (0.0, -0.7, 0.28), 0.55, 1.3)
    can(-2.5, -1.6, 0.34, 1.0, (0, math.pi / 2, 0.5))
    can(-3.3, 0.5, 0.6, 1.05, (0, 0, 0.3))
    can(3.1, -1.7, 0.34, 1.0, (0, math.pi / 2, -0.8))
    can(3.5, 0.9, 0.6, 1.05, (0, 0, 0.9))
    can(-1.9, 1.7, 0.6, 1.0, (0, 0, 0.1))
    carton(-4.9, 2.6, 0.3, "BOBO'S\nCANS", 0.9)
    camera((0, -9.6, 2.5), (0.1, 0, 0.95), 46, 1600, 900)
elif shot == "win":
    bobo(REST, "Sit", 150, (0.0, -0.9, 0.12), -0.12, 1.25)
    base = [(-2.2, 0.0), (-3.2, 0.25), (-2.75, -0.9), (2.2, 0.0), (3.2, 0.25), (2.75, -0.9), (-4.1, 0.5), (4.1, 0.5)]
    for i, (x, y) in enumerate(base):
        can(x, y, 0.6, 1.0, (0, 0, rnd.uniform(-0.35, 0.35)))
    for i, (x, y) in enumerate([(-2.7, 0.1), (2.7, 0.1), (-3.65, 0.35), (3.65, 0.35)]):
        can(x, y, 1.63, 1.0, (0, 0, rnd.uniform(-0.35, 0.35)))
    can(-3.15, 0.2, 2.66, 1.0, (0, 0, 0.2))
    can(3.15, 0.2, 2.66, 1.0, (0, 0, -0.2))
    camera((0, -10.2, 2.5), (0, 0, 1.75), 42, 1600, 900)
elif shot == "lounge":
    bobo(REST, "Chill", 200, (0.0, -0.8, 0.32), 0.1, 1.4)
    can(2.5, -1.3, 0.6, 1.05, (0, 0, 0.3))
    brick(-2.6, -1.8, 0.07, "#3f6fb5", 0.5)
    brick(-2.5, -1.7, 0.49, "#e0b04a", 0.1)
    camera((0, -9.6, 1.5), (0.2, 0, 1.15), 48, 1600, 900)

w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = lin("#7d746c")
w.node_tree.nodes["Background"].inputs[1].default_value = 0.7
S.render.engine = "CYCLES"
S.cycles.device = "CPU"
S.cycles.samples = SAMPLES
S.cycles.use_adaptive_sampling = True
S.cycles.use_denoising = True
S.cycles.max_bounces = 5
S.view_settings.view_transform = "Khronos PBR Neutral"
S.view_settings.exposure = float(os.environ.get("EXPOSURE", "0"))
S.render.image_settings.file_format = "PNG"
S.render.filepath = f"{OUT}/{shot}.png"
bpy.ops.render.render(write_still=True)
print("OK", shot)
