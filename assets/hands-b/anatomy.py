import numpy as np
from scipy import sparse
from scipy.interpolate import CubicSpline
from scipy.ndimage import maximum_filter

from surface import Surface, normals, smooth, unit


digits = ("Little", "Ring", "Middle", "Index")
bones = ("MCP", "PIP", "DIP")
skin = np.array([.78, .35, .218])
flush = np.array([.882, .316, .207])
palm = np.array([.86, .406, .283])


def mix(a, b, t):
    return a + (b - a) * t


def bell(x):
    return np.exp(-x * x)


def step(start, end, value):
    return smooth((value - start) / (end - start))


def path(base, lengths, flexion, lateral):
    pitch = np.deg2rad(flexion)
    yaw = np.deg2rad(lateral)
    steps = np.column_stack([np.sin(pitch) * np.cos(yaw), np.cos(pitch) * np.cos(yaw), np.sin(yaw)])
    return np.array(base) + np.vstack([np.zeros(3), np.cumsum(steps * np.array(lengths)[:, None], axis=0)])


class Hand:
    def __init__(self, left):
        self.left = left
        if left:
            self.wrist = np.array([-45, -96, -40.])
            self.forearm = unit(np.array([-.31, -.94, -.13]))
            self.radial = np.array([0., 0, 1])
            self.forward = np.array([0., 1, 0])
            self.thumb = np.array([[-24., -60, -11], [-24.5, -36, 7], [-12, -16.2, 13], [7.6, 2.4, 6.8]])
            self.fingers = [
                path([-25, -24, -79], [31, 19, 20], [20, 68, 107], [-3, -1, 0]),
                path([-29, -16, -60], [39, 24, 22], [21, 67, 106], [-1, 0, 1]),
                path([-31, -12, -39.5], [42, 26, 23], [21, 66, 104], [1, 2, 2]),
                path([-26, -17.5, -18.3], [39, 23, 22], [23, 68, 106], [5, 6, 6]),
            ]
        else:
            self.wrist = np.array([40., -87, -35])
            self.forearm = unit(np.array([.51, -.86, -.03]))
            self.radial = unit(np.array([.54, .84, 0]))
            self.forward = unit(np.array([-.84, .54, 0]))
            self.thumb = np.array([[47., -63, -16], [49.45, -36, 2.7], [48.1, -13.1, 7.3], [41.25, 3.5, .6]])
            self.fingers = [
                np.array([[-9., -52, -28], [-33, -50, -20.6], [-47.4, -49, -14.2], [-44., -48, 5]]),
                np.array([[-5., -32, -31], [-35, -29, -21.5], [-50.77, -28, -12.9], [-43.77, -27, 10.1]]),
                np.array([[4., -13.6, -32], [-31, -8, -21.6], [-51.72, -6, -13.61], [-43.76, -5., 11.6]]),
                np.array([[17., 5, -29], [-16, 14, -20.6], [-41.8, 18, -20.65], [-51.4, 20, 2.4]]),
            ]
        self.palmar = self.facing(self.forward, self.radial)
        self.skeleton = {"Palm": (None, self.wrist), "Wrist": ("Palm", self.wrist)}
        for name, points in zip((*digits, "Thumb"), (*self.fingers, self.thumb)):
            parent = "Palm"
            for joint, point in zip(bones if name != "Thumb" else ("CMC", "MCP", "IP"), points):
                self.skeleton[name + joint] = (parent, point)
                parent = name + joint
        self.mesh = Surface(self.skeleton)

    def facing(self, tangent, radial):
        return unit(np.cross(tangent, radial) * (1 if self.left else -1))

    def make(self):
        webs, thumb = self.hand()
        for i, web in enumerate(webs):
            self.digit(web, self.fingers[i], i)
        self.digit(thumb, self.thumb, 4)
        self.blend_joints()
        vertices, faces = self.mesh.finish()
        manicure(vertices, faces)
        if self.left:
            self.thumb_weights(vertices, faces)
        else:
            n = unit(np.array([1., 0, .86]))
            signed = (vertices[:, :3] - [37.55, 0, 0]) @ n
            pressure = .42 * np.logaddexp(0, (.225 - signed) / .42) * step(.05, .52, self.mesh.weights(vertices, "ThumbIP"))
            vertices[:, :3] += pressure[:, None] * n
        self.shade(vertices, faces)
        return vertices, faces

    def thumb_weights(self, vertices, faces):
        a, b = faces.ravel(), np.roll(faces, -1, axis=1).ravel()
        distance = np.linalg.norm(vertices[a, :3] - vertices[b, :3], axis=1)
        links = sparse.csr_matrix(((.3 + distance) ** -2, (a, b)))
        diffusion = sparse.diags(1 / links.sum(axis=1).A.ravel()) @ links
        palm_weight = self.mesh.weights(vertices, "Palm")
        thenar = self.mesh.weights(vertices, "ThumbCMC")
        start = thenar + self.mesh.weights(vertices, "ThumbMCP") + self.mesh.weights(vertices, "ThumbIP")
        influence = start.copy()
        for _ in range(340):
            influence = .25 * influence + .75 * (diffusion @ influence)
        field = np.clip((influence - .025) / .875, 0, 1)
        shift = np.clip(mix(field, smooth(field), .25) - start, -thenar, palm_weight)
        thenar += shift
        palm_weight -= shift

    def shade(self, vertices, faces):
        p = vertices[:, :3]
        n = normals(p, faces)
        shadow = np.zeros(len(p))
        count = 72
        for i in range(count):
            z = (i + .5) * 2 / count - 1
            r = np.sqrt(1 - z * z)
            a = i * np.pi * (3 - np.sqrt(5))
            view = np.array([r * np.cos(a), r * np.sin(a), z])
            u = np.array([-np.sin(a), np.cos(a), 0])
            v = np.cross(view, u)
            x, y = np.floor(p @ np.stack([u, v], axis=1) / 2.1).astype(int).T
            x, y = x - x.min(), y - y.min()
            depth = p @ view
            surface = np.full((x.max() + 1, y.max() + 1), -np.inf)
            np.maximum.at(surface, (x, y), depth)
            dz = maximum_filter(surface, 3)[x, y] - depth
            facing = np.maximum(0, n @ view)
            shadow += facing * step(3., 9., dz * facing) * step(68., 18., dz)
        shadow *= 4 / count
        if not self.left:
            gap = np.maximum.reduce([abs(p[:, 0]) - 37.5, abs(p[:, 1]) - 77, abs(p[:, 2] + 4.75) - 4.75])
            shadow += .41 * np.exp(-gap / 5.2)
        vertices[:, 3:6] *= 1 - shadow[:, None] * np.array([.42, .53, .59])

    def blend_joints(self):
        points = np.array(self.mesh.vertices)
        edge = np.array([(a, b) for f in self.mesh.faces for a, b in zip(f, f[1:] + f[:1])])
        a, b = np.concatenate([edge, edge[:, ::-1]]).T
        degree = np.bincount(a)
        factor = np.clip(self.mesh.weights(points, "ThumbCMC") * 3, 0, 1)
        for _ in range(3):
            factor = np.maximum(factor, np.bincount(a, factor[b]) / degree * 1.3)
        knuckle = self.mesh.weights(points, "ThumbMCP")
        wrist = self.mesh.weights(points, "Wrist")
        factor = np.clip(factor * (1 - knuckle) * (1 - wrist), 0, 1)
        p = points[:, :3].copy()
        if not self.left:
            arc = np.zeros(len(p))
            for i, joints in enumerate(self.fingers):
                radius = np.linalg.norm(p - joints[0], axis=1)
                arc = np.maximum(arc, step(35, 10, radius) * (.93 if i == 3 else .47))
            factor = np.maximum(factor, arc * step(-15, -24, p[:, 2]))
        for _ in range(8):
            adjacent = np.column_stack([np.bincount(a, x[b]) / degree for x in p.T])
            p += .56 * factor[:, None] * (adjacent - p)
        for q, smoothed in zip(self.mesh.vertices, p):
            q[:3] = smoothed

    def hand(self):
        line = np.array([p[0] for p in self.fingers])
        reach = unit(np.vstack([p[1] - p[0] for p in self.fingers]))
        across = CubicSpline(np.arange(4) + .5, line, bc_type="natural")
        along = CubicSpline(np.arange(4) + .5, reach, bc_type="natural")
        sections = [
            (-.17, 30, 21.8, 0), (-.07, 30, 21.7, 0), (.02, 30, 21.5, .04),
            (.08, 30.5, 21.5, .12), (.16, 32, 21.8, .22), (.25, 34, 21.2, .32),
            (.36, 36, 19.5, .47), (.49, 38, 19, .62), (.62, 39.5, 18, .77),
            (.75, 40, 16.7, .87), (.85, 40, 15.6, .94), (.94, 40, 14.5, .98),
            (1, 40, 13.9, 1), (1.07, 40, 12.7, 1), (1.14, 40, 11.6, 1),
        ]
        arm = unit(self.radial - self.forearm * np.dot(self.radial, self.forearm))
        half_span = np.linalg.norm(across(4.) - across(0.)) / 2
        rows = []
        start, stop = (5, 9) if self.left else (2, 6)
        low, high = (17, 21) if self.left else (15, 19)
        for row, (t, width, thick, shape) in enumerate(sections):
            ring = []
            side_axis = unit(mix(arm, self.radial, step(.04, .6, t)))
            for j in range(40):
                if start < row < stop and low < j < high:
                    ring.append(None)
                    continue
                side = abs(j - 20) / 10 - 1
                u = -np.clip(side * 1.25, -1, 1)
                v = np.clip(min(j, 20 - j) / 2 if j < 20 else max(20 - j, j - 40) / 2, -1, 1)
                edge = abs(v)
                arc = abs(u) ** 4
                s = u * (1 - (.245 - .155 * shape) * edge ** 2 * arc)
                a = 2 + 2 * s
                outline = across(a) + self.radial * s * (width - half_span)
                base = self.wrist + side_axis * s * width + self.forearm * max(0, -t) * 80
                center = mix(base, outline, np.clip(t, 0, 1))
                if t > 1:
                    center += along(a) * (t - 1) * (80 if self.left else 59)
                depth = v * thick * (1 - arc * (.31 - .16 * shape))
                side_pad = bell((u - .61) / .42) * bell((t - .47) / .33)
                heel = bell((u + .66) / .4) * bell((t - .44) / .4)
                crest = .5 - .5 * np.cos(2 * np.pi * a)
                vein = .5 - .5 * np.cos(np.pi * 2 * (a + .21 * np.sin(t * 6 + a)))
                if v > 0:
                    depth += v * (side_pad * 6.5 + heel * 3.3 - 3.6 * bell(u / .47) * bell((t - .65) / .35)
                                  + 1.1 * crest * bell((t - 1.04) / .14))
                else:
                    depth += v * ((2 * crest - .8) * bell((t - 1) / .155)
                                  + .9 * vein * bell((t - .68) / .3))
                if self.left:
                    center[0] -= 2 * bell((t - .64) / .36)
                else:
                    center[2] -= 4.1 * bell((t - .57) / .35)
                orientation = unit(mix(self.palmar, self.facing(along(a), self.radial), step(.78, 1.25, t)))
                point = center + orientation * depth
                color = mix(skin, palm, max(0, v) * .74)
                color = mix(color, flush, .43 * crest * bell((t - .99) / .18))
                color *= 1 - .25 * step(.04, -.12, t) - .07 * (1 - crest) * step(.89, 1.14, t)
                finger = np.clip(a - .5, 0, 3)
                nearest = min(2, int(finger))
                share = step(.06, .94, finger - nearest)
                weight = .88 * step(.735, 1.278, t)
                wrist = step(.26, -.022, t)
                weights = {"Palm": 1 - weight - wrist, "Wrist": wrist,
                           digits[nearest] + "MCP": weight * (1 - share), digits[nearest + 1] + "MCP": weight * share}
                if low - 1 <= j <= high + 1 and start - 1 <= row <= stop + 1:
                    cmc = .53 * (1 - wrist) * bell((t - .49) / .24) * bell((j - 17) / 3)
                    weights["Palm"] -= cmc
                    weights["ThumbCMC"] = cmc
                ring.append(self.mesh.point(point, color, weights))
            if rows:
                self.mesh.bridge(rows[-1], ring, range(low, high) if start < row <= stop else ())
            else:
                self.mesh.faces.append(ring)
            rows.append(ring)
        span = rows[-1]
        bridges = [[span[i % 40] for i in range(-2, 3)]]
        for j in range(1, 4):
            near = span[38 - 4 * j]
            far = span[2 + 4 * j]
            web = [near]
            for k in range(1, 4):
                point = mix(self.mesh.vertices[near][:3], self.mesh.vertices[far][:3], k / 4)
                point -= along(j) * (1.8 if k == 2 else 1.2)
                web.append(self.mesh.point(point, skin * .78,
                                           {"Palm": .44, digits[j - 1] + "MCP": .28, digits[j] + "MCP": .28}))
            bridges.append(web + [far])
        bridges.append([span[i] for i in range(22, 17, -1)])
        roots = []
        for j in range(4):
            row = bridges[j][2:] + span[3 + j * 4:6 + j * 4] + bridges[j + 1][::-1]
            row += span[35 - j * 4:38 - j * 4] + bridges[j][:2]
            roots.append(row)
        rim = rows[start][low:high] + [rows[k][high] for k in range(start, stop)]
        rim += rows[stop][high:low:-1] + [rows[k][low] for k in range(stop, start, -1)]
        return roots, rim

    def digit(self, seam, points, index):
        thumb = index == 4
        name = "Thumb" if thumb else digits[index]
        labels = ("ThumbCMC", "ThumbMCP", "ThumbIP") if thumb else [name + b for b in bones]
        size = (7.5, 8.65, 9.1, 8.85, 10.45)[index]
        lengths = np.linalg.norm(np.diff(points, axis=0), axis=1)
        axes = unit(np.diff(points, axis=0))
        knuckle, last, end = lengths.cumsum()
        spread = np.arccos(np.clip(np.sum(axes[1:] * axes[:-1], axis=1), -1, 1))
        widths = np.maximum(7., (size * 1.15 + 1) * np.tan(.5 * spread))
        width, tip_width = widths
        pinch = self.left and not thumb
        if pinch:
            width = min(13, lengths[1] * .57)
            tip_width = min(9, lengths[1] * .39)
        if width + tip_width > lengths[1] - .5:
            width = max(3, lengths[1] - tip_width - .5)
        if thumb:
            nail = np.array([-.12, .48, .85] if self.left else [.3, .46, .84])
            axis = unit(np.cross(axes[-1], nail)) * (1 if self.left else -1)
        else:
            axis = self.radial if self.left else unit(np.array([axes[0, 1], -axes[0, 0], 0]))

        def at(t):
            for i, (joint, w, theta) in enumerate(((knuckle, width, spread[0]), (last, tip_width, spread[1]))):
                if t < joint - w:
                    return points[i + 1] + axes[i] * (t - joint), axes[i]
                if t <= joint + w:
                    u = axes[i]
                    v = unit(axes[i + 1] - u * np.dot(u, axes[i + 1]))
                    r = w / np.tan(.5 * theta)
                    a = theta * (.5 + (t - joint) / (2 * w))
                    return (points[i + 1] + (r * np.sin(a) - w) * u + r * (1 - np.cos(a)) * v,
                            np.cos(a) * u + np.sin(a) * v)
            return points[-1] + axes[-1] * (t - end), axes[-1]

        start = knuckle - 7 if thumb else (16 if self.left or index < 3 else 18.5)
        loops = [start, knuckle - width, knuckle - 4.7, knuckle - 2.4, knuckle - .95, knuckle,
                 knuckle + 1.4, knuckle + 3.2, knuckle + 5.3, knuckle + width,
                 last - tip_width, last - 5, last - 3, last - 1.25, last, last + 1.35, last + 3.4,
                 last + 5.4, end - 14, end - 11.5, end - 9, end - 6, end - 4, end - 2.6,
                 end - 1.5, end - .72, end - .22]
        steps = [start]
        for distance in sorted(loops):
            gap = distance - steps[-1]
            if gap > .46:
                steps.extend(np.linspace(steps[-1], distance, int(np.ceil(gap / 5)) + 1)[1:])
        angle = np.arange(16) * np.pi / 8
        side = -np.cos(angle)
        front = np.sin(angle)
        back = np.maximum(0, -front)
        pad = np.maximum(0, front)
        nail_length = (11, 12.6, 13.5, 12.8, 15.1)[index]
        shaft = np.sign(side) * np.abs(side) ** .91
        plane = np.sign(front) * np.abs(front) ** .87
        for row, t in enumerate(steps):
            center, tangent = at(t)
            v = self.facing(tangent, axis)
            u = unit(np.cross(v, tangent)) * (1 if self.left else -1)
            if pinch:
                swivel = (.055, -.02, -.11, -.23)[index] * step(start, end - 9, t)
                u, v = u * np.cos(swivel) + v * np.sin(swivel), v * np.cos(swivel) - u * np.sin(swivel)
            dp, dd, dt = t - knuckle, t - last, end - t
            middle = step(-10, 10, dp)
            distal = step(-9, 7, dd)
            first = 1 - step(start, knuckle, t)
            base = 1.05 - .096 * middle - .096 * distal + (.19 if thumb else .086) * first
            joint = .085 * bell(dp / 4.2) + .061 * bell(dd / 3.6)
            bulb = bell((dt - 8.6) / 5.7)
            fold = (bell((dp + .4) / 1.15) + .41 * bell((dp - 2.4) / 1.1) +
                    .72 * bell((dd - .18) / 1.12))
            dorsal = (.5 * bell((dp - 2.8) / 1.15) + .6 * bell((dp + 2.35) / 1.2) +
                      .45 * bell((dd + 1.4) / 1.12))
            cap = (1 - min(1., max(0., 1 - dt / (.85 * size))) ** 2) ** .49
            lateral = shaft * size * (base + joint + .082 * bulb) * cap
            height = plane * size * (base + .048 * bulb + back * joint + .03) * cap
            height += (.107 * pad * bulb - .063 * back * distal - .105 * pad ** 2 * fold +
                       .046 * back * dorsal + .065 * back * distal * bulb) * size * cap
            height += .075 * size * step(8., 0, dt)
            vertex = center + lateral[:, None] * u + height[:, None] * v
            nail_u = side / (.728 if thumb else .68)
            nail_v = 1 + (2.9 - dt) * 2 / nail_length - 4.1 * step(-.2, .41, front)
            blend = min(19, lengths[0] * .5) if pinch else 10
            a = step(-blend, blend, dp)
            root = 1 - step(2, 28, t) if not thumb else 0.
            b = (step(-12, 12, dd) if pinch else step(-10, 10, dd)) * (1 - root)
            weights = {"Palm": root, labels[0]: (1 - root) * (1 - a),
                       labels[1]: (1 - root) * a - b, labels[2]: b}
            colors = mix(skin, flush, .43 * distal + .46 * joint * 10 + .14 * bulb)
            colors = mix(colors, palm, .51 * pad[:, None])
            occlusion = 1 - .18 * pad ** 2 * fold - .13 * back * dorsal - .12 * first
            colors *= occlusion[:, None]
            if thumb and row == 0:
                seam = self.thenar(seam, vertex)
            loop = [self.mesh.point(vertex[k], colors[k], weights, [nail_u[k], nail_v[k]],
                                    float(front[k] < -.25 and dt > 1.8)) for k in range(16)]
            self.mesh.bridge(seam, loop)
            seam = loop
        self.mesh.faces.append(seam)

    def thenar(self, rim, target):
        boundary = np.array([self.mesh.vertices[i][:3] for i in rim])
        ways = [np.roll(np.arange(16)[::sign], n) for sign in (-1, 1) for n in range(16)]
        best = min(ways, key=lambda ids: np.sum((boundary[ids] - target) ** 2))
        seam = [rim[i] for i in best]
        for t in (.23, .48, .73):
            ring = []
            for j, k in enumerate(best):
                p = mix(boundary[k], target[j], t)
                q = p - mix(boundary.mean(axis=0), target.mean(axis=0), t)
                bulge = np.sin(np.pi * t)
                p += bulge * (unit(q) * 2.8 + (np.array([.7, -2, 1.7]) if self.left else np.array([2, -3, 0])))
                skin_tone = mix(skin, palm, .38) * (1 - .18 * max(0, unit(q)[1]))
                ring.append(self.mesh.point(p, skin_tone, {"Palm": .56 * (1 - t), "ThumbCMC": .44 + .56 * t}))
            self.mesh.bridge(seam, ring)
            seam = ring
        return seam


def manicure(vertices, faces):
    x, y = vertices[:, 6:8].T
    qx = np.abs(x) - (.46 + .072 * y)
    qy = np.abs(y) - .54
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - .46
    lift = .44 * step(.16, -.09, d) - .35 * bell((d - .14) / .19)
    vertices[:, :3] += normals(vertices[:, :3], faces) * (lift * vertices[:, -1])[:, None]
