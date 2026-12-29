import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";

const vinyl = CONFIG.workstation.VINYL;
const turn = 2 * Math.PI;
const radiansPerSecond = turn * vinyl.RPM / 60;

const { CENTER: center, PIVOT: pivot, TIP_OFFSET: tip } = vinyl;
const dx = center.x - pivot.x;
const dy = center.y - pivot.y;
const dz = center.z - pivot.z;
const arcRadius = Math.hypot(tip.y, tip.z);
const pitchAt = (lift: number) => Math.atan2(tip.y, tip.z) - Math.asin((dy + lift) / arcRadius);
const down = pitchAt(0);
const raised = pitchAt(vinyl.LIFT_HEIGHT);
const reachZ = Math.sqrt(arcRadius ** 2 - dy ** 2);
const reach = Math.hypot(tip.x, reachZ);
const toSpindle = Math.hypot(dx, dz);
const swing = Math.acos((reach ** 2 + toSpindle ** 2 - vinyl.GROOVE_RADIUS ** 2) / (2 * reach * toSpindle));
export const grooveYaw = Math.atan2(dx, dz) + swing - Math.atan2(tip.x, reachZ);

export type RecordPrint = {
  stock: string;
  seed: number;
  image: HTMLCanvasElement;
};

export type Selection = {
  index: number;
  art: HTMLImageElement | HTMLCanvasElement;
  label: HTMLImageElement | HTMLCanvasElement;
  print?: RecordPrint;
};

export class RecordPlayer {
  private record: Selection | null = null;
  private listeners = new Set<() => void>();
  readonly current = () => this.record;

  readonly subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };

  replace(selection: Selection | null) {
    this.record = selection;
    for (const listener of this.listeners) listener();
  }

  private lift = 0;
  private swing = 0;

  cue(change: number) {
    this.lift = MathUtils.smoothstep(change,0,.066) * (1 - MathUtils.smoothstep(change,.847,.958));
    this.swing = MathUtils.smootherstep(change,.042,.18) * (1 - MathUtils.smootherstep(change,.7,.856));
  }

  get pitch() { return MathUtils.lerp(this.tilt,raised,this.lift); }
  get yaw() { return MathUtils.lerp(grooveYaw,.113,this.swing); }
  button: HTMLButtonElement | null = null;
  private deskButton: HTMLButtonElement | null = null;
  rotation = 0;
  private tilt = down;
  private playing = true;
  private speed = 1;
  private reduced = false;

  private syncButton() {
    this.button?.setAttribute("aria-pressed", String(this.playing));
    this.deskButton?.setAttribute("aria-pressed", String(this.playing));
  }

  attachDesk(node: HTMLButtonElement | null) {
    this.deskButton = node;
    this.syncButton();
  }

  attach(node: HTMLButtonElement | null) {
    this.button = node;
    this.syncButton();
  }

  toggle() {
    this.playing = !this.playing;
    if (this.reduced) this.speed = Number(this.playing);
    this.syncButton();
  }

  advance(delta: number, reduced: boolean) {
    if (this.reduced !== reduced) {
      this.reduced = reduced;
      this.playing = !reduced;
      this.speed = Number(this.playing);
      this.tilt = down;
      this.syncButton();
    }

    const target = Number(this.playing);
    let seconds = delta * this.speed;
    if (this.speed !== target) {
      const ramp = Math.min(delta, Math.abs(target - this.speed) * vinyl.CUE_SECONDS);
      const next = MathUtils.clamp(this.speed + (this.playing ? delta : -delta) / vinyl.CUE_SECONDS, 0, 1);
      seconds = (this.speed + next) * ramp / 2 + next * (delta - ramp);
      this.speed = next;
      this.tilt = MathUtils.lerp(raised, down, MathUtils.smootherstep(next, 0, 1));
    }
    if (seconds) this.rotation = (this.rotation - radiansPerSecond * seconds) % turn;
  }
}
