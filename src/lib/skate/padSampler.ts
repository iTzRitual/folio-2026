import { SKATE } from "@/config/skate";
import { SKATE_GESTURE } from "@/config/skateGesture";
import { PadSample, type SkatePad } from "./pad";

const { intervalMs, capacity } = SKATE_GESTURE.sampling;
const staleMs = (SKATE.ride.maxFrame + SKATE.ride.tick) * 1000;

export class PadSampler {
  private readonly queue = Array.from({ length: capacity }, () => new PadSample());
  private timer?: number;
  private enabled = false;
  private head = 0;
  private count = 0;
  private last = -Infinity;
  private now = 0;

  constructor(private readonly pad: SkatePad) {}

  bind() {
    this.enabled = typeof navigator !== "undefined" && typeof navigator.getGamepads === "function";
    return () => {
      this.enabled = false;
      this.stop();
    };
  }

  stop() {
    if (this.timer !== undefined) {
      window.clearInterval(this.timer);
      window.removeEventListener("gamepadrawinputchanged", this.raw);
      this.timer = undefined;
    }
    this.discard();
    this.last = -Infinity;
  }

  discard() {
    const latest = (this.head + this.count - 1 + capacity) % capacity;
    this.pad.suppress(this.count ? this.queue[latest] : undefined);
    this.head = this.count = 0;
  }

  private get next() { return this.queue[(this.head + this.count) % capacity]; }

  private record(at: number) {
    this.last = at;
    if (this.count === capacity) this.head = (this.head + 1) % capacity;
    else this.count++;
  }

  private raw = (event: Event) => {
    const pad = (event as GamepadEvent).gamepad;
    if (document.hidden) return;
    const at = performance.now();
    if (this.pad.readRaw(pad, at, this.next)) this.record(at);
  };

  private devices(paused: boolean) {
    try { return navigator.getGamepads(); }
    catch {
      this.enabled = false;
      this.stop();
      this.pad.poll([], performance.now(), paused);
    }
  }

  private capture = () => {
    if (document.hidden) return this.stop();
    const devices = this.devices(false);
    if (!devices) return;
    const at = performance.now();
    if (!this.pad.poll(devices, at, false, this.next)) return this.stop();
    this.record(at);
    if (this.timer !== undefined) return;
    this.timer = window.setInterval(this.capture, intervalMs);
    window.addEventListener("gamepadrawinputchanged", this.raw);
  };

  frame(paused: boolean, started: boolean) {
    if (!this.enabled) return;
    if (document.hidden) return this.stop();
    if (paused || !started) {
      if (this.timer !== undefined) this.stop();
      const pads = this.devices(paused);
      if (pads) this.pad.poll(pads, performance.now(), paused);
      return;
    }
    if (performance.now() - this.last >= intervalMs) this.capture();
    this.now = performance.now();
  }

  consume(remaining: number) {
    const through = this.now - remaining * 1000;
    while (this.count) {
      const sample = this.queue[this.head];
      if (sample.at > through + 1e-6) break;
      this.head = (this.head + 1) % capacity;
      this.count--;
      if (sample.at >= this.now - staleMs) this.pad.apply(sample, false);
    }
  }
}
