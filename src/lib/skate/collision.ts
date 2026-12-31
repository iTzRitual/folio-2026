import { resolveTerrain } from "./terrainCollision";
import { SKATE } from "@/config/skate";
import { SKATE_COLLISION as tuning } from "@/config/skateCollision";
import { BoardHull } from "./hull";
import { resolveShell } from "./pipeContact";
import { Obstacles } from "./obstacles";
import { contains, profileSegment, rampHeight, type Park, type Ramp } from "./park";
import type { SkateBoard } from "./ride";
import { contact } from "./surface";

type Axis = "x" | "z";
const { skin, step, clearance } = tuning;

function translate(b: SkateBoard, axis: Axis, amount: number) {
  b[axis] += amount;
  b.support[axis] += amount;
  const speed = axis === "x" ? "vx" : "vz";
  if (b[speed] * amount < 0) b[speed] = 0;
}

function underside({ base, profile }: Ramp, u: number, i: number) {
  return base[i] + (base[i + 1] - base[i]) * (u - profile[i][0]) / (profile[i + 1][0] - profile[i][0]);
}

function headroom({ base, profile }: Ramp, i: number, y: number) {
  const sign = base[i + 1] > base[i] || (base[i + 1] === base[i] && i < base.length / 2) ? 1 : -1;
  let j = sign === 1 ? i + 1 : i;
  while (j > 0 && j < base.length - 1 && base[j] < y) j += sign;
  if (base[j] < y) return profile[j][0];
  const k = j - sign;
  return profile[k][0] + (y - base[k]) * (profile[j][0] - profile[k][0]) / (base[j] - base[k]);
}

export class DeckContacts {
  ceilingHit = false;
  private readonly hull = new BoardHull();
  private readonly obstacles = new Obstacles();
  private readonly previous = { x: 0, y: 0, z: 0, ground: 0, deckX: 0, deckY: 0, deckZ: 0,
    mode: "ride" as SkateBoard["mode"], heading: 0, yaw: 0 };

  reset() {
    this.obstacles.reset();
  }

  begin(b: SkateBoard) {
    this.ceilingHit = false;
    this.obstacles.begin();
    const p = this.previous;
    p.x = b.x;
    p.y = b.y;
    p.z = b.z;
    p.ground = b.ground;
    p.deckX = b.support.x;
    p.deckY = b.support.y;
    p.deckZ = b.support.z;
    p.mode = b.mode;
    p.heading = b.heading;
    p.yaw = b.yaw;
  }

  resolve(park: Park, b: SkateBoard) {
    const { hull } = this;
    const { vx, vy, vz } = b;
    if (b.mode === "bail" || b.wallRide) return false;
    hull.update(b.support, b.steer);
    const roof = park.ceiling;
    const pose = b.support;
    if (roof && pose.y + hull.high > roof.height && pose.x + hull.maxX >= roof.left &&
      pose.x + hull.minX <= roof.right && pose.z + hull.maxZ >= roof.back && pose.z + hull.minZ <= roof.front) {
      const overlap = pose.y + hull.high - roof.height + tuning.skin;
      pose.y -= overlap;
      b.y -= overlap;
      this.ceilingHit = b.vy > 0;
      if (this.ceilingHit) b.vy *= -SKATE.ride.nitro.rebound;
    }
    for (let pass = 0; pass < tuning.passes; pass++) {
      const { x, z } = b;
      const { x: px, y: py, z: pz } = b.support;
      if (this.obstacles.resolve(park, b, hull, this.previous)) return true;
      if (park.terrain) {
        resolveShell(b, hull, this.previous);
        const blocked = b.x !== x || b.z !== z;
        if (resolveTerrain(park.terrain.surfaces, b, hull, this.previous, pass === 0)) {
          const prev = this.previous;
          if (blocked && pass === tuning.passes - 1 && prev.mode === "ride" && b.mode === "ride" &&
            !prev.ground && !b.ground) {
            b.x = prev.x;
            b.z = prev.z;
            b.support.x = prev.deckX;
            b.support.y = prev.deckY;
            b.support.z = prev.deckZ;
            b.heading = prev.heading;
            b.yaw = b.support.yaw = prev.yaw;
            break;
          }
          const ground = park.groundHeight(b.x, b.z, b.y + step);
          if (b.mode !== "air" && b.mode !== "grind" && Math.abs(ground - b.y) <= step) {
            b.support.y += ground - b.y;
            b.y = ground;
          }
          b.ground = ground;
        }
        if (!pass && park.terrain.layer(b.x + hull.maxX, b.z + hull.maxZ, b.y + step) && b.mode !== "grind" && this.followSurface(park, b)) continue;
      } else for (const ramp of park.ramps) {
        const pose = b.support;
        if (pose.x + hull.maxX < ramp.left || pose.x + hull.minX > ramp.right ||
          pose.z + hull.maxZ < ramp.back || pose.z + hull.minZ > ramp.front) continue;
        if (this.ramp(b, ramp, pass === 0 && b.x === x && b.z === z)) return true;
      }
      if (b.x === x && b.z === z && (!park.terrain ||
        (b.support.x === px && b.support.y === py && b.support.z === pz))) break;
    }
    if (vx !== b.vx || vy !== b.vy || vz !== b.vz) b.speed = Math.hypot(b.vx, b.vy, b.vz);
    return false;
  }

  private followSurface(park: Park, b: SkateBoard) {
    const { previous: prev, hull } = this;
    const p = b.support;
    const dx = prev.deckX - p.x, dy = prev.deckY - p.y, dz = prev.deckZ - p.z;
    const squared = dx * dx + dy * dy + dz * dz;
    if (squared <= tuning.supportStep ** 2) return false;
    const travel = Math.hypot(b.x - prev.x, b.y - prev.y, b.z - prev.z);
    const distance = Math.max(tuning.supportStep, travel + tuning.seam);
    if (squared <= distance * distance || contact(park, b)?.field) return false;
    const t = 1 - distance / Math.sqrt(squared);
    p.x += dx * t;
    p.y += dy * t;
    p.z += dz * t;
    if (park.supported(p.x, p.z)) p.y = Math.max(p.y, -hull.low);
    return true;
  }

  private ramp(b: SkateBoard, ramp: Ramp, seated: boolean, pass = 0): boolean {
    const { previous: p, hull } = this;
    const { points } = hull;
    const { axis, profile, kind } = ramp;
    const pose = b.support;
    const horizontal = axis === "x";
    const cross = horizontal ? "z" : "x";
    const min = horizontal ? ramp.back : ramp.left, max = horizontal ? ramp.front : ramp.right;
    const start = profile[0][0], end = profile[profile.length - 1][0];
    const center = Math.min(end, Math.max(start, p[axis]));
    const i = profileSegment(profile, center);
    const top = rampHeight(ramp, center, center);
    const side = p[cross] < min ? -1 : p[cross] > max ? 1 : 0;
    const underneath = kind === "bridge" && p.y + step < top && p.y < underside(ramp, center, i);
    const movingOut = (b[cross] - p[cross]) * side > 0 && p.y + tuning.overhang >= top;
    const above = side && b.mode === "air" && p.y > step &&
      (p.y + step >= top || (kind === "bridge" && !underneath && p.mode === "air" && p.deckY >= top));
    const onFace = !side && p[axis] >= start && p[axis] <= end && p.y + step >= top;
    const riding = contains(ramp, b.x, b.z) && Math.abs(b.ground - rampHeight(ramp, b.x, b.z)) < 1e-6;
    if (seated && riding && b.mode !== "air" && !side && b.mode !== "grind") return false;
    const low = pose.y + hull.low, high = pose.y + hull.high;
    const from = Math.max(start, pose[axis] + (horizontal ? hull.minX : hull.minZ));
    const to = Math.min(end, pose[axis] + (horizontal ? hull.maxX : hull.maxZ));
    const spine = (kind === "bank" || kind === "kicker") &&
      ((from === start && profile[0][1] > step) || (to === end && profile[profile.length - 1][1] > step));
    const a = profileSegment(profile, from), d = profileSegment(profile, to);
    let tallest = 0, lowest = Infinity;
    for (let k = a; k <= d + 1; k++) {
      tallest = Math.max(tallest, profile[k][1]);
      lowest = Math.min(lowest, ramp.base[k]);
    }
    if (low >= tallest || high <= lowest) return false;
    let push = 0, barrier = 0, edge = 0, ceiling = 0, ceilingSlope = 0, lift = 0, normal = 0;
    const along = horizontal ? 0 : 2;
    for (let j = 0; j < points.length; j += 3) {
      const u = pose[axis] + points[j + along];
      if (u < start && !(kind === "wall" || (kind === "quarter" && profile[0][1] > step))) continue;
      if (u > end && !(kind === "quarter" && profile.at(-1)![1] > step)) continue;
      const v = pose[cross] + points[j + 2 - along];
      if (v < min - skin || v > max + skin) continue;
      const y = pose.y + points[j + 1];
      const k = profileSegment(profile, u);
      const [x0, h0] = profile[k], [x1, h1] = profile[k + 1];
      const slope = (h1 - h0) / (x1 - x0);
      const height = h0 + slope * (u - x0);
      const bottom = kind === "bridge" ? underside(ramp, u, k) : 0;
      if (underneath && !side) {
        if (y <= bottom - clearance + Number.EPSILON) continue;
        if (b.mode === "air") {
          const grade = (ramp.base[k + 1] - ramp.base[k]) / (x1 - x0);
          const depth = (y - bottom + clearance) / Math.hypot(1, grade);
          if (depth > ceiling) {
            ceiling = depth;
            ceilingSlope = grade;
          }
        } else {
          const delta = headroom(ramp, k, y + clearance) - u;
          if (Math.abs(delta) > Math.abs(push)) push = delta;
        }
        continue;
      }
      if (y >= height || (underneath && !movingOut && y <= bottom - clearance + Number.EPSILON)) continue;
      if (side && !above && !movingOut && !riding && b.mode !== "grind" && (top > p.y + step || height > y + step)) {
        barrier = Math.max(barrier, (side < 0 ? v - min : max - v) + skin);
        if (underneath && b.mode === "air") ceiling = Math.max(ceiling, y - bottom + clearance);
        else if (underneath) {
          const delta = headroom(ramp, k, y + clearance) - u;
          if (Math.abs(delta) > Math.abs(push)) push = delta;
        }
        continue;
      }
      if (!onFace && !riding && underneath && !movingOut && b.mode !== "air") continue;
      if (side) edge = Math.max(edge, (side < 0 ? v - min : max - v) + skin);
      const gap = spine ? height - y : (height - y) / Math.hypot(1, slope);
      if (gap > lift) {
        lift = gap;
        normal = spine ? 0 : slope;
      }
    }
    if (!barrier && edge && edge < lift && b.mode === "air" && !riding) barrier = edge;
    if (barrier) {
      const extent = horizontal ? side < 0 ? hull.maxZ : hull.minZ : side < 0 ? hull.maxX : hull.minX;
      const full = ((side < 0 ? min : max) - pose[cross] - extent) * side + skin;
      const distance = Math.min(full, barrier + tuning.seam);
      if (!ceiling || ceiling > step || ceiling >= distance || b.y - ceiling < b.ground - skin) {
        if (push && Math.abs(push) < distance) translate(b, axis, push);
        else translate(b, cross, side * distance);
        return false;
      }
    }
    if (push) translate(b, axis, push);
    if (ceiling) {
      const shift = ceiling / Math.hypot(1, ceilingSlope);
      if (b.y - shift < b.ground - skin) return true;
      b.y -= shift;
      pose.y -= shift;
      if (ceilingSlope) translate(b, axis, shift * ceilingSlope);
      b.vy = Math.min(0, b.vy);
    } else if (lift) {
      const shift = (lift + clearance) / Math.hypot(1, normal);
      pose.y += shift;
      pose[axis] -= normal * shift;
      const tolerance = side && (above || movingOut) && !riding ? step
        : !side && (kind === "quarter" || kind === "wall") ? tuning.overhang : Infinity;
      if (b.mode === "air" && lift > tolerance) {
        const distance = (lift - tolerance) / Math.hypot(1, normal);
        b.y += distance;
        b[axis] -= normal * distance;
        const velocity = horizontal ? "vx" : "vz";
        const into = (b.vy - normal * b[velocity]) / (1 + normal * normal);
        if (into < 0) {
          b[velocity] += normal * into;
          b.vy = Math.min(Math.max(0, b.vy), b.vy - into);
        }
      }
      if (pass < 7 && lift > clearance && pose.x + hull.maxX >= ramp.left && pose.x + hull.minX <= ramp.right &&
        pose.z + hull.maxZ >= ramp.back && pose.z + hull.minZ <= ramp.front)
        return this.ramp(b, ramp, false, pass + 1);
    }
    return false;
  }
}
