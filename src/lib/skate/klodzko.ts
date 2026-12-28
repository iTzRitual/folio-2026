import { KLODZKO as site } from "@/config/skateKlodzko";
import { atDepth, clip, east, gallery, galleryStrips, H, join, megaLip, mini, nitroStrip, outline, pipe, radialBump, streetlights, stripBox, west, westRim, X, Z } from "./klodzkoPlan";
import { profileHeight } from "./course";
import type { Bend, Course, Edge, PlanPoint, Point, Profile, Rail, Ramp } from "./course";

const { depth, unit, origin, end, hip, dome, roller, pyramid, plaza, mega, halfpipe } = site;
const { deckEnd } = site.alcove;
const { stairs, hubba, quarter, ledge, block } = plaza;
const { sin, cos, PI } = Math;

function samples(count: number, at: (t: number) => Point) {
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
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

function section(profile: Profile, from: number, to: number): Profile {
  return [[from, profileHeight(profile, from)], ...profile.filter(([u]) => u > from && u < to), [to, profileHeight(profile, to)]];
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

  function blend(drop: number, axis: Ramp["axis"], from: number, to: number, first: Profile, last: Profile, endRate = 0) {
    const stations = [...new Set([...first, ...last].map(([u]) => u))].sort((a, b) => a - b);
    const profile = stations.map((u): Point => [u, profileHeight(first, u)]);
    const ramp = add(drop, "bank", axis, profile, Math.min(from, to), Math.max(from, to));
    const alongX = axis === "x";
    const start = alongX ? Z(from) : X(from), stop = alongX ? Z(to) : X(to);
    const span = stop - start;
    const position = (x: number, z: number) => Math.max(0, Math.min(1, ((alongX ? z : x) - start) / span));
    const bend = clip(() => Math.min(start, stop), () => Math.max(start, stop), axis);
    bend.rows = u => samples(site.blendSegments, t => {
      const v = start + span * t;
      return alongX ? [u, v] : [v, u];
    });
    ramp.bend = bend;
    ramp.transition = {
      heights: stations.map(u => H(profileHeight(last, u))),
      blend(_, z, x) {
        const t = position(x, z);
        return t * t * (3 - 2 * t - endRate * (1 - t));
      },
      crossSlope(x, z) {
        const t = position(x, z);
        return (alongX ? -1 : 1) * t * (6 * (1 - t) - endRate * (2 - 3 * t)) / span;
      },
    };
  }

  const [mouth, exit] = hip.pocket;
  const returnWall = samples(40, t => [hip.run * t, hip.height * t * t * (2 - t)]);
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
  add(0, "bank", "x", returnWall, 0, depth, westSweep(exit, null));
  add(0, "bank", "x", arc(hip.inset, hip.run - hip.inset, hip.height), 0, depth, westSweep(mouth, exit, hip.inset));
  const crestPath = west.sweep(0, hip.run, null, null, depth).rows(H(hip.run));
  const stations = new Set([...westRim, ...crestPath].map(([, z]) => (z - origin.z) / unit));
  const lip = Array.from(stations).sort((a, b) => a - b).filter((z, i, zs) => !i || z - zs[i - 1] > 1e-6);
  add(0, "deck", "z", lip.map(z => [z, hip.height]), 0, hip.toe, {
    bend: clip(v => atDepth(westRim, v), v => X(west.at(hip.run, (v - origin.z) / unit)), "z"),
  });
  const padEnd = hip.run + hip.padDepth;
  const returnPad = add(4, "deck", "x", flat(hip.run, padEnd, hip.height + hip.padRise), 0, depth,
    { ...westSweep(...hip.pad, hip.run, padEnd), rim: "block" });
  contour("Corner Ledge", returnPad, -1, returnPad.bend!.rows(H(hip.run)), "edge");
  contour("Corner Ledge", returnPad, 1, returnPad.bend!.rows(H(padEnd)), "edge");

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
  add(1, "deck", "x", flat(pipe.west, halfpipe.left, halfpipe.height), pipeBack, mouthZ);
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
  add(1, "deck", "z", taper, pipe.east, mega.left);
  const ribbon = add(1, "bank", "x", short, mega.foot, mini.cz, { quarter: true });
  add(1, "bank", "x", endCurve, mini.cz, 0, { bend: mini.turn, local: true });
  const corner: PlanPoint[] = [
    [ribbon.right, Z(mega.foot)], ...mini.turn.rows(H(end.run)).slice(0, -1),
    ...hipEnd.bend!.rows(H(end.run)).slice(0, -1), [tall.right, tall.front],
  ];
  contour("Corner Coping", tall, -1, corner, "coping");
  const eastLip = corner.map(([, z]): Point => [(z - origin.z) / unit, end.height]);
  add(1, "deck", "z", eastLip, end.toe, deckEnd, {
    bend: clip(v => atDepth(corner, v), () => X(deckEnd), "z"),
  });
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
  add(1, "bank", "z", bigWall, mega.left, mega.right, { quarter: true }).mega = true;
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
  }
  const [vertStart, vertEnd] = end.vert, [channelStart, channelEnd] = end.channelCenter;
  const split = Math.round((tallCurve.length - 1) * end.split);
  const common = tallCurve.slice(0, split + 1);
  const channel = rollIn(common, end.channel), roll = rollIn(common, end.bank);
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
  const apron = vertLip + end.platform;
  const extensionDeck: Profile = [...extensionCurve, [apron, end.vertHeight]];
  add(1, "deck", "x", flat(vertLip, apron, end.vertHeight), vertStart, vertEnd);
  blend(1, "x", end.width, channelStart, [...tallCurve, [deckEnd, end.height]], channel);
  add(1, "bank", "x", channel, channelStart, channelEnd);
  blend(1, "x", vertStart, channelEnd, extensionDeck, section(channel, end.toe, apron));
  blend(1, "x", vertEnd, end.bankStart, extensionDeck, section(roll, end.toe, apron));
  add(1, "bank", "x", roll, end.bankStart, depth);
  const channelExit = section(channel, apron, deckEnd), bankExit = section(roll, apron, deckEnd);
  add(1, "deck", "x", channelExit, channelEnd, vertStart);
  blend(1, "x", vertStart, vertEnd, channelExit, bankExit);
  add(1, "deck", "x", bankExit, vertEnd, end.bankStart);

  add(2, "bank", "x", samples(32, t => [dome.radius * t, dome.height * (1 - cos(PI * t)) / 2]),
    0, depth, { bend: radialBump(), local: true });
  add(2, "bank", "x", samples(48, t => [roller.left + (roller.right - roller.left) * t,
    roller.height * (1 - cos(2 * PI * t)) / 2]), 0, roller.z);
  const middle = (pyramid.left + pyramid.right) / 2;
  add(2, "bank", "x", [
    [pyramid.left + pyramid.shoulder, 0], [middle, pyramid.height], [pyramid.right - pyramid.shoulder, 0],
  ], 0, pyramid.z);
  for (const pad of [roller, pyramid]) {
    const block = add(4, "deck", "x", flat(pad.left, pad.right, pad.height), pad.z, pad.z + pad.width, { rim: "block" });
    edge("Manual Pad", block, -1);
    if (pad === roller) edge("Roller Ledge", block, 1);
  }

  const { left, start, end: stop, right, foot, crest, height } = plaza;
  const flank = (x: number) => Z(foot) + H(crest - foot) * ((x - X(left)) / H(start - left));
  const bank = (v: number) => X(left) + H(start - left) * ((v - Z(foot)) / H(crest - foot));
  const entry: Profile = [[left, 0], [start, height]];
  add(3, "deck", "x", entry, foot, stairs.back, { bend: clip(flank, () => Z(stairs.back), "x") });
  add(3, "deck", "x", entry, stairs.front, depth);
  const collar = quarter.lip + quarter.width;
  const landing = flat(start, quarter.left, height);
  add(3, "deck", "x", flat(start, quarter.blendStart, height), crest, collar);
  add(3, "deck", "x", landing, collar, stairs.back);
  add(3, "deck", "x", landing, stairs.back, stairs.front, { rim: "step" });
  add(3, "deck", "x", landing, stairs.front, depth);
  add(3, "deck", "x", flat(quarter.left, stop, height), collar, depth);
  add(3, "deck", "x", [[stop, height], [right, 0]], collar, depth);
  const bankProfile: Profile = [[foot, 0], [crest, height]];
  const bankWall = add(3, "bank", "z", bankProfile, left, quarter.blendStart,
    { bend: clip(bank, () => X(quarter.blendStart), "z") });
  coping("Bank Lip", { ...bankWall, left: X(start) });
  const plazaCurve = arc(foot, quarter.lip - foot, quarter.top);
  const quarterFace = add(3, "bank", "z", plazaCurve, quarter.left, quarter.right, { quarter: true });
  coping("Plaza Coping", quarterFace);
  const wingProfile: Profile = [...plazaCurve, [collar, quarter.top]];
  add(3, "deck", "x", flat(quarter.left, quarter.right, quarter.top), quarter.lip, collar);
  blend(3, "z", quarter.left, quarter.blendStart, wingProfile, [...bankProfile, [collar, height]]);
  const exitRate = height * (right - quarter.right) / ((right - stop) * quarter.top);
  blend(3, "z", quarter.right, right, wingProfile, flat(foot, collar, 0), exitRate);

  for (let i = 0; i < stairs.count - 1; i++) {
    const x = start - (stairs.count - 1 - i) * stairs.tread;
    add(3, "tread", "x", flat(x, x + stairs.tread, height * (i + 1) / stairs.count),
      stairs.back, stairs.front, { rim: "step" });
  }
  const hub = add(4, "deck", "x", [[hubba.left, hubba.height], [hubba.right, hubba.height + height]],
    stairs.front, stairs.front + hubba.width, { rim: "hubba" });
  edge("Stair Hubba", hub, 1);
  edge("Stair Hubba", hub, -1);
  const bankLedge = add(4, "deck", "x", flat(ledge.left, ledge.right, ledge.height), ledge.z, ledge.z + ledge.width, { rim: "ledge" });
  edge("Bank Ledge", bankLedge, 1);
  const rear = add(4, "deck", "x", flat(block.left, block.right, block.height), block.z, depth, { rim: "block" });
  edge("High Ledge", rear, 1);
  edge("High Ledge", rear, -1);

  const rails = [
    fence("Flat Rail", 5.29, flat(9.36, 13.52, .38), 5, 0),
    fence("Pad Rail", pyramid.z + .06, flat(pyramid.left, pyramid.right, .83), 6, pyramid.height, 1, .085),
    fence("A-Frame Rail", 1.61, [[middle, .82], [pyramid.right - pyramid.shoulder, .4], [23.07, .4]], 4, 0),
    fence("Down Rail", 11.39, [[21.16, .95], [stop, .95], [right, .41]], 6, 0),
  ];
  return {
    ramps, rails, edges, boosts: [nitroStrip, ...galleryStrips], supported: outline, wallRide: () => false, bounds: site.bounds,
    ceiling: { ...site.bounds, left: X(site.alcove.wall), back: site.alcove.back,
      front: site.bounds.front + site.alcove.overrun, height: site.alcove.ceiling },
    fixtures: streetlights, gallery,
    onTerrain: (x, z) => z >= origin.z || x >= ribbon.left ||
      (x >= X(pipe.west) && z <= Z(mouthZ)) || (x >= X(rightToe) && z <= Z(mega.foot)),
    spawn: { x: X(site.spawn.x), z: Z(site.spawn.z), yaw: 0 },
    gaps: [{ name: "Kłodzko Three", left: X(start - stairs.count * stairs.tread), right: X(start),
      back: Z(stairs.back), front: Z(stairs.front), points: 240 }],
  };
}
