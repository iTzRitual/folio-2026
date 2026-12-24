import subprocess
import tempfile
from pathlib import Path

import numpy as np
from shape import normals


class Model:
    def __init__(self):
        self.parts = {}

    def mesh(self, name, p, f, colors, targets=()):
        n = normals(p, f)
        rgba = np.clip(np.round(colors * 255), 0, 255)
        data = bytearray()

        def write(values, dtype="<f4"):
            data.extend(np.asarray(values, dtype=dtype).tobytes())

        write([len(p), f.size, len(targets)], "<u4")
        write(p)
        write(n)
        write(rgba, "u1")
        write(f, "<u4")
        for q in targets:
            write(q - p)
            write(normals(q, f) - n)
        self.parts[name] = data

    def save(self, path):
        pack = Path(__file__).resolve().parents[1] / "pack-grip.mjs"
        with tempfile.TemporaryDirectory() as folder:
            sources = []
            for name, data in self.parts.items():
                source = Path(folder) / name
                source.write_bytes(data)
                sources.append(source)
            subprocess.run(["node", pack, path, *sources], check=True)
