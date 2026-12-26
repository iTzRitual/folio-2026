import { SKATE } from "@/config/skate";
import type { SkateEvent } from "./game";

const { maxMultiplier, comboGrace, receiptDuration } = SKATE.presentation;
const recordKey = "folio.skate.best.v1";
export type RecordScore = { score: number; line: string };

export function readRecord(): RecordScore {
  try {
    const saved = JSON.parse(localStorage.getItem(recordKey) ?? "null");
    if (Number.isSafeInteger(saved?.score) && saved.score > 0 && typeof saved.line === "string")
      return { score: saved.score, line: saved.line.slice(0, 240) };
  } catch {}
  return { score: 0, line: "" };
}

export function storeRecord(record: RecordScore) {
  try {
    if (record.score > readRecord().score) localStorage.setItem(recordKey, JSON.stringify(record));
  } catch {}
}

export class SkateScore {
  total = 0;
  base = 0;
  multiplier = 0;
  count = 0;
  remaining = 0;
  status: "idle" | "active" | "landing" | "banked" | "record" | "bail" = "idle";
  tricks: string[] = [];
  private repeats = new Map<string, number>();

  constructor(public best: RecordScore, private onBank: (record: boolean) => void) {}

  get points() { return this.base * this.multiplier; }

  private clear() {
    this.base = this.multiplier = this.count = this.remaining = 0;
    this.tricks.length = 0;
    this.repeats.clear();
    this.status = "idle";
  }

  private bank() {
    const record = this.points > this.best.score;
    this.total += this.points;
    if (record) {
      this.best = { score: this.points, line: (this.count > this.tricks.length ? "… + " : "") + this.tricks.join(" + ") };
      storeRecord(this.best);
    }
    this.status = record ? "record" : "banked";
    this.remaining = receiptDuration;
    this.onBank(record);
  }

  finish() {
    if (this.status === "landing") this.bank();
  }

  update(dt: number) {
    if (!this.remaining) return;
    this.remaining = Math.max(0, this.remaining - dt);
    if (!this.remaining) {
      if (this.status === "landing") this.bank();
      else this.clear();
    }
  }

  accept(event: SkateEvent) {
    switch (event.type) {
      case "reset":
        this.finish();
        this.clear();
        break;
      case "bail":
        if (this.status !== "active" && this.status !== "landing") this.clear();
        this.status = "bail";
        this.remaining = receiptDuration;
        break;
      case "land":
        if (this.status === "active" && this.points) {
          this.status = "landing";
          this.remaining = comboGrace;
        }
        break;
      case "hold":
        if (this.status === "active") this.base += event.points;
        break;
      case "pop":
      case "manual":
      case "grind":
      case "trick":
        if (this.status !== "active" && this.status !== "landing") this.clear();
        this.status = "active";
        this.remaining = 0;
        if (event.type === "trick") {
          const seen = this.repeats.get(event.name) ?? 0;
          this.repeats.set(event.name, seen + 1);
          this.base += Math.max(1, Math.round(event.points / Math.min(4, seen + 1)));
          this.multiplier = Math.min(maxMultiplier, ++this.count);
          this.tricks.push(event.name);
          if (this.tricks.length > 6) this.tricks.shift();
        }
    }
  }
}
