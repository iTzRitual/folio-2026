import subprocess
import tempfile
from pathlib import Path

import numpy as np
import poses
from shape import normal

here = Path(__file__).resolve().parent
assets = here.parents[1] / "public" / "glbs" / "hands-a"


def export(path, parts):
    count = len(parts[0]) - 4
    vertices, faces, colors = [], [], []
    states = [[] for _ in range(count)]
    start = 0
    for name, points, indices, tint, *motion in parts:
        tag = {"Cuff": 0, "Palm": 0.5}.get(name, 1)
        colors.append(np.column_stack((tint, np.full(len(tint), tag))))
        vertices.append(points)
        faces.append(indices + start)
        start += len(points)
        keys = [points] * (count - len(motion)) + motion
        for state, key in zip(states, keys):
            state.append(key)
    positions = np.concatenate(vertices)
    indices = np.concatenate(faces)
    normals = normal(positions, indices)
    rgba = np.rint(np.concatenate(colors) * 255).clip(0, 255)
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "Grip"
        with source.open("wb") as stream:

            def write(data, kind="<f4"):
                stream.write(np.asarray(data, dtype=kind).tobytes())

            write([len(positions), indices.size, count], "<u4")
            write(positions)
            write(normals)
            write(rgba, "u1")
            write(indices, "<u4")
            for state in states:
                points = np.concatenate(state)
                write(points - positions)
                write(normal(points, indices) - normals)
        subprocess.run(["node", here.parent / "pack-grip.mjs", path, source], check=True)


if __name__ == "__main__":
    assets.mkdir(parents=True, exist_ok=True)
    export(assets / "paper.glb", poses.paper())
    export(assets / "phone.glb", poses.phone())
