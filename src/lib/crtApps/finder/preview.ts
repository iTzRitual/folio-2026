import type { AppItem } from "../items";
import type { DocumentFile } from "./files";
import { drawSymbol } from "./icons";

export class Preview {
  page = 1;
  count = 0;
  bitmap: HTMLCanvasElement | null = null;
  failed = false;
  zoom = false;
  offset = 0;
  limit = 0;

  constructor(readonly file: DocumentFile, readonly origin: string) {}

  get controls() {
    const { file, page, count } = this;
    const items: AppItem[] = [{ id: "back", label: "Back to files", x: 104, y: 9, width: 52, height: 50 }];
    if (file.kind === "PDF document") {
      if (page > 1) items.push({ id: "prev-page", label: "Previous page", x: 486, y: 9, width: 50, height: 50 });
      if (page < count) items.push({ id: "next-page", label: "Next page", x: 650, y: 9, width: 50, height: 50 });
      items.push({ id: "zoom", label: this.zoom ? "Fit page" : "Fit width", x: 714, y: 9, width: 132, height: 50 },
        { id: "external", label: "Open PDF ↗", href: file.src + "#page=" + page, x: 858, y: 9, width: 160, height: 50 });
    } else if (file.kind === "Markdown") {
      const project = file.project;
      const folio = project.slug === "folio-2026";
      items.push({ id: "external", label: folio ? "Case study ↗" : "Open project ↗",
        href: folio ? "/projects/" + project.slug : project.link, x: 803, y: 9, width: 215, height: 50 });
    } else {
      items.push({ id: "external", label: "Open image ↗", href: file.src, x: 815, y: 9, width: 203, height: 50 });
    }
    return items;
  }

  move(delta: number) {
    const next = Math.max(0, Math.min(this.limit, this.offset + delta));
    if (next === this.offset) return false;
    this.offset = next;
    return true;
  }
}

export function drawPreview(ctx: CanvasRenderingContext2D, preview: Preview, image: (src: string) => HTMLImageElement | null,
  hover: string | null, focus: string | null) {
  const { file, bitmap, page, count, zoom } = preview;
  const dark = file.kind === "Image";
  const ink = "#222225";
  ctx.fillStyle = "#f6f6f8";
  ctx.fillRect(0, 0, 1040, 644);
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, weight = 450, color = ink, max = 980) => {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px system-ui, sans-serif";
    ctx.fillText(value, x, y, max);
  };
  ctx.textAlign = "left";
  text(file.label, 170, 34, 25, 600, ink, file.kind === "PDF document" ? 300 : 600);
  ctx.textAlign = "center";
  if (count) text(page + " / " + count, 593, 34, 21, 500);
  for (const item of preview.controls) {
    const { id, x, y, width, height } = item;
    ctx.fillStyle = hover === id ? "#dddde3" : "#fff";
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 25);
    ctx.fill();
    ctx.lineWidth = focus === id ? 3 : 1;
    ctx.strokeStyle = focus === id ? "#087bee" : "#0002";
    ctx.stroke();
    if (id === "back" || id.endsWith("-page")) {
      ctx.save();
      ctx.translate(x + width / 2, 34);
      if (id === "next-page") ctx.scale(-1, 1);
      drawSymbol(ctx, "back", 0, 0, 24, ink);
      ctx.restore();
    } else text(item.label, x + width / 2, 34, 21, 540, id === "external" ? "#0065c9" : ink);
  }
  ctx.beginPath();
  ctx.rect(0, 68, 1040, 576);
  ctx.clip();
  ctx.fillStyle = dark ? "#1e1e20" : file.kind === "Markdown" ? "#fff" : "#d7d7dc";
  ctx.fill();
  if (file.kind === "Markdown") {
    const { title, role, year, lede, body, stack } = file.project;
    ctx.textAlign = "left";
    text(title, 54, 128, 40, 660);
    text(role + "  ·  " + year + "  ·  " + stack, 54, 179, 22, 500, "#62626b", 928);
    let y = 235;
    for (const paragraph of [lede, ...body]) {
      const weight = paragraph === lede ? 600 : 400;
      ctx.font = weight + " 23px system-ui, sans-serif";
      let line = "";
      for (const word of paragraph.split(" ")) {
        if (ctx.measureText(line + " " + word).width > 928) {
          text(line, 54, y, 23, weight);
          y += 31;
          line = "";
        }
        line = line ? line + " " + word : word;
      }
      text(line, 54, y, 23, weight);
      y += 52;
    }
    return;
  }
  const source = dark ? image(file.src) : bitmap;
  if (!source) {
    text(preview.failed ? "Preview unavailable. Use Open PDF." : "Loading…", 520, 356, 23, 500, dark ? "#fff" : ink);
    return;
  }
  const scale = zoom ? 1004 / source.width : Math.min(1016 / source.width, 552 / source.height);
  const height = source.height * scale;
  const width = source.width * scale;
  preview.limit = Math.max(0, height - 552);
  ctx.drawImage(source, (1040 - width) / 2, Math.max(80, 356 - height / 2) - preview.offset, width, height);
  if (preview.limit) {
    const handle = 552 * 552 / height;
    ctx.fillStyle = "#0005";
    ctx.fillRect(1028, 80 + (552 - handle) * preview.offset / preview.limit, 7, handle);
  }
}
