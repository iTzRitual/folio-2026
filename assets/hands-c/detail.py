import numpy as np
from scipy.ndimage import maximum_filter
from knit import LEFT_CUFF_SHIFT
from shape import bell, dot, frame, laplace, mix, norm, normals, span, step, unit, vec

NAIL_SIDES = 48
NAIL_PROFILE = ((.12, .26), (.41, .255), (.65, .25), (.79, .235), (.88, .22),
                (.94, .195), (.982, .148), (1, .014), (.983, -.33), (.92, -1.32))
NAIL_VERTICES = NAIL_SIDES * len(NAIL_PROFILE)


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


def nail_shape(digit):
    width, length = digit.nail
    return digit.r[-1] * .53 - length*.5, length*.5, width*.466


def nail_height(digit, x, y):
    _, _, w = nail_shape(digit)
    r = digit.r[-1]
    return r * (.866 - .18*(y/w)**2 - .023*(y/w)**4 - .06*(x/r + .31)**2) + .038*y


def nail_plate(digit):
    offset, length, width = nail_shape(digit)
    rings = []
    colors = []
    faces = []
    sides = NAIL_SIDES
    a = np.arange(sides) * (np.pi * 2 / sides)
    x = np.sign(np.cos(a)) * np.abs(np.cos(a))**.755
    y = np.sign(np.sin(a)) * np.abs(np.sin(a))**.755
    for ring, (fraction, lift) in enumerate(NAIL_PROFILE):
        u = offset + length * fraction * x
        v = width * fraction * y * (1 + .068 * x)
        z = nail_height(digit, u, v) + lift
        rings.append(digit.tip + np.stack((u, v, z), axis=1) @ digit.frame)
        bed = np.tile(vec(.675, .3, .226, .67), (sides, 1))
        bed[:, 1] += .022 * (1 - fraction)
        bed[:, 2] += .017 * (1 - fraction)
        crescent = step((u - offset) / length + .34 * (v / width)**2, -.66, -.86)
        bed = mix(bed, vec(.78, .461, .336, .76), crescent[:, None] * .62)
        free = step((u - offset) / length + .16 * (v / width)**2 + .009*np.sin(v*1.6), .86, .953)
        bed = mix(bed, vec(.867, .625, .47, .66), free[:, None] * .86)
        bed[:, :3] *= (1 - step(fraction, .86, 1) * (1 - free) * .22)[:, None]
        if ring == 8:
            bed[:, :3] *= .83
        if ring == 9:
            bed[:, :3] *= .43
        colors.append(bed)
        for i in range(sides):
            if ring:
                a0 = ring*sides + i
                b = ring*sides + (i + 1) % sides
                faces.extend(((a0 - sides, a0, b), (a0 - sides, b, b - sides)))
            elif 0 < i < sides - 1:
                faces.append((0, i, i+1))
    return np.concatenate(rings), np.array(faces), np.concatenate(colors)


def add_nails(hand, p, f, tint):
    v, triangles, colors = [p], [f], [tint]
    count = len(p)
    for digit in hand.digits:
        tips, faces, albedo = nail_plate(digit)
        v.append(tips)
        triangles.append(faces + count)
        colors.append(albedo)
        count += len(tips)
    return np.concatenate(v), np.concatenate(triangles), np.concatenate(colors)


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


def sculpt(hand, p, f):
    if hand.left:
        m = laplace(len(p), f)
        x, y, z = p.T
        dorsal = step(-x, 12, 26) * step(z, 3, 19)
        knuckle = dorsal * bell((y + 9) / 10)
        bridge = dorsal * bell((y + 21) / 10)
        thenar = bell((x + 15) / 21) * bell((y + 36) / 24) * step(z, -8, 6) * step(-x, 2, 17)
        ridge = step(-x, 21, 33) * bell((y + 36) / 16) * step(z, -6, 9)
        p += np.outer(knuckle, vec(1.85, -1.2, -1.7)) + np.outer(thenar, vec(1.4, -.5, 1.6))
        p += np.outer(ridge, vec(2.1, 0, -.45)) + np.outer(bridge, vec(-1.25, 0, .66))
        mask = step(-x, 7, 17) * step(-y, 10, 22) * step(-y, 83, 72) * step(z, -21, -6)
        for _ in range(24):
            n = normals(p, f)
            p += n * (dot(m @ p - p, n) * mask * .45)[:, None]
    p, f = refine(hand, p, f)
    if hand.left:
        tip = hand.digits[0].tip
        p[:, 1] *= 1 - .088 * step(norm(p - tip), 18, 10) * step(p[:, 2], 1, 5)
    n = normals(p, f)
    x, y, z = p.T
    prominence = np.zeros(len(p))
    blood = np.zeros(len(p))
    crease = np.zeros(len(p))
    keratin = np.zeros(len(p))
    warm = np.zeros(len(p))
    for k, finger in enumerate(hand.digits):
        if k:
            radial = hand.wrist + (finger.base - hand.wrist) * .08
            a = radial + (finger.base - hand.digits[2].base) * .28 - 17 * hand.normal
            b = finger.base - 10 * hand.normal
            d, t = span(p, a, b)
            tendon = bell(d / 4.65) * np.sin(t * np.pi)
            prominence += .88 * tendon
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
            if hand.left and k == 0 and j == 1:
                wrinkle *= .52
            crease += wrinkle
            prominence -= (.46 if k == 0 else .34) * wrinkle
        u, v, w = finger.coordinates(p).T
        off, length, width = nail_shape(finger)
        r = finger.r[-1]
        taper = 1 + .068 * np.clip((u - off) / length, -1, 1)
        radius = ((abs(u - off) / length)**2.66 + (abs(v) / (width * taper))**2.66)**(1 / 2.66)
        surface = step(w, 1.4*r, 1.08*r)
        influence = step(w, .12*r, .58*r) * step(radius, 1.37, .98) * surface
        bed = nail_height(finger, u, v)
        rim = bell((radius - 1.1) / .085) * step(u, .52*r, .03*r)
        cuticle = bell((radius - 1.025)/.07) * step(w, .25*r, .5*r) * surface
        finger_mask = step(w, .34*r, .7*r) * surface
        height = (bed - .42 - w) * influence + rim * finger_mask * .29
        p += height[:, None] * finger.frame[2]
        blood += step(norm(p - finger.tip), 1.9*r, .66*r) * .72
        warm += step(norm(p - finger.tip), 1.35*r, .72*r) * .105
        crease += cuticle*.91
        keratin += rim * finger_mask
    t, u, v = ((p - hand.wrist) @ frame(hand.axis, hand.normal).T).T
    wrist = step(abs(u), 25, 12) * step(v, 12, 20)
    at = t + .009 * u*u - .45 * np.sin(u * .4) + .12*u
    folds = (bell((at + 8.5) / 1.24) + .47 * bell((at + 4.7) / 1.1)) * wrist
    crease += .47 * folds
    prominence -= .4 * folds
    p += n * prominence[:, None]
    offset = LEFT_CUFF_SHIFT if hand.left else 0
    compression = .088 * step(t - offset, -21 if hand.left else -14, .25) * step(t, 35, 18)
    p -= (p - hand.wrist - np.outer(t, hand.axis)) * compression[:, None]
    m = laplace(len(p), f)
    n = normals(p, f)
    occlusion = ambient(p, n)
    occlusion = m @ (m @ occlusion)
    cavity = np.maximum(0, dot(m @ p - p, n))
    noise = (.53 * np.sin(x*.45 + np.sin(z*.65)) * np.sin(y*.6 - .19*z)
             + .28 * np.sin(.62*y + .49*z) * np.cos(x*.85 - .72*z) + .19 * np.sin(.85*x - .25*z))
    scatter = .034*noise + .14*blood
    color = np.tile(vec(.65, .275, .179, .015), (len(p), 1))
    color[:, :3] += (scatter[:, None] * vec(.38, -.23, -.084) + warm[:, None] * vec(.45, .26, .12)
                      + keratin[:, None] * vec(.045, .032, .027))
    ao = np.clip(1 - .84 * occlusion - .43 * cavity - .22 * crease, .18, 1)
    color[:, :3] *= ao[:, None]**vec(.81, 1.07, 1.11)
    color[:, :3] *= (1 - .56 * step(t - offset, -3, 10))[:, None]
    if hand.left:
        flush = bell((x + 12) / 17) * bell((y + 27) / 19) * step(z, -4, 9)
        color[:, :3] *= 1 + np.outer(flush, vec(.39, .44, .41))
    color[:, 3] += np.clip(.11 * blood - .23 * crease, 0, .13)
    return add_nails(hand, p, f, color)
