import { projectsData } from "@/data/content";
import { galleryArea, pagerTop } from "./editionRail";
import type { AppItem } from "./items";

const last = projectsData.length - 1;
export const pageId = (index: number) => "project-page-" + index;
export const projectLabel = (index: number) => projectsData[index].title + " · " + projectsData[index].contribution;

export function projectPages(selected: number, phone: boolean): AppItem[] {
  const pitch = phone ? 99 : 81;
  const pages = [];
  for (let i = -1; i <= last + 1; i++) {
    if ((i < 0 && selected === 0) || (i > last && selected === last)) continue;
    const rect = { x: galleryArea.width / 2 + (i - last / 2 - .5) * pitch + 1, y: pagerTop, width: pitch - 2, height: 85 };
    if (i < 0) pages.push({ ...rect, id: "project-prev", label: "Previous project" });
    else if (i > last) pages.push({ ...rect, id: "project-next", label: "Next project" });
    else pages.push({ ...rect, id: pageId(i), label: `Project ${i + 1} of ${last + 1}, ${projectsData[i].title}` });
  }
  return pages;
}

export function paintPager(ctx: CanvasRenderingContext2D, selected: number, phone: boolean, active: string) {
  for (const page of projectPages(selected, phone)) {
    const dir = page.id === "project-prev" ? -1 : page.id === "project-next" ? 1 : 0;
    const current = page.id === pageId(selected);
    const hover = active === page.id;
    const white = current || (hover && dir);
    const color = white ? "#080b10" : "#ffffff";
    ctx.save();
    ctx.translate(page.x + page.width / 2, page.y + page.height / 2);
    if (phone) ctx.scale(1.24, 1.24);
    ctx.fillStyle = white ? "#f2f7ff" : hover ? "#343840" : "#08090c";
    ctx.fillRect(-36, -22, 72, 44);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 2.8;
    ctx.lineCap = "square";
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(16 * side, -10);
      ctx.lineTo(21 * side, -10);
      ctx.lineTo(21 * side, 10);
      ctx.lineTo(16 * side, 10);
    }
    if (dir) {
      ctx.moveTo(-3.8 * dir, -7);
      ctx.lineTo(3.2 * dir, 0);
      ctx.lineTo(-3.8 * dir, 7);
    } else {
      ctx.font = "600 21px 'Helvetica Neue', Arial, sans-serif";
      ctx.letterSpacing = "0px";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      const number = String(Number(page.id.slice("project-page-".length)) + 1);
      const metrics = ctx.measureText(number);
      ctx.fillText(number, 0, (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) * .5);
    }
    ctx.stroke();
    ctx.restore();
  }
}
