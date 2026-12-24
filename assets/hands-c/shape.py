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
            w, h = self.r[i:i+2]
            distal = i == 2
            blend = 5.4 if i == 0 else 3.8
            middle = mix(a, b, .48) - dorsal * (.36 if distal else .58)
            mid = (w + h) * .5 * (.966 if distal else self.taper)
            base = w * (.956 if i else 1)
            clay.form(a, middle, base, base * .946, dorsal, blend, mid, mid * 1.014, .94)
            clay.form(middle + shaft * .4, b, mid * .978, mid * .994, dorsal,
                      2.45, h, h * (1.01 if distal else .959))
            if not distal:
                joint = b + dorsal * (h * .52)
                clay.form(joint - shaft * h, joint + shaft * (h * .79),
                          h * .75, h * .51, dorsal, 3.7)

    def coordinates(self, p):
        return (p - self.tip) @ self.frame.T


class Hand:
    def __init__(self, left):
        self.left = left
        if left:
            self.wrist, self.axis = vec(-42.25, -81, -23.5), unit(vec(-.635, -.772, .072))
            self.normal = unit(vec(.52, .33, .77))
            self.digits = [
                Digit([(-35, -56.5, -10.5), (-30.1, -28.35, 1.94), (-15.64, -11.2, 10.23), (0, 0, 10)],
                      [14.4, 12.06, 10.38, 10.1], [.19, .48, .875], [13.9, 14.15], [0, 0, 0]),
                Digit([(-45.2, -14.2, -46.6), (-30.9, 9.6, -22.8), (-8.37, 12.2, -15.6), (8.25, 4.95, -7.97)],
                      [10.8, 9.35, 8.15, 8.12], [.18, .89, .31], [11.4, 12], [23.75, 12, 4.75]),
                Digit([(-23, -18, -60), (5, -7, -38.5), (18.2, -9.1, -18), (17, -14.85, -8.12)],
                      [11.5, 9.9, 8.55, 8.28], [.91, .35, -.15], [12.4, 12.8], [27, 8, 7]),
                Digit([(-9, -29, -64), (13.5, -29.8, -38.7), (19, -32.9, -20.5), (16.5, -39.5, -8.7)],
                      [10.75, 9.36, 8.08, 7.72], [.91, .12, .36], [11.25, 12.35], [24, 9, 8]),
                Digit([(1, -46, -59), (14.2, -51.5, -38.2), (17.9, -54.4, -22.3), (14, -60.3, -10.5)],
                      [9.5, 8.28, 7.1, 6.72], [.95, -.12, .27], [9.3, 10.4], [22, 7, 7]),
            ]
        else:
            self.wrist, self.axis = vec(47.2, -91, -30.4), unit(vec(.365, -.92, .08))
            self.normal = unit(vec(.09, .12, 1))
            self.digits = [
                Digit([(54.75, -57, -21.35), (61.2, -31.4, -5.94), (55.9, -8.9, 5.48), (45.76, 7.47, 4.25)],
                      [14.35, 11.86, 10.39, 10.1], [.163, .109, .98], [13.9, 14.15], None, taper=.936),
                Digit([(10.5, 5.5, -34), (-24.4, 17.3, -27.8), (-43, 23.1, -18.9), (-48.05, 22.8, -4.7)],
                      [10.8, 9.35, 8.15, 8.12], [-.86, .32, -.48], [11.4, 12], [3, 1.65, 6]),
                Digit([(-2.2, -9, -35), (-37.5, -3.25, -26), (-49, -1.48, -10.6), (-45.48, 1.62, 4.46)],
                      [11.5, 9.9, 8.55, 8.28], [-1, .2, .28], [12.4, 12.8], [1.25, .6, 2.8]),
                Digit([(-9, -28, -35), (-39.2, -27.54, -26), (-48.1, -26.1, -10.8), (-45.3, -22.62, 1.6)],
                      [10.75, 9.36, 8.08, 7.72], [-1, .11, .13], [11.25, 12.35], [-1, 1, 3.6]),
                Digit([(-12, -46.5, -32), (-36, -49.72, -25), (-45.25, -50.8, -14.4), (-44.26, -45.15, -2.4)],
                      [9.5, 8.28, 7.1, 6.72], [-1, -.28, -.1], [9.3, 10.4], [-2.8, .26, 2.1]),
            ]

    def sculpt(self, pitch=.84):
        if self.left:
            clay = Clay((-123, -160, -103), (55, 60, 59), pitch)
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
            clay.form((-34, -74, -15.1), (-19, -20.5, -5.8), 16.2, 16.65, up, 10.9)
            clay.form((-43, -66, -28), (-45, -14, -43), 15, 13, up, 9)
            clay.form((-32, -48, -4), (-34, 8, -30), 13.3, 10.6, up, 10)
            clay.form((-34, -85, -21), (3, -39, -55), 13, 13.6, up, 8.5)
            clay.form((-32, -80, -17), (-3, -35, -45), 15, 12.6, up, 9)
        else:
            clay.form((48, -88, -25), (54.5, -20, -8), 17.45, 14.56, up, 12.8)
            clay.form((58, -65, -31), (13, 7, -33), 17.4, 17.3, up, 12)
            clay.form((60, -39, -17), (12, 5, -31.5), 14, 9.5, up, 10)
            clay.form((36, -86, -31), (-22, -44, -33), 14, 14, up, 9)
            clay.form((44, -78, -32), (-4, -23, -30), 22, 16.5, up, 9)
        for finger in self.digits:
            finger.sculpt(clay)
        return clay.mesh(25300)
