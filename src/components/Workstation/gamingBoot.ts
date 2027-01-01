import { CONFIG } from "@/config/constants";
import { virus } from "@/games/null/content/virus";
import { shortcutLayout } from "@/lib/desktopGames";

const timing = CONFIG.gaming;
const green = "#89fdaa";
const black = "#06150b";
const font = "Menlo, Monaco, monospace";
const width = 960;
const height = 720;
const glitches: readonly number[] = timing.GLITCH_FRAMES;
const windows = [
  [42, 67, 366, 246],
  [540, 331, 382, 282],
  [477, 27, 375, 242],
  [95, 405, 380, 260],
  [148, 143, 326, 257],
  [602, 177, 336, 266],
  [324, 336, 381, 273],
] as const;
const lines = [
  "PID 0000  /  NULL_",
  "HOST      folio.local",
  "SIGNAL    detected",
  "ORIGIN    unknown",
  "REPLICATING...",
];

type Pen = CanvasRenderingContext2D;

function between(n: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (n - start) / (end - start)));
}

function shell(pen: Pen, w: number, h: number, title: string) {
  pen.beginPath();
  pen.roundRect(0, 0, w, h, 15);
  pen.shadowColor = "#000b";
  pen.shadowBlur = 20;
  pen.shadowOffsetY = 9;
  pen.fillStyle = "#080c0bef";
  pen.fill();
  pen.shadowColor = "transparent";
  pen.lineWidth = 2;
  pen.strokeStyle = "#ffffff52";
  pen.stroke();
  pen.fillStyle = "#292b2d";
  pen.beginPath();
  pen.roundRect(0, 0, w, 39, [15, 15, 0, 0]);
  pen.fill();
  for (const [index, color] of ["#ff6059", "#ffbe2f", "#28c840"].entries()) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.arc(20 + index * 21, 20, 7, 0, Math.PI * 2);
    pen.fill();
  }
  pen.fillStyle = "#d4d7d6";
  pen.font = "600 17px -apple-system, system-ui";
  pen.textAlign = "center";
  pen.fillText(title, w / 2, 20);
  pen.textAlign = "left";
}

function phage(pen: Pen, x: number, y: number, size: number, progress = 1) {
  pen.font = "bold " + size + "px " + font;
  const rows = virus.compact;
  const left = x - pen.measureText(" ").width * 6.5;
  pen.fillStyle = green;
  for (let i = 0; i < Math.floor(rows.length * progress); i++) {
    pen.fillText(rows[i], left, y + size * .85 * (i - 3.5));
  }
}

function terminal(pen: Pen, step: number, phone: boolean) {
  const icon = shortcutLayout(phone);
  const t = (1 - between(step, 0, timing.WINDOW_OPEN)) ** 3;
  const scale = 1 - t * .88;
  pen.save();
  pen.translate(width * (.5 + (icon.left + icon.width / 2 - .5) * t),
    height * (.5 + (icon.top + icon.height * .2 - .5) * t));
  pen.scale(scale, scale);
  pen.translate(-323, -174);
  shell(pen, 646, 348, "natan — iTerm2");
  pen.font = "bold 28px " + font;
  pen.fillStyle = green;
  const prompt = "natan@folio ~ $ ";
  const command = "./null";
  const typed = command.slice(0, Math.floor(between(step, timing.TYPE_START, timing.COMMAND_END) * command.length));
  pen.fillText(prompt, 27, 83);
  const offset = 27 + pen.measureText(prompt).width;
  pen.fillStyle = "#f3fff2";
  pen.fillText(typed, offset, 83);
  pen.fillStyle = green;
  if (step <= timing.COMMAND_END) {
    pen.fillRect(offset + pen.measureText(typed).width + 2, 67, 16, 31);
  } else {
    pen.font = "24px " + font;
    for (let i = 0; i < lines.length; i++) {
      const elapsed = step - timing.COMMAND_END - 3 * i;
      if (elapsed < 1) break;
      pen.fillStyle = i && i < lines.length - 1 ? "#a7b3ac" : green;
      pen.fillText(lines[i].slice(0, elapsed * 7), 27, 139 + i * 40);
    }
    phage(pen, 498, 217, 26, between(step, timing.COMMAND_END, timing.COPY_FRAMES[0]));
  }
  pen.restore();
}

function replica(pen: Pen, index: number, age: number) {
  const [x, y, w, h] = windows[index];
  const t = (1 - between(age + 1, 0, timing.COPY_OPEN)) ** 2;
  const id = String(index + 1).padStart(2, "0");
  pen.save();
  pen.translate(x + (width / 2 - x) * t * .32, y + (height / 2 - y) * t * .32);
  pen.scale(1 - t * .22, 1 - t * .22);
  shell(pen, w, h, "NULL_ — tty0" + id);
  phage(pen, w / 2, h / 2 + 1, 22, between(age + 2, 0, timing.COPY_OPEN));
  pen.textAlign = "center";
  pen.font = "bold 18px " + font;
  pen.fillText("[ COPY " + id + " ]", w / 2, h - 24);
  pen.restore();
}

function takeover(pen: Pen, step: number, phone: boolean) {
  const t = between(step, timing.WINDOW_EXPAND, timing.DISPLAY_TAKEOVER);
  const expand = t * t * (3 - 2 * t);
  const w = 398 + (width - 398) * expand;
  const h = 300 + (height - 300) * expand;
  pen.save();
  pen.translate(width / 2, height / 2);
  if (t < 1) {
    pen.save();
    pen.translate(-w / 2, -h / 2);
    shell(pen, w, h, "NULL_ — tty000");
    pen.restore();
  }
  pen.fillStyle = black;
  pen.fillRect(-w / 2, -h / 2 + 39 * (1 - t), w, h - 39 * (1 - t));
  const scale = .68 + (phone ? .22 : .32) * expand;
  pen.scale(scale, scale);
  phage(pen, 0, -70, 28);
  pen.textAlign = "center";
  pen.fillStyle = "#7cde99";
  pen.font = "18px " + font;
  pen.fillText("NM  /  LINE 01", 0, 175);
  pen.font = "bold 92px " + font;
  pen.fillStyle = green;
  pen.shadowColor = "#7cde9980";
  pen.shadowBlur = 12;
  pen.fillText("NULL".slice(0, 1 + Math.floor((step - timing.WINDOW_EXPAND) / 2)) + "_", 0, 94);
  pen.restore();
}

export function createBoot(canvas: HTMLCanvasElement, phone: boolean) {
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("Missing terminal display");
  pen.textBaseline = "middle";
  let previous = -1;

  return (progress: number, reduced: boolean) => {
    const step = reduced ? timing.DISPLAY_TAKEOVER : Math.min(timing.DISPLAY_TAKEOVER, Math.floor(progress * timing.BOOT_FRAMES));
    if (previous === step) return false;
    previous = step;
    if (step < timing.DISPLAY_TAKEOVER) {
      pen.clearRect(0, 0, width, height);
      if (!step) return true;
      pen.fillStyle = "rgba(0,6,3," + .53 * between(step, 0, timing.WINDOW_EXPAND) + ")";
      pen.fillRect(0, 0, width, height);
      terminal(pen, step, phone);
      timing.COPY_FRAMES.forEach((start, index) => {
        if (step >= start) replica(pen, index, step - start);
      });
    }
    if (step >= timing.WINDOW_EXPAND) takeover(pen, step, phone);
    if (glitches.includes(step)) {
      const shift = step % 2 ? 18 : -9;
      for (const [y, h, dx] of [[288, 9, shift], [314, 3, -shift], [427, 6, shift / 2]]) {
        pen.drawImage(canvas, 0, y, width, h, dx, y, width, h);
      }
    }
    return true;
  };
}
