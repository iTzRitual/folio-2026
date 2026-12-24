import numpy as np
from shape import frame, step, vec

LEFT_CUFF_SHIFT = 8


def sleeve(hand):
    length, across, up = frame(hand.axis, hand.normal)
    count = 176
    a = np.arange(count) * (np.pi * 2 / count)
    t = []
    f = []
    tint = []
    phases = .85 if hand.left else -.75
    ribs = count // 4
    warp = .57*np.cos(4*a + phases) + .32*np.sin(7*a) - .81*np.sin(a - phases)

    def course(s, w, h, rib, light, twist=0, gather=0):
        loops = len(t)
        theta = a + .017*np.sin(3*a + phases) + .009*np.sin(7*a - .07*s) + twist
        longitudinal = a * 4 + phases - .026*s + .2*np.sin(a*6)
        fold = np.sin(.161*s + 3.2*np.sin(a + phases) - .54*np.sin(3*a))
        fluting = .4*np.cos(a*7 - .029*s + phases) + .85*np.sin(longitudinal) + .28*np.cos(a*11 + .045*s)
        ripple = rib * np.cos(a * ribs)
        radius = ripple + gather * (.64*fluting + .76*fold + .16*np.sin(2.1*fold))
        height = s + warp + .38 * rib * np.cos(a*ribs + .4) + gather * np.sin(a * 2 - .3)*.65
        radius += np.sin(2*a - .15*s) * .45
        x = (w + radius) * np.cos(theta)
        z = (h + radius) * np.sin(theta)
        offset = 3 + LEFT_CUFF_SHIFT * step(s, 96, 35) if hand.left else .4
        center = hand.wrist + offset * length
        t.append(center + np.outer(height, length) + np.outer(x, across) + np.outer(z, up))
        brightness = light * (1 + .26*ripple) * (1 + .056*radius)
        brightness *= 1 + .078*np.sin(13*theta + .058*s)
        tint.append(np.outer(brightness, vec(.0178, .0245, .042, 0)))
        if loops:
            start = (loops - 1) * count
            for i in range(count):
                j = start + i
                k = start + (i + 1) % count
                f.extend(((j, k, j+count), (k, k+count, j+count)))

    rows = ((5, 25, 18, 0, .28), (.8, 29, 21, .11, .38), (-.4, 31, 23.2, .28, .71),
            (-.55, 33, 25.2, .58, 1.09), (.85, 34, 26.1, .71, 1.17),
            (2.1, 34.2, 26.3, .72, .94), (3.4, 34, 26.2, .65, .83),
            (5.4, 34.1, 26.3, .74, .96), (12, 34.8, 27.1, .79, 1),
            (21, 35.6, 28, .84, 1.01), (27, 35.8, 28.9, .82, 1.02),
            (31.7, 36.2, 29.5, .75, .94), (33.4, 36.3, 29.7, .61, .76),
            (34.1, 36.6, 30, .31, .51), (34.9, 37, 30.1, .08, .42),
            (35.4, 37.6, 30.5, 0, .69), (36.2, 37.8, 30.7, 0, .85))
    for s, w, h, rib, light in rows:
        course(s, w, h, rib, light, twist=.0014*s)
    fabric = ((37.1, 38.3, 31, .56, .3), (38.8, 39.4, 32, .67, .7), (41, 41.8, 34, .82, 1.55),
              (45, 44.8, 37, .88, 2.56), (51, 46, 39, .87, 3.15), (57, 46.4, 39.4, .84, 3.95),
              (62, 46.5, 40, .78, 4.21), (67, 46.5, 40, .81, 4.35), (73, 47, 41, .96, 4.38),
              (81, 48, 41.6, .96, 4.8), (89, 49, 42, .94, 4.6), (97, 49, 42, .78, 4.3),
              (104, 49, 43, .73, 4.3), (113, 50, 44, .8, 4.32), (121, 51, 45, .85, 4.38),
              (134, 52, 46, .84, 3.7), (148, 53, 46, .82, 3.1), (174, 54, 46, .82, 2.6),
              (215, 54, 47, .81, 2.1), (275, 56, 49, .81, 1.9))
    if hand.left:
        fabric += ((316, 58, 51, .84, 3.8), (375, 60, 53, .76, 3.1), (409, 63, 55, .81, 3.4),
                   (484, 67, 59, .82, 2.1), (605, 70, 64, .79, 1.3))
    else:
        fabric += ((375, 60, 53, .78, 1.1),)
    for s, w, h, light, gather in fabric:
        course(s, w, h, 0, light, twist=.045, gather=gather)
    return np.concatenate(t), np.array(f), np.concatenate(tint)
