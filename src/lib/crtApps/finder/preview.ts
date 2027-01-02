import { hasProjectStory } from "@/data/content";
import { appearance } from "@/lib/crtAppearance";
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

  buttons(phone: boolean) {
    if (!phone) return this.controls;
    const positions: Record<string, [number, number]> = {
      back: [24, 118], "prev-page": [162, 108], "next-page": [417, 108], zoom: [535, 155], external: [700, 192],
    };
    return this.controls.map(item => {
      const [x, width] = positions[item.id];
      return { ...item, x, y: 14, width, height: 104 };
    });
  }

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
      const folio = hasProjectStory(project.slug);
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
  hover: string | null, focus: string | null, phone = false) {
  const { file, bitmap, page, count, zoom } = preview;
  const dark = file.kind === "Image";
  const { ink, elevated, surface } = appearance(ctx);
  ctx.fillStyle = appearance(ctx).strip;
  ctx.fillRect(0, 0, 1040, 644);
  ctx.textBaseline = "middle";
  const text = (value: string, x: number, y: number, size: number, weight = 450, color = ink, max = 980) => {
    ctx.fillStyle = color;
    ctx.font = weight + " " + size + "px system-ui, sans-serif";
    ctx.fillText(value, x, y, max);
  };
  ctx.textAlign = "left";
  if (!phone) text(file.label, 170, 34, 25, 600, ink, file.kind === "PDF document" ? 300 : 600);
  ctx.textAlign = "center";
  const center = phone ? 66 : 34;
  if (count) text(page + " / " + count, phone ? 344 : 593, center, phone ? 33 : 21, 500, ink, phone ? 140 : 200);
  if (phone && file.kind !== "PDF document") text(file.label, 423, center, 39, 600, ink, 510);
  for (const item of preview.buttons(phone)) {
    const { id, x, y, width, height } = item;
    ctx.fillStyle = hover === id ? appearance(ctx).selection : elevated;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 25);
    ctx.fill();
    ctx.lineWidth = focus === id ? 3 : 1;
    ctx.strokeStyle = focus === id ? "#087bee" : appearance(ctx).divider;
    ctx.stroke();
    if (id === "back" || id.endsWith("-page")) {
      ctx.save();
      ctx.translate(x + width / 2, center);
      if (id === "next-page") ctx.scale(-1, 1);
      drawSymbol(ctx, "back", 0, 0, phone ? 46 : 24, ink);
      ctx.restore();
    } else {
      const label = phone && id === "external" && file.kind !== "PDF document" ? "Open ↗" : item.label;
      text(label, x + width / 2, center, phone ? 35 : 21, 540, id === "external" ? appearance(ctx).accent : ink, width - 12);
    }
  }
  ctx.beginPath();
  if (phone) ctx.translate(0, 62);
  ctx.rect(0, 68, 1040, phone ? 650 : 576);
  ctx.clip();
  ctx.fillStyle = dark ? "#1e1e20" : file.kind === "Markdown" ? surface : appearance(ctx).line;
  ctx.fill();
  if (file.kind === "Markdown") {
    const { title, role, year, lede, body, stack } = file.project;
    ctx.save();
    ctx.translate(0, -preview.offset);
    ctx.textAlign = "left";
    text(title, 54, 128, 40, 660);
    text(role + "  ·  " + year + "  ·  " + stack, 54, 179, phone ? 30 : 22, 500, appearance(ctx).muted, 928);
    let y = 235;
    for (const paragraph of [lede, ...body]) {
      const weight = paragraph === lede ? 600 : 400;
      ctx.font = weight + (phone ? " 37px" : " 23px") + " system-ui, sans-serif";
      let line = "";
      for (const word of paragraph.split(" ")) {
        if (ctx.measureText(line + " " + word).width > 928) {
          text(line, 54, y, phone ? 37 : 23, weight);
          y += phone ? 49 : 31;
          line = "";
        }
        line = line ? line + " " + word : word;
      }
      text(line, 54, y, phone ? 37 : 23, weight);
      y += phone ? 66 : 52;
    }
    ctx.restore();
    preview.limit = Math.max(0, y - (phone ? 718 : 644));
    if (preview.limit) {
      const room = phone ? 626 : 552;
      const handle = room * room / (room + preview.limit);
      ctx.fillStyle = "#0005";
      ctx.fillRect(1028, 80 + (room - handle) * preview.offset / preview.limit, 7, handle);
    }
    return;
  }
  const source = dark ? image(file.src) : bitmap;
  if (!source) {
    text(preview.failed ? "Preview unavailable. Use Open PDF." : "Loading…", 520, 356, 23, 500, dark ? "#fff" : ink);
    return;
  }
  const available = phone ? 626 : 552;
  const scale = zoom ? 1004 / source.width : Math.min(1016 / source.width, available / source.height);
  const height = source.height * scale;
  const width = source.width * scale;
  preview.limit = Math.max(0, height - available);
  ctx.drawImage(source, (1040 - width) / 2, Math.max(80, 80 + (available - height) / 2) - preview.offset, width, height);
  if (preview.limit) {
    const handle = available * available / height;
    ctx.fillStyle = "#0005";
    ctx.fillRect(1028, 80 + (available - handle) * preview.offset / preview.limit, 7, handle);
  }
}
