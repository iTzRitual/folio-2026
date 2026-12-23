from pathlib import Path
import bpy
import json
from mathutils import Vector

OUT = Path(__file__).resolve().parent
runtime = OUT.parents[1] / 'public/glbs/monster-mango-loco.glb'


def read_glb(path):
    data = path.read_bytes()
    end = 20 + int.from_bytes(data[12:16], 'little')
    doc = json.loads(data[20:end])
    payload = data[end + 8:]
    views = []
    for view in doc['bufferViews']:
        start = view.get('byteOffset', 0)
        views.append(payload[start:start + view['byteLength']])
    return doc, views


source, original = read_glb(OUT / runtime.name)
model, optimized = read_glb(runtime)
for key in ('nodes', 'meshes', 'accessors', 'materials', 'textures'):
    assert source[key] == model[key]
label = next(image for image in model['images'] if image['name'] == 'label')
assert label['mimeType'] == 'image/jpeg'
assert len(optimized) == len(original)
assert all(a == b for i, (a, b) in enumerate(zip(original, optimized)) if i != label['bufferView'])
metal = next(mat for mat in model['materials'] if mat['name'] == 'Stamped aluminium lid')
orm = metal['pbrMetallicRoughness']['metallicRoughnessTexture']['index']
assert metal['occlusionTexture']['index'] == orm != metal['normalTexture']['index']

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(runtime))
meshes = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
points = [ob.matrix_world @ Vector(corner) for ob in meshes for corner in ob.bound_box]
dimensions = [max(p[i] for p in points)-min(p[i] for p in points) for i in range(3)]
assert all(abs(a-b) < 1e-6 for a, b in zip(dimensions, [.066,.066,.168]))
assert abs(min(p.z for p in points)) < 1e-6
materials = {mat for ob in meshes for mat in ob.data.materials}
images = {n.image for mat in materials for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE'}
assert sorted(tuple(image.size) for image in images) == [(256, 256), (256, 256), (768, 512)]
assert all(image.packed_file for image in images)
assert all(ob.type not in ['LIGHT', 'CAMERA'] for ob in bpy.context.scene.objects)
body = next(ob for ob in meshes if ob.name == 'Printed body and tapered shoulders')
lid = next(ob for ob in meshes if ob.name == 'Recessed lid')
assert len(body.data.uv_layers) == len(lid.data.uv_layers) == 1
assert all(face.normal.z > .999 for face in lid.data.polygons)
triangles = sum(len(face.vertices) - 2 for ob in meshes for face in ob.data.polygons)
assert len(meshes) == 3 and triangles < 3000
report = {'passed': True, 'dimensions_m': dimensions, 'base_on_ground': True,
          'meshes': len(meshes), 'materials': len(materials), 'triangles': triangles,
          'lid_triangles': len(lid.data.polygons), 'runtime_bytes': runtime.stat().st_size,
          'images': {image.name: list(image.size) for image in sorted(images, key=lambda image: image.name)}}
(OUT / 'import-validation.json').write_text(json.dumps(report, indent=2))
print(json.dumps(report))
