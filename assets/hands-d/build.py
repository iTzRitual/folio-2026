import subprocess
import tempfile
from pathlib import Path

import numpy as np
from detail import finish, occlusion, refine
from rig import fit_phone, pose, turn_wrist
from sculpt import Glove
from surface import normals
from tailoring import cuff, flex, sleeve

here = Path(__file__).resolve().parent
destination = here.parents[1] / "public" / "glbs" / "hands-d"


def combine(glove):
    p, f = refine(glove, *glove.surface())
    p, tint = finish(glove, p, f)
    shapes = pose(glove, p, f)
    fabric = [cuff(glove), sleeve(glove)]
    indices = [f]
    colors = [tint]
    count = len(p)
    for points, faces, color in fabric:
        indices.append(faces + count)
        colors.append(color)
        count += len(points)
    f = np.concatenate(indices)
    tint = np.concatenate(colors)
    states = [np.concatenate([shape, *(part[0] for part in fabric)]) for shape in shapes]
    if glove.paper:
        states[-1][len(p):] = turn_wrist(states[0][len(p):])
        states.append(flex(glove, states[0]))
    else:
        states[1] = flex(glove, states[1])
        states[1][:len(p)] = fit_phone(states[1][:len(p)])
    shadow = occlusion(states[0], f, glove.wrist)
    if glove.paper:
        shadow = .66 * shadow + .34 * occlusion(states[2], f, glove.wrist)
    tint[:, :3] *= np.clip(1 - 1.21*shadow[:, None], .16, 1)**[.89, 1.03, 1.08]
    return states, f, tint


def export(path, states, f, tint):
    base = states[0]
    n = normals(base, f)
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "Glove"
        with source.open("wb") as stream:
            def write(data, kind="<f4"):
                stream.write(np.asarray(data, dtype=kind).tobytes())

            write([len(base), f.size, len(states)-1], "<u4")
            write(base)
            write(n)
            write(np.rint(tint*255).clip(0, 255), "u1")
            write(f, "<u4")
            for points in states[1:]:
                write(points - base)
                write(normals(points, f) - n)
        subprocess.run(["node", here.parent / "pack-grip.mjs", path, source], check=True)
    print(path.name, len(base), "vertices,", len(f), "triangles,", path.stat().st_size, "bytes")


if __name__ == "__main__":
    destination.mkdir(parents=True, exist_ok=True)
    for paper, name in [(True, "paper"), (False, "phone")]:
        export(destination / (name + ".glb"), *combine(Glove(paper)))
