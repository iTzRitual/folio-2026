import numpy as np
from surface import bell, ease, normals


def weave(glove, rows, across, closed=False):
    p, c = zip(*rows)
    p = np.concatenate(p)
    f = []
    for row in range(len(rows) if closed else len(rows)-1):
        a = row * across + np.arange(across)
        b = np.roll(a, -1)
        d = (a + across) % len(p)
        e = np.roll(d, -1)
        f.extend((np.column_stack((a, b, d)), np.column_stack((b, e, d))))
    p = glove.wrist + p @ glove.basis
    f = np.concatenate(f)
    if normals(p, f)[len(p)//2] @ glove.basis[1] < 0:
        f = f[:, ::-1].copy()
    return p, f, np.concatenate(c)


def cuff(glove):
    rows = []
    count = 144
    a = np.arange(count) * (2*np.pi / count)
    phase = 1 if glove.paper else -1
    rolling = 1.65*np.cos(2*a+.25) + .64*np.sin(3*a-.43) - phase*1.65*np.sin(a-.55)
    bunch = (1.1*np.cos(3*a+.8) + .42*np.sin(5*a) - .85*np.sin(2*a-.6) +
             .17*np.sin(9*a-.5) + .36*np.cos(7*a+.2))
    profile = (
        (6, 21, .29), (1, 21.3, .32), (-3.8, 24.7, .37), (-7.7, 27.1, .53),
        (-10, 29.5, .76), (-11.55, 32.7, .94), (-11.85, 35.1, 1),
        (-11.42, 37.6, 1), (-10.48, 39.37, 1), (-9.05, 40.94, .98),
        (-7.23, 42.06, .94), (-6.14, 42.28, .84), (-5.58, 42.02, .72),
        (-5.02, 42.46, .95), (-3.6, 43.05, 1), (-1.1, 43.64, 1),
        (2.1, 43.85, 1), (4.8, 43.59, .99), (6.2, 43.19, .97), (7.12, 42.63, .78),
        (7.79, 42.34, .68), (8.5, 42.4, .94), (9.5, 41.98, .97),
        (11.52, 40.94, .96), (13.94, 38.3, .92), (15.36, 35.13, .86),
        (15.56, 32.4, .67), (14.63, 30, .42), (12.52, 28.3, .27), (10.47, 25, .28),
    )
    for s, w, light in profile:
        radius = w + bunch * (.61 + .39 * ease(s, -7, 7))
        offset = s + rolling + .035*s*np.sin(a*3 + .8)
        x = radius * np.cos(a)
        z = radius * .845 * np.sin(a)
        tint = np.outer(light * (1 + .015*bunch), (.891, .827, .726))
        rows.append((np.column_stack((offset, x, z)), np.column_stack((tint, np.full(count, .22)))))
    p, f, c = weave(glove, rows, count, True)
    n = normals(p, f)
    stitches = 48
    index = next(j for j, (s, _, _) in enumerate(profile) if s == 7.79)
    center = index * count + np.arange(stitches)*3
    tangent = p[center+1] - np.roll(p[center+2], 1, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    along = np.cross(tangent, n[center])
    around = np.arange(6) * (np.pi/3)
    section = along[:, None, :] * np.cos(around)[None, :, None] + n[center, None, :] * np.sin(around)[None, :, None]
    loops = []
    for span, radius, height in [(-2.01, .19, -.29), (-1.68, .47, .12), (0, .51, .26), (1.68, .47, .12), (2.01, .19, -.29)]:
        origin = p[center] + tangent*span + n[center]*height - along*(.09*span)
        loops.append(origin[:, None, :] + radius*section)
    thread = np.stack(loops, axis=1).reshape(-1, 3)
    a = np.arange(len(thread)).reshape(stitches, len(loops), -1)[:, :-1]
    b = np.roll(a, -1, axis=2)
    triangles = np.stack((a, b, a+6, b, b+6, a+6), axis=3).reshape(-1, 3)
    if normals(thread, triangles)[14] @ n[center[0]] < 0:
        triangles = triangles[:, ::-1]
    twine = np.tile([.60, .433, .281, .22], (len(thread), 1))
    return np.vstack((p, thread)), np.vstack((f, triangles+len(p))), np.vstack((c, twine))


def sleeve(glove):
    rows = []
    count = 112
    a = np.arange(count) * (2*np.pi / count)
    offset = .72 if glove.paper else -1.1
    rib = np.cos(a*28)
    profile = (
        (4, 22, .27), (8, 28.5, .34), (11.4, 30.5, .43),
        (16.6, 31.65, .71), (24.5, 32.2, .92), (31, 33, .95),
        (35, 33.4, .95), (37, 33.3, .87), (38, 33, .59), (39, 33.5, .52),
        (40.4, 35.2, .65), (42.7, 37.3, .89), (46, 39.4, .94),
        (50, 41.3, .96), (54.5, 42.7, .98), (59, 43.47, .98),
        (64, 44, .98), (69, 44.6, .96), (75, 45, .97), (82, 45.7, .97),
        (90, 45.7, .99), (99, 46, 1), (109, 46.5, 1), (121, 47.5, 1),
        (135, 47.5, 1), (150, 48, 1), (170, 49.5, 1), (201, 49, 1),
        (237, 51, 1), (274, 52.3, 1), (330, 54, 1), (383, 55.8, 1),
        (445, 57, 1), (494, 59, 1), (553, 61.5, 1), (586, 62.5, 1),
    )
    for s, w, light in profile:
        narrow = ease(s, 41, 36)
        u = a + .0021*min(s, 40)
        flute = 1.33*np.cos(4*a+.011*s+offset) + .62*np.sin(7*a+.023*s) + .93*np.cos(3*a+.004*s)
        fold = s - 19*np.cos(a+offset) + 10*np.sin(3*a+.16)
        drape = (2.88*bell((fold-13)/13) - 3.5*bell((fold-56)/8) + 2.45*bell((fold-72)/13)
                 - 2*bell((fold-105)/12) + 1.45*bell((fold-132)/16))
        crease = np.cos(10*a + np.sin(.046*s+2*a) + .048*s)
        gather = ease(s, 38, 61)
        radius = (.4 + gather)*flute + .57*rib*narrow + gather*(drape + .47*crease*ease(s, 155, 89))
        x = (w + radius)*np.cos(u)
        z = (.881*w + radius)*np.sin(u)
        height = s + .73*np.cos(2*a+.4) + gather*1.58*np.sin(5*a+offset)
        shade = light * (1 + .14*rib*narrow + .04*radius)
        tint = np.outer(shade, (.0225, .036, .077, 0))
        rows.append((np.column_stack((height, x, z)), tint))
    return weave(glove, rows, count)


def flex(glove, p):
    s, x, z = ((p - glove.wrist) @ glove.basis.T).T
    taper = ease(s, -51, -5)
    pinch = bell((s-3)/17)
    tip = -.078 if glove.paper else .074
    angle = tip * taper
    h = s + 9
    reach = h*np.cos(angle) - x*np.sin(angle) - h
    width = x*np.cos(angle) + h*np.sin(angle) - x
    rise = .012*h*taper
    if glove.paper:
        reach -= 2.64*pinch
        width += .036*x*pinch
        rise += .056*z*pinch
    return p + np.column_stack((reach, width, rise)) @ glove.basis
