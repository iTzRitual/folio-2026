import { contactMessages, contactSheet, educationData, projectsData } from "@/data/content";
import { drawFile, drawFolder, drawSymbol } from "./icons";

export type FinderView = {
  folder: string;
  hover: string | null;
  focus: string | null;
  image: (src: string) => CanvasImageSource | null;
};

type Rect = { x: number; y: number; width: number; height: number };
type FinderItem = Rect & { id: string; label: string; folder?: string; href?: string };
type FileEntry = { label: string; href: string; preview: string; kind: string };

export const finderHome: string = "portfolio";

const locations = {
  portfolio: "Portfolio",
  projects: "Projects",
  documents: "Documents",
  pictures: "Pictures",
};
type Location = keyof typeof locations;
type Entry = FileEntry | { folder: Exclude<Location, "portfolio"> };

const favorites = Object.keys(locations) as Location[];

function linkKind(href: string) {
  if (href.startsWith("https://github.com/")) return "GitHub link";
  if (href.startsWith("https://youtu.be/") || href.startsWith("https://www.youtube.com/")) return "YouTube link";
  return "Web link";
}

const projects = projectsData.map(project => ({
  label: project.title,
  href: project.link,
  preview: project.preview,
  kind: linkKind(project.link),
}));
const cv = {
  label: "Natan’s CV.pdf",
  href: contactSheet.pdf,
  preview: contactSheet.pages[0],
  kind: "PDF document",
};
const documents = [cv, ...educationData.map(thesis => ({
  label: `${thesis.field}.pdf`,
  href: `/theses/${thesis.file}.pdf`,
  preview: `/theses/${thesis.id}.webp`,
  kind: "PDF document",
}))];
const pictures = [
  { label: "Natan.jpg", href: contactMessages.portrait, kind: "JPEG image" },
  { label: "Portrait.webp", href: "/media/workstation/artwork-portrait.webp", kind: "WebP image" },
  { label: "Ronaldo.webp", href: "/media/workstation/artwork-ronaldo.webp", kind: "WebP image" },
].map(file => ({ ...file, preview: file.href }));
const contents: Record<Location, Entry[]> = {
  portfolio: [
    { folder: "projects" }, { folder: "documents" }, { folder: "pictures" },
    projects[0], cv, pictures[0],
  ],
  projects,
  documents,
  pictures,
};

const sidebarWidth = 236;
const bodyCenter = (1040 + sidebarWidth) / 2;
const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const ink = "#1c1c1e";
const secondary = "#636369";
const accent = "#0075ea";

function layout(folder: string) {
  const location = favorites.find(key => folder === key || folder === key + ":list") ?? "portfolio";
  const list = folder === location + ":list";
  const destination = (key: Location) => list ? key + ":list" : key;
  const entries = contents[location];
  const sidebar = favorites.map((key, index) => ({
    id: "sidebar-" + key, label: locations[key], folder: destination(key),
    x: 12, y: 111 + index * 54, width: sidebarWidth - 24, height: 52,
  }));
  const back = location === finderHome ? null : {
    id: "back", label: "Back to Portfolio", folder: destination("portfolio"),
    x: sidebarWidth + 16, y: 9, width: 50, height: 50,
  };
  const views = [
    { id: "icons", label: "Icon view", folder: location, x: 900, y: 9, width: 58, height: 50 },
    { id: "list", label: "List view", folder: location + ":list", x: 958, y: 9, width: 58, height: 50 },
  ];
  const files = entries.map((entry, index) => {
    const target = "folder" in entry
      ? { label: locations[entry.folder], folder: destination(entry.folder) }
      : { label: entry.label, href: entry.href };
    const rect = list
      ? { x: sidebarWidth + 12, y: 123 + index * 77, width: 1040 - sidebarWidth - 24, height: 75 }
      : {
        x: bodyCenter - 260 + (index % 3) * 260 - 125,
        y: entries.length <= 3 ? 136 : 88 + Math.floor(index / 3) * 250,
        width: 250, height: entries.length <= 3 ? 346 : 236,
      };
    return { id: `file-${location}-${index}`, ...target, ...rect };
  });
  return { location, list, sidebar, back, views, files };
}

export function finderItems(folder: string): FinderItem[] {
  const { sidebar, back, views, files } = layout(folder);
  return [...sidebar, ...(back ? [back] : []), ...views, ...files];
}

function box(ctx: CanvasRenderingContext2D, rect: Rect, radius: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  size = 23, weight = 450, color = ink, align: CanvasTextAlign = "left") {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function highlight(ctx: CanvasRenderingContext2D, view: FinderView, item: FinderItem,
  radius: number, selected = false) {
  const hover = view.hover === item.id;
  const focus = view.focus === item.id;
  if (selected || hover || focus) {
    box(ctx, item, radius, selected ? (hover ? "#d5d5d9" : "#dfdfe2") : focus ? "#e6f1ff" : "#0000000e");
    if (focus) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = accent;
      ctx.stroke();
    }
  }
}

function toolbarGroup(ctx: CanvasRenderingContext2D, rect: Rect) {
  ctx.save();
  ctx.shadowColor = "#1f233522";
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 9;
  box(ctx, rect, 25, "#fff");
  ctx.restore();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#00000016";
  ctx.stroke();
}

function navigation(ctx: CanvasRenderingContext2D, view: FinderView, page: ReturnType<typeof layout>) {
  const { sidebar, back, location, views, list } = page;
  ctx.fillStyle = "#eeeef0";
  ctx.fillRect(0, 0, sidebarWidth, 644);
  label(ctx, "Favorites", 30, 88, 20, 600, secondary);
  sidebar.forEach((item, index) => {
    const key = favorites[index];
    const selected = key === location;
    highlight(ctx, view, item, 14, selected);
    drawSymbol(ctx, key, 44, item.y + 26, 28, accent);
    label(ctx, item.label, 70, item.y + 26, 23, selected ? 600 : 450);
  });

  if (back) {
    toolbarGroup(ctx, back);
    highlight(ctx, view, back, 25);
    drawSymbol(ctx, "back", back.x + 25, 34, 26, ink);
  }
  label(ctx, locations[location], back ? back.x + 66 : sidebarWidth + 28, 34, 27, 650);
  toolbarGroup(ctx, { ...views[0], width: views[0].width * 2 });
  views.forEach((item, index) => {
    const button = { ...item, x: item.x + 3, y: item.y + 3, width: item.width - 6, height: item.height - 6 };
    highlight(ctx, view, button, 22, list === (index === 1));
    drawSymbol(ctx, index === 0 ? "icons" : "list", item.x + item.width / 2, 34, 26, ink);
  });
}

function iconLabel(ctx: CanvasRenderingContext2D, item: FinderItem, y: number, focused: boolean) {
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
  lines.forEach((line, i) => label(ctx, line, x, y + i * 27, 23, 500, focused ? "#fff" : ink, "center"));
}

export function drawFinder(ctx: CanvasRenderingContext2D, view: FinderView): void {
  const page = layout(view.folder);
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
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 1040, 644);
  navigation(ctx, view, page);
  if (list) {
    label(ctx, "Name", sidebarWidth + 32, 96, 21, 550, secondary);
    label(ctx, "Kind", 782, 96, 21, 550, secondary);
    ctx.fillStyle = "#dedee1";
    ctx.fillRect(sidebarWidth + 16, 116, 1040 - sidebarWidth - 32, 1);
  }
  files.forEach((item, index) => {
    const entry = contents[location][index];
    const alias = location === finderHome && !("folder" in entry);
    if (list) {
      if (index % 2) box(ctx, item, 12, "#f5f5f7");
      highlight(ctx, view, item, 12);
    }
    const plate = list ? null : view.focus === item.id ? "#dbdbdf" : view.hover === item.id ? "#eeeef0" : null;
    const x = item.x + (list ? 49 : item.width / 2);
    const y = item.y + (list ? item.height / 2 : (item.height - 66) / 2);
    if ("folder" in entry) {
      drawFolder(ctx, entry.folder, x, y, list ? 56 : 168, plate);
    } else {
      drawFile(ctx, view.image(entry.preview), entry.kind, alias, x, y,
        list ? 58 : 212, list ? 56 : item.height - 98, plate);
    }
    if (list) {
      label(ctx, item.label, item.x + 96, y, 23, 500);
      label(ctx, "folder" in entry ? "Folder" : entry.kind, 782, y, 22, 400, secondary);
    } else {
      iconLabel(ctx, item, item.y + item.height - 47, view.focus === item.id);
    }
  });
  ctx.fillStyle = "#e3e3e5";
  ctx.fillRect(sidebarWidth, 595, 1040 - sidebarWidth, 1);
  label(ctx, `${files.length} items`, bodyCenter, 619, 21, 450, secondary, "center");
  ctx.restore();
}
