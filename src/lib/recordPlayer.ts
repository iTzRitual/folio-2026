import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import type { VinylFluid } from "./vinylFluid";

const vinyl = CONFIG.workstation.VINYL;
const turn = 2 * Math.PI;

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
  number: number;
  reverse: boolean;
  rpm?: number;
  surface?: HTMLCanvasElement | HTMLImageElement;
  fluid?: VinylFluid;
};

export type Selection = {
  index: number;
  art: HTMLImageElement | HTMLCanvasElement;
  label: HTMLImageElement | HTMLCanvasElement;
  print?: RecordPrint;
};

export type LocalTransport = {
  readonly started: boolean;
  readonly paused: boolean;
  volume: number;
  toggle(): void;
};

type DeckAction = (source: HTMLButtonElement, keyboard: boolean) => void;

export class RecordPlayer {
  constructor(readonly library = false) {
    this.loaded = !library;
    this.speed = Number(!library);
    this.playing = !library;
  }

  loaded: boolean;
  audio: LocalTransport | null = null;
  private firstDrop = false;
  private open: DeckAction | null = null;
  private record: Selection | null = null;
  private listeners = new Set<() => void>();
  readonly current = () => this.record;

  readonly subscribe = (notify: () => void) => {
    this.listeners.add(notify);
    return () => { this.listeners.delete(notify); };
  };

  replace(selection: Selection | null) {
    this.firstDrop = !this.loaded;
    this.loaded = true;
    if (this.firstDrop) this.cue(0);
    this.record = selection;
    this.syncButton();
    for (const listener of this.listeners) listener();
  }

  private lift = 0;
  private swing = 0;

  cue(change: number) {
    if (change >= 1) this.firstDrop = false;
    this.lift = MathUtils.smoothstep(change,0,.066) * (1 - MathUtils.smoothstep(change,.847,.958));
    this.swing = (this.firstDrop ? 1 : MathUtils.smootherstep(change,.042,.18)) * (1 - MathUtils.smootherstep(change,.7,.856));
  }

  get pitch() { return this.loaded ? MathUtils.lerp(this.tilt,raised,this.lift) : 0; }
  get yaw() { return this.loaded ? MathUtils.lerp(grooveYaw,this.firstDrop ? 0 : .113,this.swing) : 0; }
  button: HTMLButtonElement | null = null;
  private deskButton: HTMLButtonElement | null = null;
  private cabinetButton: HTMLButtonElement | null = null;
  rotation = 0;
  private tilt = down;
  private playing = true;
  private speed = 1;
  private reduced = false;

  get action() {
    if (!this.library) return "Spin record";
    if (this.audio) return this.audio.paused ? "Play" : "Pause";
    if (!this.hasAlbum) return "Select vinyl to play";
    return this.panelExpanded ? "Minimize Apple Music controls" : "Show Apple Music controls";
  }

  hasAlbum = false;
  private panelExpanded = false;
  get spinning() { return this.playing; }
  private get rate() { return turn * (this.record?.print?.rpm ?? vinyl.RPM) / 60; }
  get angularVelocity() { return -this.rate * this.speed; }

  private syncButton() {
    for (const button of [this.button, this.deskButton, this.cabinetButton]) {
      if (!button) continue;
      if (this.library) {
        button.removeAttribute("aria-pressed");
        if (this.hasAlbum && !this.audio) button.setAttribute("aria-expanded", String(this.panelExpanded));
        else button.removeAttribute("aria-expanded");
        if (this.audio) button.removeAttribute("aria-haspopup");
        else button.setAttribute("aria-haspopup", "dialog");
      } else button.setAttribute("aria-pressed", String(this.playing));
      button.setAttribute("aria-label", this.action);
      button.setAttribute("data-scene-action", this.action);
    }
  }

  setAlbum(available: boolean) {
    this.hasAlbum = available;
    if (!available) this.panelExpanded = false;
    this.syncButton();
  }

  setPanelExpanded(expanded: boolean) {
    if (this.panelExpanded === expanded) return;
    this.panelExpanded = expanded;
    this.syncButton();
  }

  bindLibrary(handler: DeckAction) {
    this.open = handler;
    return () => { if (this.open === handler) this.open = null; };
  }

  activate(source: HTMLButtonElement, keyboard: boolean) {
    if (this.audio) this.audio.toggle();
    else if (this.library) this.open?.(source, keyboard);
    else this.toggle();
  }

  toggle() {
    this.setPlaying(!this.playing);
  }

  setTransport(audio: LocalTransport | null) {
    this.audio = audio;
    this.setPlaying(false);
    this.syncButton();
  }

  attachCabinet(node: HTMLButtonElement | null) {
    this.cabinetButton = node;
    this.syncButton();
  }

  attachDesk(node: HTMLButtonElement | null) {
    this.deskButton = node;
    this.syncButton();
  }

  attach(node: HTMLButtonElement | null) {
    this.button = node;
    this.syncButton();
  }

  setPlaying(playing: boolean) {
    playing = playing && this.loaded;
    if (this.playing === playing) return;
    this.playing = playing;
    if (this.reduced) this.speed = Number(this.playing);
    this.syncButton();
  }

  advance(delta: number, reduced: boolean) {
    if (this.reduced !== reduced) {
      this.reduced = reduced;
      if (!this.library) this.playing = !reduced;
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
    if (seconds) this.rotation = (this.rotation - this.rate * seconds) % turn;
    const print = this.record?.print;
    if (print?.fluid && !print.fluid.carried && !reduced) {
      print.fluid.advance(delta, 0, 0, print.reverse ? -this.angularVelocity : this.angularVelocity);
    }
  }
}
