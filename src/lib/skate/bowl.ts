import { SKATE_BOWL as bowl } from "@/config/skateBowl";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { SKATE_PARK } from "@/config/skatePark";
import { FRONT_BOWL } from "@/config/skatePipe";
import { apronHeight, outlines, shoulderCrest } from "./alamosa";
import { bowlField } from "./bowlField";
import { apronEnd, apronFront, apronProfile, cornerProfile, atDepth, bowlEdge, bowlOuter, bowlSeam, clip, H, stripBox, westRim, X, Z } from "./klodzkoPlan";
import { bowlPoint, parkFrame } from "./pipePlan";
import type { Edge, Point, Profile, Ramp } from "./course";

export function bowlStart(line: string | null) {
  if (FRONT_BOWL && (line === "plaza" || line === "rail" || line === "hip")) {
    const { x, z, yaw } = bowl.forecourt.starts[line];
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

function addForecourt(ramps: Ramp[], eastBank: Ramp) {
  const { plaza, hip } = site;
  const start = Z(site.depth), rise = Z(bowl.apron.knee[1]) - start;
  const from = () => start;
  const t = (z: number) => Math.min(1, Math.max(0, (z - start) / rise));
  const deck = H(plaza.height), field = bowlField();
  const top = (x: number) => field.height(x, apronFront(x));
  const crest = X(shoulderCrest), foot = X(hip.toe);
  const stair = X(plaza.left), pad = X(plaza.start);
  const diagonal = (x: number) => Math.max(0, (foot - x) / (foot - crest), (x - stair) / (pad - stair));
  const ridge = (x: number) => start + rise * diagonal(x);

  function face(profile: Profile, low: (x: number) => number, high: (x: number) => number,
    heights: number[], smooth = false) {
    const bend = clip(low, high, "x");
    const steps = smooth ? bowl.forecourt.divisions : 4;
    bend.rows = x => {
      const a = low(x), b = high(x);
      const stop = Math.min(start + rise, b);
      const row = Array.from({ length: steps + 1 }, (_, i): Point => [x, a + (stop - a) * i / steps]);
      if (high === apronFront) row.push([x, b]);
      return row;
    };
    ramps.push({
      axis: "x", kind: "bank", bowl: true, finish: "deck", drop: 0, profile, base: profile.map(() => 0),
      ...stripBox(profile, bend), bend, transition: {
        heights,
        blend: (_, z) => smooth ? t(z) ** 2 * (3 - 2 * t(z)) : t(z),
        crossSlope: (_, z) => smooth ? -6 * t(z) * (1 - t(z)) / rise : t(z) < 1 ? -1 / rise : 0,
      },
    });
  }

  face(cornerProfile, from, x => x < crest ? apronFront(x) : ridge(x),
    cornerProfile.map(([x, h]) => {
      if (x <= crest) return h;
      const fraction = diagonal(x);
      return fraction ? h + (top(x) * fraction - h) / fraction : top(x);
    }));
  const bank = apronProfile.filter(([x]) => x >= crest && x <= pad).map(([x]): Point => [x, 0]);
  face(bank, ridge, apronFront, bank.map(([x]) => top(x)));
  face([[stair, 0], [pad, deck]], from, ridge, [0, deck]);

  const upper = eastBank.profile.findIndex(([, y]) => y >= deck);
  const [a, h] = eastBank.profile[upper - 1], [b, k] = eastBank.profile[upper];
  const join = a + (b - a) * (deck - h) / (k - h);
  const landing: Profile = [[pad, deck], [join, deck], ...eastBank.profile.slice(upper)];
  face(landing, from, apronFront, landing.map(() => deck), true);
  return join;
}

export function addBowl(ramps: Ramp[], edges: Edge[], eastBank: Ramp) {
  const lip = H(site.hip.height), left = X(bowl.left), right = apronEnd;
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
  let join: number | undefined;
  if (FRONT_BOWL) join = addForecourt(ramps, eastBank);
  else {
    const apron = clip(() => Z(site.depth), apronFront, "x");
    ramps.push({
      axis: "x", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: apronProfile, base: apronProfile.map(() => 0),
      ...stripBox(apronProfile, apron), bend: apron,
    });
  }
  ramps.push({
    axis: "z", kind: "bank", bowl: true, finish: "deck", drop: 0, profile: landing, base: landing.map(() => 0),
    ...stripBox(landing, bend), bend,
  });
  return join;
}
