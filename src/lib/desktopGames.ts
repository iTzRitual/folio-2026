import { CONFIG } from "@/config/constants";

export const games = [
  { id: "gaming", label: "NULL_", icon: "gaming", isRunning: false },
  { id: "skate", label: "Fingerboard", icon: "skate", isRunning: false },
] as const;

const gameStrip = { left: .84, top: .077, width: .126, height: .308 };
const phoneStrip = { left: .75, top: .067, width: .21, height: gameStrip.height * .21 / gameStrip.width };

export function shortcutLayout(phone: boolean) {
  return phone ? phoneStrip : gameStrip;
}

export function desktopGameAt(x: number, y: number, layout = gameStrip) {
  const u = (x - layout.left) / layout.width;
  const v = (y - layout.top) / layout.height;
  if (u < .04 || u >= .96 || v < 0 || v >= 1) return;
  return games[Math.floor(v * games.length)];
}

let board: HTMLImageElement | undefined;

export function loadGameArtwork(redraw: () => void) {
  if (!board) {
    board = new Image();
    board.decoding = "async";
    board.src = "/media/workstation/fingerboard.webp";
  }
  if (board.complete && board.naturalWidth) redraw();
  else board.addEventListener("load", redraw, { once: true });
  return () => board?.removeEventListener("load", redraw);
}

export function paintGame(ctx: CanvasRenderingContext2D, skate: boolean) {
  const panel = (inset: number, top: string, middle: string, bottom: string) => {
    const s = 50 - inset;
    const gradient = ctx.createLinearGradient(0, -s, 0, s);
    gradient.addColorStop(0, top);
    gradient.addColorStop(.52, middle);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(-s, -s, s * 2, s * 2, 24 - inset);
    ctx.fill();
  };
  ctx.save();
  ctx.shadowColor = "#080d1788";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 4;
  panel(0, "#ffffff", "#98a0ac", "#cdd2db");
  ctx.shadowColor = "transparent";
  if (skate) {
    panel(1, "#ffe893", "#ffae25", "#f26416");
    ctx.clip();
    if (board?.naturalWidth) {
      ctx.shadowOffsetY = 4;
      ctx.shadowBlur = 8;
      ctx.shadowColor = "#471300b3";
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(board, -41, -41, 82, 82);
    }
  } else {
    panel(3, "#4a4b50", "#1a1b1f", "#08090b");
    ctx.lineWidth = 6;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.strokeStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(-26, -28);
    ctx.lineTo(-14, -17);
    ctx.lineTo(-26, -6);
    ctx.stroke();
    ctx.fillStyle = "#82f6af";
    ctx.fillRect(-6, -9, 20, 6);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 30px Menlo, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("NULL", 0, 29, 73);
  }
  ctx.restore();
}

export function drawGameStrip(ctx: CanvasRenderingContext2D, focused?: string) {
  const { width, height } = ctx.canvas;
  const step = height / games.length;
  ctx.clearRect(0,0,width,height);
  games.forEach((game, i) => {
    ctx.save();
    ctx.translate(width / 2, step * (i + .4));
    const selected = focused === game.id;
    const scale = step * (selected ? .0066 : .006);
    ctx.save();
    ctx.scale(scale, scale);
    paintGame(ctx, game.id === "skate");
    ctx.restore();
    ctx.font = "600 " + step * .14 + "px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    if (selected) {
      ctx.fillStyle = "#007aff";
      ctx.beginPath();
      const w = ctx.measureText(game.label).width + step * .12;
      ctx.roundRect(-w / 2, step * .34, w, step * .21, 9);
      ctx.fill();
      ctx.shadowColor = "transparent";
    }
    ctx.fillStyle = "#fff";
    ctx.fillText(game.label, 0, step * .44);
    ctx.restore();
  });
}

export function gameCanvas() {
  const canvas = document.createElement("canvas");
  canvas.height = 512;
  canvas.width = Math.round(canvas.height * gameStrip.width * CONFIG.workstation.PLANE_ASPECT / gameStrip.height);
  return canvas.getContext("2d")!;
}
