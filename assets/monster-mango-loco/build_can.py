from pathlib import Path
import bpy
import math
import json
import shutil
import sys
from mathutils import Vector

OUT = Path(__file__).resolve().parent
sys.path.insert(0, str(OUT))
from bake_lid import RADIUS_MM, apply_lid_maps

SEGMENTS = 48
LID_HEIGHT = .1646
LID_RADIUS = RADIUS_MM / 1000

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'MILLIMETERS'
asset = bpy.data.collections.new('Monster Mango Loco | 500 ml')
scene.collection.children.link(asset)


def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = (*color, 1)
    node.inputs['Metallic'].default_value = metallic
    node.inputs['Roughness'].default_value = roughness
    return mat


silver = material('Rolled aluminium', (.64, .68, .72), 1, .34)
lid = material('Stamped aluminium lid', (.75, .76, .77), 1, .4)
lid_occlusion = apply_lid_maps(lid)
ink = material('Mango Loco | printed aluminium', (1, 1, 1), .3, .27)
shader = ink.node_tree.nodes.get('Principled BSDF')
shader.inputs['Coat Weight'].default_value = .7
shader.inputs['Coat Roughness'].default_value = .21
texture = ink.node_tree.nodes.new('ShaderNodeTexImage')
texture.image = bpy.data.images.load(str(OUT / 'label.png'))
texture.image.pack()
texture.extension = 'EXTEND'
ink.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])


def surface(name, vertices, faces, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    ob = bpy.data.objects.new(name, mesh)
    asset.objects.link(ob)
    mesh.materials.append(mat)
    for face in mesh.polygons:
        face.use_smooth = True
    return ob


def ring(radius, z):
    return [(radius * math.sin(i * math.tau / SEGMENTS), radius * math.cos(i * math.tau / SEGMENTS), z)
            for i in range(SEGMENTS)]


def lathe(name, profile, mat, dome_height=None):
    n = SEGMENTS
    vertices = [point for r, z, *_ in profile for point in ring(r, z)]
    faces = [(j*n+i, (j+1)*n+i, (j+1)*n+(i+1)%n, j*n+(i+1)%n)
             for j in range(len(profile)-1) for i in range(n)]
    if dome_height is not None:
        faces.extend((len(vertices), i, (i+1) % n) for i in range(n))
        vertices.append((0, 0, dome_height))
    return surface(name, vertices, faces, mat)


body_profile = [
    (.0278, .0035, 1, 0), (.0295, .0045, .99, 0), (.0313, .0065, .97, 0),
    (.0325, .009, .95, 0), (.033, .014, .91, 0), (.033, .041, .74, 0),
    (.033, .061, .615, .02), (.033, .139, .127, .02), (.0329, .150, .081, 0),
    (.0324, .153, .064, 0), (.0314, .156, .048, 0), (.0294, .160, .025, 0),
    (.0282, .1635, .007, 0), (.0282, .165, 0, 0),
]
body = lathe('Printed body and tapered shoulders', body_profile, ink)
uv = body.data.uv_layers.new(name='Cylindrical label')
for face in body.data.polygons:
    for loop in face.loop_indices:
        row, column = divmod(body.data.loops[loop].vertex_index, SEGMENTS)
        if column == 0 and face.index % SEGMENTS == SEGMENTS - 1:
            column = SEGMENTS
        _, _, v, spread = body_profile[row]
        u = 1 - column / SEGMENTS
        uv.data[loop].uv = (u - spread * math.sin(math.tau * (u - .5)), 1 - v)

base = lathe('Domed bottom and standing chime', [
    (.020, .008), (.025, .0048), (.0265, .001), (.0273, 0), (.0283, 0),
    (.0292, .0016), (.0292, .003), (.0278, .0035)], silver, dome_height=.01)
rim = lathe('Rolled aluminium rims', [
    (.0282, .165), (.0292, .1651), (.02965, .166), (.0294, .1673),
    (.0288, .168), (.0279, .168), (.0272, .1675), (LID_RADIUS, .1666),
    (LID_RADIUS, LID_HEIGHT)], silver)
base.select_set(True)
rim.select_set(True)
bpy.context.view_layer.objects.active = rim
bpy.ops.object.join()

top = surface('Recessed lid', [(0, 0, LID_HEIGHT)] + ring(LID_RADIUS, LID_HEIGHT),
              [(0, (i+1) % SEGMENTS + 1, i+1) for i in range(SEGMENTS)], lid)
uv = top.data.uv_layers.new(name='Stamped lid')
for loop in top.data.loops:
    x, y, _ = top.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = (.5 + x / (2 * LID_RADIUS), .5 + y / (2 * LID_RADIUS))

bpy.ops.object.select_all(action='DESELECT')
for ob in asset.objects:
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT / 'monster-mango-loco.glb'), export_format='GLB',
    use_selection=True, export_yup=True, export_cameras=False, export_lights=False)
shutil.copy2(OUT / 'monster-mango-loco.glb', OUT.parents[1] / 'public/glbs/monster-mango-loco.glb')
points = [ob.matrix_world @ Vector(v) for ob in asset.objects for v in ob.bound_box]
report = {'dimensions_m': [max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)],
          'bottom_z_m': min(p.z for p in points), 'objects': len(asset.objects),
          'triangles': sum(len(p.vertices)-2 for ob in asset.objects for p in ob.data.polygons),
          'glb_bytes': (OUT / 'monster-mango-loco.glb').stat().st_size,
          'label': 'Reconstructed from official front packshot; decorative rear, not a full manufacturer scan'}
(OUT / 'asset-report.json').write_text(json.dumps(report, indent=2))
bpy.ops.object.select_all(action='DESELECT')


def aim(ob, target):
    ob.rotation_euler = (Vector(target)-ob.location).to_track_quat('-Z', 'Y').to_euler()


bpy.ops.mesh.primitive_plane_add(size=200)
ground = bpy.context.object
ground.name = 'Studio ground | excluded from export'
ground.data.materials.append(material('Studio charcoal', (.055,.065,.08), 0, .7))
for location, power, size in [((-.17,-.20,.28),2,.20), ((.18,.08,.23),3,.15), ((.08,-.25,.13),.8,.16)]:
    bpy.ops.object.light_add(type='AREA', location=location)
    light = bpy.context.object
    light.data.energy = power
    light.data.shape = 'DISK'
    light.data.size = size
    aim(light, (0,0,.085))
bpy.ops.object.camera_add(location=(.045,-.37,.235))
camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = .235
aim(camera, (0,0,.085))
scene.camera = camera
scene.world.color = (.16,.16,.16)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 900
scene.render.resolution_y = 1100
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX'
texture.image.filepath = '//label.png'
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / 'monster-mango-loco.blend'), compress=True)
base_color = lid.node_tree.nodes.get('Principled BSDF').inputs['Base Color']
preview = lid.node_tree.nodes.new('ShaderNodeMixRGB')
preview.blend_type = 'MULTIPLY'
preview.inputs[0].default_value = 1
preview.inputs[1].default_value = base_color.default_value
lid.node_tree.links.new(lid_occlusion, preview.inputs[2])
lid.node_tree.links.new(preview.outputs['Color'], base_color)
scene.render.filepath = str(OUT / 'preview.png')
bpy.ops.render.render(write_still=True)
camera.location = (.018,-.095,.36)
aim(camera, (0,0,.157))
camera.data.ortho_scale = .085
scene.render.resolution_x = 900
scene.render.resolution_y = 900
scene.render.filepath = str(OUT / 'lid.png')
bpy.ops.render.render(write_still=True)
print(json.dumps(report))
