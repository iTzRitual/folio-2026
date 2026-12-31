import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { apronHeight, outlines } from "./alamosa";
import { bowlField } from "./bowlField";
import { apronProfile, atDepth, bowlSeam, clip, deckFront, H, stripBox, westRim, X, Z } from "./klodzkoPlan";
import type { Edge, Point, Profile, Ramp } from "./course";

const { pipe, deck, join } = bowl;

export function bowlStart(line: string | null) {
  const start = line === "entry" || line === "loop" || line === "flow" || line === "west" ? bowl.starts[line] : null;
  return start && { x: X(pipe.x + start.u), z: Z(pipe.z), yaw: start.yaw };
}

function coping(ramp: Ramp, edges: Edge[]) {
  for (const [region, path] of outlines.entries()) {
    let start = 0;
    while (start < path.length - 1) {
      const [x, z] = path[start], [nx, nz] = path[start + 1];
      const axis = Math.abs(nx - x) > Math.abs(nz - z) ? "x" : "z";
      const index = axis === "x" ? 0 : 1;
      const sign = Math.sign(path[start + 1][index] - path[start][index]);
      let end = start + 1;
      while (end + 1 < path.length) {
        const [u, w] = path[end], [a, b] = path[end + 1];
        if ((path[end + 1][index] - path[end][index]) * sign < .45 * Math.hypot(u - a, w - b)) break;
        end++;
      }
      const run = path.slice(start, end + 1);
      if (sign < 0) run.reverse();
      const trace = run.map(([u, w]): Point => axis === "x" ?
        [X(pipe.x + u), Z(pipe.z + w)] : [Z(pipe.z + w), X(pipe.x + u)]);
      const profile = run.map(([u, w], i): Point => [trace[i][0], H(apronHeight(u, w))]);
      edges.push({
        name: region === 0 ? "West Pocket" : z < -6 ? "North Pocket" : "Deep End",
        ramp, kind: "coping", axis, trace, profile, cross: trace[0][1],
        inside: (axis === "x" ? sign : -sign) > 0 ? 1 : -1,
      });
      start = end;
    }
  }
}

export function addBowl(ramps: Ramp[], edges: Edge[]) {
  const lip = H(deck), left = X(bowl.left), right = X(join);
  const profile: Profile = bowlSeam.map(([, z]) => [z, lip]);
  const seam = (z: number) => atDepth(bowlSeam, z);
  const ramp: Ramp = {
    axis: "z", kind: "bank", bowl: true, drop: 0, finish: "deck",
    left, right, back: Z(0), front: Z(bowl.front),
    profile, base: profile.map(() => 0), field: bowlField(), bend: clip(() => left, seam, "z"),
  };
  ramps.push(ramp);
  coping(ramp, edges);
  const landing: Profile = westRim.map(([, z]) => [z, lip]);
  const bend = clip(seam, z => atDepth(westRim, z), "z");
  const apron = clip(() => Z(site.depth), deckFront, "x");
  ramps.push({
    axis: "x", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: apronProfile, base: apronProfile.map(() => 0),
    ...stripBox(apronProfile, apron), bend: apron,
  }, {
    axis: "z", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: landing, base: landing.map(() => 0),
    ...stripBox(landing, bend), bend,
  });
}
