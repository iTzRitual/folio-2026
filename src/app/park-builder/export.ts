import type { Vector2 } from "three";
import { PARK_BUILDER } from "@/config/parkBuilder";
import type { Item, Plan } from "@/lib/skate/blueprint";

const { colors, items } = PARK_BUILDER;

export function dimensions(item: Item) {
  const values = [item.width, item.depth, item.height].filter(Boolean);
  return values.length ? values.join(" × ").replaceAll(".", ",") + " m" : "";
}

export function marker(ctx: CanvasRenderingContext2D, id: number, { x, y }: Vector2, pin: Vector2, selected: boolean) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(pin.x, pin.y);
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors.ink;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = colors.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pin.x, pin.y, 12, 0, Math.PI * 2);
  ctx.fillStyle = selected ? colors.accent : colors.ink;
  ctx.fill();
  ctx.strokeStyle = selected ? colors.ink : "#f2f2eb";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = selected ? colors.ink : "#fff";
  ctx.font = "bold 12px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(id), pin.x, pin.y + .5, 20);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    if (line && ctx.measureText(line + " " + word).width > width) {
      lines.push(line);
      line = "";
    }
    if (line) line += " ";
    for (const char of word) {
      if (ctx.measureText(line + char).width > width) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function sheet(plan: Plan, view: HTMLCanvasElement, marks: HTMLCanvasElement, mode: "3d" | "side" | "top") {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const width = Math.max(1080, Math.min(2560, view.width));
  const height = Math.round(width * view.height / view.width);
  const factor = width / 1440;
  ctx.font = "20px Arial";
  const legend = plan.items.map(item => {
    const { type, x, z, rotation, lift, id } = item;
    const label = [items[type].name, dimensions(item), rotation && rotation + "°", (item.basis === "desk" ? "Y " : "ΔY ") + lift + " m"].filter(Boolean).join("   ·   ");
    const note = wrap(ctx, item.note, 1260);
    return { id, label, note, location: `X ${x}   Z ${z}`, height: 58 + note.length * 26 };
  });
  const sum = legend.reduce((n, entry) => n + entry.height, 0);
  const scale = Math.min(factor, 12000 / (height / factor + sum + 120));
  canvas.width = Math.round(1440 * scale);
  canvas.height = Math.ceil((height / factor + sum + 114) * scale);
  ctx.scale(scale, scale);
  ctx.fillStyle = colors.ink;
  ctx.fillRect(0, 0, canvas.width / scale, canvas.height / scale);
  ctx.fillStyle = colors.accent;
  ctx.font = "bold 24px Arial";
  ctx.fillText("PARK BUILDER", 36, 54);
  ctx.fillStyle = "#fff";
  ctx.fillText(plan.title || "Szkic", 252, 54, 815);
  ctx.textAlign = "right";
  ctx.font = "18px Arial";
  ctx.fillStyle = "#a9abae";
  ctx.fillText((plan.base === "slab" ? "Pusta płyta" : "Kłodzko") + (mode === "top" ? "   /   Z góry" : mode === "side" ? "   /   Z boku" : "   /   3D"), 1404, 53);
  ctx.drawImage(view, 0, 84, 1440, height / factor);
  ctx.drawImage(marks, 0, 84, 1440, height / factor);
  let y = 98 + height / factor;
  for (const row of legend) {
    ctx.fillStyle = "#383a3c";
    ctx.fillRect(36, y, 1368, 1);
    ctx.textAlign = "left";
    ctx.font = "bold 22px Arial";
    ctx.fillStyle = colors.accent;
    ctx.fillText(String(row.id).padStart(2, "0"), 36, y + 36, 43);
    ctx.fillStyle = "#fff";
    ctx.fillText(row.label, 98, y + 36);
    ctx.textAlign = "right";
    ctx.fillStyle = "#a9abae";
    ctx.font = "18px monospace";
    ctx.fillText(row.location, 1404, y + 36);
    ctx.textAlign = "left";
    ctx.fillStyle = "#d4d7da";
    ctx.font = "20px Arial";
    row.note.forEach((text, index) => ctx.fillText(text, 98, y + 64 + 26 * index));
    y += row.height;
  }
  return new Promise<void>((resolve, reject) => {
    canvas.toBlob(file => {
      if (!file) return reject(new Error("Nie udało się utworzyć obrazu."));
      const link = document.createElement("a");
      link.download = (plan.title.trim() || "park-builder").replace(/[^\p{L}\p{N}-]+/gu, "-") + ".png";
      link.href = URL.createObjectURL(file);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      resolve();
    }, "image/png");
  });
}
