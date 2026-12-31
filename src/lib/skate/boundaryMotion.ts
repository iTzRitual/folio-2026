import { MathUtils, Vector3 } from "three";
import { SKATE } from "@/config/skate";
import { SKATE_BOUNDARY } from "@/config/skateBoundary";
import { BOARD_SHAPE } from "@/config/skateSupport";
import type { Course } from "./course";
import { H } from "./klodzkoPlan";
import { parkBoundary, type BoundaryPoint } from "./parkBoundary";
import type { SkateBoard } from "./ride";
import { groundAt } from "./terrain";

const { post, ribbon, settle } = SKATE_BOUNDARY;
const { tick } = SKATE.ride;
const gravity = H(SKATE_BOUNDARY.gravity);
const { halfWidth, halfLength, clearance } = BOARD_SHAPE;
const height = H(ribbon.height), width = H(ribbon.width);
const { clamp, lerp } = MathUtils;
const delta = new Vector3();

function floor(course: Course, point: Vector3) {
  return course.supported(point.x, point.z) ? groundAt(course.ramps, point.x, point.z) : -Infinity;
}

function advance(point: Vector3, velocity: Vector3, course: Course, offset: number) {
  const { x, y, z } = point;
  velocity.y -= gravity * tick;
  point.addScaledVector(velocity, tick);
  const surface = floor(course, point) + offset;
  if (point.y >= surface) return;
  if (y < surface - H(post.footRadius)) {
    point.x = x;
    point.z = z;
    velocity.x *= -post.rebound;
    velocity.z *= -post.rebound;
    return;
  }
  point.y = surface;
  const drag = Math.exp(-post.friction * tick);
  velocity.x *= drag;
  velocity.z *= drag;
  if (velocity.y < 0) velocity.y *= -post.rebound;
}

export class BoundaryPost {
  readonly home: Vector3;
  readonly base = new Vector3();
  readonly head = new Vector3();
  private readonly low = new Vector3();
  private readonly high = new Vector3();
  fallen = false;
  touching = false;
  active = 0;
  version = 0;

  constructor(point: BoundaryPoint) {
    this.home = new Vector3(...point);
    this.reset();
  }

  reset() {
    this.base.copy(this.home);
    this.head.copy(this.home).y += height;
    this.low.setScalar(0);
    this.high.setScalar(0);
    this.fallen = this.touching = false;
    this.active = 0;
    this.version++;
  }

  get lost() { return this.fallen && this.base.y < -SKATE.fall.depth * 2; }

  hit(vx: number, vz: number, topple: boolean) {
    if (this.fallen) return;
    this.active = settle;
    if (topple) {
      this.fallen = true;
      this.low.set(vx * .42, H(1.05), vz * .42);
      this.high.set(vx * 1.38, H(1.05), vz * 1.38);
    } else {
      this.high.x += vx;
      this.high.z += vz;
    }
  }

  step(course: Course) {
    if (this.active <= 0) return;
    const { base, head, high, low } = this;
    this.active -= tick;
    this.version++;
    if (!this.fallen) {
      high.x -= post.spring * (head.x - base.x) * tick;
      high.z -= post.spring * (head.z - base.z) * tick;
      high.multiplyScalar(Math.exp(-post.damping * tick));
      head.addScaledVector(high, tick).sub(base).setLength(height).add(base);
      if (high.lengthSq() < 1e-8 && Math.abs(head.y - base.y - height) < 1e-7) this.active = 0;
      if (this.active <= 0) head.copy(base).y += height;
      return;
    }
    const vertical = (head.y - base.y) / height;
    advance(base, low, course, H(post.footRadius) * Math.sqrt(Math.max(0, 1 - vertical ** 2)));
    advance(head, high, course, H(post.radius) + Math.max(0, -vertical) * H(post.height - ribbon.height));
    delta.subVectors(head, base);
    const error = delta.length() - height;
    delta.normalize();
    const relative = high.dot(delta) - low.dot(delta);
    base.addScaledVector(delta, error * (1 - post.footWeight));
    head.addScaledVector(delta, -error * post.footWeight);
    low.addScaledVector(delta, relative * (1 - post.footWeight));
    high.addScaledVector(delta, -relative * post.footWeight);
    if (this.lost) this.active = 0;
  }
}

const divisions = ribbon.divisions;
const drag = Math.exp(-ribbon.damping * tick);

class Strand {
  readonly points = Array.from({ length: divisions + 1 }, () => new Vector3());
  private readonly previous = this.points.map(() => new Vector3());
  private length = 0;

  release(vx: number, vz: number) {
    const { points } = this;
    this.length = 0;
    for (let i = 1; i <= divisions; i++) {
      const t = i / divisions;
      this.length += points[i].distanceTo(points[i - 1]);
      delta.subVectors(points[0], points[i]).setLength(H(ribbon.recoil));
      this.previous[i].copy(points[i]).addScaledVector(delta, -tick * t);
      this.previous[i].x -= vx * tick * t * t;
      this.previous[i].z -= vz * tick * t * t;
    }
    this.length /= divisions;
  }

  step(anchor: Vector3, course: Course) {
    const { points, previous, length } = this;
    points[0].copy(anchor);
    for (let i = 1; i <= divisions; i++) {
      const p = points[i];
      delta.subVectors(p, previous[i]);
      previous[i].copy(p);
      p.addScaledVector(delta, drag);
      p.y -= gravity * tick ** 2;
    }
    for (let pass = 0; pass < ribbon.iterations; pass++) {
      for (let i = 1; i <= divisions; i++) {
        const a = points[i - 1], b = points[i];
        delta.subVectors(b, a);
        delta.multiplyScalar(1 - length / Math.max(delta.length(), 1e-9));
        if (i > 1) a.addScaledVector(delta, .5);
        b.addScaledVector(delta, i === 1 ? -1 : -.5);
      }
    }
    for (let i = 1; i <= divisions; i++) {
      const p = points[i], last = previous[i], a = points[i - 1];
      p.sub(a).setLength(length).add(a);
      const surface = floor(course, p) + width / 2;
      if (p.y >= surface) continue;
      if (last.y < surface - width * .5) {
        p.x = last.x;
        p.z = last.z;
      } else {
        p.y = last.y = surface;
        last.lerp(p, .42);
      }
      p.sub(a).clampLength(0, length).add(a);
    }
  }
}

export class BoundarySpan {
  readonly left = new Strand();
  readonly right = new Strand();
  readonly length: number;
  readonly run: number;
  readonly dx: number;
  readonly dz: number;
  torn = false;
  cut = .5;
  version = 0;
  private active = 0;
  private firstVersion = 0;
  private lastVersion = 0;

  constructor(readonly a: BoundaryPost, readonly b: BoundaryPost) {
    const dx = b.home.x - a.home.x, dz = b.home.z - a.home.z;
    this.run = Math.hypot(dx, dz);
    this.dx = dx / this.run;
    this.dz = dz / this.run;
    this.length = a.home.distanceTo(b.home);
    this.shape();
  }

  sag(t: number) {
    return 4 * t * (1 - t) * ribbon.sag * this.run;
  }

  private shape() {
    this.firstVersion = this.a.version;
    this.lastVersion = this.b.version;
    for (let i = 0; i <= divisions; i++) {
      const t = i / divisions;
      const u = this.cut * t, v = 1 - (1 - this.cut) * t;
      this.left.points[i].lerpVectors(this.a.head, this.b.head, u).y -= this.sag(u);
      this.right.points[i].lerpVectors(this.a.head, this.b.head, v).y -= this.sag(v);
    }
    this.version++;
  }

  reset() {
    this.cut = .5;
    this.torn = false;
    this.active = 0;
    this.shape();
  }

  tear(at: number, vx: number, vz: number) {
    if (this.torn) return;
    this.torn = true;
    this.active = settle;
    this.cut = clamp(at, ribbon.seam, 1 - ribbon.seam);
    this.shape();
    this.left.release(vx, vz);
    this.right.release(vx, vz);
    this.a.hit(vx * (1 - this.cut), vz * (1 - this.cut), false);
    this.b.hit(vx * this.cut, vz * this.cut, false);
  }

  step(course: Course) {
    if (!this.torn) {
      if (this.firstVersion !== this.a.version || this.lastVersion !== this.b.version) this.shape();
    } else if (this.active > 0 || this.a.active > 0 || this.b.active > 0) {
      this.active -= tick;
      this.left.step(this.a.head, course);
      this.right.step(this.b.head, course);
      this.version++;
    }
  }
}

const samples = 5;
const reach = halfLength + H(post.footRadius);

function hitsPost(a: Vector3, b: Vector3, home: Vector3, top: number, radius: number) {
  const x = home.x - a.x, z = home.z - a.z, dx = b.x - a.x, dz = b.z - a.z;
  const min = home.y - 2 * halfWidth, max = home.y + top;
  if (Math.min(a.y, b.y) > max || Math.max(a.y, b.y) < min) return false;
  const dy = b.y - a.y;
  const enter = dy ? Math.max(0, ((dy > 0 ? min : max) - a.y) / dy) : 0;
  const exit = dy ? Math.min(1, ((dy > 0 ? max : min) - a.y) / dy) : 1;
  const t = clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), enter, exit);
  return (x - t * dx) ** 2 + (z - t * dz) ** 2 <= (halfWidth + radius) ** 2;
}

function tapeContact(span: BoundarySpan, p: Vector3, q: Vector3, dt: number) {
  const { dx, dz, run } = span;
  const a = span.a.home, b = span.b.home;
  const before = (p.x - a.x) * dz - (p.z - a.z) * dx;
  const after = (q.x - a.x) * dz - (q.z - a.z) * dx;
  if (Math.min(before, after) > halfWidth || Math.max(before, after) < -halfWidth) return -1;
  const travel = after - before;
  const u = ((p.x - a.x) * dx + (p.z - a.z) * dz) / run;
  const v = ((q.x - a.x) * dx + (q.z - a.z) * dz) / run;
  if (Math.min(u, v) > 1 || Math.max(u, v) < 0) return -1;
  const start = p.y - lerp(a.y, b.y, u), end = q.y - lerp(a.y, b.y, v);
  const top = height + width / 2;
  const landing = start > top - span.sag(u) && end <= top - span.sag(v);
  if (!landing && (!travel || (before * after > 0 &&
    (Math.abs(after) >= Math.abs(before) || Math.abs(travel) < H(ribbon.tearSpeed) * dt)))) return -1;
  const side = Math.sign(travel) * halfWidth;
  let enter = travel ? Math.max(0, (-side - before) / travel) : 0;
  let exit = travel ? Math.min(1, (side - before) / travel) : 1;
  if (v !== u) {
    enter = Math.max(enter, ((v > u ? 0 : 1) - u) / (v - u));
    exit = Math.min(exit, ((v > u ? 1 : 0) - u) / (v - u));
  }
  if (exit < enter) return -1;
  const first = lerp(u, v, enter), last = lerp(u, v, exit);
  const low = lerp(start, end, enter), high = lerp(start, end, exit);
  if (Math.max(low, high) < -2 * halfWidth) return -1;
  if (low <= top - span.sag(first)) return first;
  return high <= top - span.sag(last) ? last : -1;
}

function capture(board: SkateBoard, points: Vector3[]) {
  const loose = board.mode === "fall" || board.mode === "bail";
  const { x, y, z, yaw, pitch, roll } = loose ? board : board.support;
  const cp = Math.cos(pitch), dy = Math.sin(pitch);
  const dx = cp * Math.cos(yaw), dz = -cp * Math.sin(yaw);
  const low = y + (loose ? clearance : 0) - Math.abs(cp) *
    (clearance * Math.abs(Math.cos(roll)) + halfWidth * Math.abs(Math.sin(roll)));
  for (let i = 0; i < samples; i++) {
    const along = (i / (samples - 1) * 2 - 1) * (halfLength - halfWidth);
    points[i].set(x + along * dx, low + along * dy, z + along * dz);
  }
}

export class BoundaryMotion {
  readonly posts: BoundaryPost[] = [];
  readonly spans: BoundarySpan[] = [];
  private from = Array.from({ length: samples }, () => new Vector3());
  private to = this.from.map(() => new Vector3());
  private resets = -1;
  private remainder = 0;
  private moving = 0;

  constructor(private readonly course: Course) {
    for (const line of parkBoundary(course)) {
      let last: BoundaryPost | undefined;
      for (const point of line) {
        const current = new BoundaryPost(point);
        this.posts.push(current);
        if (last) this.spans.push(new BoundarySpan(last, current));
        last = current;
      }
    }
  }

  private contacts(dt: number, yaw: number) {
    const middle = (samples - 1) / 2;
    const start = this.from[middle], end = this.to[middle];
    const left = Math.min(start.x, end.x) - reach, right = Math.max(start.x, end.x) + reach;
    const back = Math.min(start.z, end.z) - reach, front = Math.max(start.z, end.z) + reach;
    const velocity = delta.subVectors(end, start).setY(0).divideScalar(dt).clampLength(0, SKATE.ride.turbo);
    const vx = velocity.x, vz = velocity.z;
    for (const p of this.posts) {
      if (p.fallen) continue;
      const { x, z } = p.home;
      const touching = p.touching;
      p.touching = false;
      if (x < left || x > right || z < back || z > front) continue;
      for (let i = 0; i < samples; i++) {
        const a = this.from[i], b = this.to[i];
        if (!hitsPost(a, b, p.home, H(post.height), H(post.radius)) &&
          !hitsPost(a, b, p.home, H(post.footHeight), H(post.footRadius))) continue;
        p.touching = true;
        const speed = Math.hypot(vx, vz);
        const drop = a.y >= p.home.y + H(post.height) ? (a.y - b.y) / dt : 0;
        const topple = Math.max(speed, drop) >= H(post.tipSpeed);
        if (!touching || topple) {
          const push = Math.max(0, Math.min(drop, SKATE.ride.turbo) - speed) * .5;
          p.hit(vx + push * Math.cos(yaw), vz - push * Math.sin(yaw), topple);
          this.moving = settle;
        }
        break;
      }
    }
    for (const span of this.spans) {
      if (span.torn) continue;
      const a = span.a.home, b = span.b.home;
      if (span.a.fallen || span.b.fallen) {
        span.tear(span.a.fallen ? 0 : 1, vx * .52, vz * .52);
        continue;
      }
      if (Math.max(a.x, b.x) < left || Math.min(a.x, b.x) > right ||
        Math.max(a.z, b.z) < back || Math.min(a.z, b.z) > front) continue;
      for (let i = 0; i < samples; i++) {
        const u = tapeContact(span, this.from[i], this.to[i], dt);
        if (u < 0) continue;
        span.tear(u, vx * .62, vz * .62);
        this.moving = settle;
        break;
      }
    }
  }

  update(board: SkateBoard, dt: number, resets: number) {
    if (this.resets !== resets) {
      this.resets = resets;
      this.moving = this.remainder = 0;
      for (const p of this.posts) p.reset();
      for (const span of this.spans) span.reset();
      capture(board, this.from);
      return true;
    }
    if (dt <= 0) return false;
    capture(board, this.to);
    if (!this.from[0].equals(this.to[0]) || !this.from[samples - 1].equals(this.to[samples - 1])) this.contacts(dt, board.yaw);
    const swap = this.from;
    this.from = this.to;
    this.to = swap;
    if (this.moving <= 0) return false;
    this.remainder += Math.min(dt, SKATE.ride.maxFrame);
    while (this.remainder + 1e-10 >= tick) {
      this.remainder -= tick;
      this.moving -= tick;
      for (const p of this.posts) p.step(this.course);
      for (const span of this.spans) span.step(this.course);
    }
    return true;
  }
}
