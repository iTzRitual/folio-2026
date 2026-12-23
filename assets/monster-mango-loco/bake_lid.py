import bpy
import numpy as np


SIZE = 256
SAMPLES = 4
RADIUS_MM = 26.9


def bevel(distance, width):
    t = np.clip(.5 - distance / (2 * width), 0, 1)
    return t * t * (3 - 2 * t)


def groove(distance, width):
    return np.exp(-np.square(distance / width))


def stamp(x, y):
    radius = np.hypot(x, y)
    sheet = .36 * bevel(radius - 25, .6) - .24 * groove(radius - 25.9, .34)
    center = np.clip(y - .23 * np.abs(x), -9.1, 11.6)
    panel = np.hypot(x, y - center) - (13.35 - .23 * center)
    sheet -= .49 * bevel(panel, .83)
    score = np.hypot(.87 * x, y + 9.35) - 11.15
    cuts = (groove(score, .115) + .75 * groove(score + 1.32, .12)) * bevel(y + 1, .6)
    sheet -= .15 * cuts
    sheet -= .28 * bevel(np.hypot(x * .52, y + 9.65) - 4.15, .55) * bevel(9.7 - np.hypot(x, y), .48)

    outer = np.hypot(np.maximum(np.abs(x) - 1.15, 0), np.maximum(np.abs(y - 5.62) - 6.46, 0)) - 7.72
    grip = ((np.abs(x / 6) ** 2.45 + np.abs((y - 12.35) / 4.6) ** 2.45) ** (1 / 2.45) - 1) * 4.6
    grip = np.maximum(grip, 8.46 - y)
    slot = np.hypot(np.hypot(x, np.maximum(y + .5, 0)) - 4.8, np.minimum(y + .5, 0)) - 1.14
    edge = np.maximum(outer, -np.minimum(grip, slot))
    tab = bevel(edge, .33)
    lip = np.hypot(.54 * x, y + 4.9) - 1.48
    tongue = bevel(4.12 - np.hypot(x, y + .5), .55)
    plate = 1.17 + .018 * y - .33 * bevel(edge + .66, .64)
    plate -= .32 * bevel(lip, .54) + .26 * (1 - tongue)
    rivet = np.hypot(x, y - .23)
    plate += .43 * bevel(rivet - 2.4, .4) - .14 * groove(rivet - 2.67, .22)
    height = sheet * (1 - tab) + plate * tab
    roughness = .4 - .065 * tab + .07 * groove(rivet - 2.8, .35) + .1 * cuts * (1 - tab)
    return height, roughness, cuts * (1 - tab)


def occlusion(height, pitch):
    blocked = np.zeros_like(height)
    for dx, dy in [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]:
        slope = np.zeros_like(height)
        for step in (2, 4, 8, 16, 32, 64):
            across = np.roll(height, (dy * step, dx * step), axis=(0, 1))
            slope = np.maximum(slope, (across - height) / (pitch * step * np.hypot(dx, dy)))
        blocked += slope ** 2 / (1 + slope ** 2)
    return np.clip(1 - blocked / 8, 0, 1)


def bake_maps():
    n = SIZE * SAMPLES
    pitch = 2 * RADIUS_MM / n
    axis = (np.arange(n, dtype=np.float32) + .5 - n / 2) * pitch
    x, y = np.meshgrid(axis, axis)
    height, roughness, cuts = stamp(x, y)
    dy, dx = np.gradient(height, pitch)
    normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    ao = occlusion(height, pitch) ** 2 * (1 - .68 * cuts)
    grain = np.random.default_rng(42).normal(0, .024, n * 2)
    roughness += grain[np.rint((x - .45 * y) / pitch).astype(int) + n]
    orm = np.stack((ao, roughness, np.ones_like(ao)), axis=-1)

    def downsample(pixels):
        return pixels.reshape(SIZE, SAMPLES, SIZE, SAMPLES, 3).mean(axis=(1, 3))

    normal = downsample(normal)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    return normal * .5 + .5, downsample(orm)


def apply_lid_maps(material):
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    shader = nodes.get('Principled BSDF')

    def texture(name, pixels, y):
        image = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
        image.colorspace_settings.name = 'Non-Color'
        rgba = np.ones((SIZE, SIZE, 4), dtype=np.float32)
        rgba[:, :, :3] = pixels
        image.pixels.foreach_set(rgba.ravel())
        image.pack()
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        node.extension = 'EXTEND'
        node.location = (-820, y)
        return node.outputs['Color']

    normal, orm = bake_maps()
    bump = nodes.new('ShaderNodeNormalMap')
    bump.location = (-450, -250)
    link(texture('Lid normal', normal, -250), bump.inputs['Color'])
    link(bump.outputs['Normal'], shader.inputs['Normal'])
    channels = nodes.new('ShaderNodeSeparateColor')
    channels.location = (-470, 240)
    link(texture('Lid ORM', orm, 240), channels.inputs['Color'])
    link(channels.outputs['Green'], shader.inputs['Roughness'])
    link(channels.outputs['Blue'], shader.inputs['Metallic'])
    output = nodes.new('ShaderNodeGroup')
    output.node_tree = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    output.node_tree.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    output.location = (-150, 490)
    link(channels.outputs['Red'], output.inputs['Occlusion'])
    return channels.outputs['Red']
