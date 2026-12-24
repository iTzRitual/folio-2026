from itertools import pairwise

import fast_simplification
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes


def sweep(surface, points, blend=5, radii=(1.0, 1.0, 1.0)):
    shape = np.array(radii)
    for a, b in pairwise(points):
        p, q = np.array(a[:3]), np.array(b[:3])
        bounds = max(a[3], b[3]) * shape + blend + 3
        start = np.maximum(0, np.floor((np.minimum(p, q) - bounds - low) / voxel).astype(int))
        end = np.minimum(grid, np.ceil((np.maximum(p, q) + bounds - low) / voxel).astype(int))
        cut = tuple(slice(i, j) for i, j in zip(start, end))
        loc = np.ogrid[cut]
        x = [(loc[k] * voxel + low[k] - p[k]) / shape[k] for k in range(3)]
        axis = (q - p) / shape
        u = np.clip(sum(d * v for d, v in zip(x, axis)) / max(1e-5, axis @ axis), 0.0, 1.0)
        sdf = np.sqrt(sum((d - u * v) ** 2 for d, v in zip(x, axis))) - a[3] - (b[3] - a[3]) * u
        old = surface[cut]
        surface[cut] = np.minimum(old, sdf) - np.maximum(blend - np.abs(old - sdf), 0.0) ** 2 / (4 * blend)


def union(a, b, k):
    return np.minimum(a, b) - np.maximum(0, k - np.abs(a - b)) ** 2 / (4 * k)


def strand(points, smoothing=2, radii=(1, 1, 1)):
    shape = np.full_like(skin, 30)
    sweep(shape, points, smoothing, radii)
    return shape


def s(a, b, t):
    t = np.clip((t - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(r):
    return np.exp(-r * r)


def mix(a, b, x):
    return a + (b - a) * x


def normal(v, f):
    norm = np.zeros_like(v)
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for i in f.T:
        np.add.at(norm, i, n)
    return norm / np.maximum(np.linalg.norm(norm, axis=1, keepdims=True), 0.0001)


def field(g, v):
    return ndimage.map_coordinates(g, ((v - low) / voxel).T, order=1, mode="nearest")


def weld(v, f):
    ids = np.arange(len(v))
    for a, b in cKDTree(v).query_pairs(0.18):
        ids[ids == ids[b]] = ids[a]
    keep, index = np.unique(ids, return_inverse=True)
    faces = index[f]
    return v[keep], faces[np.all(faces != np.roll(faces, 1, axis=1), axis=1)]


voxel = 1.0
phone = False
low = np.array([-117.0, -154.0, -100.0])
high = np.array([80.0, 64.0, 47.0])
grid = np.ceil((high - low) / voxel).astype(int)
skin = np.full(grid, 25.0, np.float32)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-8)


def frame_axis(a):
    ax = unit(np.array(a, dtype=float))
    right = unit(np.cross(ax, [0.0, 0.0, 1.0]))
    return np.array([right, ax, np.cross(right, ax)])


def add(line, blend=6.0, radii=(1, 1, 1), k=4.5):
    global skin
    skin = union(skin, strand(line, k, radii), blend)


def left_hand():
    global thumb, digits, cuff, axis, hinge, thumb_normal
    cuff = np.array([-59.0, -102.0, -13.0])
    axis = frame_axis([0.48, 0.88, -0.11])
    hinge = np.array([-33.0, -38.0, 7.0])
    thumb_normal = np.array([-0.64, 0.36, 1.0])
    add(
        [[-67, -118, -12, 24.5], [-58, -102, -14, 24.2], [-48, -84, -16, 22.5], [-40, -72, -20, 22.5]],
        radii=(1.35, 1, 0.85),
        k=5,
    )
    add([[-48, -83, -17, 17], [-43, -62, -21, 18], [-38, -33, -34, 20], [-33, -18, -42, 17]], 10, (0.86, 1, 1))
    add([[-51, -66, -18, 14], [-46, -40, -27, 15], [-39, -13, -37, 14], [-33, 3, -44, 11.8]], 10)
    add([[-38, -66, -22, 19], [-31, -44, -37, 17], [-25, -15, -53, 12.5]], 10)
    add([[-35, -76, -21, 17], [-28, -55, -40, 15], [-21, -35, -54, 11.6]], 9)
    add([[-31, -80, -23, 14], [-23, -65, -41, 13], [-22, -55, -49, 10]], 8)
    add([[-28, -68, -31, 15], [-24, -43, -43, 18], [-25, -15, -42, 13]], 10, (0.89, 1, 1))
    add([[-40, -74, -9, 14], [-34, -56, -3, 16], [-28, -45, 0, 15.4], [-23, -35, 5.4, 13.7]], 10)
    add([[-39, -29, -1, 13], [-39, -19, -10, 11], [-37, -14, -23, 12], [-35, 2, -37, 10]], 9, (1, 1, 1.15))
    add(
        [[-27, -45, .5, 14.8], [-21, -35, 7.8, 13.1], [-17.2, -27, 11.3, 10.85], [-13, -19.3, 13.0, 10.9]],
        7,
        k=1.95,
    )
    thumb = [
        [-16, -25.35, 12.4, 10.2],
        [-13, -19.3, 13.1, 10.95],
        [-10.2, -15.5, 12.95, 10.24],
        [-6.9, -10.6, 12.34, 9.84],
        [-3.55, -5.46, 11.08, 9.68],
        [0, 0, 9.5, 9.55],
    ]
    digits = [
        [
            [-39, 2, -40, 11.55],
            [-39, 12, -32, 10.4],
            [-34, 17, -26, 9.6],
            [-26, 20, -22, 10.25],
            [-17, 19, -19, 8.82],
            [-8, 18.7, -15, 8.7],
            [-1.6, 15, -13.1, 7.88],
            [5.1, 10, -11.6, 8.53],
        ],
        [
            [-27, -15, -54, 11.7],
            [-15, -14, -54, 10.5],
            [-2, -12, -50, 9.4],
            [7, -11, -44, 10.1],
            [11, -10.8, -35, 8.8],
            [13, -11.2, -26, 8.85],
            [12.6, -11.3, -20, 8.16],
            [8.4, -13.6, -11.75, 8.69],
        ],
        [
            [-22, -35, -55, 10.9],
            [-12, -35, -55, 9.6],
            [-1, -35, -51, 9],
            [7, -35, -46, 9.5],
            [11, -35, -38, 8.35],
            [13, -34.9, -28, 8.28],
            [12.4, -34.5, -23, 7.55],
            [7.8, -33.5, -12, 8.04],
        ],
        [
            [-22, -54, -49, 9.77],
            [-13, -56, -49, 8.62],
            [-5, -57, -46, 7.89],
            [0.5, -57.3, -42, 8.42],
            [4, -57, -36, 7.5],
            [5.8, -56, -30, 7.23],
            [4.9, -55, -25, 6.7],
            [0.3, -53, -17.6, 7.15],
        ],
    ]


def rounded_pad(v):
    x, y, z = v.T
    distal = s(-20, -2, x) * s(-0.05, 0.05, z)
    v[:, 1] -= distal * (y - 0.15) * 0.102
    contact = (x > -10) & (z > -0.16) & (z < 21.0)
    p = v[contact] - [0, 0, 9.5]
    for phase in np.linspace(0, 1, 47):
        roll, pitch = 0.02 * phase, 1.5 * phase
        a = np.array([-np.sin(pitch), np.sin(roll) * np.cos(pitch), np.cos(roll) * np.cos(pitch)])
        p -= np.minimum(0, p @ a + 9.47)[:, None] * a
    v[contact] = p + [0, 0, 9.5]
    return v


def shape_hand():
    global skin
    add(thumb, 2.4, k=0.92)
    parts = np.full_like(skin, 30.0)
    for line in digits:
        parts = union(parts, strand(line, 1.24), 1.2)
    skin = union(skin, parts, 5.1)
    skin = ndimage.gaussian_filter(skin, 1.24 / voxel)
    if phone:
        thickness = 2 + 8 * s(28, 55, np.abs(np.arange(grid[1]) * voxel + low[1])[None, :, None])
        skin = -union(-skin, case(), thickness)
    v, f, _, _ = marching_cubes(skin, 0, spacing=(voxel,) * 3, gradient_direction="ascent")
    v += low
    v, f = fast_simplification.simplify(v, f, target_count=24300, agg=5.0)
    v, f = weld(v, f)
    n = normal(v, f)
    if np.mean(field(skin, v + n)) < 0:
        f = f[:, ::-1]
        n = -n
    x, y, z = v.T
    if not phone:
        tip = (x > -13) & (z < -1.15)
        v[tip, 2] += 3.81 * s(-13, 0, x[tip]) * s(-27, -11, z[tip]) * s(-32, -18, y[tip])
        v[tip, 2] = -0.21 - np.logaddexp(0, 4 * (-z[tip] - 0.58)) * 0.25
        v = rounded_pad(v)
    warm = np.zeros(len(v))
    creases = np.zeros(len(v))
    for label, ln in enumerate([thumb] + digits):
        coords = np.array(ln)
        tip = coords[-1, :3]
        warm += gauss(np.linalg.norm((v - tip) / 19, axis=1))
        for i in [1] if label == 0 else [3, 5]:
            joint = coords[i, :3]
            direction = unit(coords[i + 1, :3] - coords[i - 1, :3])
            d = (v - joint) @ direction
            lateral = unit(np.cross(direction, thumb_normal if label == 0 else [1, 0, 0]))
            w = (v - joint) @ lateral
            u = d + 0.02 * w * w
            close = gauss(np.linalg.norm((v - joint) / 14, axis=1))
            amount = close * (gauss((u + 1.1) / 1.28) + 0.64 * gauss((u - 1.6) / 1.32))
            creases += amount
    ip = np.array(thumb[1][:3])
    tip = np.array(thumb[-1][:3])
    along = unit(tip - ip)
    across = unit(np.cross(along, thumb_normal))
    dorsal = unit(np.cross(across, along))
    d, w, h = ((v - ip) @ np.array([along, across, dorsal]).T).T
    top = s(0, 7, h) * gauss(w / 8.75) * gauss((d - 4) / 22)
    joint = gauss(d / 4.6) * gauss(w / 7.9) * s(4, 8, h)
    flex = gauss((d + 2.45 + .041 * w * w) / 1.13) * top
    tendon = gauss((w + 1.15) / 3.75) * gauss((d + 10) / 15) * s(2, 8, h)
    plane = np.maximum(0, h - 8.6) * top * s(2, 12, d)
    v += (0.77 * joint - 0.46 * flex + 0.72 * tendon - .72 * plane)[:, None] * dorsal
    wrist = (v - cuff) @ axis.T
    creases += 0.45 * gauss((wrist[:, 1] - 16 - 0.001 * wrist[:, 0] ** 2) / 1.72)
    v -= 0.35 * creases[:, None] * n
    rich = s(-60, 10, x) * 0.7 + warm * 0.3
    rgb = mix(np.array([0.61, 0.305, 0.196]), np.array([0.755, 0.34, 0.212]), rich[:, None])
    rgb += np.array([0.06, -0.004, 0.003]) * warm[:, None]
    occ = np.clip(field(ndimage.gaussian_filter(skin, 5 / voxel), v) / 4, -1, 0)
    rgb *= 1 + occ[:, None] * 0.61
    rgb *= 1 - creases[:, None] * .33
    rgb *= 1 + .11 * joint[:, None] - .15 * flex[:, None] + .08 * tendon[:, None]
    rgb *= np.array([.92, .91, .935])
    rgb *= 1 - 0.15 * gauss(wrist[:, 1] / 6)[:, None] - 0.24 * s(3, -9, wrist[:, 1])[:, None]
    if not phone:
        rgb *= 1 - 0.18 * gauss((z + 4) / 9)[:, None] * s(-15, 3, x)[:, None]
    else:
        rgb *= 1 - 0.21 * gauss((np.abs(x) - 37.5) / 7)[:, None] * gauss((z + 6) / 14)[:, None]
    return v, f, rgb


def sleeve():
    rings = [
        (-14, 0.39),
        (-6.5, 0.7),
        (-1.5, 0.78),
        (0, 0.82),
        (0.7, 0.87),
        (0, 0.93),
        (-1.6, 0.98),
        (-4, 1),
        (-9, 1),
        (-33, 1.03),
        (-37, 1.05),
        (-40, 1.02),
        (-42, 0.99),
        (-45, 1.03),
        (-50, 1.23),
        (-57, 1.34),
        (-71, 1.4),
        (-88, 1.38),
        (-109, 1.33),
        (-127, 1.4),
        (-158, 1.36),
        (-215, 1.51),
        (-315, 1.56),
    ]
    if not phone:
        rings.extend([(-354, 1.59), (-391, 1.66), (-428, 1.61), (-473, 1.69), (-550, 1.74)])
    q = []
    c = []
    tri = []
    count = 160
    for row, (offset, r) in enumerate(rings):
        i = row - 3
        for j in range(count):
            angle = 2 * np.pi * j / count
            rib = j % 2 if 2 <= i < 10 else 0
            fold = np.sin(6 * angle + 0.02 * offset) + np.sin(9 * angle - 0.015 * offset) * 0.56
            R = r * (1 - 0.021 * rib + (0.009 if i < 10 else 0.04) * fold)
            q.append(cuff + np.array([R * 36.2 * np.cos(angle), offset, R * 28.5 * np.sin(angle)]) @ axis)
            c.append(
                np.array([0.021, 0.031, 0.056])
                * (0.73 if rib else 1.0)
                * (1 + fold * 0.076)
                * (0.21 if i < 0 else 0.66 if i < 3 or i == 9 else 1.0)
            )
            k = row * count + j
            b = row * count + (j + 1) % count
            if row:
                tri.extend([[k - count, b - count, k], [b - count, b, k]])
    q = np.array(q)
    tri = np.array(tri)
    if normal(q, tri)[count * 8] @ axis[0] < 0:
        tri = tri[:, ::-1]
    return q, tri, np.array(c)


def right_hand():
    global thumb, digits, cuff, axis, thumb_normal
    cuff = np.array([-55.0, -86.0, -24.0])
    axis = frame_axis([0.36, 0.93, -0.068])
    thumb_normal = np.array([-0.53, 0.19, 1.0])
    add(
        [[-70, -125, -22, 23.5], [-63, -107, -23, 23.8], [-54, -84, -25, 23], [-49, -73, -27.5, 23]],
        radii=(1.34, 1, 0.84),
    )
    add([[-55, -81, -22, 18], [-48, -56, -24.4, 19], [-36, -33, -26.5, 19], [-31, -8, -28, 16]], 11, (1, 1, 0.85))
    add([[-56, -70, -22.5, 13], [-47, -39, -25, 14], [-29, -3, -29, 14], [-13, 14, -33, 11.4]], 9)
    add([[-48, -63, -23, 16], [-30, -33, -31, 17], [-12, -7, -37, 12.4]], 9, (1, 1, 0.82))
    add([[-44, -67, -24, 17], [-27, -48, -32, 15], [-11, -29, -35, 11.8]], 10, (1, 1, 0.8))
    add([[-42, -68, -25, 13], [-26, -59, -31, 13], [-12, -48, -30, 10.45]], 7.8)
    add([[-31, -49, -25, 15], [-19, -26, -28, 16], [-15, -4, -27, 13]], 10, (1, 1, 0.72))
    add([[-56, -73, -16, 14], [-58, -59, -10, 16], [-60, -44, -5.7, 16.9], [-61, -27, 1, 14.2]], 10)
    add([[-57, -40, -9, 12.5], [-54, -30, -16, 11], [-45, -16, -23, 10.5], [-30, 0, -28, 10]], 8, (1, 1.04, 1.15))
    add([[-59, -46, -6.5, 15], [-61, -26, 1, 13.2], [-60, -15, 3.8, 11.55], [-57.1, -6, 6.6, 10.45]], 7, k=1.9)
    thumb = [
        [-59, -11.1, 5.4, 10.4],
        [-56.7, -4.7, 7.3, 10.9],
        [-54.6, -0.5, 7.0, 9.95],
        [-51.8, 4.7, 6.1, 9.79],
        [-48.9, 9.9, 4.2, 9.48],
        [-45.9, 14.2, 1.1, 9.2],
    ]
    digits = [
        [
            [-14, 13, -33, 11.32],
            [0.5, 17, -34.2, 10.2],
            [11, 20.6, -33, 9.6],
            [20, 23, -31.75, 9.83],
            [28, 24.5, -27.9, 8.75],
            [38.1, 25.9, -21.6, 8.68],
            [42.9, 25.9, -15.6, 8.24],
            [45.9, 25.5, -9.7, 7.94],
            [45.8, 24.9, -2.36, 8.6],
        ],
        [
            [-12, -7, -37, 11.45],
            [1, -3.6, -38, 10.2],
            [13, -1.7, -36.8, 9.52],
            [23, 1, -34.5, 9.78],
            [31, 2.7, -29.65, 8.66],
            [40.6, 4.45, -22, 8.78],
            [45.5, 4.8, -14.5, 8.08],
            [46.9, 4.8, -8, 8.12],
            [45.25, 4.1, -0.97, 8.78],
        ],
        [
            [-12, -28, -35, 10.9],
            [1, -25, -35.8, 9.51],
            [14, -22.3, -34.1, 9.1],
            [22, -21.1, -31.95, 9.43],
            [30.8, -19.7, -27.6, 8.37],
            [39.35, -18, -21.9, 8.38],
            [44.2, -17.4, -14.8, 7.82],
            [45.3, -17, -9.6, 7.69],
            [44.65, -16.9, -2.5, 8.31],
        ],
        [
            [-12, -48, -30, 9.87],
            [-1, -46.5, -31, 8.72],
            [9, -44.3, -30.8, 7.94],
            [16, -42.9, -29.7, 8.45],
            [25, -41.6, -26.6, 7.4],
            [36, -40, -20.3, 7.45],
            [41, -39.2, -14.7, 6.85],
            [43.5, -38.5, -10.65, 6.72],
            [43.9, -38.2, -5.45, 7.4],
        ],
    ]


def case():
    x, y, z = [a * voxel + low[i] for i, a in enumerate(np.ogrid[tuple(slice(0, n) for n in grid)])]

    def outside(u, v):
        return np.minimum(np.maximum(u, v), 0) + np.hypot(np.maximum(u, 0), np.maximum(v, 0))

    plane = outside(abs(x) - 25.35, abs(y) - 65.35) - 11.4
    depth = abs(z + 4.85) - 3.65
    body = outside(plane, depth) - 1.025
    for side, at, h in [(-1, 22, 18), (1, 27, 11), (1, 12, 11), (1, 44, 6)]:
        key = outside(outside(abs(x - side * 37.6) - 0.58, abs(y - at) - h / 2), abs(z + 4.5) - 1.38)
        body = union(body, key - 0.135, 1.7)
    return body


def make_hand(right):
    global phone
    phone = right
    skin.fill(25.0)
    if right:
        right_hand()
    else:
        left_hand()
    return [("Palm", *shape_hand()), ("Cuff", *sleeve())]
