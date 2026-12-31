import { BoxGeometry, CatmullRomCurve3, LatheGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BOWL_LIGHTING } from "@/config/bowlLighting";
import { bowlLanterns } from "@/lib/skate/bowlLanterns";

const { height, reach, offset, tilt } = BOWL_LIGHTING;

export function bowlLanternModel() {
  const post = new LatheGeometry([
    [0, -.01], [.15, -.01], [.15, .043], [.109, .068], [.1, .47], [.079, .54],
    [.079, .59], [.069, .6], [.05, height - .65], [.06, height - .64],
    [.06, height - .49], [0, height - .49],
  ].map(([x, y]) => new Vector2(x, y)), 12);
  const arm = new TubeGeometry(new CatmullRomCurve3([
    new Vector3(0, height - .51, 0), new Vector3(.075, height - .26, 0),
    new Vector3(.31, height - .08, 0), new Vector3(.72, height, 0),
    new Vector3(reach - .27, height + .123, 0),
  ]), 12, .047, 8);
  const hood = new RoundedBoxGeometry(.97, .175, .453, 2, .08).translate(0, .183, 0);
  const rim = new RoundedBoxGeometry(.88, .055, .445, 1, .026).translate(0, .074, 0);
  const glass = new RoundedBoxGeometry(.79, .114, .383, 2, .055);
  for (const part of [hood, rim, glass]) part.rotateZ(tilt).translate(reach, height, 0);
  const fixture = mergeGeometries([post.toNonIndexed(), arm.toNonIndexed(), hood, rim]);
  const shelf = new BoxGeometry(offset + .19, .08, .39).translate((offset - .17) / 2, -.045, 0);
  const plate = new BoxGeometry(.06, .56, .42).translate(offset - .02, -.29, 0);
  const braces = [-.125, .125].map(z => new BoxGeometry(Math.hypot(offset + .06, .42), .054, .05)
    .rotateZ(-Math.atan2(.42, offset + .06)).translate((offset - .1) / 2, -.28, z));
  const bracket = mergeGeometries([shelf, plate, ...braces]);
  const body = mergeGeometries(bowlLanterns.flatMap(({ x, z, yaw, mount }) => [
    fixture.clone().rotateY(yaw).translate(x, 0, z),
    bracket.toNonIndexed().rotateY(mount).translate(x, 0, z),
  ]));
  const lens = mergeGeometries(bowlLanterns.map(({ x, z, yaw }) => glass.clone().rotateY(yaw).translate(x, 0, z)));
  return { body, lens };
}
