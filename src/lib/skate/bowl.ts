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
  if (FRONT_BOWL && (line === "plaza" || line === "rail" || line === "hip" || line === "lane" || line === "tunnel")) {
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
  const deck = H(plaza.height), lip = H(hip.height), run = H(bowl.forecourt.bankRun);
  const crest = X(shoulderCrest), stair = X(plaza.left), pad = X(plaza.start);
  const peak = crest + hip.exit * run;
  const wheelPatch = {
    left: cornerProfile[0][0], right: pad, back: start, front: start + rise, seam: crest, crest: start + run,
  };
  const height = (x: number) => lip + (deck - lip) * Math.max(0, x - peak) / (pad - peak);
  const crown = (x: number) => start + run * height(x) / lip;

  const scale = Math.hypot(1, hip.exit);
  const side = cornerProfile.filter(([x]) => x >= crest).map(([x, h]): Point => [x / scale, h]);
  const cuts = side.map(([u, h]): Point => [start + run * h / lip, u]);
  const mitre: Profile = [
    ...cuts.map(([z, u]): Point => [z, u * scale + (z - start) * hip.exit]),
    [start, stair], [start + run * deck / lip, pad],
  ];
  const ridge = (x: number) => atDepth(mitre, x);
  const hipEdge = (x: number) => start + (x - crest) / hip.exit;
  const wing = clip(from, x => x < peak ? hipEdge(x) : ridge(x), "x");
  wing.frame = (x, z) => ({ u: (x - (z - start) * hip.exit) / scale, dx: 1 / scale, dz: -hip.exit / scale });
  wing.rows = u => {
    const z = atDepth(cuts, u), x = u * scale;
    return [[x, start], [x + (z - start) * hip.exit, z]];
  };

  function face(profile: Profile, bend: ReturnType<typeof clip>, heights = profile.map(([, h]) => h),
    span = rise, smooth = false) {
    const t = (z: number) => Math.min(1, Math.max(0, (z - start) / span));
    ramps.push({
      axis: "x", kind: "bank", bowl: true, finish: bend === wing ? "bank" : "deck", drop: 0,
      profile, base: profile.map(() => 0),
      ...stripBox(profile, bend), bend, wheelPatch: smooth ? undefined : wheelPatch, transition: {
        heights,
        blend: (_, z) => smooth ? t(z) ** 2 * (3 - 2 * t(z)) : t(z),
        crossSlope: (_, z) => smooth ? -6 * t(z) * (1 - t(z)) / span : t(z) < 1 ? -1 / span : 0,
      },
    });
  }

  function apron(low: (x: number) => number, steps: number) {
    const bend = clip(low, apronFront, "x");
    bend.rows = x => {
      const a = low(x), b = apronFront(x);
      const row = Array.from({ length: steps + 1 }, (_, i): Point => [x, a + (start + rise - a) * i / steps]);
      row.push([x, b]);
      return row;
    };
    return bend;
  }

  face(side, wing);
  face(cornerProfile.filter(([x]) => x <= crest), clip(from, apronFront, "x"));
  face([[crest, lip], [peak, lip]], clip(hipEdge, crown, "x"));
  face([[stair, 0], [pad, deck]], clip(from, ridge, "x"));
  const bank = mitre.map(([, x]): Point => [x, 0]);
  face(bank, clip(ridge, crown, "x"), bank.map(() => lip), run);

  const field = bowlField();
  const xs = apronProfile.flatMap(([x], i) => {
    if (x < crest || x >= pad) return [];
    const width = apronProfile[i + 1][0] - x;
    const steps = Math.ceil(width / H(bowl.step / 2));
    return Array.from({ length: steps }, (_, j) => x + width * j / steps);
  });
  xs.push(peak, pad);
  xs.sort((a, b) => a - b);
  const top = xs.map(x => field.height(x, apronFront(x)));
  const shelf = xs.map((x, i): Point => {
    const h = height(x), offset = crown(x) - start;
    return [x, h + (h - top[i]) * offset / (rise - offset)];
  });
  face(shelf, apron(crown, Math.ceil(bowl.forecourt.bankRun / bowl.step)), top);

  const upper = eastBank.profile.findIndex(([, y]) => y >= deck);
  const [a, h] = eastBank.profile[upper - 1], [b, k] = eastBank.profile[upper];
  const join = a + (b - a) * (deck - h) / (k - h);
  const landing: Profile = [[pad, deck], [join, deck], ...eastBank.profile.slice(upper)];
  face(landing, apron(from, bowl.forecourt.divisions), landing.map(() => deck), rise, true);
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
