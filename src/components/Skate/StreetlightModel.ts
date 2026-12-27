import { CatmullRomCurve3, LatheGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { KLODZKO } from "@/config/skateKlodzko";

export function streetlightModel() {
  const { height, reach, radius } = KLODZKO.lighting;
  const shaft = new LatheGeometry([
    [0, 0], [radius, 0], [radius, .065], [.106, .09], [.09, .47], [.071, .54],
    [.071, .58], [.065, .59], [.046, height - .59], [.055, height - .58],
    [.055, height - .46], [0, height - .46],
  ].map(([x, y]) => new Vector2(x, y)), 12);
  const arm = new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0, height - .47, 0), new Vector3(-.06, height - .22, 0),
    new Vector3(-.24, height - .055, 0), new Vector3(-.54, height, 0),
    new Vector3(-reach, height + .075, 0),
  ]), 16, .041, 8);
  const hood = new RoundedBoxGeometry(.85, .167, .392, 3, .075).translate(-reach, height + .06, 0);
  const rim = new RoundedBoxGeometry(.765, .055, .378, 2, .026).translate(-reach, height - .02, 0);
  const parts = [shaft.toNonIndexed(), arm.toNonIndexed(), hood, rim];
  const body = mergeGeometries(parts);
  for (const part of [...parts, shaft, arm]) part.dispose();
  const lens = new RoundedBoxGeometry(.684, .094, .315, 3, .046).translate(-reach, height - .077, 0);
  return { body, lens };
}
