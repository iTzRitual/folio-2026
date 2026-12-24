import numpy as np
import shape
from scipy.optimize import least_squares
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import factorized
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from shape import s


def graph(v, f):
    rows, cols = f.ravel(), np.roll(f, -1, axis=1).ravel()
    weight = 1 / np.maximum(np.linalg.norm(v[rows] - v[cols], axis=1), 0.01)
    mat = coo_matrix((weight, (rows, cols)), shape=(len(v), len(v))).tocsr()
    laplace = diags(np.ravel(mat.sum(axis=1))) - mat
    return mat, laplace


def abduction(v, f):
    x, y, z = v.T
    thumb = (z > 0) & (y > -21) & (x > -15)
    base = (z < -14) | (y < -60) | (x < -51) | ((z < -0.15) & (x > -8) & (y > -29))
    _, L = graph(v, f)
    pin = np.where(thumb | base, 12, 0.00012)
    estimate = s(-19, 4, z) * s(-58, -26, y) * s(-53, -23, x)
    result = factorized((L + diags(pin)).tocsc())(np.where(thumb, 1, np.where(base, 0, estimate)) * pin)
    return np.clip(result, 0, 1)


def fold(v, a, w):
    r = -a * w
    sn, cs = np.sin(r), np.cos(r)
    x, y, z = (v - shape.hinge).T
    return np.column_stack((x * cs + z * sn, y, z * cs - x * sn)) + shape.hinge


def poses(model):
    name, v, f, _ = model
    if name not in ("Palm", "ThumbNail"):
        return model
    w = abduction(v, f) if name == "Palm" else np.ones(len(v))
    return (*model, fold(v, 0.36, w), fold(v, 0.72, w))


def relax(v, f, poses):
    x, y, z = v.T
    distal = ((x > -13) & (z > -0.15) & (y > -18)) | ((x > -4) & (z <= -0.15) & (z > -25))
    mask = (y < -81) | distal
    weights = np.where(mask, 6.0, 0.0015 + 0.026 * s(-32, 0, x) * s(-15, -21, z))
    edges, laplace = graph(v, f)
    edges = edges.tocoo()
    start, end = edges.row, edges.col
    solve = factorized((laplace + diags(weights)).tocsc())
    delta = v[start] - v[end]
    weighted = edges.data[:, None] * delta

    def fit(q):
        target = weights[:, None] * q
        r = q.copy()
        for _ in range(10):
            m = np.zeros((len(v), 3, 3))
            np.add.at(m, start, (r[start] - r[end])[:, :, None] * weighted[:, None, :])
            u, _, vt = np.linalg.svd(m)
            u[:, :, 2] *= np.sign(np.linalg.det(u @ vt))[:, None]
            rotation = u @ vt
            b = target.copy()
            np.add.at(b, start, 0.5 * np.einsum("ijk,ik->ij", rotation[start] + rotation[end], weighted))
            r = solve(b)
        r[mask] = q[mask]
        return r

    return [fit(p) for p in poses]


def profile(v, f):
    w = abduction(v, f)
    x, _, z = v.T
    dm = np.array([cKDTree(np.array(line)[:, :3]).query(v)[0] for line in shape.digits])
    index = np.argmin(dm, axis=0)
    L = graph(v, f)[1]
    hard = (x > 0) & (z < 0)
    hard |= np.min(dm, axis=0) < 11.0
    lock = (x < -33) | (z > -0.16)
    labels = np.eye(4)[index]
    labels[lock] = 0
    pin = np.where(hard, 0.95, 0.0001)
    pin[lock] = 1.25
    weights = factorized((L + diags(pin)).tocsc())(labels * pin[:, None])
    return w, weights


def rotate(v, pivot, beta):
    cs, sn = np.cos(beta), np.sin(beta)
    x, y, z = (v - pivot).T
    return np.column_stack((x * cs + z * sn, y, z * cs - x * sn)) + pivot


def spread(v, i, phase):
    pivot = np.array(shape.digits[i][0][:3])
    yaw = [0.28, 0.165, 0.075, -0.025][i]
    roll = [-0.085, -0.052, -0.014, 0.01][i]
    turn = [-0.119, -0.128, -0.12, -0.149][i]
    hinge = np.array(shape.digits[i][3][:3])
    release = [0.155, 0.132, 0.117, 0.098][i] * phase ** 2 * s(hinge[2] - 8, hinge[2] + 8, v[:, 2])
    v = rotate(v, hinge, release)
    return Rotation.from_euler("ZYX", np.array([yaw, turn, roll]) * phase).apply(v - pivot) + pivot


def arch(v, i, angles):
    line = np.array(shape.digits[i])
    base, bend = angles
    for j, fraction in [(5, 0.32), (3, 0.68)]:
        hinge = line[j, :3]
        influence = s(hinge[2] - 8, hinge[2] + 8, v[:, 2])
        v = rotate(v, hinge, bend * fraction * influence)
    return rotate(v, line[0, :3], base)


def seat(models):
    name, v, f, c, *rest = models[0]
    w, weight = profile(v, f)
    center = np.array([0.0, 0.0, 9.5])
    yaw = -0.407

    def hold(p, alpha=1):
        return rotate(p, center, yaw * alpha)

    def contact(angles, points, index, inset, depth):
        tip = hold(arch(points, index, angles))
        x, _, z = tip.T
        surface = z.max()
        return np.average(x, weights=np.exp((z - surface) * 5)) - inset, surface - depth

    result = v.copy()
    for i in range(4):
        chosen = (weight[:, i] > 0.995) & (v[:, 0] > -4) & (v[:, 2] < -0.15)
        u = v[chosen]
        depth = [-0.23, -0.27, -1.7, -10.25][i]
        inset = [6.8, 11.0, 11.5, 7.0][i]
        solution = least_squares(contact, [0.0, -0.26], args=(u, i, inset, depth))
        if not solution.success or np.linalg.norm(solution.fun) > 0.01:
            raise ValueError(f"Unreachable finger contact {i}")
        angles = solution.x
        result += weight[:, i, None] * (arch(v, i, angles) - v)
        for k, phase in enumerate([0.5, 1.0]):
            rest[k] += weight[:, i, None] * (spread(v, i, phase) - v)
        j = 2 + i
        x = models[j][1]
        models[j] = (*models[j], spread(x, i, 0.5), spread(x, i, 1.0), hold(arch(x, i, angles)))
    q = hold(result, 1 - w)
    models[0] = (name, v, f, c, *relax(v, f, [*rest, q]))
    models[1] = (*models[1], models[1][1].copy())
    models[-1] = (*models[-1], hold(models[-1][1]))
    return models


def squeeze(v):
    x, y, z = v.T
    palm = (v - shape.cuff) @ shape.axis.T
    q = v.copy()
    wrist = s(41, 6, palm[:, 1])
    angle = -0.096 * wrist
    origin = shape.cuff + shape.axis[1] * 18
    cs = np.cos(angle)
    sn = np.sin(angle)
    q[:, 0] = origin[0] + cs * (x - origin[0]) - sn * (y - origin[1])
    q[:, 1] = origin[1] + sn * (x - origin[0]) + cs * (y - origin[1])
    thumb = s(-32, -46, x) * s(-40, -9, y) * s(-14, -4, z)
    q[:, 1] -= 4.8 * thumb
    q[:, 2] -= 1.35 * thumb * s(-1, 4, z)
    q[:, 0] -= 0.6 * thumb * s(1, 6, z)
    fingers = s(14, 40, x)
    q[:, 1] += fingers * (-0.042 * (y + 6))
    q[:, 2] += fingers * (0.27 + 1.82 * s(-8, 2, z)) * s(-12, -5, z)
    q[:, 0] -= 0.66 * fingers * s(0, 5, z)
    return q


def paper():
    return seat([poses(model) for model in shape.make_hand(False)])


def phone():
    mirror = np.array([-1, 1, 1])
    return [(nm, v * mirror, f[:, ::-1], c, squeeze(v) * mirror) for nm, v, f, c in shape.make_hand(True)]
