import numpy as np
from scipy.spatial.transform import Rotation
from scipy import sparse
from scipy.sparse.linalg import spsolve
from shape import dot, laplace, norm, normals, plane, rotate, span, step, unit, vec


def thumb_target(digit, tension):
    a, b, c, d = digit.bones
    tip = d + vec(-.02, -5.24, .24) * tension
    mcp = rotate(b[None, :], a, (.74, .068, -.67), tension * 9.1)[0]
    line = unit(tip - mcp)
    h = (norm(tip - mcp)**2 + norm(c - b)**2 - norm(d - c)**2) / (2 * norm(tip - mcp))
    ip = mcp + line*h + plane(line, c-b) * np.sqrt(norm(c-b)**2 - h*h)
    return np.array((a, mcp, ip, tip))


def phalanges(hand, digit, index, tension):
    if hand.left:
        axes = ((0, 0, 1), (-.62, -.13, .77), (-.78, -.31, .59),
                (-.91, -.26, .42), (-.95, -.1, .25))
        rotations = [unit(vec(*axes[index])) * angle for angle in digit.flex]
    elif index == 0:
        return thumb_target(digit, tension)
    else:
        rotations = [(vec(.15, .16, 1) if i == 0 else vec(-.32, 1, .05)) * angle
                     for i, angle in enumerate(digit.flex)]
    pose = digit.bones.copy()
    for i in (2, 1, 0):
        rotation = Rotation.from_rotvec(np.deg2rad(rotations[i] * tension))
        pose[i+1:] = rotation.apply(pose[i+1:] - pose[i]) + pose[i]
    return pose


def weights(hand, p, f):
    samples = p - 3.1 * normals(p, f)
    reach = []
    bend = []
    for digit in hand.digits:
        bones = digit.bones
        distance = []
        ramps = []
        for j, (a, b) in enumerate(zip(bones[:-1], bones[1:])):
            d, t = span(samples, a, b)
            distance.append(d - (digit.r[j] * (1 - t) + digit.r[j+1] * t))
            axis = unit(b - a)
            if j:
                axis = unit(axis + unit(a - bones[j - 1]))
            spread = (17, 9.5, 7.25)[j]
            ramps.append(step((p-a) @ axis, -spread, spread))
        reach.append(np.minimum.reduce(distance))
        mcp, pip, dip = ramps
        pip = np.minimum(pip, mcp)
        dip = np.minimum(dip, pip)
        bend.extend((mcp - pip, pip - dip, dip))
    distances = np.stack(reach, axis=1)
    affinity = np.exp(-.78 * distances)
    influence = affinity / (affinity.sum(axis=1, keepdims=True) + .05)
    influence *= step(distances, 8, 1)
    w = np.repeat(influence, 3, axis=1) * np.stack(bend, axis=1)
    m = laplace(len(p), f)
    for _ in range(7):
        w = w * .28 + (m @ w) * .72
    for i, digit in enumerate(hand.digits):
        tip = norm(p - digit.tip) / digit.r[-1]
        settle = step(tip, 2.1, 1.28) * step(influence[:, i], .62, .92)
        w *= 1 - settle[:, None]
        w[:, i*3 + 2] += settle
    w[w < 1e-4] = 0
    return w


def relax(p, f, goal, rotation):
    a = f.flatten()
    b = f[:, (1, 2, 0)].flatten()
    edges = p[a] - p[b]
    width = np.clip(norm(edges), .24, 4.4)
    weights = 1 / width**2
    gradient = np.einsum("ijk,ik->ij", (rotation[a] + rotation[b])*.5, edges)
    degree = np.bincount(a, weights, len(p))
    anchors = np.maximum(.016, np.bincount(a, width**2, len(p)) * .0012)
    anchors += .055 * step(norm(p - goal), 4.1, 0)
    matrix = sparse.diags(degree + anchors) - sparse.csr_matrix((weights, (a, b)), shape=(len(p), len(p)))
    rhs = np.zeros_like(p)
    np.add.at(rhs, a, weights[:, None] * gradient)
    rhs += anchors[:, None] * goal
    return spsolve(matrix, rhs)


def pose(hand, p, f, w, tension):
    result = p.copy()
    rotation_field = np.broadcast_to(np.eye(3), (len(p), 3, 3)).copy()
    anchor = np.zeros(len(p))
    for i, digit in enumerate(hand.digits):
        joints = phalanges(hand, digit, i, tension)
        for j in range(3):
            a, b = digit.bones[j:j+2]
            c, d = joints[j:j+2]
            old = unit(b - a)
            new = unit(d - c)
            axis = np.cross(old, new)
            angle = np.arctan2(norm(axis), dot(old, new))
            rotation = Rotation.from_rotvec(unit(axis) * angle)
            moved = rotation.apply(p-a) + c
            result += (moved - p) * w[:, i*3 + j, None]
            rotation_field += (rotation.as_matrix() - np.eye(3)) * w[:, i*3 + j, None, None]
        tip = norm(p - digit.tip) / digit.r[-1]
        anchor = np.maximum(anchor, step(tip, 2.05, 1.28) * step(w[:, i*3 + 2], .56, .96))
    surface = relax(p, f, result, rotation_field)
    result += (surface - result) * (1 - anchor[:, None])
    frozen = norm(result - p) < .0015
    result[frozen] = p[frozen]
    return result


def unpress(height, gap, transition):
    return .5 * (height + gap + np.sqrt((height - gap)**2 + transition**2))


def paper(p, hand):
    tip = hand.digits[0].tip
    patch = (p[:, 0] > -4) & (np.abs(p[:, 2]) < 1.4)
    back = np.minimum.reduce([norm(p - digit.tip) - digit.r[-1] for digit in hand.digits[1:]])
    thumb = norm(p - tip) - hand.digits[0].r[-1] < back
    side = np.where(thumb, 1, -1)
    z = p[:, 2]
    z[patch] = (unpress(z[patch] * side[patch], .2, .18) * side[patch])
    return p


def phone(p):
    x, y, z = p.T
    side = 37.61 + .13 * (x > 0) + .63 * (x < 0) * step(y, 3, 6.5) * step(y, 36, 32.5)
    h = np.clip((z + 9.5) / 9.5, 0, 1)
    nx = np.where(x < 0, -1, 1)
    bx = abs(x) - side
    bz = np.maximum(-z-9.5, z)
    radius = 1.55 + 1.94 * step(abs(z + 4.75), .68, 3.94)
    t = np.clip(.5 + .5 * (bz - bx) / radius, 0, 1)
    depth = bx * (1-t) + bz * t + radius * t * (1-t)
    push = unpress(depth, radius/4 + .145, .54) - depth
    push *= step(depth, 2.8, 1.4) * step(abs(y), 86, 79)
    push /= (1-t)**2 + t*t
    x += push * nx * (1-t)
    z += push * np.sign(h - .5) * t
    return p


def forearm(hand, points, skin=False):
    target = unit(vec(-.118, -.961, .229))
    axis = unit(np.cross(hand.axis, target))
    angle = np.arccos(dot(hand.axis, target))
    pivot = hand.wrist + 7 * hand.axis
    offset = points - pivot
    if skin:
        angle *= step(offset @ hand.axis, -26, 10)
    return [pivot + Rotation.from_rotvec(np.asarray(angle * t)[..., None] * axis).apply(offset)
            for t in (.5, 1)]


def animate(hand, p, f):
    if hand.left:
        p = paper(p, hand)
        w = weights(hand, p, f)
        return p, [pose(hand, p, f, w, t) for t in (.5, 1)]
    w = weights(hand, p, f)
    return phone(p.copy()), [phone(pose(hand, p, f, w, 1))]
