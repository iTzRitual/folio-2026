import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { FRONT_BOWL } from "@/config/skatePipe";
import { apronHeight, outlines } from "./alamosa";
import { bowlField } from "./bowlField";
import { apronFront, apronProfile, atDepth, bowlEdge, bowlOuter, bowlSeam, clip, H, stripBox, westRim, X, Z } from "./klodzkoPlan";
import { bowlPoint, parkFrame } from "./pipePlan";
import type { Bend, Edge, Point, Profile, Ramp } from "./course";

export function bowlStart(line: string | null) {
  if (FRONT_BOWL && line === "plaza") {
    const { x, z, yaw } = bowl.forecourt.start;
    return { x: X(x), z: Z(z), yaw };
  }
  const start = line === "entry" || line === "loop" || line === "flow" || line === "west" ? bowl.starts[line] : null;
  if (!start) return null;
  const [x, z] = bowlPoint(start.u, 0);
  return { x, z, yaw: start.yaw + parkFrame.yaw };
}

function coping(ramp: Ramp, edges: Edge[]) {
  for (const [region, outline] of outlines.entries()) {
    const path = outline.map(([u, w]) => bowlPoint(u, w));
    const [exitX, exitZ] = path.at(-1)!;
    let start = 0;
    while (start < path.length - 1) {
      const [x, z] = path[start], [nx, nz] = path[start + 1];
      const axis = Math.abs(nx - x) > Math.abs(nz - z) ? "x" : "z";
      const index = axis === "x" ? 0 : 1;
      const sign = Math.sign(path[start + 1][index] - path[start][index]);
      let end = start + 1;
      while (end + 1 < path.length) {
        const [u, w] = path[end], [a, b] = path[end + 1];
        const nearExit = Math.hypot(exitX - u, exitZ - w) < SKATE_PARK.boardLength;
        const alignment = nearExit ? Math.SQRT1_2 : .45;
        if ((path[end + 1][index] - path[end][index]) * sign < alignment * Math.hypot(u - a, w - b)) break;
        end++;
      }
      const run = path.slice(start, end + 1);
      if (sign < 0) run.reverse();
      const trace = run.map(([x, z]): Point => axis === "x" ? [x, z] : [z, x]);
      const profile = run.map((_, i): Point => {
        const [u, w] = outline[sign < 0 ? end - i : start + i];
        return [trace[i][0], H(apronHeight(u, w))];
      });
      edges.push({
        name: region === 0 ? "West Pocket" : outline[start][1] < -6 ? "North Pocket" : "Deep End",
        ramp, kind: "coping", axis, trace, profile, cross: trace[0][1],
        inside: (axis === "x" ? sign : -sign) > 0 ? 1 : -1,
      });
      start = end;
    }
  }
}

function frontBank(bend: Bend): Ramp["transition"] {
  const field = bowlField();
  const start = Z(site.depth), run = Z(bowl.apron.knee[1]) - start;
  const t = (z: number) => Math.min(1, Math.max(0, (z - start) / run));
  const count = bowl.forecourt.divisions;
  bend.rows = x => {
    const span = apronFront(x) - start;
    return Array.from({ length: count + 1 }, (_, i) => [x, start + span * i / count]);
  };
  return {
    heights: apronProfile.map(([x]) => field.height(x, apronFront(x))),
    blend: (_, z) => t(z) ** 2 * (3 - 2 * t(z)),
    crossSlope: (_, z) => -6 * t(z) * (1 - t(z)) / run,
  };
}

export function addBowl(ramps: Ramp[], edges: Edge[]) {
  const lip = H(site.hip.height), left = X(bowl.left), right = X(bowl.apron.side);
  const depths = new Set([...bowlSeam, ...bowlOuter].map(([, z]) => z));
  const profile: Profile = Array.from(depths).sort((a, b) => a - b).map(z => [z, lip]);
  const seam = (z: number) => atDepth(bowlSeam, z);
  const ramp: Ramp = {
    axis: "z", kind: "bank", bowl: true, drop: 0, finish: "deck",
    left, right, back: Z(bowl.back), front: Z(bowl.front),
    profile, base: profile.map(() => 0), field: bowlField(), bend: clip(bowlEdge, seam, "z"),
  };
  ramps.push(ramp);
  coping(ramp, edges);
  const landing: Profile = westRim.map(([, z]) => [z, lip]);
  const bend = clip(seam, z => atDepth(westRim, z), "z");
  const apron = clip(() => Z(site.depth), apronFront, "x");
  const transition = FRONT_BOWL ? frontBank(apron) : undefined;
  ramps.push({
    axis: "x", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: apronProfile, base: apronProfile.map(() => 0),
    ...stripBox(apronProfile, apron), bend: apron, transition,
  }, {
    axis: "z", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: landing, base: landing.map(() => 0),
    ...stripBox(landing, bend), bend,
  });
}
