import { CanvasTexture, SRGBColorSpace } from "three";
import { SKATE } from "@/config/skate";
import type { SkateSession } from "@/lib/skate/session";
import type { SkateTrace, StrokePoint } from "@/lib/skate/trace";
import { drawTrace, traceFrame } from "./StrokeReplay";

const format = new Intl.NumberFormat("en-US");
const ink = "#100e14", white = "#fffdf1", yellow = "#ffda50", blue = "#5cdafb", red = "#ff553f";
const width = 960, strip = 144, middle = width / 2, comboWidth = 612;
const letters = '"Deck Wide", "Arial Black", sans-serif';
const digits = '"Deck Stencil", Impact, sans-serif';
let typefaces: Promise<unknown> | undefined;

function loadType() {
  if (!typefaces) {
    const faces = [
      new FontFace("Deck Wide", "url(/fonts/skate/russo-one.woff2)"),
      new FontFace("Deck Stencil", "url(/fonts/skate/stardos-stencil.woff2)", { weight: "700" }),
    ];
    typefaces = Promise.allSettled(faces.map(async face => document.fonts.add(await face.load())));
  }
  return typefaces;
}

export function createScoreboard() {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = strip * 2;
  const ctx = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  ctx.lineJoin = "round";
  let revision = -1, opacity = 0;
  let phase: SkateTrace["phase"] = "idle";
  let tip: StrokePoint | undefined;
  let count = 0, stamp = 0;
  let previous: SkateSession["score"]["status"] = "idle";
  void loadType().then(() => { revision = -1; });

  function type(size: number, numeric = false) {
    ctx.font = (numeric ? "700 " : "400 ") + size + "px " + (numeric ? digits : letters);
  }

  function label(text: string, x: number, y: number, color: string, maxWidth: number, outline = 5) {
    ctx.strokeStyle = ink;
    ctx.lineWidth = outline;
    ctx.strokeText(text, x + 1.5, y + 3, maxWidth);
    ctx.strokeText(text, x, y, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
  }

  function score(run: SkateSession) {
    ctx.save();
    const plaque = new Path2D("M43 40L68 49L78 25L88 43L105 33L235 31L225 62L315 61L306 87L292 87L286 99L284 87L110 89L104 103L101 90L82 89L61 104L60 83L28 84L52 69L32 60L53 57Z");
    ctx.strokeStyle = yellow;
    ctx.fillStyle = ink;
    ctx.lineWidth = 3;
    ctx.shadowColor = "#ffc010af";
    ctx.shadowBlur = 10;
    ctx.stroke(plaque);
    ctx.shadowBlur = 0;
    ctx.fill(plaque);
    ctx.fillStyle = yellow;
    ctx.fill(new Path2D("M72 47L91 45L70 65L86 62L56 92L66 71L54 74Z"));
    ctx.save();
    ctx.transform(1, -.02, -.22, 1, 100, 60);
    type(34);
    label("SCORE", 0, 0, yellow, 122, 3);
    ctx.restore();
    type(45, true);
    label(format.format(run.score.total), 245, 61, white, 219);
    ctx.fillStyle = "#132b38";
    ctx.fillRect(93, 66, 207, 16);
    type(21);
    label("BEST  " + format.format(run.score.best.score), 116, 113, white, 217, 4);
    if (run.score.status === "record") label("NEW BEST!", 116, 136, yellow, 160, 4);
    const b = run.game.board;
    const state = run.message || (b.wallRide ? "Wallride" : b.sliding ? "Slide" : b.braking ? "Brake" : b.boost > .25 ? "Boost" : "");
    if (state) {
      ctx.textAlign = "right";
      type(27);
      label(state, width - 49, 60, yellow, 390);
    }
    ctx.restore();
  }

  function line(text: string, y: number, size: number, bail: boolean) {
    type(size);
    const parts = text.split(" + ");
    const gap = ctx.measureText(" + ").width;
    const length = ctx.measureText(text).width;
    ctx.save();
    ctx.translate(middle, y);
    ctx.scale(Math.min(1, comboWidth / length), 1);
    let cursor = -length / 2;
    for (const [i, name] of parts.entries()) {
      if (i) {
        label(" + ", cursor, 0, bail ? red : white, gap);
        cursor += gap;
      }
      const size = ctx.measureText(name).width;
      const color = /Gap|Transfer|Rail to Wall|Wall to Rail|Rail Hop/.test(name) ? blue : white;
      label(name, cursor, 0, bail ? red : color, size);
      cursor += size;
    }
    ctx.restore();
  }

  function combo({ status, points, count, base, multiplier, tricks }: SkateSession["score"]) {
    const bail = status === "bail";
    if (!points && !bail) return;
    const banked = status === "banked" || status === "record";
    const text = bail ? points ? "−" + format.format(points) : "BAIL!" : banked
      ? format.format(points) : format.format(base) + "  X  " + multiplier;
    type(32);
    const last = tricks.slice(-5);
    const rows = [(count > last.length ? "… + " : "") + last.join(" + ")];
    let span = ctx.measureText(rows[0]).width;
    if (span > comboWidth) {
      for (let split = 1; split < last.length; split++) {
        const top = (count > last.length ? "… + " : "") + last.slice(0, split).join(" + ") + " +";
        const bottom = last.slice(split).join(" + ");
        const extent = Math.max(ctx.measureText(top).width, ctx.measureText(bottom).width);
        if (extent >= span) continue;
        span = extent;
        rows[0] = top;
        rows[1] = bottom;
      }
    }
    ctx.save();
    type(54, true);
    ctx.translate(middle, strip + (tricks.length ? rows.length === 2 ? 44 : 60 : 78));
    ctx.scale(.77, 1);
    ctx.textAlign = "center";
    label(text, 0, 0, bail ? red : banked ? blue : yellow, 730, 5);
    ctx.restore();
    if (tricks.length) rows.forEach((row, i) => line(row, strip + (rows.length === 2 ? 77 + i * 31 : 98), rows.length === 2 ? 28 : 33, bail));
  }

  function update(run: SkateSession, dt: number) {
    stamp = Math.max(0, stamp - dt / SKATE.presentation.stampDuration);
    const { trace } = run.game.input;
    const alpha = traceFrame(trace), end = trace.points.at(-1);
    if (revision === run.snapshot() && phase === trace.phase && tip === end && opacity === alpha) return;
    phase = trace.phase;
    tip = end;
    opacity = alpha;
    const { score: current } = run;
    const receipt = current.status === "record" || current.status === "banked" || current.status === "bail";
    if (current.count > count || (receipt && current.status !== previous)) stamp = 1;
    count = current.count;
    previous = current.status;
    revision = run.snapshot();
    ctx.clearRect(0, 0, width, strip * 2);
    score(run);
    combo(current);
    drawTrace(ctx, trace, opacity);
    texture.needsUpdate = true;
  }

  return { texture, update, get stamp() { return stamp ** 3; } };
}
