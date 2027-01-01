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

export function paintGame(ctx: CanvasRenderingContext2D, skate: boolean) {
  const box = (x: number, y: number, w: number, h: number, radius: number, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
  };
  const glaze = (a: string, b: string, c: string) => {
    const g = ctx.createLinearGradient(0, -50, 0, 50);
    g.addColorStop(0, a);
    g.addColorStop(.52, b);
    g.addColorStop(1, c);
    return g;
  };
  ctx.save();
  ctx.shadowColor = "#080d1788";
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 4;
  box(-50,-50,100,100,24,glaze("#ffffff","#9195a7","#f2f4ff"));
  ctx.shadowColor = "transparent";
  box(-49,-49,98,98,23,skate ? glaze("#f6ff90","#ddfa41","#97cb10") : glaze("#343455","#0b0b20","#311762"));
  ctx.clip();
  if (skate) {
    ctx.rotate(.66);
    ctx.shadowColor = "#32570099";
    ctx.shadowOffsetY = 5;
    box(-14,-49,28,98,14,"#945d3d");
    ctx.shadowColor = "transparent";
    box(-14,-50,28,98,14,glaze("#4b5161","#191e2f","#363946"));
    for (const y of [-30,30]) {
      for (const x of [-18,10]) box(x,y-6,8,12,3,glaze("#fff","#fbf8eb","#cac6b6"));
      box(-14,y-2,28,4,2,"#c9d2dd");
      box(-5,y-7,10,14,3,"#939cae");
      box(-4,y-4,8,8,4,"#edeff3");
    }
    for (const y of [-8,1]) box(-14,y,28,4,0,"#e7ff58");
  } else {
    ctx.rotate(-.43);
    ctx.shadowColor = "#ac5bff";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 9;
    ctx.strokeStyle = glaze("#fff","#d0c4ff","#a784ff");
    ctx.beginPath();
    ctx.ellipse(0,0,23,31,0,0,Math.PI*2);
    ctx.stroke();
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-26,23);
    ctx.lineTo(26,-23);
    ctx.stroke();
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
