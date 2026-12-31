import { CanvasTexture } from "three";
import { BOWL_LIGHTING } from "@/config/bowlLighting";
import { SKATE_BOWL } from "@/config/skateBowl";
import { FRONT_BOWL } from "@/config/skatePipe";
import { shoulderCrest } from "@/lib/skate/alamosa";
import { bowlFinish, clipBowlDeck } from "./BowlFinish";
import { KLODZKO as site } from "@/config/skateKlodzko";
import type { Course, PlanPoint } from "@/lib/skate/course";
import { east, H, join, mini, pipe, rampRows, streetlights, west, X, Z } from "@/lib/skate/klodzkoPlan";
import { railSections } from "@/lib/skate/railSections";
import { groundAt } from "@/lib/skate/terrain";
import { paintSkylight } from "./PipeGeometry";

const { alcove, concrete, bounds, plaza, roller, pyramid, dome, end, unit, depth, origin } = site;
const { left, right } = bounds;
const front = Z(SKATE_BOWL.front);
const bankCrest = depth + SKATE_BOWL.forecourt.bankRun * plaza.height / site.hip.height;

function pavingJoints(seam: (x1: number, z1: number, x2: number, z2: number) => void) {
  const { left: edge, back, front: far, shoulder } = SKATE_BOWL;
  const { hip } = site;
  const along = (x: number, from: number = back, to: number = far) => seam(x, from, x, to);
  const across = (z: number, from: number = edge, to: number = alcove.deckEnd) => seam(from, z, to, z);
  const split = FRONT_BOWL ? 28 : far;
  const pocket = FRONT_BOWL ? -3.65 : -5;
  const middle = 14.2, outer = 18.8;
  along(6.54, 0, split);
  along(plaza.left, plaza.foot, depth);
  along(plaza.right, plaza.foot);
  along(middle, plaza.crest);
  along(outer, plaza.crest, split);
  along(end.toe, join);
  across(4, edge, end.toe);
  across(plaza.foot, west.at(0, plaza.foot), end.toe);
  across(plaza.foot, edge, FRONT_BOWL ? pocket : SKATE_BOWL.pipe.x);
  across(depth, edge, hip.toe);
  for (const v of hip.pocket) {
    const z = (west.last(0, v)[1] - origin.z) / unit;
    const x = west.at(0, z);
    seam(x, z, pocket, z + .68 * (x - pocket) / x);
  }
  if (FRONT_BOWL) {
    along(pocket, 4, depth);
    along(shoulder.high, plaza.foot, split);
    along(shoulderCrest, split);
    along(plaza.left, split);
    along(plaza.start, bankCrest, split);
    across(depth, plaza.start);
    across(19);
    across(22.5);
    across(split);
    across(32.4, 4, middle);
    seam(shoulder.high, split, shoulder.high + 6, split + 3);
    seam(shoulder.high + 3, split + 1.5, shoulder.high, split + 7.5);
    seam(outer, split, outer + 3, split + 5);
  } else {
    for (const x of [-36.1, -31.2, -25.5, -21.9, -15.75, -10.5, pocket]) along(x);
    across(-5.2);
    across(0, edge, -31.2);
    across(0, -21.9, SKATE_BOWL.join);
    across(19.2);
    for (const x of [shoulderCrest, hip.toe]) seam(x, depth, x + hip.exit * (far - depth), far);
  }
}

export function concreteMap(park: Course) {
  const panel = document.createElement("canvas");
  panel.width = site.shadow.resolution * 2;
  panel.height = Math.round(panel.width * (front - alcove.back) / (right - left));
  const pen = panel.getContext("2d", { alpha: false })!;
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, panel.width, panel.height);
  const scale = panel.width / (right - left);
  pen.setTransform(scale, 0, 0, scale, -left * scale, -alcove.back * scale);
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.lineWidth = H(site.joint);
  pen.strokeStyle = concrete.joint;
  function trace(points: readonly PlanPoint[]) {
    pen.beginPath();
    for (const [x, z] of points) pen.lineTo(x, z);
  }
  function seam(a: number, b: number, c: number, d: number) {
    trace([[X(a), Z(b)], [X(c), Z(d)]]);
    pen.stroke();
  }
  bowlFinish(pen);
  if (FRONT_BOWL) {
    const { hip } = site;
    const { bankRun } = SKATE_BOWL.forecourt;
    const peak = shoulderCrest + hip.exit * bankRun;
    const wing = park.ramps.find(r => r.bowl && r.finish === "bank" && r.right < X(plaza.left));
    pen.save();
    pen.globalAlpha = .68;
    seam(west.at(hip.run, hip.pad[1]), hip.pad[1], peak, depth + bankRun);
    if (wing) {
      trace(wing.profile.map(([u]) => rampRows(wing, u).at(-1)!));
      pen.stroke();
    }
    seam(peak, depth + bankRun, plaza.start, bankCrest);
    seam(plaza.start, bankCrest, plaza.left, depth);
    seam(plaza.start, bankCrest, plaza.start, plaza.stairs.front + plaza.hubba.width);
    pen.restore();
  }
  for (const x of [roller.left, roller.right, pyramid.left, pyramid.right]) seam(x, 0, x, plaza.foot);
  pen.save();
  clipBowlDeck(pen);
  pavingJoints(seam);
  pen.restore();
  for (const [x, z] of [[pyramid.right, 4], [plaza.right, plaza.foot], [end.toe, join], [end.toe, end.width]]) {
    seam(dome.x, dome.z, x, z);
  }
  pen.beginPath();
  pen.arc(X(dome.x), Z(dome.z), H(dome.radius), 0, Math.PI * 2);
  pen.fill();
  pen.stroke();
  for (const [corner, run, stop] of [[west, site.hip.run, depth], [east, end.run, join]] as const) {
    trace(corner.sweep(0, run, null, null, stop).rows(0));
    pen.stroke();
  }
  const { mega, halfpipe } = site;
  const { rear, leftToe, rightToe } = pipe;
  const center = (rear + halfpipe.front) / 2;
  seam(pipe.west, center, mega.left, center);
  for (const x of [leftToe, rightToe]) seam(x, rear, x, halfpipe.front);
  seam(rightToe, halfpipe.front, mega.left, halfpipe.front);
  seam(mini.toe, mega.foot, mini.toe, mini.cz);
  trace(mini.turn.rows(0));
  pen.stroke();
  seam(mini.toe, mega.foot, mega.left, mega.foot);
  seam(mini.toe, mini.cz, alcove.deckEnd, mini.cz);
  for (const z of [mega.foot, pipe.wall + (mega.foot - pipe.wall) * .32, pipe.wall + (mega.foot - pipe.wall) * .7]) {
    seam(mega.left, z, mega.right, z);
  }
  pen.fillStyle = concrete.edge;
  for (const x of [mega.left, mega.right - site.cap.rim]) {
    pen.fillRect(X(x), alcove.back, H(site.cap.rim), Z(mega.foot) - alcove.back);
  }
  seam(alcove.wall, 0, alcove.deckEnd, 0);
  for (const [i, z] of [join, end.width, ...end.vert].entries()) seam(end.toe, z, i ? alcove.deckEnd : end.toe + end.run, z);

  const { stairs } = plaza;
  for (let i = 0; i < stairs.count; i++) {
    const x = X(plaza.start - stairs.tread * i);
    const fade = H(stairs.tread * .34);
    const shade = pen.createLinearGradient(x - fade, 0, x + H(site.joint), 0);
    shade.addColorStop(0, "transparent");
    shade.addColorStop(.85, "rgba(12,14,24,.4)");
    shade.addColorStop(1, concrete.steel);
    pen.fillStyle = shade;
    pen.fillRect(x - fade, Z(stairs.back), fade + H(site.joint * 2), H(stairs.front - stairs.back));
  }

  const { x: castX, z: castZ } = site.shadow;
  for (const r of park.ramps) {
    if (!r.rim || r.rim === "step") continue;
    const ring = [r.profile[0], r.profile.at(-1)!].flatMap(([u], i) => {
      const row = rampRows(r, u);
      return i ? [row[1], row[0]] : row;
    });
    const rise = r.profile[0][1] - groundAt(park.ramps, ring[0][0], ring[0][1], r.profile[0][1] - H(.04));
    pen.fillStyle = "#383841";
    pen.shadowColor = "rgba(10,12,24,.75)";
    pen.shadowBlur = H(.11) * scale;
    pen.shadowOffsetX = rise * castX * scale;
    pen.shadowOffsetY = rise * castZ * scale;
    trace(ring);
    pen.fill();
    pen.shadowOffsetX = pen.shadowOffsetY = 0;
    pen.shadowBlur = H(.18) * scale;
    pen.fill();
  }
  const ground = (x: number, z: number) => groundAt(park.ramps, x, z);
  pen.shadowColor = "rgba(10,12,24,.5)";
  pen.shadowBlur = H(.07) * scale;
  pen.strokeStyle = "rgba(20,25,42,.35)";
  for (const rail of park.rails) for (const tube of railSections(rail, ground)) {
    const { x1, x2, y1, y2, width, height, z, post } = tube;
    const offset = (x: number, y: number): PlanPoint => {
      const h = Math.max(0, y - ground(x, z));
      return [x + castX * h, z + castZ * h];
    };
    const x = (x1 + x2) / 2;
    pen.lineWidth = width;
    trace(post ? [[x, z], offset(x, y1 + height / 2)] : [offset(x1, y1), offset(x2, y2)]);
    pen.stroke();
  }
  function lampContact(x: number, z: number, halfX: number) {
    const radius = halfX * 3;
    const shade = pen.createRadialGradient(x, z, halfX, x, z, radius);
    shade.addColorStop(0, "rgba(10,12,24,.75)");
    shade.addColorStop(.4, "rgba(10,12,24,.15)");
    shade.addColorStop(1, "transparent");
    pen.fillStyle = shade;
    pen.fillRect(x - radius, z - radius, radius * 2, radius * 2);
  }
  for (const { x, z, halfX } of streetlights) lampContact(x, z, halfX);
  for (const { x, z } of BOWL_LIGHTING.stations) lampContact(X(x), Z(z), H(BOWL_LIGHTING.offset * .72));
  paintSkylight(pen);
  const texture = new CanvasTexture(panel);
  texture.anisotropy = 4;
  return texture;
}
