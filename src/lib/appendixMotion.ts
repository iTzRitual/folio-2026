import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import type { Publication } from "./qualificationsLayout";

type Layout = NonNullable<Publication["appendix"]>;
const A = CONFIG.qualifications.APPENDIX;
const ease = (t: number) => 1 - (1 - MathUtils.clamp(t, 0, 1)) ** 3;
const textHeight = (layout: Layout) => layout.noteSize * (layout.note.length * A.NOTE_LINE + A.NOTE_GAP);

export function appendixBounds(layout: Layout, active: boolean) {
  const { width, height, expanded, drop } = layout;
  if (!active) return { left: 0, top: 0, width, height };
  const note = textHeight(layout);
  return {
    left: width - expanded, top: Math.min(0, drop - note),
    width: expanded, height: expanded / A.ASPECT + Math.max(note, drop),
  };
}

export class AppendixMotion {
  active = false;
  private from = 0;
  private time = 0;
  private progress = 0;
  private fade = 0;

  update(active: boolean, dt: number, reduced: boolean) {
    if (this.active !== active) {
      this.active = active;
      this.from = this.progress;
      this.time = 0;
    }
    this.time += Math.min(dt, CONFIG.detailsReveal.MAX_FRAME_DELTA);
    const t = reduced ? 1 : ease(this.time / (active ? A.ENTER : A.EXIT));
    const progress = MathUtils.lerp(this.from, Number(active), t);
    const fade = active ? reduced ? 1 : ease((this.time - A.DELAY) / A.REVEAL) : 0;
    const dirty = this.progress !== progress || this.fade !== fade;
    this.progress = progress;
    this.fade = fade;
    return dirty;
  }

  frame(layout: Layout) {
    const width = MathUtils.lerp(layout.width, layout.expanded, this.progress);
    const offset = layout.drop * this.progress;
    const caption = Math.max(0, 1 - this.progress * 3);
    return {
      width, height: width / A.ASPECT, offset, radius: MathUtils.lerp(A.RADIUS, A.OPEN_RADIUS, this.progress),
      caption, labelTop: layout.height - layout.size - (1 - caption) * layout.size,
      noteFade: this.fade, noteTop: offset - textHeight(layout) + A.RISE * (1 - this.fade),
    };
  }
}
