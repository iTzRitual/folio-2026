import { THEMES } from "@/config/constants";
import { CRT_APPS } from "@/config/crtApps";
import { revealText, type Passage } from "./editionMotion";
import { appearance } from "../crtAppearance";
import { dockLabelMetrics, drawDockLabel } from "../dockLabel";
import { field, stackSubtitle, stackTitle, tiles, unit } from "./tiles";
import type { pile } from "./stackPhysics";

const { width, height } = field(false);
const phoneScale = 780 / height;
const desktop = { x: CRT_APPS.width - width, y: CRT_APPS.height - height, scale: 1 };
const mobile = { x: (CRT_APPS.width - width * phoneScale) / 2, y: 0, scale: phoneScale };
const artwork = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
type Simulation = ReturnType<typeof pile>;

function sprite(i: number, image: HTMLImageElement) {
  const cached = artwork.get(image);
  if (cached) return cached;
  const { background, size, scale } = tiles[i];
  const canvas = document.createElement("canvas");
  const side = size + 24;
  canvas.width = canvas.height = side * 2;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.translate(side / 2, side / 2);
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, size * .23);
  ctx.shadowColor = "#0005";
  ctx.shadowOffsetY = 6;
  ctx.shadowBlur = 9;
  ctx.fillStyle = background;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.clip();
  const w = size * scale / 100;
  const h = w * image.naturalHeight / image.naturalWidth;
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  const sheen = ctx.createLinearGradient(-size / 4, -size / 2, size / 4, size / 2);
  sheen.addColorStop(0, "#ffffff19");
  sheen.addColorStop(.55, "#ffffff00");
  ctx.fillStyle = sheen;
  ctx.fill();
  ctx.strokeStyle = "#8882";
  ctx.stroke();
  artwork.set(image, canvas);
  return canvas;
}

export function stackPoint(x: number, y: number, phone: boolean) {
  const r = phone ? mobile : desktop;
  return { x: (x - r.x) / r.scale / unit, y: (y - r.y) / r.scale / unit };
}

export class Toolbox {
  private sim?: Simulation;
  private status: "new" | "loading" | "active" | "resting" | "failed" = "new";
  private last = 0;
  private elapsed = 0;
  private dragging = false;
  private tap = -1;
  private until = 0;

  frame(now: number, image: (src: string) => HTMLImageElement | null, invalidate: () => void) {
    if (this.status === "new") {
      this.status = "loading";
      for (const tile of tiles) image(tile.src);
      import("./stackPhysics").then(({ pile }) => {
        this.sim = pile(false);
        this.status = "active";
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
          for (let i = 0; i < 960 && this.sim.moving(); i++) this.sim.advance();
        }
      }).catch(() => {
        this.status = "failed";
        invalidate();
      });
      return true;
    }
    const sim = this.sim;
    if (!sim) return false;
    const redraw = this.tap >= 0 && now >= this.until;
    if (redraw) this.tap = -1;
    if (this.status === "resting") {
      this.last = 0;
      return redraw;
    }
    this.elapsed += this.last ? Math.min((now - this.last) / 1000, .05) : sim.step;
    this.last = now;
    while (this.elapsed >= sim.step) {
      sim.advance();
      this.elapsed -= sim.step;
    }
    if (!sim.moving()) this.status = "resting";
    return true;
  }

  hit(x: number, y: number, phone: boolean) {
    const point = stackPoint(x, y, phone);
    const bodies = this.sim?.bodies;
    if (!bodies || point.x < 0 || point.y < 0) return null;
    for (let i = bodies.length - 1; i >= 0; i--) {
      if (bodies[i].getFixtureList()!.testPoint(point)) return "tile-" + i;
    }
    return null;
  }

  bounce(index: number, touch = false) {
    if (!this.sim) return;
    this.status = "active";
    this.sim.bounce(index);
    if (touch) {
      this.tap = index;
      this.until = performance.now() + 1100;
    }
  }

  grab(index: number, point: { x: number; y: number }) {
    this.status = "active";
    this.dragging = true;
    this.tap = -1;
    this.sim?.grab(index, point.x, point.y);
  }

  move(point: { x: number; y: number }) {
    this.status = "active";
    this.sim?.move(point.x, point.y);
  }

  release() {
    this.status = "active";
    this.dragging = false;
    this.sim?.release();
  }

  draw(ctx: CanvasRenderingContext2D, phone: boolean, image: (src: string) => HTMLImageElement | null,
    hover: string | null, focus: string | null, motion: Passage) {
    const r = phone ? mobile : desktop;
    const colors = appearance(ctx);
    ctx.save();
    ctx.translate(r.x, r.y);
    ctx.scale(r.scale, r.scale);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    const bodies = this.sim?.bodies;
    const selected = focus?.startsWith("tile-") ? focus : hover;
    const index = this.dragging ? -1 : this.tap >= 0 ? this.tap : selected?.startsWith("tile-") ? Number(selected.slice(5)) : -1;
    ctx.save();
    ctx.globalAlpha *= motion.reveal(height / 2);
    if (ctx.globalAlpha > 0) bodies?.forEach((body, i) => {
      const tile = tiles[i];
      const img = image(tile.src);
      if (!img) return;
      const { x, y } = body.getPosition();
      ctx.save();
      ctx.translate(x * unit, y * unit);
      ctx.rotate(body.getAngle());
      const icon = sprite(i, img);
      const side = icon.width / 2;
      ctx.drawImage(icon, -side / 2, -side / 2, side, side);
      if (focus === "tile-" + i) {
        const s = tile.size + 3;
        ctx.beginPath();
        ctx.roundRect(-s / 2, -s / 2, s, s, s * .23);
        ctx.strokeStyle = "#53aeff";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.restore();
    });
    ctx.restore();
    const fade = ctx.createLinearGradient(0, 0, 0, 171);
    fade.addColorStop(0, colors.paper + "db");
    fade.addColorStop(.6, colors.paper + "a6");
    fade.addColorStop(1, colors.paper + "00");
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, width, 171);
    ctx.textAlign = phone ? "center" : "left";
    const left = phone ? width / 2 : 22;
    const tint = (colors.paper === "#efeeee" ? THEMES.Light : THEMES.Dark).textHint;
    const caption = phone ? 25 : 22;
    ctx.font = "680 36px system-ui, sans-serif";
    ctx.fillStyle = colors.ink;
    revealText(ctx, motion.phase(-1), stackTitle, left, 48, 36, tint);
    ctx.font = caption + "px system-ui, sans-serif";
    ctx.fillStyle = colors.muted;
    revealText(ctx, motion.phase(0), stackSubtitle, left, 89, caption, tint);
    if (this.status === "failed") {
      ctx.fillText("Couldn’t load the stack. Reopen My toolbox to retry.", left, 150);
    }
    const body = bodies?.[index];
    if (body && motion.interactive) {
      const { x, y } = body.getPosition();
      const a = body.getAngle();
      const top = y * unit - tiles[index].size * (.4 * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) + .1);
      const metrics = dockLabelMetrics(phone ? 25 : 19);
      drawDockLabel(ctx, tiles[index].label, x * unit, width, {
        ...metrics, tooltipY: Math.max(2, top - metrics.height - metrics.arrowHeight - 9),
      });
    }
    ctx.restore();
  }
}
