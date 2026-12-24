import json
import struct
from pathlib import Path

import numpy as np


def unit(v):
    return v / np.maximum(1e-10, np.linalg.norm(v, axis=-1, keepdims=True))


def smooth(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def normals(vertices, triangles):
    a, b, c = vertices[triangles].transpose(1, 0, 2)
    result = np.zeros_like(vertices)
    face = np.cross(b - a, c - a)
    for indices in triangles.T:
        np.add.at(result, indices, face)
    return unit(result)


def orient(faces):
    neighbors = {}
    for i, face in enumerate(faces):
        for a, b in zip(face, face[1:] + face[:1]):
            neighbors.setdefault((min(a, b), max(a, b)), []).append((i, a > b))
    edges = [[] for _ in faces]
    for pair, links in neighbors.items():
        assert len(links) == 2, (pair, links)
        (a, flip), (b, other) = links
        edges[a].append((b, flip == other))
        edges[b].append((a, flip == other))
    seen = {0: False}
    todo = [0]
    while todo:
        a = todo.pop()
        for b, flip in edges[a]:
            if b not in seen:
                seen[b] = flip ^ seen[a]
                todo.append(b)
            else:
                assert seen[b] == flip ^ seen[a]
    assert len(seen) == len(faces)
    return [f[::-1] if seen[i] else f for i, f in enumerate(faces)]


def subdivide(points, faces):
    corners = np.array([i for f in faces for i in f])
    sizes = np.array(list(map(len, faces)))
    owners = np.repeat(np.arange(len(faces)), sizes)
    first = np.cumsum(sizes) - sizes
    following = np.arange(len(corners)) + 1
    following[first + sizes - 1] = first
    preceding = np.argsort(following)
    pairs = np.sort(np.stack([corners, corners[following]], axis=1))
    ends, ids, count = np.unique(pairs, axis=0, return_inverse=True, return_counts=True)
    ids = ids.ravel()
    assert count.min() == count.max() == 2
    centers = np.add.reduceat(points[corners], first, axis=0) / sizes[:, None]
    mid = points[ends].mean(axis=1)
    edge = mid * 2
    np.add.at(edge, ids, centers[owners])
    n = np.bincount(corners, minlength=len(points))[:, None]
    assert n.min() >= 3
    total = np.zeros_like(points)
    np.add.at(total, corners, centers[owners] + mid[ids] * 2)
    anchor = (total / n + (n - 3) * points) / n
    quads = np.stack([corners, len(points) + ids, len(points) + len(edge) + owners,
                      len(points) + ids[preceding]], axis=1)
    return np.vstack([anchor, edge * .25, centers]), quads


class Surface:
    def __init__(self, joints):
        self.joint_index = {name: i for i, name in enumerate(joints)}
        self.vertices = []
        self.faces = []

    def weights(self, points, name):
        return points[:, 8 + self.joint_index[name]]

    def point(self, p, color, weights, uv=(0, -4), nail=0):
        w = np.zeros(len(self.joint_index))
        for name, value in weights.items():
            w[self.joint_index[name]] = value
        assert abs(sum(w) - 1) < 1e-5
        self.vertices.append(np.hstack([p, color, uv, w, nail]))
        return len(self.vertices) - 1

    def bridge(self, a, b, skip=()):
        assert len(a) == len(b)
        for i in range(len(a)):
            if i not in skip:
                j = (i + 1) % len(a)
                self.faces.append([a[i], a[j], b[j], b[i]])

    def finish(self, refine=True):
        points = np.array(self.vertices)
        faces = orient(self.faces)
        if refine:
            points, faces = subdivide(points, faces)
        triangles = np.array([[f[0], f[i], f[i + 1]] for f in faces for i in range(1, len(f) - 1)])
        a, b, c = points[triangles, :3].transpose(1, 0, 2)
        volume = np.sum(a * np.cross(b, c)) / 6
        if volume < 0:
            triangles = triangles[:, ::-1]
        return points, triangles


def glb(name, skeleton, parts):
    attributes = np.concatenate([p for p, _ in parts])
    triangles = []
    offset = 0
    for p, t in parts:
        triangles.append(t + offset)
        offset += len(p)
    faces = np.vstack(triangles)
    vertices = attributes[:, :3]
    normal = normals(vertices, faces)
    weights = attributes[:, 8:-1]
    joints = np.argsort(-weights, axis=1)[:, :4]
    amount = np.take_along_axis(weights, joints, axis=1)
    amount /= amount.sum(axis=1, keepdims=True)
    amount = np.rint(amount * 255).astype(int)
    amount[:, 0] += 255 - amount.sum(axis=1)
    assert amount.min() >= 0 and len(vertices) < 65535
    nodes = [{"name": name, "mesh": 0, "skin": 0}]
    data = bytearray()
    document = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0, 1]}],
        "nodes": nodes,
        "meshes": [],
        "skins": [],
        "buffers": [],
        "bufferViews": [],
        "accessors": [],
    }

    def pack(array, dtype, kind, normalized=False, bounds=False):
        a = np.ascontiguousarray(array, dtype)
        view = {"buffer": 0, "byteOffset": len(data), "byteLength": a.nbytes}
        if dtype == np.int8 and kind == "VEC3":
            a = np.pad(a, [(0, 0), (0, 1)])
            view.update({"byteStride": 4, "byteLength": a.nbytes})
        data.extend(a.tobytes())
        data.extend(bytes(-len(data) % 4))
        component = {np.float32: 5126, np.uint8: 5121, np.uint16: 5123, np.int8: 5120}[dtype]
        accessor = {"bufferView": len(document["bufferViews"]), "componentType": component,
                    "count": len(a), "type": kind}
        if normalized:
            accessor["normalized"] = True
        if bounds:
            accessor.update({"min": a.min(axis=0).tolist(), "max": a.max(axis=0).tolist()})
        document["bufferViews"].append(view)
        document["accessors"].append(accessor)
        return len(document["accessors"]) - 1

    inverse = []
    for i, (bone, (parent, joint)) in enumerate(skeleton.items()):
        origin = np.array(joint)
        matrix = np.identity(4)
        matrix[3, :3] = -origin
        inverse.append(matrix)
        if parent:
            nodes[list(skeleton).index(parent) + 1].setdefault("children", []).append(i + 1)
            origin = origin - skeleton[parent][1]
        nodes.append({"name": bone, "translation": origin.tolist()})
    document["skins"].append({"joints": list(range(1, len(nodes))), "skeleton": 1,
                              "inverseBindMatrices": pack(inverse, np.float32, "MAT4")})
    rgba = np.c_[np.clip(np.rint(attributes[:, 3:6] * 255), 0, 255), np.rint(attributes[:, -1] * 255)]
    document["meshes"].append({"name": name, "primitives": [{
        "attributes": {
            "POSITION": pack(vertices, np.float32, "VEC3", bounds=True),
            "NORMAL": pack(np.rint(normal * 127), np.int8, "VEC3", True),
            "COLOR_0": pack(rgba, np.uint8, "VEC4", True),
            "TEXCOORD_0": pack(attributes[:, 6:8], np.float32, "VEC2"),
            "JOINTS_0": pack(joints, np.uint8, "VEC4"),
            "WEIGHTS_0": pack(amount, np.uint8, "VEC4", True),
        },
        "indices": pack(faces.ravel(), np.uint16, "SCALAR"),
    }]})
    document["extensionsUsed"] = ["KHR_mesh_quantization"]
    document["extensionsRequired"] = ["KHR_mesh_quantization"]
    document["buffers"].append({"byteLength": len(data)})
    info = json.dumps(document, separators=(",", ":")).encode()
    info += b" " * (-len(info) % 4)
    header = struct.pack("<4sIII4s", b"glTF", 2, len(data) + len(info) + 28, len(info), b"JSON")
    binary = struct.pack("<I4s", len(data), b"BIN\0")
    path = Path(__file__).resolve().parents[2] / "public" / "glbs" / "hands-b" / (name + ".glb")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(header + info + binary + data)
    print(f"{name} • {len(vertices)} vertices • {len(faces)} triangles • {path.stat().st_size} bytes")
