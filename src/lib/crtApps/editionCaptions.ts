import { MathUtils } from "three";
import { CONFIG } from "@/config/constants";
import { RAIL } from "@/config/studyRail";
import { projectsData } from "@/data/content";
import { measureProjectCaptions } from "../detailsLayout";
import { arrowOutline, captionSpan } from "../rail/lettering";
import { typeRange, type Spine } from "../rail/spine";
import { measureTextWidth } from "../textMetrics";

const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const title = 27;

function measure(ready: boolean) {
  const captions = measureProjectCaptions(title, ready, undefined, "contribution");
  const line = (text: string, size: number, drop: number) => {
    const glyphs = [];
    let prefix = "";
    let end = 0;
    for (const char of text) {
      prefix += char;
      const width = measureTextWidth(char, size, tracking, ready);
      end = measureTextWidth(prefix, size, tracking, ready);
      if (char !== " ") glyphs.push({ char, start: end - width, end });
    }
    return { glyphs, size, drop, width: end };
  };
  return projectsData.map((project, index) => {
    const row = captions.rows[index];
    const heading = line(project.title, title, 0);
    const copy = row.lines.map((s, j) => line(s, captions.size, captions.offset + (j + .5) * captions.lineHeight));
    return { heading, row, copy };
  });
}

let measured: ReturnType<typeof measure> | undefined;
function lettering() {
  if (measured) return measured;
  if (typeof document === "undefined" || document.fonts.status !== "loaded") return measure(false);
  return measured = measure(true);
}

export class Captions {
  private ranges = projectsData.map(typeRange);
  private opacity = projectsData.map(() => 0);
  private touch = false;

  update(active: number, dt: number, reduced: boolean, touch: boolean) {
    this.touch = touch;
    let dirty = false;
    for (let i = 0; i < this.opacity.length; i++) {
      const target = Number(touch || active === i);
      const old = this.opacity[i];
      if (old === target) continue;
      const next = MathUtils.damp(old, target, RAIL.coast.reveal, dt);
      this.opacity[i] = reduced || Math.abs(target - next) < .01 ? target : next;
      dirty = true;
    }
    return dirty;
  }

  draw(ctx: CanvasRenderingContext2D, font: string, path: Spine, index: number, offset: number,
    width: number, height: number, middle: number, ink: string, muted: string, active: number) {
    const { heading, row, copy } = lettering()[index];
    const range = this.ranges[index];
    const em = title / height;
    const span = captionSpan(heading.width / height, em, height, row);
    path.caption(range, offset, span, em, width * .5 / height, this.touch, active === index);
    const scale = range.box[2];
    if (scale <= 0 || !range.box[3]) return;

    const at = (u: number) => range.at(u / height);
    const x = (t: number) => width * .5 + path.x(t, 0) * height;
    const y = (t: number, drop: number) => middle - path.label(t, em, scale, drop / height) * height;
    const opacity = (t: number) => range.box[3] * (.88 + .12 * MathUtils.smoothstep(path.x(t, 2), .27, .92));
    ctx.save();
    const alpha = ctx.globalAlpha;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = "0px";
    const draw = ({ glyphs, size, drop }: typeof heading, inset: number) => {
      ctx.font = "300 " + size + "px " + font;
      for (const { char, start, end } of glyphs) {
        const a = at(inset + start), b = at(inset + end);
        const left = x(a), right = x(b);
        if (right <= 0 || left >= width || right - left < .01) continue;
        const top = y(a, drop);
        const center = .5 * (a + b);
        ctx.save();
        ctx.globalAlpha = alpha * opacity(center);
        ctx.transform((right - left) / (end - start), (y(b, drop) - top) / (end - start),
          0, path.inkScale(center, scale), left, top);
        ctx.fillText(char, 0, 0);
        ctx.restore();
      }
    };
    ctx.fillStyle = ink;
    draw(heading, 0);
    if (this.opacity[index]) {
      ctx.globalAlpha = alpha * opacity(at(heading.width)) * this.opacity[index];
      ctx.beginPath();
      for (const [a, b] of arrowOutline) {
        const t = at(heading.width + (.67 + a) * title);
        ctx.lineTo(x(t), y(t, -b * title));
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = muted;
    for (const line of copy) draw(line, row.inset);
    ctx.restore();
  }
}
