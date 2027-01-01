const symbols = {
  applications: "M9 2l10 18M15 2 5 20M2 14h20",
  portfolio: "M1.5 10.8 10.7 3q1.3-1.1 2.6 0l9.2 7.8M4.6 8.3v11q0 1.6 1.6 1.6h3.3v-6.5h5v6.5h3.3q1.6 0 1.6-1.6v-11",
  projects: "M4 6.5h16q2 0 2 2V19q0 2-2 2H4q-2 0-2-2V8.5q0-2 2-2ZM8 6.5v-2Q8 3 9.5 3h5Q16 3 16 4.5v2M2 12.5h20M9.6 12.5v2.2h4.8v-2.2",
  documents: "M6.5 2h7.1L20 8.4V20q0 2-2 2H6.5q-2 0-2-2V4q0-2 2-2ZM13 2v5q0 2 2 2h5M8.5 13h7.4M8.5 17h5.3",
  pictures: "M4 4.5h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2v-11q0-2 2-2ZM2 17l5.5-5.5 3.2 3.2 5.4-5.4 5.9 5.9M8.7 8.7a1 1 0 1 0 2 0 1 1 0 1 0-2 0",
  back: "M15.5 3 6.5 12l9 9",
  list: "M2 5h1m5 0h14M2 12h1m5 0h14M2 19h1m5 0h14",
};

type SymbolName = keyof typeof symbols | "icons";
const paths = new Map<SymbolName, Path2D>();

function symbolPath(name: SymbolName) {
  const cached = paths.get(name);
  if (cached) return cached;
  const path = new Path2D(name === "icons" ? "" : symbols[name]);
  if (name === "icons") {
    for (const x of [2.5, 14.5]) {
      for (const y of [2.5, 14.5]) path.roundRect(x, y, 7, 7, 1.5);
    }
  }
  paths.set(name, path);
  return path;
}

export function drawSymbol(ctx: CanvasRenderingContext2D, name: SymbolName,
  x: number, y: number, size: number, color: string) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.lineWidth = name === "back" ? 2.6 : 1.85;
  ctx.strokeStyle = color;
  ctx.stroke(symbolPath(name));
  ctx.restore();
}

function paper(ctx: CanvasRenderingContext2D, path: Path2D, fill: CanvasGradient | string, depth: number) {
  ctx.save();
  ctx.shadowOffsetY = depth;
  ctx.shadowBlur = depth * 2.3;
  ctx.shadowColor = "#20304338";
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.restore();
}

function iconHighlight(ctx: CanvasRenderingContext2D, color: string | null,
  x: number, y: number, width: number, height: number) {
  if (!color) return;
  ctx.beginPath();
  ctx.roundRect(x - width / 2 - 12, y - height / 2 - 12, width + 24, height + 24, 15);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawFolder(ctx: CanvasRenderingContext2D, name: SymbolName | undefined,
  x: number, y: number, width: number, highlight: string | null) {
  iconHighlight(ctx, highlight, x, y, width, width * 0.8);
  ctx.save();
  ctx.translate(x - width / 2, y - width * 0.4);
  ctx.scale(width / 160, width / 160);
  const back = new Path2D("M0 14Q0 0 14 0H53C66 0 66 12 78 12H146Q160 12 160 26V110Q160 126 144 126H16Q0 126 0 110Z");
  const lip = ctx.createLinearGradient(0, 0, 0, 35);
  lip.addColorStop(0, "#75cef8");
  lip.addColorStop(0.7, "#208ddc");
  lip.addColorStop(1, "#1561b0");
  paper(ctx, back, lip, width / 42);
  ctx.beginPath();
  ctx.roundRect(6, 20, 148, 42, 9);
  ctx.fillStyle = "#f9fdff";
  ctx.fill();
  const front = new Path2D();
  front.roundRect(0, 27, 160, 101, 14);
  const face = ctx.createLinearGradient(0, 27, 0, 128);
  face.addColorStop(0, "#d5f6ff");
  face.addColorStop(0.035, "#97deff");
  face.addColorStop(0.76, "#5bb7f7");
  face.addColorStop(1, "#48a3ef");
  paper(ctx, front, face, width / 52);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = "#127fcd48";
  ctx.stroke(front);
  if (name) drawSymbol(ctx, name, 80, 80, 55, "#ffffff66");
  if (name) drawSymbol(ctx, name, 80, 78.5, 55, "#17639cbb");
  ctx.restore();
}

function aspectRatio(image: CanvasImageSource) {
  if ("naturalWidth" in image) return image.naturalWidth / image.naturalHeight;
  if ("videoWidth" in image) return image.videoWidth / image.videoHeight;
  if ("displayWidth" in image) return image.displayWidth / image.displayHeight;
  const width = typeof image.width === "number" ? image.width : image.width.baseVal.value;
  const height = typeof image.height === "number" ? image.height : image.height.baseVal.value;
  return width / height;
}

function aliasArrow(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 30, size / 30);
  const path = new Path2D("M0 10 16 0v6C26 7 30 14 30 26Q25 16 16 16V22Z");
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fff";
  ctx.stroke(path);
  ctx.fillStyle = "#2f3035";
  ctx.fill(path);
  ctx.restore();
}

export function drawFile(ctx: CanvasRenderingContext2D, image: CanvasImageSource | null,
  kind: string, alias: boolean, x: number, y: number, maxWidth: number, maxHeight: number, highlight: string | null) {
  const ratio = image ? aspectRatio(image) : 0;
  const valid = Number.isFinite(ratio) && ratio > 0;
  const aspect = valid ? ratio : 0.75;
  const inset = maxWidth < 100 ? 4 : 10;
  const width = Math.min(maxWidth - inset, (maxHeight - inset) * aspect) + inset;
  const height = (width - inset) / aspect + inset;
  const left = x - width / 2;
  const top = y - height / 2;
  const edge = inset / 2;
  iconHighlight(ctx, highlight, x, y, width, height);
  const frame = new Path2D();
  frame.roundRect(left, top, width, height, edge);
  paper(ctx, frame, "#fff", edge);
  ctx.strokeStyle = "#00000024";
  ctx.lineWidth = 1;
  ctx.stroke(frame);
  if (image && valid) {
    ctx.drawImage(image, left + edge, top + edge, width - 2 * edge, height - 2 * edge);
  } else {
    drawSymbol(ctx, kind.endsWith("image") ? "pictures" : "documents", x, y, width / 2, "#5a7495");
  }
  if (alias) aliasArrow(ctx, left - edge, top + height - edge * 5, edge * 6);
}
