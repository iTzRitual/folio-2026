import numpy as np
from scipy import sparse
from scipy.sparse.linalg import factorized
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
from surface import adjacent, ease, normals, spline, unit


def weights(glove, p, f):
    samples = p - 4 * normals(p, f)
    reach = []
    bend = []
    for digit in [glove.thumb, *glove.fingers]:
        line = spline(digit, .75)
        dist, key = cKDTree(line[:, :3]).query(samples)
        reach.append(dist - line[key, 3])
        nodes = np.array(digit)[:, :3]
        ramps = []
        for j, width in zip((0, 2, 4), (19, 11, 9)):
            axis = unit(nodes[j+1] - nodes[max(0, j-1)])
            ramps.append(ease((p - nodes[j]) @ axis, -width, width))
        base, mid, tip = ramps
        mid = np.minimum(base, mid)
        tip = np.minimum(mid, tip)
        bend.extend((base - mid, mid - tip, tip))
    d = np.column_stack(reach)
    scores = np.exp(-.8 * d)
    influence = scores / (scores.sum(axis=1, keepdims=True) + .015)
    w = np.repeat(influence, 3, axis=1) * np.column_stack(bend)
    m = adjacent(p, f)
    for _ in range(10):
        w = .32*w + .68*(m @ w)
    return w


def relax(p, f, fixed, targets):
    i = f.ravel()
    j = np.roll(f, 1, axis=1).ravel()
    edge = p[i] - p[j]
    scale = 1 / np.maximum(.25, np.sum(edge*edge, axis=1))
    w = sparse.csr_matrix((scale, (i, j)), shape=(len(p), len(p)))
    lock = .014 + fixed * 5.5
    solve = factorized((sparse.diags(w.sum(axis=1).A1 + lock) - w).tocsc())
    moment = scale[:, None] * edge
    q = targets[0].copy()
    for goal in targets:
        for _ in range(10):
            deformation = np.zeros((len(p), 3, 3))
            np.add.at(deformation, i, (q[i]-q[j])[:, :, None] * moment[:, None, :])
            u, _, v = np.linalg.svd(deformation)
            u[:, :, 2] *= np.sign(np.linalg.det(u @ v))[:, None]
            r = u @ v
            rhs = goal * lock[:, None]
            np.add.at(rhs, i, .5 * np.einsum("ijk,ik->ij", r[i]+r[j], moment))
            q = solve(rhs)
        q[fixed == 1] = goal[fixed == 1]
        yield q


def articulate(p, w, digit, angles):
    nodes = np.array(digit)[:, :3]
    delta = np.zeros_like(p)
    orientation = Rotation.identity()
    joint = nodes[0]
    for j in range(3):
        origin = nodes[2*j]
        orientation *= Rotation.from_rotvec(angles[j])
        turned = orientation.apply(p - origin) + joint
        delta += (turned-p) * w[:, j, None]
        if j < 2:
            joint = joint + orientation.apply(nodes[2*j+2]-origin)
    return delta


def fit_paper(p):
    x, y, z = p.T
    compression = (.116 + .092*ease(y, 4, -7)) * ease(x, -14, 2) * ease(z, 0, 6)
    y -= y * compression
    tip = ease(x, -11.6, 3.4) * ease(z, 0, 3.7) * ease(np.abs(y), 20, 12)
    y -= (y + .4) * .235 * tip
    fingers = (z < -1) & (x > -11)
    press = ease(x, -10, 4) * ease(z, -30, -10)
    lift = 2.85 * ease(y, -14, -3) + 1.64 * ease(y, -41, -26) * ease(y, -6, -15)
    z[fingers] += (lift * press)[fingers]
    z[fingers] = -.68 - .36 * np.logaddexp(0, (-z[fingers]-.68) / .36)
    return p


def turn_wrist(p):
    pivot = np.array([3.5, 0., -.65])
    tilt = Rotation.from_euler("ZXY", [-.048, .214, .262])
    return tilt.apply(p - pivot) + pivot


def read(glove, p, w):
    q = turn_wrist(p)
    x, y, z = p.T
    thumb = ease(z, -21, 2) * ease(y, -56, -11)
    q += (p-q) * thumb[:, None]
    for i, digit in enumerate(glove.fingers):
        at = np.array(digit[-1][:3])
        near = ease(np.linalg.norm(p - at, axis=1), 32, 13)
        pad = near * ease(w[:, 3*i+4:3*i+6].sum(axis=1), .15, .81)
        shift = ((-1.6, 3.2, 0), (1.2, .8, -.12), (1.9, -1.5, -2.4))[i]
        q += (p + shift - q) * pad[:, None]
    return q


def open_palm(glove, p, w, fraction):
    rotations = np.array([
        [[-.194, -.042, .774], [-.009, .423, .09], [.165, .24, .17]],
        [[-.31, .24, .64], [.106, .295, -.004], [.044, .32, .151]],
        [[-.264, .43, .455], [-.016, .214, .027], [-.044, .355, .138]],
    ])
    q = p.copy()
    for i, digit in enumerate(glove.fingers):
        phase = fraction * (1 + (1 - fraction)*(.16 - .16*i))
        angles = rotations[i] * phase
        j = (i+1)*3
        q += articulate(p, w[:, j:j+3], digit, angles)
    return q


def fit_phone(p):
    x, y, z = p.T
    buttons = ((1, 22, 18), (-1, 27, 11), (-1, 12, 11), (-1, 44, 6))
    side = np.full(len(p), 37.8)
    for direction, at, height in buttons:
        influence = ease(abs(y-at) - .5*height, 4.2, .5) * (x*direction > 0)
        side = np.maximum(side, 37.8 + .65*influence)
    side -= 1.45 * ease(z, -.3, 6.5)
    dx = np.abs(x) - side
    dz = -z - 9.81
    h = np.clip(.5 + .5*(dx-dz)/1.82, 0, 1)
    d = dz + h*(dx-dz) + 1.82*h*(1-h)
    push = (.28 + np.hypot(d-.28, .64) - d) * .5 * ease(d, 5, 1)
    push /= h*h + (1-h)**2
    x += np.sign(x)*push*h
    z -= push*(1-h)
    return p


def squeeze(glove, p, w):
    q = p.copy()
    thumb = np.array([[-.046, .078, -.065], [.108, -.072, .172], [.1, -.152, .145]])
    q += articulate(p, w[:, :3], glove.thumb, thumb)
    for i, digit in enumerate(glove.fingers):
        angles = np.array([[0, .032, (.063, .011, -.053)[i]], [0, .016, 0], [0, .074, 0]])
        j = (i+1)*3
        q += articulate(p, w[:, j:j+3], digit, angles)
    return q


def pose(glove, p, f):
    if glove.paper:
        p = fit_paper(p)
    w = weights(glove, p, f)
    wrist = ease((p - glove.wrist) @ glove.basis[0], -35, -8)
    distal = ease(w[:, 2::3].sum(axis=1), .2, .85)
    fixed = np.maximum(wrist, distal)
    if glove.paper:
        moving = w[:, 3:].sum(axis=1)
        fixed = np.maximum(fixed, ease(moving, .48, .016))
        release = [open_palm(glove, p, w, t) for t in (.5, 1)]
        distal = (w[:, 2::3].sum(axis=1) > .84) | ((np.abs(p[:, 2]) < 3) & (p[:, 0] > -6))
        anchor = np.maximum(wrist, distal)
        target = read(glove, p, w)
        final, = relax(p, f, anchor, [target])
        return [p, *relax(p, f, fixed, release), final]
    target = squeeze(glove, p, w)
    return [fit_phone(q) for q in (p, *relax(p, f, fixed, [target]))]
