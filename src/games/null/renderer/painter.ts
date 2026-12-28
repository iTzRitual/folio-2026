import { HandMotion } from "../effects/handMotion";

export const green = {
  bg: "#06150b", ink: "#041309", black: "#010a05", mint: "#89fdaa", white: "#cbffda",
  normal: "#7cde99", dim: "#53a76a", faint: "#346547", line: "#1d422c", muted: "#5abe7a",
};

export type Point = [number, number];
export type Hit = { id: string; label: string; x: number; y: number; w: number; h: number };
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => (3 - 2 * clamp(x)) * clamp(x) ** 2;
export const out = (x: number) => 1 - (1 - clamp(x)) ** 3;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const pad = (x: number) => String(x).padStart(2, "0");
export const hash = (x: number) => {
  const value = Math.sin(x * 127.1 + 87.17) * 43758.5453;
  return value - Math.floor(value);
};
export const format = (n: bigint | number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const short = (n: bigint | number, length = 8) => {
  const str = String(n);
  return str.length <= length ? str : str[0] + "." + str.slice(1, 4) + "e" + (str.length - 1);
};
export function meter(n: number, size: number) {
  const full = Math.floor(clamp(n) * size);
  return "[" + "#".repeat(full) + ".".repeat(size - full) + "]";
}

export function wrapped(value: string, columns: number) {
  const lines: string[] = [];
  for (const paragraph of value.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      if (line && line.length + word.length + 1 > columns) {
        lines.push(line);
        line = "";
      }
      line += (line ? " " : "") + word;
    }
    lines.push(line);
  }
  return lines;
}

const contrast = { ...green, dim: "#91dca5", faint: "#629b75", muted: "#92e8a9", normal: "#a6fbbb", bg: "#010a05" };

export class Painter {
  readonly c: CanvasRenderingContext2D;
  readonly hand = new HandMotion();
  hits: Hit[] = [];
  w = 1680;
  h = 946;
  sx = 1;
  sy = 1;
  portrait = false;
  compact = false;
  touch = false;
  colors = green;
  time = 0;
  reduced = false;
  low = false;
  hover = "";
  focus = "";
  private dpr = 1;
  private insetX = 0;
  private insetY = 0;
  private fonts = new Map<number, string>();

  constructor(c: CanvasRenderingContext2D) {
    this.c = c;
  }

  resize(width: number, height: number, dpr: number) {
    this.portrait = width < height * 1.05;
    this.compact = !this.portrait && (width < 940 || height < 540);
    this.w = this.portrait ? 390 : 1680;
    this.h = this.portrait ? 844 : 946;
    this.dpr = dpr;
    const activeWidth = Math.min(width, height * (this.portrait ? .595 : 2.22));
    const activeHeight = Math.min(height, width / (this.portrait ? .414 : 1.32));
    this.sx = activeWidth / this.w;
    this.sy = activeHeight / this.h;
    this.insetX = (width - activeWidth) / (this.sx * 2);
    this.insetY = (height - activeHeight) / (this.sy * 2);
    const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
    if (this.c.canvas.width !== w || this.c.canvas.height !== h) {
      this.c.canvas.width = w;
      this.c.canvas.height = h;
    }
  }

  begin(time: number, reduced: boolean, highContrast: boolean, low: boolean) {
    const { c } = this;
    this.reduced = reduced;
    this.time = reduced ? 0 : time;
    this.low = low;
    this.hits = [];
    this.colors = highContrast ? contrast : green;
    const x = this.dpr * this.sx, y = this.dpr * this.sy;
    c.setTransform(x, 0, 0, y, x * this.insetX, y * this.insetY);
    c.textBaseline = "middle";
    c.lineJoin = "miter";
    this.fill(0, 0, this.w, this.h, this.colors.bg);
  }

  margins() {
    const pad = this.insetX || this.insetY;
    if (!pad) return;
    const vertical = this.insetX > 0;
    const length = vertical ? this.h : this.w;
    const span = vertical ? this.w : this.h;
    const step = this.portrait ? 1 : 1.5;
    for (const sign of [-1, 1]) {
      const start = sign > 0 ? span : -pad;
      const edge = sign > 0 ? span : 0;
      if (vertical) this.fill(start, 0, pad, length);
      else this.fill(0, start, length, pad);
      if (pad < 16 * step) continue;
      const point = (at: number, gap = 0): Point => {
        const cross = edge + sign * (Math.min(pad * .3, step * 23) + gap * step);
        return vertical ? [cross, at] : [at, cross];
      };
      this.line([point(26), point(length - 26)], this.colors.line, step, [2, 5]);
      for (let i = 0; i <= 8; i++) {
        const at = 26 + (length - 52) * i / 8;
        const end = i === 0 || i === 8;
        this.line([point(at), point(at, end ? 8 : 4)], end ? this.colors.faint : this.colors.line, step);
      }
    }
  }

  text(value: string | number, x: number, y: number, size = 19, color = this.colors.normal,
    align: CanvasTextAlign = "left", bold = false, max = this.w) {
    const c = this.c;
    const key = Math.round(size * 4) * (bold ? -1 : 1);
    let font = this.fonts.get(key);
    if (!font) {
      font = (bold ? "700 " : "400 ") + Math.abs(key) / 4 + 'px "NullMono", "DejaVu Sans Mono", monospace';
      if (this.fonts.size > 256) this.fonts.clear();
      this.fonts.set(key, font);
    }
    c.font = font;
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(String(value), x, y, max);
  }

  center(value: string | number, x: number, y: number, size = 20, color = this.colors.mint, bold = true, max = this.w) {
    this.text(value, x, y, size, color, "center", bold, max);
  }

  paragraph(value: string, x: number, y: number, width: number, size: number, leading: number, color = this.colors.normal, align: CanvasTextAlign = "left", bold = false) {
    const lines = wrapped(value, Math.max(1, Math.floor(width / (size * .603))));
    lines.forEach((row, i) => this.text(row, x, y + leading * i, size, color, align, bold, width));
    return y + lines.length * leading;
  }

  glyph(rows: readonly string[], x: number, y: number, size: number, color = this.colors.mint, pitch = size * .96, bold = true) {
    const top = y - pitch * (rows.length - 1) / 2;
    rows.forEach((row, i) => this.center(row, x, top + i * pitch, size, color, bold));
  }

  fill(x: number, y: number, w: number, h: number, color = this.colors.bg) {
    const c = this.c;
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }

  line(points: Point[], color = this.colors.dim, thickness = 1.5, pattern: number[] = []) {
    const c = this.c;
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = thickness;
    c.setLineDash(pattern);
    for (let i = 0; i < points.length; i++) c.lineTo(...points[i]);
    c.stroke();
  }

  rule(x: number, y: number, width: number, color = this.colors.faint) {
    this.line([[x, y], [x + width, y]], color, this.portrait ? 1 : 1.5, this.portrait ? [4, 3] : [6, 5]);
  }

  rect(x: number, y: number, w: number, h: number, color = this.colors.dim, thickness = 1.3, pattern: number[] = [6, 4]) {
    const c = this.c;
    c.strokeStyle = color;
    c.lineWidth = thickness;
    c.setLineDash(pattern);
    c.strokeRect(x, y, w, h);
  }

  box(x: number, y: number, w: number, h: number, color = this.colors.dim, double = false) {
    const thin = this.portrait;
    this.rect(x, y, w, h, color, thin ? 1 : 1.4, thin ? [4, 2.5] : [6, 4]);
    const inset = thin ? 3 : 5;
    if (double) this.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, color, 1, [4, 3]);
    for (const a of [x, x + w]) for (const b of [y, y + h]) this.center("+", a, b, thin ? 11 : 17, color);
  }

  corners(x: number, y: number, w: number, h: number, color = this.colors.mint, size = this.portrait ? 6 : 13, weight = this.portrait ? 1 : 1.8) {
    for (const i of [1, -1]) for (const j of [1, -1]) {
      const a = x + w * i / 2, b = y + h * j / 2;
      this.line([[a - i * size, b], [a, b], [a, b - j * size]], color, weight);
    }
  }

  badge(value: string, x: number, y: number, w: number, h: number, size = 18, fill = this.colors.mint) {
    this.fill(x - w / 2, y - h / 2, w, h, fill);
    this.center(value, x, y + .5, size, this.colors.ink, true, w - 9);
  }

  fade(opacity: number, draw: () => void) {
    if (opacity <= 0) return;
    if (opacity >= 1) return draw();
    const alpha = this.c.globalAlpha;
    this.c.globalAlpha *= opacity;
    draw();
    this.c.globalAlpha = alpha;
  }

  at(x: number, y: number, scale: number, draw: () => void, angle = 0) {
    if (scale <= 0) return;
    const c = this.c;
    c.save();
    c.translate(x, y);
    if (angle) c.rotate(angle);
    c.scale(scale, scale);
    draw();
    c.restore();
  }

  hit(id: string, label: string, x: number, y: number, w: number, h: number) {
    this.hits.push({ id, label, x, y, w, h });
    if (id === this.focus) this.corners(x, y, w, h, this.colors.white);
  }

  key(id: string, label: string, x: number, y: number, w: number, active = false, size = this.portrait ? 13 : this.compact ? 24 : 19, accessible = label) {
    if (this.touch) {
      label = label.replace(/^\[[^\]]+\] /, "");
      accessible = accessible.replace(/^\[[^\]]+\] /, "");
    }
    const h = this.portrait ? 36 : this.compact ? 62 : 34;
    const hot = active || id === this.hover || id === this.focus;
    const width = Math.min(w - 4, size * label.length * .603 + (this.portrait ? 18 : 28));
    if (hot) this.badge(label, x, y, width, h, size);
    else this.center(label, x, y, size, this.colors.normal, true, width - 8);
    this.hit(id, accessible, x, y, w, Math.max(h + 4, 44 / this.sy));
  }

  find(x: number, y: number) {
    const px = x * (this.w + this.insetX * 2) - this.insetX;
    const py = y * (this.h + this.insetY * 2) - this.insetY;
    if (px < 0 || py < 0 || px > this.w || py > this.h) return;
    return this.hits.findLast(hit => Math.abs(px - hit.x) <= hit.w / 2 && Math.abs(py - hit.y) <= hit.h / 2);
  }
}
