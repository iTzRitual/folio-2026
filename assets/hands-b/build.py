import numpy as np

from anatomy import Hand
from surface import Surface, glb, unit


def sleeve(hand):
    mesh = Surface(hand.skeleton)
    down = hand.forearm
    across = unit(hand.radial - down * np.dot(hand.radial, down))
    front = hand.facing(-down, across)
    profiles = [
        (20, 33, 27, 0, .35), (5, 33, 27, .02, .44), (1, 33.4, 27.3, .08, .74),
        (-.4, 34.4, 28.5, .15, .97), (-.6, 35.6, 29.8, .26, 1.18),
        (.5, 36.3, 30.7, .42, 1.03), (2, 36.8, 31.2, .53, 1),
        (11, 37, 31.5, .56, .96), (26, 37.7, 33, .58, .98), (39, 39, 35, .58, .91),
        (40, 39.5, 35.5, .36, 1.19), (41, 39.6, 35.6, .25, 1.18),
        (41.8, 39, 35, .17, .67), (43, 38.6, 34.9, .06, .48),
        (45, 40, 36.5, 0, .84), (49, 43.5, 40, 0, 1.04), (54, 46, 42, 0, 1.1),
        (62, 46.5, 42.5, 0, 1.03), (68, 45, 42, 0, .88), (74, 44, 41, 0, .66),
        (81, 46, 44, 0, .85), (91, 48, 47, 0, 1.05), (110, 50, 49, 0, 1),
        (126, 50, 49, 0, .95), (145, 52, 50, 0, 1), (174, 54, 51, 0, 1),
        (220, 57, 53, 0, 1), (290, 61, 58, 0, 1), (400, 64, 61, 0, 1),
    ]
    if hand.left:
        profiles.extend([(448, 66, 62, 0, .94), (507, 68, 64, 0, 1.02), (580, 72, 67, 0, 1)])
    last = []
    count = 168
    angle = np.arange(count) * 2 * np.pi / count
    for distance, width, height, pitch, light in profiles:
        if hand.left:
            lift = np.clip((65 - distance) / 40, 0, 1)
            distance -= 3.8 * lift
            width += .75 * lift
            height += .9 * lift
        fabric = min(1., max(0., (distance - 43) / 8))
        spin = angle + .0021 * distance
        rib = np.cos(angle * 42)
        roll = np.sin(angle * 3 + .7) * .81 + np.cos(angle * 5 + distance * .029) * .63
        folds = (2.1 * np.sin(angle * 5 + distance * .031) +
                 1.75 * np.sin(angle * 3 + .03 * distance + 1.7) +
                 1.8 * np.cos(angle * 4 - .018 * distance)) * fabric
        wrinkle = 4 * fabric * np.sin(angle * 2 - distance * .026)
        if hand.left and distance >= 290:
            elbow = np.exp(-((distance - 366) / 88) ** 2)
            folds += 2.8 * elbow * np.cos(angle * 3 + .037 * distance)
            wrinkle += 5.2 * elbow * np.cos(angle - .016 * distance)
        crease = pitch * rib + folds
        points = (hand.wrist + (distance + roll + wrinkle)[:, None] * down
                  + ((width + crease) * np.cos(spin))[:, None] * across
                  + ((height + crease) * np.sin(spin))[:, None] * front)
        colors = np.array([.014, .019, .032]) * light * (1 + pitch * rib * .48 + folds * .031)[:, None]
        row = [mesh.point(p, c, {"Wrist": 1}) for p, c in zip(points, colors)]
        if last:
            mesh.bridge(last, row)
        else:
            mesh.faces.append(row)
        last = row
    mesh.faces.append(last)
    return mesh.finish(False)


def build(left):
    hand = Hand(left)
    body = hand.make()
    fabric = sleeve(hand)
    glb("paper" if left else "phone", hand.skeleton, [body, fabric])
    return hand, body, fabric


if __name__ == "__main__":
    build(True)
    build(False)
