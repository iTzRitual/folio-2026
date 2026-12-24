import json
import struct
import numpy as np
from pathlib import Path
from shape import normals


class Model:
    def __init__(self):
        self.binary = bytearray()
        self.gltf = {"asset": {"version": "2.0"}, "scene": 0, "scenes": [{"nodes": []}],
                     "nodes": [], "meshes": [], "accessors": [], "bufferViews": []}

    def attribute(self, data, dtype=np.float32, normalized=False):
        data = np.ascontiguousarray(data, dtype=dtype)
        views = self.gltf["bufferViews"]
        accessors = self.gltf["accessors"]
        acc = {"bufferView": len(views), "count": len(data),
               "componentType": {np.uint8: 5121, np.uint16: 5123, np.float32: 5126}[dtype],
               "type": "SCALAR" if data.ndim == 1 else "VEC" + str(data.shape[1])}
        if normalized:
            acc["normalized"] = True
        if dtype == np.float32:
            acc.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
        accessors.append(acc)
        views.append({"buffer": 0, "byteOffset": len(self.binary), "byteLength": data.nbytes})
        self.binary.extend(data.tobytes())
        self.binary.extend(bytes(-len(self.binary) % 4))
        return len(accessors) - 1

    def mesh(self, name, p, f, colors, targets=()):
        assert len(p) < 65535
        n = normals(p, f)
        prim = {"attributes": {"POSITION": self.attribute(p), "NORMAL": self.attribute(n),
                               "COLOR_0": self.attribute(np.clip(np.round(colors * 255), 0, 255), np.uint8, True)},
                "indices": self.attribute(f.ravel(), np.uint16)}
        if targets:
            prim["targets"] = [{"POSITION": self.attribute(q - p), "NORMAL": self.attribute(normals(q, f) - n)}
                               for q in targets]
        meshes = self.gltf["meshes"]
        self.gltf["nodes"].append({"name": name, "mesh": len(meshes)})
        self.gltf["scenes"][0]["nodes"].append(len(meshes))
        meshes.append({"name": name, "primitives": [prim]})

    def save(self, path):
        self.gltf["buffers"] = [{"byteLength": len(self.binary)}]
        payload = json.dumps(self.gltf, separators=(",", ":"), allow_nan=False).encode()
        payload += b" " * (-len(payload) % 4)
        blob = struct.pack("<4sII", b"glTF", 2, 28 + len(payload) + len(self.binary))
        blob += struct.pack("<I4s", len(payload), b"JSON") + payload
        blob += struct.pack("<I4s", len(self.binary), b"BIN\0") + self.binary
        Path(path).write_bytes(blob)
