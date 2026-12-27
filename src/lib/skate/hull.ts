import { SKATE_COLLISION as tuning } from "@/config/skateCollision";
import { SKATE } from "@/config/skate";
import { BOARD_SHAPE as board, type SupportPose } from "./support";

function silhouette() {
  const shape: number[] = [];
  const trucks: { start: number; end: number; axle: number; sign: number }[] = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < tuning.deckSections.length; i++) {
      const [u, w, low, high] = tuning.deckSections[i];
      if (!u && sign === -1) continue;
      if (i) {
        const [start, width, bottom, top] = tuning.deckSections[i - 1];
        for (let j = 1; j < (u - start) / 2; j++) {
          const t = j * 2 / (u - start);
          for (const v of [-1, 1]) {
            const z = v * (width + (w - width) * t) * board.unit;
            shape.push(sign * (start + 2 * j) * board.unit, (bottom + (low - bottom) * t) * board.unit, z);
            shape.push(sign * (start + 2 * j) * board.unit, (top + (high - top) * t) * board.unit, z);
          }
        }
      }
      for (const v of [-1, 0, 1]) {
        shape.push(sign * u * board.unit, low * board.unit, v * w * board.unit);
        shape.push(sign * u * board.unit, high * board.unit, v * w * board.unit);
      }
    }
    const axle = sign > 0 ? board.front : board.rear;
    const axleY = sign > 0 ? board.frontY : board.rearY;
    const start = shape.length;
    for (const v of [-1, 1]) {
      shape.push(axle, axleY, v * board.halfWidth);
      for (const dir of [-1, 1]) {
        const z = v * (board.track + dir * (board.wheelWidth / 2 - board.shoulder));
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4;
          shape.push(axle + board.radius * Math.cos(a), axleY + board.radius * Math.sin(a), z);
        }
      }
    }
    shape.push(axle, -board.truck, 0);
    trucks.push({ start, end: shape.length, axle, sign });
    shape.push(sign > 0 ? board.casting.front : board.casting.rear, -board.casting.height, 0);
  }
  return { model: new Float64Array(shape), trucks };
}

const { model, trucks } = silhouette();

export class BoardHull {
  readonly points = new Float64Array(model.length);
  minX = 0;
  maxX = 0;
  minZ = 0;
  maxZ = 0;
  low = 0;
  high = 0;

  update({ yaw, pitch, roll }: SupportPose, steer = 0) {
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const lean = roll + steer * SKATE.ride.trucks.leanRatio;
    const cr = Math.cos(lean), sr = Math.sin(lean);
    const flat = Math.cos(roll), bank = Math.sin(roll);
    const turn = Math.sin(steer), straight = Math.cos(steer);
    const world = this.points;
    let left = Infinity, right = -Infinity, front = -Infinity, back = Infinity;
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < model.length; i += 3) {
      let px = model[i], pz = model[i + 2];
      const py = model[i + 1];
      const truck = trucks[i < trucks[0].end ? 0 : 1];
      const wheel = steer && i >= truck.start && i < truck.end;
      if (wheel) {
        const x = px - truck.axle;
        px = truck.axle + x * straight - pz * turn * truck.sign;
        pz = x * turn * truck.sign + pz * straight;
      }
      const ry = wheel ? py * flat - pz * bank : py * cr - pz * sr;
      const rz = wheel ? pz * flat + py * bank : pz * cr + py * sr;
      const tx = px * cp - ry * sp;
      const x = world[i] = ca * tx + sa * rz;
      const y = world[i + 1] = px * sp + ry * cp;
      const z = world[i + 2] = ca * rz - sa * tx;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < low) low = y;
      if (y > high) high = y;
      if (z < back) back = z;
      if (z > front) front = z;
    }
    this.minX = left;
    this.maxX = right;
    this.minZ = back;
    this.maxZ = front;
    this.low = low;
    this.high = high;
  }
}
