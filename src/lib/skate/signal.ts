import { MathUtils } from "three";
import { SKATE } from "@/config/skate";
import type { SkateBoard, SkateEvent } from "./game";
import type { Park } from "./park";

const { signal } = SKATE.camera;
const { damp, smoothstep } = MathUtils;

export class SkateSignal {
  private time = 0;
  field = 0;
  loss: number = signal.base;
  burst = 0;

  accept(event: SkateEvent) {
    if (event.type === "bail") this.burst = 1;
    if (event.type === "grind") this.burst = Math.max(this.burst, signal.rail);
    if (event.type === "reset") this.burst = signal.restart;
    if (event.type === "land") {
      const impact = smoothstep(event.impact ?? 0, .13, 1.06);
      this.burst = Math.max(this.burst, signal.landing * impact);
    }
  }

  update(dt: number, board: SkateBoard, { tunnel, roof }: Park) {
    this.time = (this.time + dt) % 120;
    this.field = Math.floor(this.time * signal.rate);
    this.burst *= Math.exp(-signal.decay * dt);
    if (this.burst < .002) this.burst = 0;
    const side = Math.max(tunnel.left - board.x, board.x - tunnel.right);
    const shield = smoothstep(tunnel.front - board.z, -.095, .02) *
      (1 - smoothstep(side, 0, .22)) * (1 - smoothstep(board.y, tunnel.height, roof.height));
    const travel = smoothstep(board.speed, 0, SKATE.ride.cruise);
    const target = signal.base + travel * signal.travel + board.boost * signal.boost +
      shield * signal.behind + (board.mode === "grind" ? signal.grind : 0);
    this.loss = damp(this.loss, Math.min(1, target), signal.response, dt);
  }
}
