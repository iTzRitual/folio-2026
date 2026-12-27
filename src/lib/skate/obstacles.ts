import { CONFIG } from "@/config/constants";
import { SKATE } from "@/config/skate";
import { SKATE_COLLISION as tuning } from "@/config/skateCollision";
import { SKATE_PARK } from "@/config/skatePark";
import { SKATE_SOLIDS as shapes } from "@/config/skateSolids";
import { BOARD_SHAPE } from "@/config/skateSupport";
import { profileHeight, type Profile } from "./course";
import type { BoardHull } from "./hull";
import { contains, insideSolid, type Park } from "./park";
import { railSections } from "./railSections";
import { contact } from "./surface";
import type { SkateBoard as Board } from "./ride";
import type { Solid } from "./solids";

type Previous = Pick<Board, "x" | "y" | "z" | "ground" | "mode" | "heading" | "yaw">;
type Obstacle = Solid & { rail?: boolean; slope?: number; profile?: Profile };
const { step, skin, clearance, seam } = tuning;
const { keyboard } = SKATE_PARK;
const keysSlope = (keyboard.back - keyboard.front) / keyboard.depth;
const flatHeight = BOARD_SHAPE.top - BOARD_SHAPE.bottom;

function railParts(park: Park) {
  const parts: Obstacle[] = [];
  const { radius, inset, backInset, post, collar, lowCollar, lowOffset, footHeight } = shapes.rail;
  for (const rail of park.rails) {
    const { name, x1, x2, y, z1 } = rail;
    if (rail.profile && rail.width && rail.bars && rail.bars > 1) {
      const halfZ = rail.width / 2;
      parts.push({ name, rail: true, x: (x1 + x2) / 2, z: z1, halfX: (x2 - x1) / 2, halfZ,
        bottom: rail.base, top: Math.max(...rail.profile.map(p => p[1])), cos: 1, sin: 0,
        left: x1, right: x2, back: z1 - halfZ, front: z1 + halfZ, profile: rail.profile });
      continue;
    }
    if (rail.profile) {
      for (const tube of railSections(rail, park.groundHeight)) {
        const { x1, x2, y1, y2, z, width, height } = tube;
        const halfZ = width / 2;
        parts.push({ name, rail: true, x: (x1 + x2) / 2, z, halfX: (x2 - x1) / 2, halfZ,
          bottom: Math.min(y1, y2) - height / 2, top: Math.max(y1, y2) + height / 2, cos: 1, sin: 0,
          left: x1, right: x2, back: z - halfZ, front: z + halfZ, slope: (y2 - y1) / (x2 - x1) });
      }
      continue;
    }
    function add(x: number, z: number, halfX: number, halfZ: number, bottom: number, top: number) {
      parts.push({
        name, rail: true, x, z, halfX, halfZ, bottom, top, cos: 1, sin: 0,
        left: x - halfX, right: x + halfX, back: z - halfZ, front: z + halfZ,
      });
    }
    add((x1 + x2) / 2, z1, (x2 - x1) / 2, radius, y - 2 * radius, y);
    const gap = name === "Back Rail" ? backInset : inset;
    const foot = name === "Low Rail" ? lowCollar : collar;
    const z = name === "Low Rail" ? z1 - lowOffset : z1;
    for (const x of [x1 + gap, x2 - gap]) {
      const base = park.groundHeight(x, z, y);
      add(x, z, post, post, base, y - radius);
      add(x, z, foot, foot, base, base + footHeight);
      if (z !== z1) add(x, (z + z1) / 2, post, (z1 - z) / 2, y - radius - post, y - radius + post);
    }
  }
  return parts;
}

export class Obstacles {
  private objects: Obstacle[] = [];
  private nx = 0;
  private nz = 0;
  private depth = 0;
  private low = 0;
  private high = 0;
  private top = 0;
  private cos = 0;
  private sin = 0;
  private frame = 0;
  private pivoted = false;
  private sample = false;
  private readonly contacts = new Map<Solid, number>();

  begin() {
    this.frame++;
    this.pivoted = false;
  }

  reset() {
    this.frame = 0;
    this.pivoted = false;
    this.contacts.clear();
  }

  private axis(nx: number, nz: number, center: number, size: number, low: number, high: number) {
    const toLow = center + high + size, toHigh = size - center - low;
    const depth = Math.min(toLow, toHigh) + skin;
    if (depth <= Number.EPSILON) return false;
    if (depth < this.depth) {
      const sign = toLow < toHigh ? -1 : 1;
      this.depth = depth;
      this.nx = nx * sign;
      this.nz = nz * sign;
    }
    return true;
  }

  private overlap(s: Obstacle, b: Board, hull: BoardHull, park: Park) {
    const pose = b.support;
    const dx = pose.x - s.x, dz = pose.z - s.z;
    const u = dx * s.cos - dz * s.sin, v = dx * s.sin + dz * s.cos;
    const { cos, sin } = this;
    let minU = Infinity, minV = Infinity, minX = Infinity, minZ = Infinity;
    let maxU = -Infinity, maxV = -Infinity, maxX = -Infinity, maxZ = -Infinity;
    let low = Infinity, high = -Infinity;
    const keys = s.surface === "keys", roof = s.surface === "roof";
    const disc = s.surface === "vinyl";
    const grade = s.slope ?? 0;
    const elevation = s.top - Math.abs(grade) * s.halfX;
    const level = s.profile ? profileHeight(s.profile, Math.max(s.left, Math.min(s.right, pose.x)))
      : grade ? elevation + grade * Math.max(-s.halfX, Math.min(u, s.halfX))
      : keys ? s.top - (s.halfZ + Math.max(-s.halfZ, Math.min(v, s.halfZ))) * keysSlope
      : roof && park.isRoof(b.x, b.z) ? park.roofSurface(b.x, b.z) : s.top;
    const p = hull.points;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const a = x * s.cos - z * s.sin, c = x * s.sin + z * s.cos;
      const along = x * cos - z * sin, cross = x * sin + z * cos;
      minU = Math.min(minU, a);
      maxU = Math.max(maxU, a);
      minV = Math.min(minV, c);
      maxV = Math.max(maxV, c);
      minX = Math.min(minX, along);
      maxX = Math.max(maxX, along);
      minZ = Math.min(minZ, cross);
      maxZ = Math.max(maxZ, cross);
      if (Math.abs(u + a) > s.halfX || Math.abs(v + c) > s.halfZ) continue;
      if (disc && (u + a) ** 2 + (v + c) ** 2 > s.halfX ** 2) continue;
      const surface = s.profile ? profileHeight(s.profile, pose.x + x)
        : grade ? elevation + grade * (u + a) : keys ? s.top - (s.halfZ + v + c) * keysSlope
        : roof && park.isRoof(pose.x + x, pose.z + z) ? park.roofSurface(pose.x + x, pose.z + z) : s.top;
      low = Math.min(low, y + level - surface);
      high = Math.max(high, grade ? y + elevation - surface : y);
    }
    if (disc && low === Infinity) return false;
    const alignment = Math.abs(cos * s.cos + sin * s.sin), across = Math.abs(cos * s.sin - sin * s.cos);
    this.depth = Infinity;
    if (disc) {
      const length = Math.hypot(dx, dz);
      if (length) {
        let near = Infinity;
        for (let i = 0; i < p.length; i += 3) near = Math.min(near, (p[i] * dx + p[i + 2] * dz) / length);
        this.depth = s.halfX - length - near + skin;
        this.nx = dx / length;
        this.nz = dz / length;
      }
    }
    if (!this.axis(s.cos, -s.sin, u, s.halfX, minU, maxU)
      || !this.axis(s.sin, s.cos, v, s.halfZ, minV, maxV)
      || !this.axis(cos, -sin, dx * cos - dz * sin, s.halfX * alignment + s.halfZ * across, minX, maxX)
      || !this.axis(sin, cos, dx * sin + dz * cos, s.halfZ * alignment + s.halfX * across, minZ, maxZ)) return false;
    this.sample = low !== Infinity;
    this.low = pose.y + (low === Infinity ? hull.low : low);
    this.high = pose.y + (high === -Infinity ? hull.high : high);
    this.top = level;
    return this.low < level && this.high > s.bottom + Math.abs(grade) * s.halfX;
  }

  resolve(park: Park, b: Board, hull: BoardHull, previous: Previous): boolean {
    if (b.mode === "fall" || b.mode === "bail" || b.wallRide) return false;
    if (this.objects[0] !== park.solids[0]) {
      this.objects = [...park.solids, ...(park.fixtures ?? []), ...railParts(park)];
      if (park.gallery) this.objects.push(park.gallery);
      this.contacts.clear();
    }
    const pose = b.support;
    this.cos = Math.cos(pose.yaw);
    this.sin = Math.sin(pose.yaw);
    const air = b.mode === "air";
    const startX = b.x, startZ = b.z;
    let moved = false;
    const probe = b.z - Math.max(skin, previous.z - b.z);
    if (b.z < previous.z && previous.ground > flatHeight && previous.y <= previous.ground + step && b.vy <= 0
      && probe - SKATE_PARK.desk.back < hull.maxZ - hull.minZ + skin
      && park.groundHeight(b.x, probe, previous.ground + step) < previous.ground - flatHeight) {
      for (const s of park.solids) {
        if (Math.abs(s.top - previous.ground) > step || !insideSolid(s, previous.x, previous.z)
          || insideSolid(s, b.x, probe)) continue;
        if (!insideSolid(s, b.x, previous.z)) {
          pose.x += previous.x - b.x;
          b.x = previous.x;
          b.vx = 0;
        }
        pose.z += previous.z - b.z;
        b.z = previous.z;
        b.vz = 0;
        moved = true;
        break;
      }
    }
    const back = SKATE_PARK.desk.back + skin - pose.z - hull.minZ;
    if (back > 0 && !park.wallRide(b.x, park.bounds.back)) {
      pose.z += back;
      b.z += back;
      b.vz = Math.max(0, b.vz);
      moved = true;
    }
    const wall = park.terrain ? park.bounds.right : CONFIG.workstation.RIGHT_WALL_X;
    const right = pose.x + hull.maxX - wall + skin;
    if (right > 0 && (park.terrain || !park.ramps.some(part => part.right === park.bounds.right && part.axis === "x" &&
      b.z >= part.back && b.z <= part.front))) {
      pose.x -= right;
      b.x -= right;
      b.vx = Math.min(0, b.vx);
      moved = true;
    }
    for (let pass = 0; pass < shapes.passes; pass++) {
      let blocked = false;
      for (const s of this.objects) {
        if (pose.x + hull.maxX <= s.left - skin || pose.x + hull.minX >= s.right + skin
          || pose.z + hull.maxZ <= s.back - skin || pose.z + hull.minZ >= s.front + skin
          || pose.y + hull.high <= s.bottom || pose.y + hull.low >= s.top
          || (s.rail && b.mode === "grind") || !this.overlap(s, b, hull, park)) continue;
        const { top, low, high, nx, nz, depth } = this;
        const rise = top - low;
        const previousHit = this.contacts.get(s) ?? -2;
        const carried = previousHit >= this.frame - 1 &&
          (Math.max(b.y, low) + tuning.overhang >= top || (park.terrain && s.rail && air && b.vy <= 0));
        const fromAbove = previous.y >= top - seam || b.y >= top - seam || carried ||
          (s.rail && air && b.vy <= 0 && previous.y >= top - shapes.rail.radius * 2);
        if (fromAbove || (!air && b.ground + step >= top && rise <= step)) {
          if (depth <= skin + clearance || !this.sample) continue;
          this.contacts.set(s, this.frame);
          const support = !s.rail || (carried && rise > step && Math.abs(b.x - s.x) <= Math.max(s.halfX, BOARD_SHAPE.track) &&
            Math.abs(b.z - s.z) <= Math.max(s.halfZ, BOARD_SHAPE.track));
          if (previousHit < this.frame && s.rail && !support && air && b.vy < 0 && s.halfX > BOARD_SHAPE.halfLength &&
            Math.abs(b.x - s.x) <= s.halfX && Math.abs(b.z - s.z) > BOARD_SHAPE.track) {
            const start = Math.min(previous.y, top);
            const drop = start - b.y;
            if (drop > 0) {
              const gap = b.z < s.z ? s.back - skin - pose.z - hull.maxZ : s.front + skin - pose.z - hull.minZ;
              const shift = gap * drop / Math.max(drop, tuning.overhang + start - top, park.terrain ? Math.abs(gap) : 0);
              if (park.terrain && b.vz * shift < 0) b.vz = 0;
              b.z += shift;
              pose.z += shift;
              moved = true;
              if (!this.overlap(s, b, hull, park) || !this.sample) continue;
            }
          }
          if (support && air && b.vy <= 0 && b.y < top && b.ground < top - seam) {
            if (Math.cos(pose.roll) <= 0) {
              if (rise > step && depth > BOARD_SHAPE.track) {
                b.ground = top;
                return true;
              }
              pose.y += rise;
              continue;
            }
            const drop = Math.min(rise, top - b.y);
            pose.y += drop;
            b.y += drop;
            b.vy = 0;
            const outward = b.vx * nx + b.vz * nz;
            if (outward >= 0 && Math.hypot(b.vx, b.vz) < tuning.slip) {
              b.vx += nx * (tuning.slip - outward);
              b.vz += nz * (tuning.slip - outward);
            }
            if (drop >= rise) continue;
            this.low += drop;
          }
          if (!this.pivoted && !s.rail && b.y < top - seam && !insideSolid(s, b.x, b.z)) {
            const along = this.cos * nx - this.sin * nz, across = this.sin * nx + this.cos * nz;
            const span = (BOARD_SHAPE.front - BOARD_SHAPE.rear) * Math.abs(along) + 2 * BOARD_SHAPE.track * Math.abs(across);
            const angle = Math.atan2(Math.min(rise, BOARD_SHAPE.halfWidth * 2), span);
            pose.pitch -= angle * along;
            pose.roll += angle * across;
            hull.update(pose, b.steer);
            pose.y = Math.max(pose.y, b.ground - hull.low);
            this.pivoted = true;
            if (!this.overlap(s, b, hull, park) || !this.sample) continue;
          }
          pose.y += this.top - this.low;
          continue;
        }
        if (s.bottom > previous.ground && (previous.y + flatHeight <= s.bottom + seam ||
          (previous.y + BOARD_SHAPE.clearance < s.bottom && high - s.bottom < depth))
          && (insideSolid(s, previous.x, previous.z) || high - s.bottom < depth)) {
          const down = high - s.bottom + clearance;
          if (pose.y + hull.low - down >= b.ground - skin && (!park.terrain || !s.rail || b.y - down >= b.ground)) {
            pose.y -= down;
            b.y -= down;
            b.vy = Math.min(b.vy, 0);
            continue;
          }
          if (air && insideSolid(s, previous.x, previous.z)) return true;
        }
        const dx = nx * depth, dz = nz * depth;
        b.x += dx;
        b.z += dz;
        pose.x += dx;
        pose.z += dz;
        const inward = b.vx * nx + b.vz * nz;
        if (inward < 0) {
          b.vx -= nx * inward;
          b.vz -= nz * inward;
        }
        blocked = moved = true;
      }
      if (!blocked) break;
      if (pass === shapes.passes - 1 && b.mode === "ride" && previous.mode === "ride" &&
        b.ground <= step && previous.ground <= step && Math.abs(b.heading - previous.heading) < Math.PI / 2) {
        b.x = pose.x = previous.x;
        b.z = pose.z = previous.z;
        const c = Math.cos(previous.heading), s = Math.sin(previous.heading);
        const slip = b.vx * s + b.vz * c;
        const yaw = -Math.sign(b.vx * c - b.vz * s) * slip / BOARD_SHAPE.halfLength;
        const turn = Math.max(-SKATE.ride.turn, Math.min(SKATE.ride.turn, yaw)) * SKATE.ride.tick;
        b.heading = previous.heading + turn;
        b.yaw = pose.yaw = previous.yaw + turn;
        hull.update(pose, b.steer);
      }
    }
    if (moved) {
      const face = !air && b.mode !== "grind" && b.ground > 0 ? contact(park, { x: startX, z: startZ, ground: b.ground }) : undefined;
      const ground = park.groundHeight(b.x, b.z, b.y + step, face);
      if ((face && contains(face, b.x, b.z)) || (!air && b.mode !== "grind" && Math.abs(ground - b.ground) <= step)) {
        pose.y += ground - b.ground;
        b.y += ground - b.ground;
      }
      b.ground = ground;
    }
    return false;
  }
}
