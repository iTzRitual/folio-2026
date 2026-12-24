from pathlib import Path
from detail import sculpt
from glb import Model
from knit import sleeve
from rig import animate, forearm
from shape import Hand


def build(path, left):
    hand = Hand(left)
    p, f, colors = sculpt(hand, *hand.sculpt())
    rest, targets = animate(hand, p, f)
    cloth, faces, tint = sleeve(hand)
    if left:
        targets.extend(forearm(hand, rest, skin=True))
    model = Model()
    model.mesh("Skin", rest, f, colors, targets)
    model.mesh("Knit", cloth, faces, tint, forearm(hand, cloth) if left else ())
    model.save(path)
    print(path.name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    output = Path(__file__).resolve().parents[2] / "public" / "glbs" / "hands-c"
    output.mkdir(parents=True, exist_ok=True)
    build(output / "paper.glb", True)
    build(output / "phone.glb", False)
