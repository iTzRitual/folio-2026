import { CRT_APPS } from "@/config/crtApps";
import { projectsData } from "@/data/content";
import { galleryArea, pagerTop } from "./editionRail";
import type { AppItem } from "./items";

const { projectPager } = CRT_APPS;
export const pagerHeight = projectPager.hitHeight;
export const pagerSize = (phone: boolean, touch: boolean) => phone ? projectPager.phone : touch ? projectPager.touch : projectPager.desktop;
type PagerSize = ReturnType<typeof pagerSize>;
const last = projectsData.length - 1;
export const pageId = (index: number) => "project-page-" + index;
export const projectLabel = (index: number) => projectsData[index].title + " · " + projectsData[index].contribution;

export function projectPages(selected: number, { pitch }: PagerSize): AppItem[] {
  const pages = [];
  for (let i = -1; i <= last + 1; i++) {
    if ((i < 0 && selected === 0) || (i > last && selected === last)) continue;
    const rect = { x: galleryArea.width / 2 + (i - last / 2 - .5) * pitch + 1, y: pagerTop, width: pitch - 2, height: pagerHeight };
    if (i < 0) pages.push({ ...rect, id: "project-prev", label: "Previous project" });
    else if (i > last) pages.push({ ...rect, id: "project-next", label: "Next project" });
    else pages.push({ ...rect, id: pageId(i), label: `Project ${i + 1} of ${last + 1}, ${projectsData[i].title}` });
  }
  return pages;
}

export function paintPager(ctx: CanvasRenderingContext2D, selected: number, size: PagerSize, active: string) {
  for (const page of projectPages(selected, size)) {
    const dir = page.id === "project-prev" ? -1 : page.id === "project-next" ? 1 : 0;
    const current = page.id === pageId(selected);
    const hover = active === page.id;
    const white = current || (hover && dir);
    const color = white ? "#080b10" : "#ffffff";
    ctx.save();
    ctx.translate(page.x + page.width / 2, Math.round(page.y + page.height / 2));
    ctx.scale(size.width / 38, size.height / 24);
    ctx.fillStyle = white ? "#f2f7ff" : hover ? "#343840" : "#08090c";
    ctx.fillRect(-19, -12, 38, 24);
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "square";
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(9 * side, -6);
      ctx.lineTo(12 * side, -6);
      ctx.lineTo(12 * side, 6);
      ctx.lineTo(9 * side, 6);
    }
    if (dir) {
      ctx.moveTo(-2 * dir, -4);
      ctx.lineTo(2 * dir, 0);
      ctx.lineTo(-2 * dir, 4);
    } else {
      ctx.font = "600 14px 'Helvetica Neue', Arial, sans-serif";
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
