import numpy as np
from scipy import sparse
from scipy.spatial.transform import Rotation
from skimage.measure import marching_cubes
from fast_simplification import simplify


def vec(*v):
    return np.array(v, dtype=float)


def norm(v):
    return np.sqrt(np.maximum(1e-14, (v * v).sum(axis=-1)))


def unit(v):
    return v / norm(v)[..., None]


def dot(a, b):
    return (a * b).sum(axis=-1)


def plane(axis, normal):
    return unit(normal - axis * dot(axis, normal))


def step(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bell(x):
    return np.exp(-x*x)


def mix(a, b, t):
    return a + (b - a) * t


def frame(axis, normal):
    z = unit(axis)
    y = plane(z, normal)
    return np.stack((z, np.cross(y, z), y))


def rotate(points, pivot, axis, degrees):
    q = Rotation.from_rotvec(unit(np.array(axis)) * np.deg2rad(degrees))
    return q.apply(points - pivot) + pivot


def span(points, a, b):
    d = b - a
    t = np.clip(dot(points - a, d) / dot(d, d), 0, 1)
    return norm(points - a - t[:, None] * d), t


def normals(p, f):
    a, b, c = p[f].transpose(1, 0, 2)
    face = unit(np.cross(b - a, c - a))
    result = np.zeros_like(p)
    for i in range(3):
        np.add.at(result, f[:, i], face)
    return unit(result)


def laplace(size, faces):
    f = faces.astype(np.int32)
    a = f.flatten()
    b = f[:, (1, 2, 0)].flatten()
    m = sparse.csr_matrix((np.ones(a.shape), (a, b)), shape=(size, size))
    m += m.T
    return sparse.diags(1 / np.maximum(m.sum(axis=1).A1, 1)) @ m


def smooth(p, f, count):
    m = laplace(len(p), f)
    for _ in range(count):
        p += .56 * (m @ p - p)
        p -= .38 * (m @ p - p)
    return p


class Clay:
    def __init__(self, lo, hi, pitch):
        self.pitch = pitch
        self.axes = [np.arange(a, b, pitch, dtype=np.float32) for a, b in zip(lo, hi)]
        self.field = np.full(tuple(map(len, self.axes)), 1e4, np.float32)

    def form(self, a, b, width, depth, up, blend, end=None, end_depth=None, caps=1):
        a, b, up = np.float32(a), np.float32(b), np.float32(up)
        ellipsoid = end is None
        if ellipsoid:
            end, end_depth = width, depth
        elif end_depth is None:
            end_depth = end
        length = norm(b - a)
        basis = frame(b - a, up).astype(np.float32)
        margin = max(width, depth, end, end_depth) * max(1, caps) + blend + 3
        bounds = tuple(slice(*axis.searchsorted([min(x, y) - margin, max(x, y) + margin]))
                       for axis, x, y in zip(self.axes, a, b))
        x, y, z = np.ix_(*(axis[s] - value for axis, s, value in zip(self.axes, bounds, a)))
        l, u, v = (x*q[0] + y*q[1] + z*q[2] for q in basis)
        if ellipsoid:
            t = (l - length * .5) / (length * .5)
            d = (np.sqrt(t*t + (u/width)**2 + (v/depth)**2) - 1) * min(width, depth, length*.5)
        else:
            c = np.clip(l / length, 0, 1)
            w = mix(width, end, c)
            h = mix(depth, end_depth, c)
            t = (l - length * c) / (caps * np.minimum(w, h))
            d = (np.sqrt(t*t + (u/w)**2 + (v/h)**2) - 1) * np.minimum(w, h)
        f = self.field[bounds]
        overlap = np.maximum(0, blend - np.abs(f - d))
        f[:] = np.minimum(f, d) - overlap * overlap / (4 * blend)

    def mesh(self, triangles):
        p, f, _, _ = marching_cubes(self.field, level=0, gradient_direction="ascent",
                                    allow_degenerate=False, spacing=(self.pitch,)*3)
        p = p.astype(float) + np.array([a[0] for a in self.axes])
        if dot(normals(p, f), p - np.mean(p, axis=0)).mean() < 0:
            f = f[:, ::-1].copy()
        p = smooth(p, f, 5)
        p, f = simplify(p, f, target_count=triangles, agg=6)
        return smooth(p, f, 2), f.astype(int)


class Digit:
    def __init__(self, points, widths, up, nail, flex, taper=.938):
        self.bones = np.array(points, float)
        self.r = widths
        self.up = np.array(up, float)
        self.nail = nail
        self.flex = flex
        self.base, self.pip, self.dip, self.tip = self.bones
        self.frame = frame(self.tip - self.dip, self.up)
        self.taper = taper

    def sculpt(self, clay):
        for i, (a, b) in enumerate(zip(self.bones, self.bones[1:])):
            shaft, _, dorsal = frame(b - a, self.up)
            w, h = self.r[i], self.r[i + 1]
            joint = 5 if i == 0 else 3.6
            middle = mix(a, b, .48) - dorsal * (.5 if i == 2 else .22)
            mid = (w + h) * .5 * (.994 if i == 2 else self.taper)
            base = w * (.94 if i else 1)
            clay.form(a, middle, base, base * .97, dorsal, joint, mid, mid * 1.01, .93)
            clay.form(middle + shaft * .1, b, mid * .96, mid * .99, dorsal, 2.2, h, h * 1.01, 1)
            if i < 2:
                joint = b + dorsal * (h * .52)
                clay.form(joint - shaft * (h * .86), joint + shaft * (h * .7),
                          h * .76, h * .53, dorsal, 2.6)

    def coordinates(self, p):
        return (p - self.tip) @ self.frame.T


class Hand:
    def __init__(self, left):
        self.left = left
        if left:
            self.wrist, self.axis = vec(-27, -88, -25.5), unit(vec(-.48, -.875, .112))
            self.normal = unit(vec(.49, .43, .76))
            self.digits = [
                Digit([(-30, -58, -10.5), (-28.8, -33.2, 1.7), (-14.4, -13.1, 11.85), (0, 0, 10)],
                      [14.5, 12.35, 10.8, 10.1], [.12, .55, .91], [14.4, 14.1], [0, 0, 0], taper=.98),
                Digit([(-38, -14, -51), (-12, 9.5, -34), (3, 10, -18), (9, 3.5, -7.86)],
                      [10.8, 9.35, 8.15, 8.12], [.42, .84, -.32], [11.4, 12], [23, 8, 6]),
                Digit([(-22, -18, -62), (6, -9, -38.5), (18.2, -11.8, -18), (17, -17.5, -8.12)],
                      [11.5, 9.9, 8.55, 8.28], [.91, .35, -.15], [12.4, 12.8], [27, 8, 7]),
                Digit([(-7, -29, -66), (15, -29.5, -40), (21.5, -32, -21), (17, -38, -10.7)],
                      [10.75, 9.36, 8.08, 7.72], [.91, .12, .36], [11.25, 12.35], [24, 9, 8]),
                Digit([(2, -46, -61), (17.5, -51, -42), (21, -54, -28), (17, -58.7, -17)],
                      [9.5, 8.28, 7.1, 6.72], [.95, -.12, .27], [9.3, 10.4], [22, 7, 7]),
            ]
        else:
            self.wrist, self.axis = vec(47, -88, -33.5), unit(vec(.32, -.94, .09))
            self.normal = unit(vec(.11, .13, 1))
            self.digits = [
                Digit([(56, -53, -21), (64, -30, -2.6), (58, -8.2, 9), (45.65, 3.6, 5.1)],
                      [14.5, 12.35, 10.8, 10.1], [.64, .54, .87], [14.4, 14.1], None),
                Digit([(10.5, 3.5, -34), (-23, 17.5, -23.5), (-43, 22.5, -20.2), (-48.85, 21, -6.4)],
                      [10.8, 9.35, 8.15, 8.12], [-.86, .32, -.48], [11.4, 12], [3, 1.65, 6]),
                Digit([(-3.7, -9.5, -33.8), (-38, -5.5, -25), (-49, -2.4, -9.8), (-45.8, -.4, 5.4)],
                      [11.5, 9.9, 8.55, 8.28], [-1, .2, .28], [12.4, 12.8], [1.25, .6, 2.8]),
                Digit([(-12, -27.8, -34.5), (-39.5, -26, -24.8), (-48.5, -24.6, -10), (-46.8, -23.1, 2)],
                      [10.75, 9.36, 8.08, 7.72], [-1, .11, .13], [11.25, 12.35], [-1, 1, 3.6]),
                Digit([(-16, -46.5, -32), (-37.5, -49, -23), (-45.5, -48, -14), (-45.7, -45.4, -2.3)],
                      [9.5, 8.28, 7.1, 6.72], [-1, -.28, -.1], [9.3, 10.4], [-2.8, .26, 2.1]),
            ]

    def sculpt(self, pitch=.84):
        if self.left:
            clay = Clay((-99, -152, -103), (55, 60, 59), pitch)
            root = vec(-19, -31, -52)
        else:
            clay = Clay((-77, -159, -76), (119, 56, 49), pitch)
            root = vec(4, -26, -35.5)
        wrist, up, axis = self.wrist, self.normal, self.axis
        clay.form(wrist - axis * 12, wrist + axis * 43, 29, 21, up, 11, 32, 24)
        clay.form(wrist, root, 28, 20, up, 9, 37, 15, 1.25)
        for finger in self.digits[1:]:
            a = mix(wrist - axis * 5, finger.base, .4)
            clay.form(a, finger.base, 14, 12.7, up, 7, finger.r[0], 11.6)
            pad = finger.base + 6.4 * up
            clay.form(pad + (root - finger.base) * .59, mix(pad, finger.pip, .22),
                      10.1, 8.7, up, 4)
        if self.left:
            clay.form((-32, -83, -20.5), (-21, -25, -8.5), 17.6, 14, up, 10)
            clay.form((-36, -69, -25), (-37, -14, -46), 14.5, 14.2, up, 10)
            clay.form((-26, -50, -6.5), (-29, 0, -40), 12, 9.5, up, 8)
            clay.form((-18, -92, -27), (6, -40, -59), 13, 13, up, 9)
            clay.form((-25, -83, -16), (-1, -35, -47), 13, 12.8, up, 9)
        else:
            clay.form((53, -88, -32), (56, -24, -9), 15.5, 16.5, up, 10)
            clay.form((57, -65, -31), (13, 7, -33), 17.4, 17.3, up, 12)
            clay.form((60, -43, -19), (12, 5, -31.5), 14, 9.5, up, 10)
            clay.form((39, -87, -34), (-22, -44, -33), 14, 14, up, 9)
            clay.form((44, -78, -32), (-4, -23, -30), 22, 16.5, up, 9)
        for finger in self.digits:
            finger.sculpt(clay)
        return clay.mesh(25300)
