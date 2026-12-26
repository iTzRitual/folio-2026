import { CanvasTexture, SRGBColorSpace } from "three";
import { SKATE } from "@/config/skate";
import type { SkateSession } from "@/lib/skate/session";

const format = new Intl.NumberFormat("en-US");
const acid = "#dcff4b";
const ink = "#080b13";
const white = "#fbfcff";
const red = "#ff7468";
const width = 960, strip = 144;
const middle = width / 2;

export function createScoreboard() {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = strip * 2;
  const ctx = canvas.getContext("2d")!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const family = getComputedStyle(document.body).getPropertyValue("--font-karla").trim() || "Arial";
  ctx.lineJoin = "round";
  ctx.textBaseline = "alphabetic";
  let revision = -1;
  let count = 0, stamp = 0;
  let previous: SkateSession["score"]["status"] = "idle";

  function type(size: number) {
    ctx.font = "800 " + size + "px " + family + ", Arial, sans-serif";
  }

  function label(text: string, x: number, y: number, color: string, maxWidth: number) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = ink;
    ctx.strokeText(text, x, y, maxWidth);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, maxWidth);
  }

  function score(title: string, value: number, right: boolean) {
    ctx.save();
    ctx.translate(right ? width - 46 : 46, 0);
    ctx.transform(1, 0, -.12, 1, 6, 0);
    ctx.textAlign = right ? "right" : "left";
    type(29);
    label(title, 0, 49, white, 260);
    type(66);
    label(format.format(value), 0, 104, right ? acid : white, 254);
    ctx.restore();
  }

  function tag(text: string, y: number, size: number, maxWidth: number, highlight: boolean) {
    ctx.save();
    type(size);
    const length = Math.min(maxWidth, ctx.measureText(text).width);
    ctx.translate(middle, y);
    ctx.transform(1, 0, -.13, 1, -2, 0);
    ctx.fillStyle = highlight ? acid : "rgba(6,9,16,.91)";
    ctx.fillRect(-length / 2 - 14, -size, length + 28, size + 8);
    ctx.textAlign = "center";
    ctx.fillStyle = highlight ? ink : white;
    ctx.fillText(text, 0, -2, maxWidth);
    ctx.restore();
  }

  function combo({ status, points, count, base, multiplier, tricks }: SkateSession["score"]) {
    const bail = status === "bail";
    if (!points && !bail) return;
    const record = status === "record";
    const banked = status === "banked" || record;
    const title = bail ? "BAIL" : record ? "NEW BEST" : banked ? "LANDED" : format.format(base);
    const amount = bail ? points ? "−" + format.format(points) : "×" : banked ? "+" + format.format(points) : "×" + multiplier;
    ctx.save();
    type(54);
    const left = ctx.measureText(title).width, right = ctx.measureText(amount).width;
    ctx.translate(middle, strip + (tricks.length ? 60 : 89));
    ctx.transform(1, 0, -.14, 1, 0, 0);
    ctx.scale(Math.min(1, (width - 100) / (left + 14 + right)), 1);
    ctx.textAlign = "left";
    const start = -(left + 14 + right) / 2;
    label(title, start, 0, white, left);
    label(amount, start + left + 14, 0, bail ? red : acid, right);
    ctx.restore();
    if (tricks.length) {
      const line = (count > 3 ? "… + " : "") + tricks.slice(-3).join(" + ").toUpperCase();
      tag(line, strip + 101, 34, width - 122, record);
    }
  }

  function update(run: SkateSession, dt: number) {
    stamp = Math.max(0, stamp - dt / SKATE.presentation.stampDuration);
    if (revision === run.snapshot()) return;
    const { score: current } = run;
    const receipt = current.status === "record" || current.status === "banked" || current.status === "bail";
    if (current.count > count || (receipt && current.status !== previous)) stamp = 1;
    count = current.count;
    previous = current.status;
    revision = run.snapshot();
    ctx.clearRect(0, 0, width, strip * 2);
    score("SCORE", run.score.total, false);
    score("BEST COMBO", run.score.best.score, true);
    const { sliding, wallRide, braking, boost } = run.game.board;
    const state = run.message || (wallRide ? "Wallride" : sliding ? "Slide" : braking ? "Brake" : boost > .25 ? "Turbo" : "");
    if (state) tag(state.toUpperCase(), 72, 28, 330, true);
    combo(run.score);
    texture.needsUpdate = true;
  }

  return { texture, update, get stamp() { return stamp ** 3; } };
}
