import { rampFrame, rampProfile, rampSample } from "./course";
import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_COLLISION } from "@/config/skateCollision";
import { SKATE_PARK } from "@/config/skatePark";
import { SKATE_SOLIDS } from "@/config/skateSolids";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { lineFrame, type GrindLine } from "./edges";
import { BOARD_LENGTH, contains, profileSegment, rampHeight, type Park, type Ramp } from "./park";

export { BOARD_SHAPE };
export type SupportPose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
type Contact = { x: number; z: number; ground: number; y: number };

const { front, rear, frontY, rearY, radius, track, wheelWidth, shoulder, truck, maple } = BOARD_SHAPE;
const { casting, tip, shoulderTip } = BOARD_SHAPE;
const rake = Math.atan2(rearY - frontY, front - rear);
const halfBase = (front - rear) / 2;
const tread = track + wheelWidth / 2 - shoulder;
const inset = track - wheelWidth / 2 + shoulder;
const wheelEdges = [-tread, -inset, inset, tread];
const reach = Math.hypot(front, tread) + radius;
const { foot, bridge, roof } = SKATE_PARK;

export function clearCoping({ axis, profile }: Ramp, pose: SupportPose) {
  const inside = profile[0][1] > profile.at(-1)![1] ? 1 : -1;
  const [lip, height] = inside > 0 ? profile[0] : profile.at(-1)!;
  if (height - pose.y > BOARD_SHAPE.halfLength) return;
  const direction = inside * (axis === "x" ? Math.cos(pose.yaw) : -Math.sin(pose.yaw));
  if (Math.abs(direction) < Math.SQRT1_2) return;
  const c = Math.cos(pose.pitch), s = Math.sin(pose.pitch);
  const across = (pose[axis] - lip) * inside;
  const vertical = pose.y - height + SKATE_PARK.copingRadius;
  function clearance(x: number, y: number, span: number) {
    const rise = vertical + x * s + y * c;
    if (Math.abs(rise) >= span) return 0;
    return Math.sqrt(span * span - rise * rise) - across - direction * (x * c - y * s);
  }
  const wheel = clearance(direction < 0 ? front : rear, direction < 0 ? frontY : rearY, radius + SKATE_PARK.copingRadius);
  const end = vertical < 0 ? clearance(direction < 0 ? tip.x : -tip.x, tip.y, SKATE_PARK.copingRadius) : 0;
  pose[axis] += inside * Math.max(0, wheel, end);
}

function railLift(line: GrindLine, b: Contact, heading: number, pitch: number) {
  const bar = line.rail?.width ? line.rail.width / 2 : SKATE_SOLIDS.rail.radius;
  const offset = b[line.axis === "x" ? "z" : "x"] - line.cross;
  const dx = line.axis === "x" ? -Math.sin(heading) : Math.cos(heading);
  const dz = Math.sqrt(Math.max(0, 1 - dx * dx));
  const c = Math.cos(pitch), s = Math.sin(pitch);
  let lift = 0;
  function seat(x: number, y: number, width: number, wheel = false) {
    const across = Math.abs(offset + dx * (x * c - y * s));
    const lateral = wheel ? Math.abs(across - dz * track) : across;
    const distance = Math.max(0, lateral - dz * width);
    const reach = bar + (wheel ? radius : 0);
    if (distance > reach) return;
    lift = Math.max(lift, Math.sqrt(reach * reach - distance * distance) - bar - (x * s + y * c));
  }
  seat(front, frontY, wheelWidth / 2 - shoulder, true);
  seat(rear, rearY, wheelWidth / 2 - shoulder, true);
  for (const [x, y] of BOARD_SHAPE.hangers) seat(x, y, inset);
  const end = Math.sign(-offset * dx) || 1;
  if (dx) seat(Math.max(casting.rear, Math.min(casting.front, -offset / (dx * c))), -maple, tread);
  for (const [x, width, low] of SKATE_COLLISION.deckSections) seat(end * x * BOARD_SHAPE.unit, low * BOARD_SHAPE.unit, width * BOARD_SHAPE.unit);
  return lift;
}

function approach(park: Park, b: Contact) {
  let entry: Ramp | undefined;
  const onRoof = b.ground >= roof.height - roof.fall && park.isRoof(b.x, b.z);
  for (const part of park.ramps) {
    if (contains(part, b.x, b.z)) {
      if (Math.abs(b.ground - rampHeight(part, b.x, b.z)) < 1e-6) return part;
    } else if (!part.bend && (b.ground === 0 || onRoof)) {
      const alongX = part.axis === "x";
      if (alongX ? b.z < part.back || b.z > part.front : b.x < part.left || b.x > part.right) continue;
      const end = part.profile[b[part.axis] < part.profile[0][0] ? 0 : part.profile.length - 1];
      if (Math.abs(b[part.axis] - end[0]) <= reach && (onRoof ? end[1] === bridge.landing : end[1] <= foot + 1e-7))
        entry = part;
    }
  }
  return entry;
}

function derivative(low: number, height: number, high: number) {
  return ((high || height) - (low || height)) / (halfBase * (low && high ? 2 : 1));
}

class SupportFrame {
  private profile?: Ramp["profile"];
  private at = 0;
  private u = 0;
  private height = 0;
  private roof = 0;
  private dx = 1;
  private dz = 0;
  private cos = 1;
  private sin = 0;
  private slope = 0;
  private tx = 0;
  private ty = 0;
  private tz = 0;
  private nx = 0;
  private ny = 0;
  private nz = 0;

  private align(pitch: number) {
    this.cos = Math.cos(pitch);
    this.sin = Math.sin(pitch);
  }

  private section(t: number, margin = 0) {
    const p = this.profile!;
    const { cos, sin, u, height } = this;
    let i = this.at;
    while (i > 0 && (p[i][0] - u) * cos + (p[i][1] - height) * sin > t) i--;
    while (i < p.length - 2 && (p[i + 1][0] - u) * cos + (p[i + 1][1] - height) * sin < t) i++;
    const [a, h] = p[i], [b, k] = p[i + 1];
    const start = cos * (a - u) + sin * (h - height);
    const span = cos * (b - a) + sin * (k - h);
    const n = cos * (h - height) - sin * (a - u);
    const rise = cos * (k - h) - sin * (b - a);
    if (t < start || t > start + span || span <= 0) {
      const before = t < start;
      const end = before ? h : k;
      if ((end <= foot + 1e-7 || end === bridge.landing) && cos > .8) {
        const base = end === bridge.landing ? this.roof : 0;
        const distance = Math.max(0, (before ? start - t : t - start - span) - margin);
        const curb = distance < radius ? Math.max(0, end - base - radius + Math.sqrt(radius * radius - distance * distance)) : 0;
        this.slope = -sin / cos;
        return (base + curb - height - sin * t) / cos;
      }
      this.slope = 0;
      return before ? n : n + rise;
    }
    this.slope = rise / span;
    return n + this.slope * (t - start);
  }

  private seatAcross(park: Park, b: Contact, heading: number, patch: NonNullable<Ramp["wheelPatch"]>) {
    const { x, z } = b;
    const c = Math.cos(heading), s = Math.sin(heading);
    const height = (u: number, v: number) => {
      const px = x + c * u + s * v, pz = Math.min(patch.front, z - s * u + c * v);
      const y = park.groundHeight(px, pz);
      if (x > patch.seam || px <= patch.seam || pz <= patch.crest) return y;
      return y + s * s * (park.groundHeight(patch.seam, pz) - y);
    };
    const fl = height(halfBase, -tread), fr = height(halfBase, tread);
    const rl = height(-halfBase, -tread), rr = height(-halfBase, tread);
    const along = (fl + fr - rl - rr) / (4 * halfBase);
    const across = (fr + rr - fl - rl + 2 * (height(0, tread) - height(0, -tread))) / (8 * tread);
    const t = Math.min(1, (x - patch.left) / (patch.seam - patch.left));
    const mix = t * t * (3 - 2 * t);
    this.height += mix * Math.min(0, (fl + fr + rl + rr) / 4 - this.height);
    const slope = (1 - mix) * this.sin / this.cos;
    const dx = this.dx * slope + mix * (c * along + s * across);
    const dz = this.dz * slope + mix * (c * across - s * along);
    const grade = Math.hypot(dx, dz);
    this.profile = undefined;
    this.dx = grade ? dx / grade : 1;
    this.dz = grade ? dz / grade : 0;
    this.align(Math.atan(grade));
  }

  private setup(park: Park, b: Contact, heading: number, line?: GrindLine) {
    this.height = line ? b.y : b.ground;
    const part = line ? line.kind === "edge" ? line.ramp : undefined : approach(park, b);
    this.profile = undefined;
    if (part) {
      this.roof = part.kind === "bridge" ? park.roofSurface(b.x, b.z) : 0;
      const field = part.field?.sample(b.x, b.z);
      const { dx, dz, u } = field ?? (part.transition ? rampSample(part, b.x, b.z) : rampFrame(part, b.x, b.z));
      this.dx = dx;
      this.dz = dz;
      this.u = u;
      if (field && (field.slope > SKATE.ride.transition.wallGrade ||
        (!line && b.ground > 0 && field.slope < SKATE.ride.transition.popStart))) {
        this.align(Math.atan(field.slope));
        return part;
      }
      const p = this.profile = rampProfile(part, b.x, b.z);
      const i = this.at = profileSegment(p, this.u);
      const angle = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]);
      this.align(angle);
      const along = Math.abs(this.dx * Math.cos(heading) - this.dz * Math.sin(heading));
      const span = halfBase * along + tread * Math.sqrt(Math.max(0, 1 - along * along));
      const lower = this.section(-span);
      if (field && !line && b.ground > 0 && lower < -radius) {
        this.profile = undefined;
        return part;
      }
      const delta = this.section(span) - lower;
      this.align(angle + Math.atan2(delta, 2 * span));
      if (part.wheelPatch && !line && contains(part.wheelPatch, b.x, b.z)) this.seatAcross(park, b, heading, part.wheelPatch);
      return part;
    }
    this.dx = 1;
    this.dz = this.sin = 0;
    this.cos = 1;
    if (line) {
      this.dx = Number(line.axis === "x");
      this.dz = 1 - this.dx;
      this.align(Math.atan(line.slopeAt(b[line.axis])));
      return;
    }
    if (!b.ground) return;
    const { x, z, ground } = b;
    const keys = park.keyboardHeight(x, z);
    const onRoof = park.isRoof(x, z) && Math.abs(park.roofSurface(x, z) - ground) < 1e-6;
    if (!onRoof && keys !== ground) {
      if (ground <= CONFIG.workstation.MOUSE_PAD_THICKNESS)
        this.height = CONFIG.workstation.MOUSE_PAD_THICKNESS;
      return;
    }
    const surface = onRoof ? park.roofSurface : park.keyboardHeight;
    const dx = derivative(surface(x - halfBase, z), ground, surface(x + halfBase, z));
    const dz = derivative(surface(x, z - halfBase), ground, surface(x, z + halfBase));
    const grade = Math.hypot(dx, dz);
    if (!grade) return;
    this.dx = dx / grade;
    this.dz = dz / grade;
    this.align(Math.atan(grade));
  }

  private wheel(x: number, y: number, z: number) {
    const { tx, ty, tz, nx, ny, nz } = this;
    const t = tx * x + ty * y + tz * z;
    const floor = this.section(t, 2 * shoulder * Math.abs(tz));
    const g = this.slope;
    const ax = nx - g * tx, ay = ny - g * ty;
    const radial = Math.hypot(ax, ay), normal = Math.hypot(1, g);
    const rim = (radius - shoulder) * radial + shoulder * normal;
    const lift = floor - (nx * x + ny * y + nz * z) + rim;
    const shift = shoulder * g / normal - (radius - shoulder) * (ax * tx + ay * ty) / (radial || 1);
    if (Math.abs(shift) < 1e-5) return lift;
    return lift + Math.max(0, this.section(t + shift) - floor - shift * g);
  }

  private hull(x: number, y: number, z: number) {
    const t = this.tx * x + this.ty * y, n = this.nx * x + this.ny * y;
    return Math.max(this.section(t + z * this.tz) - z * this.nz, this.section(t - z * this.tz) + z * this.nz) - n;
  }

  private lift() {
    const { nx, ny, nz } = this;
    if (!this.profile) {
      return (radius - shoulder) * Math.hypot(nx, ny) + shoulder + tread * Math.abs(nz)
        - Math.min(nx * front + ny * frontY, nx * rear + ny * rearY);
    }
    let lift = Math.max(this.wheel(front, frontY, tread), this.wheel(front, frontY, -tread),
      this.wheel(rear, rearY, tread), this.wheel(rear, rearY, -tread));
    if (Math.abs(this.tz) > 1e-6) {
      lift = Math.max(lift, this.wheel(front, frontY, inset), this.wheel(front, frontY, -inset),
        this.wheel(rear, rearY, inset), this.wheel(rear, rearY, -inset));
    }
    if (lift < truck + radius) {
      lift = Math.max(lift, maple, this.hull(front, -truck, 0), this.hull(rear, -truck, 0),
        this.hull(casting.front, -casting.height, 0), this.hull(casting.rear, -casting.height, 0));
    }
    if (Math.abs(nx) > .1 && lift > truck + 2 * radius) {
      const end = nx > 0 ? -1 : 1;
      lift = Math.max(lift, this.hull(end * tip.x, tip.y, tip.z),
        this.hull(end * shoulderTip.x, shoulderTip.y, shoulderTip.z));
    }
    return lift;
  }

  private roofLift(park: Park, b: Contact, lift: number, vx: number, vy: number, vz: number) {
    const { sin, cos, dx, dz } = this;
    const rim = shoulder + (radius - shoulder) * Math.hypot(this.tx * sin + this.nx * cos, this.ty * sin + this.ny * cos);
    let support = lift - Math.max(0, Math.min(this.height, park.roofSurface(b.x, b.z)) - roof.height);
    for (let axle = 0; axle < 2; axle++) {
      const x = axle ? front : rear, y = axle ? frontY : rearY;
      for (const z of wheelEdges) {
        const t = x * this.tx + y * this.ty + z * this.tz;
        const n = x * this.nx + y * this.ny + z * this.nz;
        const u = t * cos - (n + lift) * sin, v = x * vx + y * vy + z * vz;
        const level = park.groundHeight(b.x + dx * u - dz * v, b.z + dz * u + dx * v, bridge.landing);
        support = Math.max(support, (level - this.height + rim - t * sin) / cos - n);
      }
    }
    return support;
  }

  solve(park: Park, b: Contact, heading: number, tilt: number, lean: number, line: GrindLine | undefined,
    surface: boolean, out: SupportPose, rim?: number) {
    const part = this.setup(park, b, heading, line);
    const { dx, dz } = this;
    const ch = Math.cos(heading), sh = Math.sin(heading);
    const along = ch * dx - sh * dz, cross = -ch * dz - sh * dx;
    let offset = 0;
    if (rim !== undefined && part?.field) {
      const depth = rim - b.ground;
      const reach = halfBase * Math.abs(along) + tread * Math.abs(cross);
      const travel = Math.min(reach, depth);
      const { sin, cos } = this;
      this.align(Math.atan2(sin, cos) * depth / BOARD_LENGTH);
      this.profile = undefined;
      offset = travel * (1 - cos) - reach * (1 - this.cos);
      this.height += travel * sin - reach * this.sin;
    }
    const { sin, cos } = this;
    const bank = Math.cos(lean), turn = Math.sin(lean);
    const pitch = surface ? 0 : rake + tilt;
    const ct = Math.cos(pitch), st = Math.sin(pitch);
    this.tx = along * ct;
    this.ty = -along * st * bank - cross * turn;
    this.tz = along * st * turn - cross * bank;
    this.nx = st;
    this.ny = ct * bank;
    this.nz = -ct * turn;
    const forward = this.tx * cos - this.nx * sin;
    const horizontal = along * forward + cross * cross * ct;
    const side = cross * (forward - along * ct);
    const sign = horizontal < 0 ? -1 : 1;
    out.yaw = heading + Math.atan2(sign * side, sign * horizontal);
    out.pitch = Math.atan2(this.tx * sin + this.nx * cos, sign * Math.hypot(horizontal, side));
    out.roll = Math.atan2(-sign * (this.tz * sin + this.nz * cos), sign * (this.ty * sin + this.ny * cos));
    let lift = 0;
    if (!surface) {
      if (line?.rail) {
        lift = railLift(line, b, heading, pitch);
      } else if (line?.kind === "coping") {
        const tangent = lineFrame(line, b[line.axis]);
        const parallel = Math.abs(tangent.dx * ch - tangent.dz * sh);
        lift = maple + (truck - maple) * Math.min(1, parallel * 2) + halfBase * Math.abs(st);
      } else {
        lift = this.lift();
        if (this.height >= roof.height - roof.fall && this.height <= bridge.landing && park.isRoof(b.x, b.z))
          lift = this.roofLift(park, b, lift, cross * ct, along * turn - cross * st * bank, along * bank + cross * st * turn);
      }
    }
    out.x = b.x - dx * (sin * lift + offset);
    out.z = b.z - dz * (sin * lift + offset);
    out.y = this.height + cos * lift;
    if (!line && !surface && part?.kind === "quarter") clearCoping(part, out);
    return out;
  }
}

const frame = new SupportFrame();

function empty(): SupportPose {
  return { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
}

export function supportPose(park: Park, b: Contact, heading: number, tilt = 0, lean = 0, line?: GrindLine, out = empty(), rim?: number) {
  return frame.solve(park, b, heading, tilt, lean, line, false, out, rim);
}

export function surfacePose(park: Park, b: Contact, heading: number, out = empty()) {
  return frame.solve(park, b, heading, 0, 0, undefined, true, out);
}
