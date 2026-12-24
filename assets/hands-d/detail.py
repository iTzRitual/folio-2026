import numpy as np
from scipy.ndimage import maximum_filter
from scipy.spatial import cKDTree
from surface import adjacent, bell, ease, frame, normals, spline, unit


def occlusion(p, f, wrist):
    m = adjacent(p, f)
    n = normals(p, f)
    region = np.linalg.norm(p - wrist, axis=1) < 169
    v = p[region]
    blocked = np.zeros(len(v))
    total = np.zeros(len(v))
    count = 88
    for i in range(count):
        z = (2*i+1)/count - 1
        radius = np.sqrt(1-z*z)
        a = i * 2.39996323
        axis = np.array([radius*np.cos(a), radius*np.sin(a), z])
        d, x, y = (v @ frame(axis, (0, 0, 1)).T).T
        u = np.rint((x - x.min())*.73).astype(int)
        w = np.rint((y - y.min())*.73).astype(int)
        depth = np.full((u.max()+1, w.max()+1), -1000., np.float32)
        np.maximum.at(depth, (u, w), d)
        gap = maximum_filter(depth, size=3)[u, w] - d
        light = np.maximum(0, n[region] @ axis)
        blocked += light * ease(gap * light, 1.4, 3.8) * (1 - .63*ease(gap, 15, 66))
        total += light
    ratio = np.zeros(len(p))
    ratio[region] = blocked / np.maximum(total, 1)
    return m @ (m @ ratio)


def darts(glove, p):
    b = np.array([digit[0][:3] for digit in glove.fingers])
    axis = unit(b[1] - glove.wrist)
    back = np.cross(axis, b[0]-b[2]) * (-1 if glove.paper else 1)
    t, u, v = ((p - glove.wrist) @ frame(axis, back).T).T
    depth = np.full(len(p), -6.)
    for i in (-1, 0, 1):
        reach = 33.5 - abs(i)*5 + i
        along = t - 26 - abs(i)*3
        phase = np.clip(along / reach, 0, 1)
        center = i*(7.8 + phase*5) + 1.9*np.sin(phase*2.6) + (2 if glove.paper else -3)
        tip = phase * reach - along
        width = .91 + .99*np.sin(phase*np.pi)**.72 + .62*phase
        depth = np.maximum(depth, width - np.hypot(u-center, tip))
    return np.minimum(depth, v - 10)


def refine(glove, p, f):
    edges = np.sort(np.stack((f, np.roll(f, -1, axis=1)), axis=2).reshape(-1, 2), axis=1)
    pairs, lookup = np.unique(edges, axis=0, return_inverse=True)
    a, b = pairs.T
    mid = .5 * (p[a] + p[b])
    length = np.linalg.norm(p[b] - p[a], axis=1)
    crease = glove.thumb[5 if glove.paper else 4][:3]
    thumb = np.linalg.norm(mid - crease, axis=1) < 19
    split = ((darts(glove, mid) > -2.9) & (length > 1.23)) | (thumb & (length > 1.62))
    n = normals(p, f)
    a, b = a[split], b[split]
    d = p[b] - p[a]
    offset = np.sum(d*n[b], axis=1, keepdims=True)*n[b] - np.sum(d*n[a], axis=1, keepdims=True)*n[a]
    p2 = np.concatenate((p, mid[split] + .125*offset))
    centers = np.where(split, len(p) + np.cumsum(split) - 1, -1)[lookup].reshape(f.shape)
    refined = []
    for (a, b, c), (ab, bc, ca) in zip(f, centers):
        if max(ab, bc, ca) < 0:
            refined.append((a, b, c))
        elif min(ab, bc, ca) >= 0:
            refined.extend(((a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)))
        else:
            while ab < 0 or ca >= 0:
                a, b, c, ab, bc, ca = b, c, a, bc, ca, ab
            refined.append((a, ab, c))
            if bc < 0:
                refined.append((ab, b, c))
            else:
                refined.extend(((ab, b, bc), (ab, bc, c)))
    return p2, np.array(refined)


def crease(p, point, tangent, top, size, offset):
    u, v, h = ((p - point) @ frame(tangent, top).T).T
    line = u + offset*v + .021*v*v
    mask = ease(h, size*.38, size*.7) * ease(abs(v), size*.87, size*.4)
    mask *= ease(np.linalg.norm(p-point, axis=1), size*1.6, size*1.15)
    return mask * (bell(line/1.26) - .32*bell((line-2.65)/1.82) + .37*bell((line+2.6)/1.24))


def thumb_seam(glove, p):
    if glove.paper:
        rail = [(-56, -81, 1), (-54, -63, 8), (-50, -49, 14), (-48, -30, 18),
                (-41, -18, 22), (-32, -10, 25), (-22, -4.7, 29), (-14, .7, 27)]
    else:
        rail = [(65, -80, -12), (66, -64, -6), (68, -49, 0), (74, -32, 9),
                (73, -20, 13), (70, -9, 18)]
    line = spline(rail, .36)
    _, i = cKDTree(line).query(p)
    side = unit(np.cross(np.gradient(line, axis=0), np.array([-.53 if glove.paper else .53, .1, 1])))
    lateral = ((p-line[i])*side[i]).sum(axis=1)
    fade = ease(i/len(line), 1, .84) * ease(np.linalg.norm(p-line[i], axis=1), 10, 4)
    return (bell(lateral/1.38) - .37*bell((lateral-2.25)/1.53)) * fade


def finish(glove, p, f):
    n = normals(p, f)
    folds = np.zeros(len(p))
    for j, digit in enumerate(glove.fingers):
        curve = np.array(digit)[:, :3]
        for k in (2, 4):
            a, b, c = curve[k-1:k+2]
            tangent = c-a
            top = unit(b-a) + unit(b-c)
            folds += crease(p, b, tangent, top, digit[k][3], .16*(j-1)) * .55
            folds += crease(p, b, tangent, -top, digit[k][3], -.07) * .75
    if glove.paper:
        folds += crease(p, (-16.9,-8,16), (1,.59,-.18), (.32,.35,1), 13, .21)*.72
        folds += crease(p, (-30,-21,12), (.48,1,.54), (.7,-.34,1), 15, -.22)*.78
    else:
        folds += crease(p, (57.7,-9.6,8), (-.64,1,.18), (-.12,.28,1), 14, -.13)*.86
        folds += crease(p, (63,-29,-1), (-.2,1,.45), (1,0,1), 16, .21)*.65
    t, u, h = ((p - glove.wrist) @ glove.basis.T).T
    pucker = t + 19 + .0077*u*u - .09*u
    folds += (bell(pucker/1.9) + .57*bell((pucker+5)/1.7)) * ease(h, 11, 22) * ease(abs(u), 25, 12)
    x, y, z = p.T
    if glove.paper:
        arc = x + 23.2 + .014*(y + 43)**2 - .09*(y+43)
        thenar = ease(z, -1, 8) * ease(y, -70, -53) * ease(y, -28, -35)
        folds += thenar * (.72*bell(arc/1.95) - .34*bell((arc+3.7)/2.34))
    groove = darts(glove, p)
    welt = thumb_seam(glove, p)
    pressure = .76*folds + .72*welt + .74*ease(groove, -1.6, 1.8) - .22*bell((groove+1.6)/1.58)
    m = adjacent(p, f)
    p -= n * (.7*pressure + .3*(m @ pressure))[:, None]
    shade = (1 - .27*folds - .29*welt) * (1 - .48*ease(t, -19, -6))
    rgb = np.outer(.74*shade + .26*(m @ shade), [.869, .805, .69])
    return p, np.column_stack((rgb, .5 + np.clip(.25 + .133*groove, 0, .5)))
