import { SKATE_PARK } from "@/config/skatePark";
import { SKATE_BOWL } from "@/config/skateBowl";
import { FRONT_BOWL } from "@/config/skatePipe";
import { KLODZKO as site } from "@/config/skateKlodzko";
import { addBowl } from "./bowl";
import { edgeClearance, klodzkoEdges } from "./klodzkoEdges";
import { pipeBank } from "./pipeBank";
import { atDepth, clip, east, gallery, galleryStrips, H, join, megaLip, mini, nitroStrip, onBowlReturn, outline, pipe, radialBump, returnWall, streetlights, stripBox, west, westRim, X, Z } from "./klodzkoPlan";
import { profileHeight, profileSegment } from "./course";
import type { Bend, Course, Edge, PlanPoint, Point, Profile, Rail, Ramp } from "./course";

const { depth, unit, origin, end, hip, dome, roller, pyramid, plaza, mega, halfpipe } = site;
const { deckEnd } = site.alcove;
const { stairs, hubba, quarter, ledge, block } = plaza;
const { sin, cos, PI } = Math;

function samples(count: number, at: (t: number) => Point) {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

function roundPlazaExit(face: Profile, upperArc: Profile, turn: Profile, exitHeight: number) {
  const { foot, crest } = plaza;
  const end = profileSegment(turn, crest + quarter.rollIn) + 1;
  const [cut, cutHeight] = turn[end];
  const [a, u] = turn[end - 1], [b, v] = turn[end + 1];
  const approach = exitHeight / (crest - foot);
  const tangent = (v - u) / (b - a);
  const run = cut - crest;
  const mean = (cutHeight - exitHeight) / run;
  const power = (tangent - approach) / (tangent - mean);
  const roll = upperArc.flatMap(([z, y], i): Point[] => {
    if (i > end) return [[z, y]];
    const from = i ? upperArc[i - 1][0] : crest;
    const steps = Math.ceil((z - from) / run * site.blendSegments * 4);
    return samples(steps, t => {
      const at = from + (z - from) * t;
      return [at, profileHeight(face, at)];
    }).slice(1);
  });
  const rounded = roll.map(([z]): Point => {
    if (z >= cut) return [z, profileHeight(turn, z)];
    const d = z - crest;
    return [z, exitHeight + tangent * d - (tangent - mean) * run * (1 - (1 - d / run) ** power)];
  });
  return { roll, rounded };
}

function arc(start: number, run: number, height: number, angle = Math.min(PI * .497, 2 * Math.atan2(height, run))) {
  return samples(48, t => [start + run * sin(angle * t) / sin(angle), height * (1 - cos(angle * t)) / (1 - cos(angle))]);
}

function rollIn(toe: Profile, { run, height, entry, lip }: typeof end.channel | typeof end.bank): Profile {
  const [start, base] = toe.at(-1)!, [previous, low] = toe.at(-2)!;
  const grade = (base - low) / (start - previous);
  const length = end.toe + run - start;
  const rise = length * entry, fall = run * lip;
  const slope = (height - base - grade * rise / 2) / (length - (rise + fall) / 2);
  const face = samples(32, t => {
    const u = length * t;
    const y = u < rise ? base + grade * u + (slope - grade) * u * u / (2 * rise)
      : u > length - fall ? height - slope * (length - u) ** 2 / (2 * fall)
        : base + grade * rise / 2 + slope * (u - rise / 2);
    return [start + u, y];
  });
  return [...toe, ...face.slice(1), [deckEnd, height]];
}

function flat(a: number, b: number, height: number): Profile {
  return [[a, height], [b, height]];
}

function pipeCurve(side: 1 | -1) {
  const { floor, radius, height, segments } = halfpipe;
  const toe = side > 0 ? pipe.rightToe : pipe.leftToe;
  const turn = PI / 2 - PI / segments;
  const curve = samples(segments, t => [toe + side * radius * sin(t * turn), floor + radius * (1 - cos(t * turn))]);
  curve.push([side > 0 ? pipe.east : halfpipe.left, height]);
  return side > 0 ? curve : curve.reverse();
}

function shoulderBlend(z: number) {
  const t = Math.max(0, Math.min(1, (z - Z(halfpipe.front)) / H(mega.foot - halfpipe.front)));
  return t * t * (3 - 2 * t);
}

function shoulderProfile(high: Profile, low: Profile) {
  const stations = [...new Set([...high, ...low].map(([x]) => x))].sort((a, b) => a - b);
  const profile = stations.map((x): Point => [x, profileHeight(high, x)]);
  const heights = stations.map(x => H(x <= low[0][0] ? 0 : profileHeight(low, x)));
  const bend = clip(() => Z(halfpipe.front), () => Z(mega.foot), "x");
  bend.rows = x => samples(halfpipe.shoulder, t => [x, Z(halfpipe.front + t * (mega.foot - halfpipe.front))]);
  return { profile, bend, heights };
}

function scale(p: Profile, axis: Ramp["axis"] | "local") {
  const coordinate = axis === "local" ? H : axis === "x" ? X : Z;
  return p.map(([u, h]): Point => [coordinate(u), H(h)]);
}

function fence(name: string, z: number, p: Profile, posts: number, base: number, bars = 3, width = .052): Rail {
  const profile = scale(p, "x");
  const [x1, y] = profile[0], [x2] = profile.at(-1)!;
  return { name, x1, x2, y, z1: Z(z), z2: Z(z), base: H(base), profile, width: H(width), posts, bars };
}

export function createKlodzko(): Course {
  const ramps: Ramp[] = [], edges: Edge[] = [];
  const ledges = klodzkoEdges();
  function add(drop: number, finish: Ramp["finish"], axis: Ramp["axis"], profile: Profile, min: number, max: number,
    options: { rim?: Ramp["rim"]; bend?: Bend; local?: boolean; quarter?: boolean; base?: number } = {}) {
    const { rim, bend } = options;
    const curve = scale(profile, options.local ? "local" : axis);
    const start = curve[0][0], stop = curve.at(-1)![0];
    const box = bend ? stripBox(curve, bend) : axis === "x"
      ? { left: start, right: stop, back: Z(min), front: Z(max) }
      : { left: X(min), right: X(max), back: start, front: stop };
    const ramp: Ramp = { ...box, axis, kind: options.quarter ? "quarter" : "bank", drop,
      profile: curve, base: curve.map(() => options.base ?? 0), finish, rim, bend };
    ramps.push(ramp);
    return ramp;
  }
  function edge(name: string, ramp: Ramp, inside: 1 | -1, profile = ramp.profile) {
    const { axis, left, right, back, front } = ramp;
    const cross = axis === "x" ? inside === 1 ? back : front : inside === 1 ? left : right;
    edges.push({ name, ramp, axis, inside, cross, profile, kind: "edge" });
  }
  function contour(name: string, ramp: Ramp, inside: 1 | -1, path: readonly PlanPoint[], kind: Edge["kind"]) {
    const trace = path.map(([x, z]): Point => [z, x]);
    const profile = trace.map(([z]): Point => [z, ramp.profile.at(-1)![1]]);
    edges.push({ name, ramp, axis: "z", cross: trace[0][1], trace, profile, inside, kind });
  }
  function coping(name: string, ramp: Ramp) {
    const first = ramp.profile[0], last = ramp.profile.at(-1)!;
    const inside = first[1] > last[1] ? 1 : -1;
    const [cross, y] = inside === 1 ? first : last;
    const axis = ramp.axis === "x" ? "z" : "x";
    edges.push({ name, axis, inside, ramp, cross, kind: "coping",
      profile: axis === "x" ? flat(ramp.left, ramp.right, y) : flat(ramp.back, ramp.front, y) });
  }

  function plazaJoint(left: number, right: number, from: Profile, to: Profile, curved: boolean) {
    const ramp = add(3, "bank", "z", from, left, right, { quarter: curved });
    const span = ramp.right - ramp.left;
    const position = (x: number) => Math.max(0, Math.min(1, (x - ramp.left) / span));
    const bend = clip(() => ramp.left, () => ramp.right, "z");
    bend.rows = z => samples(site.blendSegments, t => [ramp.left + span * t, z]);
    ramp.bend = bend;
    ramp.transition = {
      heights: to.map(([, y]) => H(y)),
      blend(_, __, x) {
        const t = position(x);
        return t * t * (3 - 2 * t);
      },
      crossSlope(x) {
        const t = position(x);
        return 6 * t * (1 - t) / span;
      },
    };
    return ramp;
  }

  const [mouth, exit] = hip.pocket;
  const westSweep = (from: number | null, to: number | null, start = 0, stop: number = hip.run) =>
    ({ bend: west.sweep(start, stop, from, to, depth), local: true });
  const pocket = add(0, "bank", "x", arc(0, hip.run, hip.height, hip.arc), 0, depth,
    { bend: west.sweep(0, hip.run, null, mouth, depth, 16), local: true });
  pocket.transition = {
    heights: pocket.profile.map(([u]) => {
      const t = u / H(hip.run);
      return H(hip.height) * t * t * (2 - t);
    }),
    blend({ u, dz }, z) {
      const crest = z + (H(hip.run) - u) * dz;
      const t = Math.max(0, Math.min(1, (crest - origin.z) / H(hip.mellowAt)));
      return t * t * (3 - 2 * t);
    },
  };
  contour("Pocket Coping", pocket, 1, west.sweep(0, hip.run, null, hip.copingEnd, depth).rows(H(hip.run)), "coping");
  const returning = add(0, "bank", "x", returnWall, 0, depth, westSweep(exit, null));
  ledges.side("Pocket Entry", pocket, 1, pocket.profile.filter(([u, h], i, p) =>
    !i || h - p[i - 1][1] <= (u - p[i - 1][0]) * Math.hypot(1, hip.entry)));
  ledges.add("Pocket Lip", pocket, 1, [west.last(hip.run, hip.copingEnd), west.last(hip.run, hip.pad[0] - edgeClearance / unit)]);
  const beforePad = ([u]: Point) => u <= H(hip.run) - edgeClearance;
  ledges.side("Pocket Cut", pocket, -1, pocket.profile.filter(beforePad));
  ledges.side("Pocket Cut", returning, 1, returning.profile.filter(beforePad));
  add(0, "bank", "x", arc(hip.inset, hip.run - hip.inset, hip.height), 0, depth, westSweep(mouth, exit, hip.inset));
  const crestPath = west.sweep(0, hip.run, null, null, depth).rows(H(hip.run));
  const stations = new Set([...westRim, ...crestPath].map(([, z]) => (z - origin.z) / unit));
  const lip = Array.from(stations).sort((a, b) => a - b).filter((z, i, zs) => !i || z - zs[i - 1] > 1e-6);
  const pocketDeck = add(0, "deck", "z", lip.map(z => [z, hip.height]), 0, hip.toe, {
    bend: clip(v => atDepth(westRim, v), v => X(west.at(hip.run, (v - origin.z) / unit)), "z"),
  });
  ledges.end("Pocket Deck", pocketDeck, 1, SKATE_PARK.desk.left + SKATE_PARK.desk.sideBevel + edgeClearance);
  const padEnd = hip.run + hip.padDepth;
  const returnPad = add(4, "deck", "x", flat(hip.run, padEnd, hip.height + hip.padRise), 0, depth,
    { ...westSweep(...hip.pad, hip.run, padEnd), rim: "block" });
  contour("Corner Ledge", returnPad, -1, returnPad.bend!.rows(H(hip.run)), "edge");
  contour("Corner Ledge", returnPad, 1, returnPad.bend!.rows(H(padEnd)), "edge");
  for (const inside of [1, -1] as const) ledges.side("Corner Return", returnPad, inside);

  const endCurve = arc(0, end.run, end.height);
  const hipEnd = add(1, "bank", "x", endCurve, 0, join, { bend: east.sweep(0, end.run, null, null, join), local: true });
  const tallCurve = arc(end.toe, end.run, end.height);
  const tall = add(1, "bank", "x", tallCurve, join, end.width, { quarter: true });
  const { rear: pipeBack, wall: rearWall, leftToe, rightToe } = pipe;
  const { front: mouthZ, floor } = halfpipe;
  const eastCurve = pipeCurve(1);
  const first = add(1, "bank", "x", pipeCurve(-1), pipeBack, mouthZ, { quarter: true });
  const second = add(1, "bank", "x", eastCurve, pipeBack, mouthZ, { quarter: true });
  const bed = add(1, "bank", "x", flat(leftToe, rightToe, floor), pipeBack, mouthZ);
  first.halfpipe = second.halfpipe = bed.halfpipe = true;
  coping("West Vert", first);
  coping("East Vert", second);
  const apron = add(1, "deck", "x", flat(pipe.west, halfpipe.left, halfpipe.height), pipeBack, mouthZ);
  ledges.end("Vert Deck", apron, 1, site.bounds.back + edgeClearance);
  ledges.side("Vert Return", apron, -1);
  ledges.side("Vert Cut", first, -1, first.profile.filter(([x, h], i, p) =>
    i && p[i - 1][1] - h <= x - p[i - 1][0]));
  const short = arc(mini.toe, end.run, end.height);
  const wing = shoulderProfile(eastCurve, short);
  const shoulder = add(1, "bank", "x", wing.profile, mouthZ, mega.foot, { bend: wing.bend });
  shoulder.halfpipe = true;
  shoulder.transition = { heights: wing.heights, blend: (_, z) => shoulderBlend(z) };
  const taper = samples(halfpipe.shoulder, t => {
    const z = mouthZ + t * (mega.foot - mouthZ);
    return [z, halfpipe.height + (end.height - halfpipe.height) * shoulderBlend(Z(z))];
  });
  const support = mega.left - site.gallery.web;
  add(1, "deck", "z", flat(pipeBack, mouthZ, halfpipe.height), pipe.east, support);
  add(1, "deck", "z", flat(rearWall, mouthZ, site.gallery.height - site.gallery.thickness), support, mega.left);
  const spine = add(1, "deck", "z", taper, pipe.east, mega.left);
  ledges.side("Vert Shoulder", spine, 1);
  const ribbon = add(1, "bank", "x", short, mega.foot, mini.cz, { quarter: true });
  add(1, "bank", "x", endCurve, mini.cz, 0, { bend: mini.turn, local: true });
  const corner: PlanPoint[] = [
    [ribbon.right, Z(mega.foot)], ...mini.turn.rows(H(end.run)).slice(0, -1),
    ...hipEnd.bend!.rows(H(end.run)).slice(0, -1), [tall.right, tall.front],
  ];
  contour("Corner Coping", tall, -1, corner, "coping");
  const eastLip = corner.map(([, z]): Point => [(z - origin.z) / unit, end.height]);
  const cornerDeck = add(1, "deck", "z", eastLip, end.toe, deckEnd, {
    bend: clip(v => atDepth(corner, v), () => X(deckEnd), "z"),
  });
  ledges.end("Channel Ledge", cornerDeck, -1, undefined, site.bounds.right - edgeClearance);
  const lipZ = (megaLip - origin.z) / unit;
  const upper = site.gallery;
  const copingHeight = upper.height + upper.rise;
  const extension = copingHeight - end.height - mega.rise;
  const tangent = Math.tan(PI / (4 * mega.segments)) / mega.rise;
  const run = (mega.foot - lipZ) / (1 + extension * tangent);
  const bigWall = samples(mega.segments, t => {
    const angle = PI / 2 * t;
    return [mega.foot - run * cos(angle), end.height + mega.rise * (1 - sin(angle))];
  });
  bigWall.unshift([lipZ, copingHeight]);
  const megaRamp = add(1, "bank", "z", bigWall, mega.left, mega.right, { quarter: true });
  megaRamp.mega = true;
  ledges.end("Mega Lip", megaRamp, 1, undefined, site.bounds.right - edgeClearance);
  ledges.side("Mega Shoulder", spine, -1, spine.profile.filter(([z]) => z >= spine.back + edgeClearance));
  add(1, "deck", "z", flat(rearWall, lipZ, copingHeight), mega.left, mega.right);
  const raised = { base: gallery.bottom };
  const entryZ = lipZ + upper.run;
  const topCurve = samples(48, t => {
    const angle = PI / 2 * t;
    return [lipZ + upper.run * (1 - cos(angle)), upper.height + upper.rise * (1 - sin(angle))];
  });
  const transfer = add(1, "bank", "z", topCurve, upper.left, mega.left, { ...raised, quarter: true });
  coping("Gallery Coping", transfer);
  add(1, "deck", "z", flat(rearWall, lipZ, copingHeight), upper.left, mega.left, raised);
  add(1, "deck", "z", flat(entryZ, upper.front, upper.height), upper.left, mega.left, raised);
  const { lanes, width, run: length } = site.transfers;
  for (const { z, rise, target } of lanes) {
    const curve = arc(0, length, rise).reverse().map(([u, y]): Point => [upper.left + (length - u), upper.height + y]);
    const kicker = add(2, "bank", "x", curve, z - width / 2, z + width / 2, { base: gallery.top });
    kicker.kind = "kicker";
    kicker.target = target;
    for (const inside of [1, -1] as const) {
      if (inside === 1 || kicker.front < gallery.front) ledges.side("Kicker Edge", kicker, inside, kicker.profile, gallery.top);
    }
  }
  const [vertStart, vertEnd] = end.vert;
  const split = Math.round((tallCurve.length - 1) * end.split);
  const common = tallCurve.slice(0, split + 1);
  add(1, "bank", "x", rollIn(common, end.channel), end.width, vertStart);
  const eastBank = add(1, "bank", "x", rollIn(common, end.bank), vertEnd, depth);
  const extensionCurve = arc(end.toe, end.vertRun, end.vertHeight).map(([x, y], i, curve): Point => {
    if (i <= split) return tallCurve[i];
    const t = (i - split) / (curve.length - 1 - split);
    const mix = t * t * (3 - 2 * t);
    const [u, h] = tallCurve[i];
    return [u + mix * (x - u), h + mix * (y - h)];
  });
  const vert = add(1, "bank", "x", extensionCurve, vertStart, vertEnd, { quarter: true });
  coping("Extension Coping", vert);
  const vertLip = end.toe + end.vertRun;
  const platform = add(1, "deck", "x", flat(vertLip, vertLip + end.platform, end.vertHeight), vertStart, vertEnd);
  ledges.end("Extension Ledge", platform, -1);
  add(1, "deck", "z", [[vertStart, end.channel.height], [vertEnd, end.bank.height]], vertLip + end.platform, deckEnd);

  add(2, "bank", "x", samples(32, t => [dome.radius * t, dome.height * (1 - cos(PI * t)) / 2]),
    0, depth, { bend: radialBump(), local: true });
  const rollOver = add(2, "bank", "x", samples(48, t => [roller.left + (roller.right - roller.left) * t,
    roller.height * (1 - cos(2 * PI * t)) / 2]), 0, roller.z);
  const middle = (pyramid.left + pyramid.right) / 2;
  const aFrame = add(2, "bank", "x", [
    [pyramid.left + pyramid.shoulder, 0], [middle, pyramid.height], [pyramid.right - pyramid.shoulder, 0],
  ], 0, pyramid.z);
  ledges.side("Roller Edge", rollOver, 1);
  ledges.side("A-Frame Edge", aFrame, 1);
  for (const pad of [roller, pyramid]) {
    const block = add(4, "deck", "x", flat(pad.left, pad.right, pad.height), pad.z, pad.z + pad.width, { rim: "block" });
    edge("Manual Pad", block, -1);
    if (pad === roller) {
      edge("Roller Ledge", block, 1);
      for (const inside of [1, -1] as const) ledges.end("Pad Return", block, inside);
    }
  }

  const { left, start, end: stop, right, foot, crest, height } = plaza;
  const flank = (x: number) => Z(foot) + H(crest - foot) * ((x - X(left)) / H(start - left));
  const bank = (v: number) => X(left) + H(start - left) * ((v - Z(foot)) / H(crest - foot));
  const entry: Profile = [[left, 0], [start, height]];
  const stairBank = add(3, "deck", "x", entry, foot, stairs.back, { bend: clip(flank, () => Z(stairs.back), "x") });
  ledges.side("Entry Hip", stairBank, 1);
  ledges.side("Stair Bank", stairBank, -1);
  add(3, "deck", "x", entry, stairs.front, depth);
  const landing = flat(start, quarter.left, height);
  add(3, "deck", "x", landing, crest, stairs.back);
  add(3, "deck", "x", landing, stairs.back, stairs.front, { rim: "step" });
  add(3, "deck", "x", landing, stairs.front, depth);
  add(3, "deck", "x", flat(quarter.left, stop, height), quarter.lip + quarter.width, depth);
  add(3, "deck", "x", [[stop, height], [right, 0]], quarter.lip + quarter.width, depth);
  const shoulderX = quarter.left - quarter.joinWidth;
  const bankWall = add(3, "bank", "z", [[foot, 0], [crest, height]], left, shoulderX,
    { bend: clip(bank, () => X(shoulderX), "z") });
  coping("Bank Lip", { ...bankWall, left: X(start), right: X(quarter.left) });
  const face = arc(foot, quarter.lip - foot, quarter.top);
  const mid = profileHeight(face, crest);
  const lower = [...face.filter(([z]) => z < crest), [crest, mid] as const];
  const upperArc = face.filter(([z]) => z > crest);
  const straight = lower.map(([z]): Point => [z, height * (z - foot) / (crest - foot)]);
  const curved = lower.map(([z]): Point => {
    const t = (z - foot) / (crest - foot);
    return [z, height * t * t * (2 - t)];
  });
  const cap = (base: number) => upperArc.map(([z, y]): Point => [z, base + (quarter.top - base) * (y - mid) / (quarter.top - mid)]);
  const exitHeight = height * (right - quarter.right) / (right - stop);
  const exitSlope = lower.map(([z]): Point => [z, exitHeight * (z - foot) / (crest - foot)]);
  const center = [...lower, ...upperArc];
  const { roll, rounded } = roundPlazaExit(face, upperArc, cap(exitHeight), exitHeight);
  const innerLeft = quarter.left + quarter.joinWidth, innerRight = quarter.right - quarter.joinWidth;
  plazaJoint(shoulderX, quarter.left, straight, curved, false);
  plazaJoint(quarter.left, innerLeft, [...curved, ...cap(height)], center, true);
  const quarterFace = add(3, "bank", "z", face, innerLeft, innerRight, { quarter: true });
  const exitFace = plazaJoint(innerRight, quarter.right, [...lower, ...roll], [...exitSlope, ...rounded], true);
  coping("Plaza Coping", { ...quarterFace, left: X(quarter.left), right: X(quarter.right) });
  const top = add(3, "deck", "x", flat(quarter.left, quarter.right, quarter.top), quarter.lip, quarter.lip + quarter.width);
  ledges.side("Plaza Ledge", top, -1);
  const exitWing = add(3, "bank", "z", [[foot, 0], [crest, exitHeight]],
    quarter.right, right, { bend: clip(() => X(quarter.right), v => X(right) - H(right - quarter.right) *
      ((v - Z(foot)) / H(crest - foot)), "z") });
  const cornerRamp = add(3, "deck", "x", [[quarter.right, exitHeight], [right, 0]], foot, quarter.lip + quarter.width,
    { bend: clip(u => Z(foot) + H(crest - foot) * ((X(right) - u) / H(right - quarter.right)), () => Z(quarter.lip + quarter.width), "x") });
  ledges.side("Exit Hip", cornerRamp, 1);
  const wheelPatch = { left: exitFace.left, right: X(right), back: Z(foot), front: top.front, seam: exitFace.right, crest: Z(crest) };
  for (const ramp of [exitFace, exitWing, top, cornerRamp]) ramp.wheelPatch = wheelPatch;

  for (let i = 0; i < stairs.count - 1; i++) {
    const x = start - (stairs.count - 1 - i) * stairs.tread;
    add(3, "tread", "x", flat(x, x + stairs.tread, height * (i + 1) / stairs.count),
      stairs.back, stairs.front, { rim: "step" });
  }
  for (const step of ramps) {
    if (step.rim === "step") ledges.end("Stair Nosing", step, 1, step.back + edgeClearance, step.front - edgeClearance);
  }
  const hub = add(4, "deck", "x", [[hubba.left, hubba.height], [hubba.right, hubba.height + height]],
    stairs.front, stairs.front + hubba.width, { rim: "hubba" });
  edge("Stair Hubba", hub, 1);
  edge("Stair Hubba", hub, -1);
  const bankLedge = add(4, "deck", "x", flat(ledge.left, ledge.right, ledge.height), ledge.z, ledge.z + ledge.width, { rim: "ledge" });
  edge("Bank Ledge", bankLedge, 1);
  const rear = add(4, "deck", "x", flat(block.left, block.right, block.height), block.z, depth, { rim: "block" });
  edge("High Ledge", rear, 1);
  if (FRONT_BOWL) {
    edge("High Ledge", rear, -1);
    for (const inside of [1, -1] as const) ledges.end("High Return", rear, inside);
  }

  const farLip = addBowl(ramps, edges, eastBank);
  const bar = fence("A-Frame Rail", 1.61, [[middle, .82], [pyramid.right - pyramid.shoulder, .4], [23.07, .4]], 4, 0);
  const rails = [
    fence("Flat Rail", 5.29, flat(9.36, 13.52, .38), 5, 0),
    fence("Pad Rail", pyramid.z + .06, flat(pyramid.left, pyramid.right, .83), 6, pyramid.height, 1, .085),
    bar,
    fence("Down Rail", 11.39, [[21.16, .95], [stop, .95], [right, .41]], 6, 0),
  ];
  ledges.add("A-Frame Ridge", aFrame, 1, [[bar.x1, aFrame.back], [bar.x1, bar.z1 - bar.width! / 2 - edgeClearance]]);
  let returnEnd = returning.bend!.rows(H(hip.run)).at(-1)!;
  if (FRONT_BOWL && farLip !== undefined) {
    const bank = ramps.find(r => r.bowl && r.transition && r.profile.every(([, y]) => y === 0))!;
    returnEnd = bank.bend!.rows(bank.profile[0][0]).at(-1)!;
    ledges.side("Forecourt Hip", bank, -1, [bank.profile[0], bank.profile.at(-1)!]);
    const roof = pipeBank();
    ramps.push(roof);
    ledges.tunnel(roof, H(SKATE_BOWL.deck));
    const { width, rise, clearance } = SKATE_BOWL.forecourt.rail;
    rails.push(fence("Plaza Rail", depth, flat(block.right + clearance, (farLip - X(0)) / unit - clearance, height + rise), 0, height, 1, width));
  }
  ledges.add("Return Lip", returning, 1, [west.last(hip.run, hip.pad[1] + edgeClearance / unit), returnEnd]);
  return {
    ramps, rails, edges: [...edges, ...ledges.edges], boosts: [nitroStrip, ...galleryStrips], supported: outline, wallRide: () => false,
    bounds: { ...site.bounds, front: Z(SKATE_BOWL.front) },
    ceiling: { ...site.bounds, left: X(site.alcove.wall), back: site.alcove.back,
      front: site.bounds.front + site.alcove.overrun, height: site.alcove.ceiling },
    fixtures: streetlights, gallery,
    onTerrain: (x, z) => z >= origin.z || onBowlReturn(x, z) || x >= ribbon.left ||
      (x >= X(pipe.west) && z <= Z(mouthZ)) || (x >= X(rightToe) && z <= Z(mega.foot)),
    spawn: { x: X(site.spawn.x), z: Z(site.spawn.z), yaw: 0 },
    gaps: [{ name: "Kłodzko Three", left: X(start - stairs.count * stairs.tread), right: X(start),
      back: Z(stairs.back), front: Z(stairs.front), points: 240 }],
  };
}
