import numpy as np
from fast_simplification import simplify
from scipy import ndimage, sparse
from scipy.interpolate import CubicSpline
from skimage.measure import marching_cubes


def unit(v):
    return v / np.maximum(1e-10, np.linalg.norm(v, axis=-1, keepdims=True))


def frame(tangent, up):
    along = unit(np.asarray(tangent, float))
    side = unit(np.cross(along, up))
    return np.array([along, side, np.cross(side, along)])


def ease(x, start, end):
    t = np.clip((x - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


def bell(x):
    return np.exp(-x*x)


def normals(p, f):
    a, b, c = p[f].transpose(1, 0, 2)
    n = np.cross(b - a, c - a)
    out = np.zeros_like(p)
    for indices in f.T:
        np.add.at(out, indices, n)
    return unit(out)


def adjacent(p, f):
    i = f.ravel()
    j = np.roll(f, 1, axis=1).ravel()
    graph = sparse.csr_matrix((np.ones(len(i)), (i, j)), shape=(len(p), len(p)))
    graph += graph.T
    return sparse.diags(1 / np.maximum(graph.sum(axis=1).A1, 1)) @ graph


def smooth(p, f, passes):
    m = adjacent(p, f)
    for _ in range(passes):
        p += .59 * (m @ p - p)
        p -= .47 * (m @ p - p)
    return p


def spline(nodes, step):
    v = np.asarray(nodes, float)
    t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(v[:, :3], axis=0), axis=1))]
    return CubicSpline(t, v, bc_type="natural")(np.linspace(0, t[-1], int(np.ceil(t[-1]/step)) + 1))


class Field:
    def __init__(self, lo, hi, pitch):
        self.lo = np.asarray(lo, float)
        self.pitch = pitch
        self.axes = [np.arange(a, b, pitch, dtype=np.float32) for a, b in zip(lo, hi)]
        self.distance = np.full(tuple(map(len, self.axes)), 30, np.float32)

    def stroke(self, control, blend=8, scale=(1, 1, 1)):
        line = spline(control, 3.25).astype(np.float32)
        scale = np.asarray(scale, np.float32)
        pad = line[:, 3].max() * scale + blend + 5
        lo = line[:, :3].min(axis=0) - pad
        hi = line[:, :3].max(axis=0) + pad
        cut = tuple(slice(*axis.searchsorted([a, b])) for axis, a, b in zip(self.axes, lo, hi))
        axes = [axis[s] / k for axis, s, k in zip(self.axes, cut, scale)]
        line[:, :3] /= scale
        dist = self.distance[cut]
        sweep = np.full_like(dist, 30)
        for start, end in zip(line, line[1:]):
            margin = max(start[3], end[3]) + blend + 4
            region = tuple(slice(*axis.searchsorted([min(a, b)-margin, max(a, b)+margin]))
                           for axis, a, b in zip(axes, start, end))
            delta = np.ix_(*(axis[s] - a for axis, s, a in zip(axes, region, start)))
            d = end[:3] - start[:3]
            slope = end[3] - start[3]
            t = sum(v*h for v, h in zip(delta, d)) / (d @ d)
            radial = sum((v - t*h)**2 for v, h in zip(delta, d))
            u = np.clip(t + slope * np.sqrt(radial / max(.001, d @ d - slope*slope)) / np.linalg.norm(d), 0, 1)
            offset = np.sqrt(radial + (t - u)**2 * (d @ d)) - start[3] - u*slope
            np.minimum(sweep[region], offset, out=sweep[region])
        cross = np.maximum(0, blend - np.abs(sweep - dist))
        dist[:] = np.minimum(dist, sweep) - cross*cross/(4*blend)

    def press(self):
        x, y, z = np.ix_(*self.axes)
        a = abs(x) - 37.42
        b = -z - 9.8
        edge = np.maximum(a, b) + np.maximum(0, 3.8 - abs(a-b))**2 / 15.2
        d = self.distance
        k = 1.7 + 10 * ease(abs(x), 45, 16) + 3.5 * ease(-y, 36, 65)
        d[:] = np.maximum(d, -edge) + np.maximum(0, k - np.abs(d + edge))**2 / (4*k)

    def mesh(self, count):
        self.distance = ndimage.gaussian_filter(self.distance, 1.12 / self.pitch)
        p, f, _, _ = marching_cubes(self.distance, 0, gradient_direction="ascent",
                                    allow_degenerate=False, spacing=(self.pitch,)*3)
        p = p.astype(float) + self.lo
        p = smooth(p, f, 4)
        p, f = simplify(p, f, target_count=count, agg=5)
        if ((p - p.mean(axis=0)) * normals(p, f)).sum() < 0:
            f = f[:, ::-1].copy()
        p = smooth(p, f, 3)
        return p, f.astype(int)
