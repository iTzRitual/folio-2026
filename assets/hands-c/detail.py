import numpy as np
from scipy.ndimage import maximum_filter
from knit import LEFT_CUFF_SHIFT
from shape import bell, dot, frame, laplace, mix, norm, normals, span, step, unit, vec


def ambient(p, n):
    visibility = np.zeros(len(p))
    total = np.zeros_like(visibility)
    for i in range(72):
        z = (i + .5) / 36 - 1
        r = np.sqrt(1 - z*z)
        theta = i * 2.39996323
        ray = vec(r*np.cos(theta), r*np.sin(theta), z)
        facing = np.maximum(0, n @ ray)
        coords = p @ frame(ray, vec(0, 0, 1)).T
        depth = coords[:, 0]
        u, v = np.round((coords[:, 1:] - coords[:, 1:].min(axis=0)) * .72).astype(int).T
        buffer = np.full((u.max() + 1, v.max() + 1), -1000., np.float32)
        np.maximum.at(buffer, (u, v), depth)
        height = maximum_filter(buffer, size=3, mode="nearest")[u, v] - depth
        visibility += facing * step(height * facing, .95, 4)
        total += facing
    return visibility / np.maximum(total, 1)


def fingertip(p, digit):
    u, v, w = digit.coordinates(p).T
    r = digit.r[-1]
    width, length = digit.nail
    x = 2 * (u - .475*r) / length + 1
    y = v / (.463 * width) / np.clip(1 + .083*x, .73, 1.18)
    edge = (np.abs(x + .06*y*y)**2.5 + np.abs(y)**2.35)**.42
    back = step(w, .34*r, .72*r) * step(w, 1.28*r, 1.03*r)
    bed = back * step(edge, 1.41, .67)
    plane = r * (.89 - .144*y*y - .03*x*x) + .022*v
    p += np.outer((plane - w) * bed * .79, digit.frame[2])
    return back * step(edge, 1.115, .85) * (.79 + .18*bell(x + .24) * bell(y))


def refine(hand, p, f):
    density = np.zeros(len(p))
    for k, finger in enumerate(hand.digits):
        for j in (1, 2):
            a, b, c = finger.bones[j - 1:j + 2]
            axis = unit(unit(b - a) + unit(c - b))
            width = finger.r[j]
            mask = (abs((p - b) @ axis) < 6.1) & (norm(p - b) < 1.46 * width)
            density[mask] = 1 if k == 0 else .4
        x, y, z = finger.coordinates(p).T
        r = finger.r[-1]
        mask = (x > -1.32*r) & (x < .75*r) & (z > .3*r) & (norm(p - finger.tip) < 1.67*r)
        density[mask] = 1 if k == 0 else .55
    t, u, v = ((p - hand.wrist) @ frame(hand.axis, hand.normal).T).T
    density[(abs(t + 8) < 9) & (abs(u) < 23) & (v > 10)] = .8
    if not hand.left:
        x, y, z = p.T
        corner = (abs(abs(x) - 37.55) < 6.5) & (abs(z + 4.75) < 11.25) & (abs(y) < 82)
        density[corner] = 1
    edges = np.sort(np.stack((f, f[:, (1, 2, 0)]), axis=-1).reshape(-1, 2), axis=-1)
    pairs, index = np.unique(edges, axis=0, return_inverse=True)
    a, b = pairs.T
    need = np.maximum(density[a], density[b])
    split = (need > 0) & (norm(p[a] - p[b]) > 2.35 - need * 1.46)
    middle = np.where(split, len(p) - 1 + np.cumsum(split), -1)[index].reshape(f.shape)
    vertices = np.concatenate((p, (p[a[split]] + p[b[split]])*.5))
    faces = []
    for (a, b, c), (x, y, z) in zip(f, middle):
        code = (int(x >= 0) + int(y >= 0) + int(z >= 0))
        if code == 0:
            faces.append((a, b, c))
        elif code == 3:
            faces.extend(((a, x, z), (x, b, y), (z, y, c), (x, y, z)))
        else:
            while x < 0 or y < 0 and code == 2:
                a, b, c, x, y, z = b, c, a, y, z, x
            if code == 1:
                faces.extend(((a, x, c), (x, b, c)))
            else:
                faces.extend(((a, x, c), (x, b, y), (x, y, c)))
    return vertices, np.array(faces)


def palm(hand, p, prominence, crease, warm):
    x, y, z = p.T
    if hand.left:
        inside = step(z, -18, 1) * step(-x, 5, 15)
        u = (y + 43) / 32
        ridge = x + 23 - .28 * (y + 43)
        thenar = bell(ridge / 10.1) * bell(u * 1.54) * inside
        prominence += 2.36 * thenar
        warm += .057 * thenar
        arch = x + 15.75 + .0086*(y + 33)**2 + .08 * (y + 43)
        arch += .3*np.sin(.39*y) + .16*np.cos(.66*y)
        cut = bell(arch / 1.43) * bell(u * 1.31) * step(z, -17, -4) * step(-y, 19, 34)
        crease += .44 * cut
        prominence -= .31 * cut + .8 * bell(arch / 5.65) * bell(u*1.22) * inside
        base = step(z, -10, 3) * step(-x, 12, 21)
        tendon = x + 34.6 - .325*(y + 48) - .0013*(y + 45)**2
        cord = bell(tendon / 3.13) * bell((y + 50)/21) * base
        prominence += .87 * cord
        warm -= .055 * cord
        hollow = bell((x + 39.5 - .27*(y + 50))/6.3) * bell((y + 49)/12.6)
        prominence -= 1.05 * hollow * step(z, -9, 3)
        ridge = x + 24 - .54 * (y + 22)
        extensor = bell(ridge / 3.42) * bell((y + 22)/12.6) * step(z, 10, 17)
        prominence += .68 * extensor
        warm -= .055 * extensor
    else:
        inside = step(x, 37, 46) * step(z, -13, -2)
        ridge = x - 49 - .16 * (y + 46)
        thenar = bell(ridge / 9.3) * bell((y + 46)/20.5) * inside
        prominence += 1.49 * thenar
        warm += .048 * thenar
        arch = x - 40 + .0061 * (y + 41)**2 - .18*np.sin(y*.57)
        cut = bell(arch / 1.36) * bell((y + 40)/23) * step(z, -11, -4)
        crease += .53 * cut
        prominence -= .39 * cut + .73 * bell(arch / 4.2) * inside
        tendon = x - 62 - .08 * (y + 34)
        cord = bell(tendon / 3.8) * bell((y + 45)/18) * inside
        prominence += .82 * cord
        warm -= .048 * cord
        hollow = bell((x - 57.4)/6.7) * bell((y + 52)/12)
        prominence -= .92 * hollow * inside
        ridge = x - 59.6 + .27 * (y + 22)
        extensor = bell(ridge / 3.55) * bell((y + 20) / 13) * step(z, 5, 12)
        prominence += .61 * extensor
        warm -= .045 * extensor
    t, u, v = ((p - hand.wrist) @ frame(hand.axis, hand.normal).T).T
    sinew = bell((u + 4 + .11*t) / 3.25) + .71 * bell((u - 4.6 + .2*t) / 4.7)
    prominence += .40 * sinew * step(v, 12, 18) * bell((t + 3)/22)


def sculpt(hand, p, f):
    m = laplace(len(p), f)
    x, y, z = p.T
    if hand.left:
        mask = step(-x, 6, 18) * step(-y, 7, 21) * step(-y, 83, 69) * step(z, -26, -5)
    else:
        mask = step(x, 35, 51) * step(-y, 2, 20) * step(-y, 83, 69) * step(z, -27, -8)
    for _ in range(20):
        n = normals(p, f)
        p += n * (dot(m @ p - p, n) * mask * .45)[:, None]
    p, f = refine(hand, p, f)
    n = normals(p, f)
    x, y, z = p.T
    prominence = np.zeros(len(p))
    blood = np.zeros(len(p))
    crease = np.zeros(len(p))
    nail = np.zeros(len(p))
    warm = np.zeros(len(p))
    palm(hand, p, prominence, crease, warm)
    for k, finger in enumerate(hand.digits):
        if k:
            radial = hand.wrist + (finger.base - hand.wrist) * .08
            a = radial + (finger.base - hand.digits[2].base) * .28 - 17 * hand.normal
            b = finger.base - 10 * hand.normal
            d, t = span(p, a, b)
            tendon = bell(d / 4.65) * np.sin(t * np.pi)
            prominence += .7 * tendon
            warm -= .055 * tendon
        for j in range(1, 3):
            previous, joint, after = finger.bones[j - 1:j + 2]
            axis = unit(unit(joint - previous) + unit(after - joint))
            back = finger.up if j == 2 or not k else -hand.normal
            u, v, w = ((p - joint) @ frame(axis, back).T).T
            radius = finger.r[j]
            band = bell(norm(p - joint) / (radius*1.43))
            blood += band * (.65 if j == 2 else .53)
            slope = .038 * v + .019*v*v + .22*np.sin(v*.54 + j) + .14*np.sin(v*.85 + k)
            length = step(abs(v), radius * .82, radius * .38)
            dorsum = step(w, .34 * radius, .7 * radius)
            pad = step(-w, .45 * radius, .78 * radius)
            power = step(norm(p - joint), radius*1.62, radius*1.17) * length
            folding = (.84 * bell((u - slope - 1.15)/.85) + .66 * bell((u - slope + 1.4) / .77)
                       + .24 * bell((u - slope + 3.2) / .82))
            underskin = bell((u + slope - .1) / 1.13) + .53 * bell((u + slope - 2.55) / .85)
            wrinkle = power * (dorsum * folding + pad * underskin)
            if not k:
                wrinkle *= .49 if j == 1 else .82
                knuckle = step(w, .08*radius, .76*radius) * bell(u / 4.7) * power
                prominence += (.46 if j == 2 else .24) * knuckle
                warm += .06 * knuckle
            crease += wrinkle
            prominence -= .36 * wrinkle
        if not k:
            d, t = span(p, finger.pip, finger.dip)
            r = finger.r[1]
            middle = np.sin(np.pi*t)**2 * step(d, r*1.35, r*.98)
            prominence -= .31 * middle
        else:
            a = finger.base - 10 * hand.normal
            crown = bell(norm(p - a)/6.7)
            prominence += .94 * crown
            blood += .51 * crown
        nail += fingertip(p, finger)
        tip = norm(p - finger.tip)
        radius = finger.r[-1]
        blood += step(tip, 1.9*radius, .66*radius) * .66
        warm += step(tip, 1.35*radius, .72*radius) * .074
    t, u, v = ((p - hand.wrist) @ frame(hand.axis, hand.normal).T).T
    wrist = step(abs(u), 25, 12) * step(v, 12, 20)
    at = t + .009 * u*u - .45 * np.sin(u * .4) + .12*u
    folds = (bell((at + 8.5) / 1.24) + .47 * bell((at + 4.7) / 1.1)) * wrist
    crease += .32 * folds
    prominence -= .23 * folds
    p += n * prominence[:, None]
    offset = LEFT_CUFF_SHIFT if hand.left else 0
    compression = .088 * step(t - offset, -21 if hand.left else -14, .25) * step(t, 35, 18)
    p -= (p - hand.wrist - np.outer(t, hand.axis)) * compression[:, None]
    if hand.left:
        pad = step(x, -14, 5) * step(z, -.3, 4.4) * step(z, 24, 11) * step(abs(y), 22, 12)
        x -= .0245 * y*y * step(x, -5, 6) * pad
        y *= 1 - .206 * pad
    m = laplace(len(p), f)
    n = normals(p, f)
    occlusion = ambient(p, n)
    occlusion = m @ (m @ occlusion)
    cavity = np.maximum(0, dot(m @ p - p, n))
    noise = (.53 * np.sin(x*.45 + np.sin(z*.65)) * np.sin(y*.6 - .19*z)
             + .28 * np.sin(.62*y + .49*z) * np.cos(x*.85 - .72*z) + .19 * np.sin(.85*x - .25*z))
    freckles = np.sin(.68*x + .75 * np.cos(z*.99)) * np.sin(y*.77 + .21*z)
    flush = bell((x + 22 if hand.left else x - 54) / 14) * bell((y + 40) / 26) * step(z, -18, 8)
    scatter = .062*noise + .018*freckles + .196*blood + .065 * flush
    color = np.tile(vec(.628, .276, .175, .24), (len(p), 1))
    color[:, :3] += scatter[:, None] * vec(.38, -.21, -.073) + warm[:, None] * vec(.45, .26, .12)
    color[:, :3] += np.outer(nail, vec(.045, .071, .078))
    ao = np.clip(1 - .73 * occlusion - .39 * cavity - .226 * crease, .35, 1)
    color[:, :3] *= ao[:, None]**vec(.84, 1.07, 1.09)
    color[:, :3] *= (1 - .56 * step(t - offset, -3, 10))[:, None]
    if hand.left:
        reflected = bell((x + 11) / 15) * bell((y + 22) / 17) * step(z, -5, 8)
        color[:, :3] *= 1 + np.outer(reflected, vec(.18, .211, .206))
        shade = step(z, -5, -17) * step(y, -14, 6) * step(x, -49, -19)
        shade += .45 * step(z, 0, -13) * step(y, 17, -3) * step(y, -31, -10) * step(x, -47, -17)
        color[:, :3] *= 1 - np.outer(shade, vec(.314, .387, .36))
        contact = step(x, -8, 3) * step(z, 12, 0)
    else:
        proximity = step(abs(x), 53, 38) * step(abs(y), 90, 72)
        shade = proximity * step(z, 8, -9)
        color[:, :3] *= 1 - np.outer(shade, vec(.21, .266, .255))
        contact = proximity * step(z, -13, -2)
    color[:, :3] += np.outer(contact, vec(.049, .053, .032))
    color[:, :3] *= 1 - np.outer(step(t, -29, 1), vec(.088, .042, 0))
    color[:, 3] = mix(color[:, 3] + blood * .12 - .12 * crease, .038, nail)
    return p, f, color
