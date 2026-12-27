import math
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
PROJECT = ROOT.parents[1]
TEX = PROJECT / "public/textures/music-cabinet"
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.context.preferences.filepaths.save_version = 0


def material(name, image=None, color=(0.12, 0.11, 0.09, 1), roughness=0.65):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    if image:
        tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(TEX / image))
        mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


wood = material("Reference walnut veneer", "walnut.jpg", roughness=0.72)
paper = material("Sleeve folded paper edges", color=(0.24, 0.225, 0.20, 1), roughness=0.86)
spines = material("Photographic collection spines", "spines.jpg", roughness=0.48)
cover = material("The Prodigy - Invaders Must Die", "invaders-must-die.jpg", roughness=0.66)


def box(name, size, position, bevel=0.0012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    uv = obj.data.uv_layers.active
    for poly in obj.data.polygons:
        axis = max(range(3), key=lambda i: abs(poly.normal[i]))
        for idx in poly.loop_indices:
            co = obj.data.vertices[obj.data.loops[idx].vertex_index].co
            u = co.z if axis == 0 else co.x
            v = co.z if axis == 1 else co.y
            uv.data[idx].uv = (u / 0.42 + 0.5, v / 0.84 + 0.5)
    obj.data.materials.append(wood)
    if bevel:
        mod = obj.modifiers.new("Soft cabinet edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


class Surface:
    def __init__(self, mat, textured=False):
        self.mat = mat
        self.textured = textured
        self.positions = []
        self.attributes = []
        self.faces = []

    def vertex(self, point, value):
        self.positions.append(point)
        self.attributes.append(value)
        return len(self.positions) - 1

    def strip(self, rows):
        previous = None
        for a, b, va, vb in rows:
            left, right = self.vertex(a, va), self.vertex(b, vb)
            if previous:
                self.faces.append((previous[0], left, right, previous[1]))
            previous = left, right

    def build(self):
        mesh = bpy.data.meshes.new(self.mat.name)
        mesh.from_pydata(self.positions, [], self.faces)
        if self.textured:
            layer = mesh.uv_layers.new()
            for loop in mesh.loops:
                layer.data[loop.index].uv = self.attributes[loop.vertex_index]
        else:
            layer = mesh.color_attributes.new(name="Stock", type="BYTE_COLOR", domain="POINT")
            for entry, color in zip(layer.data, self.attributes, strict=True):
                entry.color_srgb = (*[value / 255 for value in color], 1)
            nodes = self.mat.node_tree.nodes
            attr = nodes.new("ShaderNodeVertexColor")
            attr.layer_name = layer.name
            self.mat.node_tree.links.new(
                attr.outputs["Color"], nodes.get("Principled BSDF").inputs["Base Color"]
            )
        for poly in mesh.polygons:
            poly.use_smooth = True
        mesh.materials.append(self.mat)
        bpy.context.collection.objects.link(bpy.data.objects.new(self.mat.name, mesh))


def jacket(left, z, height, lean, yaw=0):
    rotation = Matrix.Rotation(-math.radians(yaw), 3, "Y") @ Matrix.Rotation(math.radians(lean), 3, "Z")
    rise = rotation @ Vector((0, height, 0))
    origin = Vector((left - rise.x, shelf_y, z))
    return lambda x, y, depth: origin + rotation @ Vector((x, y, -depth))


def stock(rgb, factor):
    return tuple(min(255, v * factor) for v in rgb)


def printed_sleeve(left, width, front, h, lean, crop, ink):
    p = jacket(left, front, h, lean)
    tl, tr, top, bl, br, bottom = crop
    radius = min(width * 0.32, 0.00115)
    end = radius / width
    edge = [
        (0, radius),
        (end * 0.32, radius * 0.25),
        (end, 0),
        (1 - end, 0),
        (1 - end * 0.32, radius * 0.25),
        (1, radius),
    ]
    bindings.strip(
        (
            p(width * u, 0, d),
            p(width * u, h, d),
            ((bl + (br - bl) * u) / 1024, 1 - bottom / 2048),
            ((tl + (tr - tl) * u) / 1024, 1 - top / 2048),
        )
        for u, d in edge
    )
    dark, light = stock(ink, 0.52), stock(ink, 1.25)
    crease = 0.00145
    for x, sign in ((0, -1), (width, 1)):
        middle = paperboard.vertex(p(x + sign * 0.00021, h / 2, h / 2), ink)
        corners = [
            paperboard.vertex(p(x, 0, radius), dark),
            paperboard.vertex(p(x, 0, h), dark),
            paperboard.vertex(p(x, h - crease, h), dark),
            paperboard.vertex(p(x, h, radius), ink),
        ]
        for i in range(4):
            paperboard.faces.append((corners[(i - sign) % 4], corners[i], middle))
    layers = 2 if width > 0.007 else 1
    for layer in range(layers):
        a, b = width * layer / layers, width * (layer + 1) / layers
        fold = [
            (a, crease, dark),
            (a + 0.0004, 0.0002, light),
            (b - 0.0004, 0.0002, ink),
            (b, crease, dark),
        ]
        paperboard.strip((p(x, h, radius), p(x, h - dy, h), color, dark) for x, dy, color in fold)
        paperboard.strip((p(x, h - dy, h), p(x, 0, h), dark, dark) for x, dy, color in fold)
    for height, outline in ((h, edge), (0, reversed(edge))):
        cap = [paperboard.vertex(p(width * u, height, d), ink) for u, d in outline]
        paperboard.faces.append(tuple(cap))
    paperboard.strip((p(x, 0, h), p(x, 0, radius), dark, dark) for x in (0, width))


def record(p):
    sectors = 64
    rings = []
    for x, radius, value in [
        (0.0025, 0.0036, 12),
        (0.0025, 0.148, 12),
        (0.00235, 0.1495, 25),
        (0.0027, 0.15, 9),
        (0.0043, 0.15, 17),
        (0.00465, 0.1494, 33),
        (0.0045, 0.148, 13),
        (0.00442, 0.146, 32),
        (0.00432, 0.1455, 23),
        (0.00432, 0.127, 25),
        (0.00439, 0.1265, 6),
        (0.00432, 0.1255, 23),
        (0.00432, 0.105, 22),
        (0.00437, 0.104, 9),
        (0.00432, 0.103, 24),
        (0.00432, 0.092, 19),
        (0.00439, 0.0915, 9),
        (0.00432, 0.091, 22),
        (0.00432, 0.074, 21),
        (0.0045, 0.073, 8),
        (0.0045, 0.0036, 12),
    ]:
        ring = []
        for i in range(sectors):
            angle = math.tau * i / sectors
            y = 0.153 + radius * math.sin(angle)
            d = 0.068 - radius * math.cos(angle)
            sheen = 0.9 + 1.15 * abs(math.cos(angle - 0.42)) ** 22 + 0.42 * abs(math.cos(angle + 0.72)) ** 8
            ring.append(vinyl.vertex(p(x, y, d), stock((value, value + 1, value + 4), sheen)))
        if rings:
            prev = rings[-1]
            for i in range(sectors):
                vinyl.faces.append((prev[i - 1], ring[i - 1], ring[i], prev[i]))
        rings.append(ring)
    for i in range(sectors):
        vinyl.faces.append((rings[-1][i - 1], rings[0][i - 1], rings[0][i], rings[-1][i]))


def open_sleeve(left):
    h, w = 0.316, 0.007
    p = jacket(left, 0.176, h, 15, 16)
    cream, black, kraft = (222, 215, 200), (25, 23, 20), (155, 143, 122)
    for x1, x2, color in [(0, 0.0007, black), (w - 0.0007, w, cream)]:
        paperboard.strip((p(x, 0, 0), p(x, h, 0), kraft, cream) for x in (x1, x2))
        paperboard.strip((p(x, h, 0), p(x, h, h), cream, color) for x in (x1, x2))
        paperboard.strip((p(x, 0, h), p(x, 0, 0), black, kraft) for x in (x1, x2))
        paperboard.strip((p(x1, 0, d), p(x1, h, d), black, color) for d in (h, 0))
    paperboard.strip((p(0.0007, 0, d), p(0.0007, h, d), black, kraft) for d in (0, h))
    paperboard.strip((p(x, 0, h), p(x, h, h), black, cream) for x in (w, 0))
    artwork.strip((p(w, 0, h * u), p(w, h, h * u), (u, 0), (u, 1)) for u in (0, 1))
    record(p)


W, H, D, P, BASE = 0.882, 0.945, 0.53, 0.024, 0.063
body = H - BASE
box("Top", (W, P, D), (0, -P / 2, 0))
box("Bottom", (W, P, D), (0, -body + P / 2, 0))
for side in [-1, 1]:
    box("Side", (P, body - 2 * P, D), (side * (W - P) / 2, -body / 2, 0))
box("Center divider", (P, body - 2 * P, D - 0.012), (0, -body / 2, -0.006))
box("Inset back", (W - 2 * P, body - 2 * P, 0.012), (0, -body / 2, -D / 2 + 0.006))
shelf_center_y = -body / 2 + 0.05
box("Right middle shelf", ((W - 3 * P) / 2, P, D - 0.016), ((W - P) / 4, shelf_center_y, -0.008))
box(
    "Left door",
    ((W - 3 * P) / 2 - 0.005, body - 2 * P - 0.006, 0.022),
    (-(W - P) / 4, -body / 2, D / 2 - 0.012),
    bevel=0.0018,
)
box("Recessed walnut plinth", (W - 0.09, BASE, D - 0.09), (0, -H + BASE / 2, 0))
wood_parts = [o for o in bpy.context.scene.objects if o.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for part in wood_parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = wood_parts[0]
bpy.ops.object.join()
wood_parts[0].name = wood.name
shelf_y = shelf_center_y + P / 2
albums = [
    (19, 58, 8, 2, 48, 1995, 7.2, 215, 2),
    (65, 105, 4, 56, 96, 2015, 6.6, 230, 2.1),
    (127, 159, 12, 125, 155, 2018, 5.6, 226, 2.3),
    (167, 178, 15, 170, 184, 1998, 3.2, 223, 2.5),
    (184, 210, 25, 194, 216, 2010, 4, 218, 2.6),
    (212, 250, 25, 221, 262, 2016, 6.4, 238, 3.1),
    (255, 294, 24, 272, 306, 2016, 6.6, 237, 3.2),
    (311, 369, 8, 321, 373, 2015, 9.3, 219, 3.4),
    (376, 408, 12, 391, 423, 2019, 5.8, 235, 5),
    (418, 451, 24, 439, 465, 2023, 5.6, 221, 5.3),
    (457, 500, 12, 476, 518, 2019, 7.5, 217, 5.5),
    (523, 543, 25, 540, 558, 2014, 3.7, 242, 5.7),
    (551, 578, 19, 566, 599, 2008, 5.4, 231, 6),
    (591, 623, 30, 608, 638, 2019, 5.6, 225, 7.8),
    (628, 643, 35, 644, 662, 2012, 3.4, 220, 8),
    (651, 676, 29, 674, 698, 2022, 4.7, 230, 8.2),
    (683, 710, 31, 708, 727, 2021, 3.8, 234, 8.3),
    (718, 814, 12, 750, 843, 2036, 16.3, 243, 9.4),
    (823, 858, 14, 865, 898, 2038, 6.4, 228, 9.7),
    (866, 907, 22, 920, 954, 2021, 6.8, 213, 10.1),
    (916, 928, 24, 963, 975, 2030, 3.1, 221, 10.4),
    (935, 945, 30, 981, 993, 2028, 3, 226, 10.6),
    (954, 971, 41, 1009, 1022, 1870, 3.9, 232, 11),
]

inks = [
    (186, 180, 180),
    (179, 22, 47),
    (105, 123, 136),
    (224, 205, 18),
    (26, 26, 34),
    (34, 32, 34),
    (33, 29, 30),
    (38, 36, 37),
    (196, 139, 179),
    (30, 28, 30),
    (172, 152, 138),
    (211, 209, 204),
    (157, 29, 44),
    (155, 150, 157),
    (42, 39, 42),
    (29, 27, 29),
    (37, 31, 34),
    (201, 103, 23),
    (52, 56, 96),
    (35, 101, 115),
    (35, 35, 38),
    (121, 29, 63),
    (33, 130, 124),
]
paperboard = Surface(paper)
bindings = Surface(spines, True)
artwork = Surface(cover, True)
vinyl = Surface(material("Pressed twelve inch vinyl", roughness=0.24))
x = P / 2 + 0.0007
for i, (album, ink) in enumerate(zip(albums, inks, strict=True)):
    *crop, mm, front, lean = album
    width = mm / 1000
    height = 0.314 + 0.0034 * math.sin(i * 2.7 + 0.3)
    printed_sleeve(x, width, front / 1000, height, lean, crop, ink)
    x += width / math.cos(math.radians(lean)) + 0.00095
open_sleeve(x + 0.0117)
for surface in [paperboard, bindings, artwork, vinyl]:
    surface.build()

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=str(PROJECT / "public/glbs/music-cabinet.glb"),
    export_format="GLB",
    export_yup=False,
    use_selection=True,
    export_cameras=False,
    export_lights=False,
)
for img in bpy.data.images:
    if img.source == "FILE":
        img.pack()
        img.filepath = bpy.path.relpath(img.filepath, start=str(ROOT))
        for embedded in img.packed_files:
            embedded.filepath = img.filepath
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "music-cabinet.blend"))
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.world.color = (0.3, 0.3, 0.3)
bpy.ops.object.camera_add(location=(1.5, 0.65, 2.4))
camera = bpy.context.object
direction = (Vector((0, -0.42, 0)) - camera.location).normalized()
right = direction.cross(Vector((0, 1, 0))).normalized()
up = right.cross(direction)
camera.rotation_euler = Matrix((right, up, -direction)).transposed().to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 1.45
scene.camera = camera
for position, power, size in [((1, 2, 3), 180, 3), ((-2, 0.1, 1), 100, 2)]:
    bpy.ops.object.light_add(type="AREA", location=position)
    light = bpy.context.object
    light.data.energy = power
    light.data.shape = "DISK"
    light.data.size = size
    light.rotation_euler = (Vector((0, -0.4, 0)) - light.location).to_track_quat("-Z", "Y").to_euler()
scene.render.resolution_x = 1000
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.filepath = str(ROOT / "preview.png")
bpy.ops.render.render(write_still=True)
