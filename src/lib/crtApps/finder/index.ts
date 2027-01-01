import { appearance } from "@/lib/crtAppearance";
import { drawFile, drawFolder, drawSymbol } from "./icons";
import { favorites, finderHome, folders, locations } from "./files";
import type { AppItem, Box } from "../items";

export type FinderView = {
  folder: string;
  phone?: boolean;
  hover: string | null;
  focus: string | null;
  image: (src: string) => CanvasImageSource | null;
  appIcon: (id: string, rect: Box) => void;
};

const sidebarWidth = 236;
const bodyCenter = (1040 + sidebarWidth) / 2;
const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

function layout(folder: string, phone = false) {
  const location = folder.split(":")[0];
  const list = !phone && folder === location + ":list";
  const destination = (key: string) => list ? key + ":list" : key;
  const { title, entries, parent } = folders.get(location)!;
  const sidebar = favorites.map((key, index) => ({
    id: "sidebar-" + key, label: locations[key], folder: destination(key),
    x: 12, y: 111 + index * 54, width: sidebarWidth - 24, height: 52,
  }));
  const back = location === finderHome ? null : {
    id: "back", label: "Back to " + folders.get(parent)!.title, folder: destination(parent),
    x: sidebarWidth + 16, y: 9, width: 50, height: 50,
  };
  const views = [
    { id: "icons", label: "Icon view", folder: location, x: 900, y: 9, width: 58, height: 50 },
    { id: "list", label: "List view", folder: location + ":list", x: 958, y: 9, width: 58, height: 50 },
  ];
  const grid = entries.length > 6 ? 4 : 3;
  const pitch = Math.floor((1040 - sidebarWidth - 14) / grid);
  const files = entries.map((entry, index) => {
    const target = "folder" in entry
      ? { label: folders.get(entry.folder)!.title, folder: destination(entry.folder) }
      : "app" in entry ? entry : { label: entry.label, file: entry };
    const rect = list
      ? { x: sidebarWidth + 12, y: 123 + index * 67, width: 1040 - sidebarWidth - 24, height: 65 }
      : {
        x: bodyCenter + (index % grid - grid / 2) * pitch + 4,
        y: entries.length <= 3 ? 136 : 88 + Math.floor(index / grid) * 250,
        width: pitch - 8, height: entries.length <= 3 ? 346 : 236,
      };
    return { id: `file-${location}-${index}`, ...target, ...rect };
  });
  if (phone) {
    if (back) Object.assign(back, { x: 30, y: 10, width: 134, height: 110 });
    files.forEach((file, i) => Object.assign(file, {
      x: 27 + (i % grid) * Math.floor(986 / grid), y: 128 + Math.floor(i / grid) * 303, width: Math.floor(986 / grid), height: 303,
    }));
  }
  return { location, parent, title, entries, list, sidebar, back, views, files };
}

export function finderItems(folder: string, phone = false): AppItem[] {
  const { sidebar, back, views, files } = layout(folder, phone);
  if (phone) return back ? [back, ...files] : files;
  return [...sidebar, ...(back ? [back] : []), ...views, ...files];
}

function box(ctx: CanvasRenderingContext2D, rect: Box, radius: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  size = 23, weight = 450, color = appearance(ctx).ink, align: CanvasTextAlign = "left") {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function highlight(ctx: CanvasRenderingContext2D, view: FinderView, item: AppItem,
  radius: number, selected = false) {
  const hover = view.hover === item.id;
  const focus = view.focus === item.id;
  if (selected || hover || focus) {
    box(ctx, item, radius, selected ? (hover ? appearance(ctx).selection : appearance(ctx).line) : focus ? appearance(ctx).focus : appearance(ctx).hover);
    if (focus) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = appearance(ctx).accent;
      ctx.stroke();
    }
  }
}

function toolbarGroup(ctx: CanvasRenderingContext2D, rect: Box) {
  ctx.save();
  ctx.shadowColor = "#1f233522";
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 9;
  box(ctx, rect, 25, appearance(ctx).elevated);
  ctx.restore();
  ctx.lineWidth = 1;
  ctx.strokeStyle = appearance(ctx).divider;
  ctx.stroke();
}

function navigation(ctx: CanvasRenderingContext2D, view: FinderView, page: ReturnType<typeof layout>) {
  const { sidebar, back, location, views, list } = page;
  ctx.fillStyle = appearance(ctx).sidebar;
  ctx.fillRect(0, 0, sidebarWidth, 644);
  label(ctx, "Favorites", 30, 88, 20, 600, appearance(ctx).secondary);
  sidebar.forEach((item, index) => {
    const key = favorites[index];
    const selected = key === location || (key === "projects" && page.parent === key);
    highlight(ctx, view, item, 14, selected);
    drawSymbol(ctx, key, 44, item.y + 26, 28, appearance(ctx).accent);
    label(ctx, item.label, 70, item.y + 26, 23, selected ? 600 : 450);
  });

  if (back) {
    toolbarGroup(ctx, back);
    highlight(ctx, view, back, 25);
    drawSymbol(ctx, "back", back.x + 25, 34, 26, appearance(ctx).ink);
  }
  label(ctx, page.title, back ? back.x + 66 : sidebarWidth + 28, 34, 27, 650);
  toolbarGroup(ctx, { ...views[0], width: views[0].width * 2 });
  views.forEach((item, index) => {
    const button = { ...item, x: item.x + 3, y: item.y + 3, width: item.width - 6, height: item.height - 6 };
    highlight(ctx, view, button, 22, list === (index === 1));
    drawSymbol(ctx, index === 0 ? "icons" : "list", item.x + item.width / 2, 34, 26, appearance(ctx).ink);
  });
}

function iconLabel(ctx: CanvasRenderingContext2D, item: AppItem, y: number, focused: boolean) {
  ctx.font = `500 23px ${font}`;
  const lines = [item.label];
  if (ctx.measureText(item.label).width > item.width - 20) {
    const split = item.label.lastIndexOf(" ");
    if (split > 0) lines.splice(0, 1, item.label.slice(0, split), item.label.slice(split + 1));
  }
  const x = item.x + item.width / 2;
  if (focused) {
    const width = Math.max(...lines.map(line => ctx.measureText(line).width)) + 18;
    box(ctx, { x: x - width / 2, y: y - 16, width, height: lines.length * 27 + 6 }, 9, "#006cdb");
  }
  lines.forEach((line, i) => label(ctx, line, x, y + i * 27, 23, 500, focused ? "#fff" : appearance(ctx).ink, "center"));
}

export function drawFinder(ctx: CanvasRenderingContext2D, view: FinderView): void {
  const page = layout(view.folder, view.phone);
  const { location, list, files } = page;
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowColor = "transparent";
  ctx.shadowOffsetX = 0;
  ctx.filter = "none";
  ctx.setLineDash([]);
  ctx.direction = "ltr";
  ctx.letterSpacing = "0px";
  ctx.wordSpacing = "0px";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = appearance(ctx).surface;
  ctx.fillRect(0, 0, 1040, view.phone ? 780 : 644);
  if (view.phone) {
    if (page.back) drawSymbol(ctx, "back", 97, 66, 50, appearance(ctx).accent);
    label(ctx, page.title, 520, 66, 43, 620, appearance(ctx).ink, "center");
  } else navigation(ctx, view, page);
  if (list) {
    label(ctx, "Name", sidebarWidth + 32, 96, 21, 550, appearance(ctx).secondary);
    label(ctx, "Kind", 782, 96, 21, 550, appearance(ctx).secondary);
    ctx.fillStyle = appearance(ctx).line;
    ctx.fillRect(sidebarWidth + 16, 116, 1040 - sidebarWidth - 32, 1);
  }
  files.forEach((item, index) => {
    const entry = page.entries[index];
    const alias = location === finderHome && !("folder" in entry);
    if (list) {
      if (index % 2) box(ctx, item, 12, appearance(ctx).strip);
      highlight(ctx, view, item, 12);
    }
    const plate = list ? null : view.focus === item.id ? appearance(ctx).selection : view.hover === item.id ? appearance(ctx).sidebar : null;
    const x = item.x + (list ? 49 : item.width / 2);
    const y = item.y + (list ? item.height / 2 : (item.height - 66) / 2);
    if ("folder" in entry) {
      drawFolder(ctx, favorites.find(k => k === entry.folder), x, y, list ? 56 : 168, plate);
    } else if ("app" in entry) {
      const size = list ? 52 : 124;
      const rect = { x: x - size / 2, y: y - size / 2, width: size, height: size };
      if (plate) box(ctx, { x: rect.x - 10, y: rect.y - 10, width: size + 20, height: size + 20 }, 22, plate);
      view.appIcon(entry.app, rect);
    } else {
      drawFile(ctx, "preview" in entry ? view.image(entry.preview) : null, entry.kind, alias, x, y,
        list ? 58 : 212, list ? 56 : view.phone ? 164 : item.height - 98, plate);
    }
    if (view.phone) {
      ctx.textAlign = "center";
      ctx.font = "500 35px " + font;
      ctx.fillStyle = appearance(ctx).ink;
      const name = item.label.replace(/\.(webp|jpg)$/i, "");
      const split = ctx.measureText(name).width > item.width - 18 ? name.lastIndexOf(" ") : -1;
      const lines = split > 0 ? [name.slice(0, split), name.slice(split + 1)] : [name];
      lines.forEach((line, i) => ctx.fillText(line, x, item.y + 237 + i * 40, item.width - 18));
    } else if (list) {
      label(ctx, item.label, item.x + 96, y, 23, 500);
      label(ctx, "folder" in entry ? "Folder" : "app" in entry ? "Application" : entry.kind, 782, y, 22, 400, appearance(ctx).secondary);
    } else {
      iconLabel(ctx, item, item.y + item.height - 47, view.focus === item.id);
    }
  });
  if (view.phone) return ctx.restore();
  ctx.fillStyle = appearance(ctx).line;
  ctx.fillRect(sidebarWidth, 595, 1040 - sidebarWidth, 1);
  label(ctx, `${files.length} items`, bodyCenter, 619, 21, 450, appearance(ctx).secondary, "center");
  ctx.restore();
}
