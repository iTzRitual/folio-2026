import { projectsData, skillsData, thesisAppendix } from "@/data/content";
import { AppendixMotion } from "../appendixMotion";
import { DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import { appendix, article, skillRects } from "./editionLayout";
import { Passage } from "./editionMotion";
import { projectPages } from "./projectPager";
import { Gallery } from "./editionRail";
import type { Toolbox } from "./toolbox";
import type { AppItem, Box } from "./items";

export const pageFrame = (phone: boolean) => phone
  ? { x: 78, y: 112, scale: 1.2 }
  : { x: 304, y: 68, scale: 1 };

export const menuButton = { id: "index", label: "Sections", x: 26, y: 12, width: 304, height: 96 };
export const menuRect = (index: number) => ({
  x: 42 + (index % 2) * 484, y: 147 + Math.floor(index / 2) * 149, width: 470, height: 135,
});
export class SafariEdition {
  menu = false;
  outgoingTools?: Toolbox;
  video?: HTMLVideoElement;
  private videoSource?: string;
  private videoFrame = 0;

  stop() {
    if (!this.video) return;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
    this.video = undefined;
    this.videoSource = undefined;
  }

  private preview(src?: string) {
    if (this.videoSource !== src) {
      this.stop();
      if (!src) return true;
      const video = document.createElement("video");
      this.video = video;
      this.videoSource = src;
      this.videoFrame = -1;
      video.loop = video.muted = video.playsInline = true;
      video.src = src;
      void video.play().catch(() => {});
    }
    const video = this.video;
    if (!video || video.readyState < 2) return false;
    const frame = Math.floor(video.currentTime * 24);
    if (frame === this.videoFrame) return false;
    this.videoFrame = frame;
    return true;
  }

  readonly gallery = new Gallery();
  readonly passage = new Passage();
  readonly appendix = new AppendixMotion();

  get project() { return this.gallery.target; }

  skill = 0;
  key = 0;
  depth = skillsData.map((_, i) => Number(!i));
  cursor = 1;
  active = "";
  highlight = "";
  emphasis = 0;
  private last = 0;
  private reduced?: MediaQueryList;

  items(section: DetailsSectionKey, phone: boolean, original: AppItem[]) {
    const { x, y, scale } = pageFrame(phone);
    const place = (r: Box) => ({ x: x + r.x * scale, y: y + r.y * scale, width: r.width * scale, height: r.height * scale });
    const rows = original.filter(item => item.id.startsWith("row-"));
    const items = original.filter(item => !item.id.startsWith("row-") && (!phone || item.id === "read"));
    if (phone) {
      items.unshift(menuButton);
      if (this.menu) {
        const nav = original.filter(item => item.section || item.id === "tools");
        return [...items, ...nav.map((item, i) => ({ ...item, ...menuRect(i) }))];
      }
    }
    const add = (i: number, rect: Box) => {
      const row = rows.find(item => item.id === "row-" + i);
      if (row) items.push({ ...row, ...place(rect) });
    };
    switch (section) {
      case "projects":
        add(this.project, { x: 0, y: 98, width: 736, height: 366 });
        for (const page of projectPages(this.project, phone)) items.push({ ...page, ...place(page) });
        break;
      case "skills":
        skillsData.forEach(({ focus }, i) => items.push({ id: "key-" + i, label: focus, ...place(skillRects[i]) }));
        break;
      case "experience":
      case "education":
      case "achievements":
      case "courses":
        for (const { id, box } of article(section).targets) {
          if (id === appendix.id) items.push({ ...appendix, ...place(box) });
          else add(Number(id.slice(4)), box);
        }
    }
    return items;
  }

  update(section: DetailsSectionKey, phone: boolean, tools: boolean, active: string | null, touch: boolean, now = performance.now()) {
    this.reduced ??= matchMedia("(prefers-reduced-motion: reduce)");
    const dt = Math.min(now - this.last, 50);
    this.last = now;
    const instant = this.reduced.matches;
    const name = tools ? "tools" : phone && this.menu ? "index" : section;
    const fullScreenChange = phone && (tools || this.passage.page === "tools");
    let dirty = this.passage.update(name, now, instant || fullScreenChange);
    if (this.passage.page !== "tools") this.outgoingTools = undefined;
    this.active = active ?? "";
    const projectFocus = active?.startsWith("row-") ? Number(active.slice(4)) : -1;
    if (name === "projects" && this.gallery.update(dt, instant, touch, projectFocus)) dirty = true;
    const atRest = name === "projects" && this.passage.interactive && !this.gallery.motion.dragging &&
      Math.abs(this.gallery.motion.position - this.project) < .02;
    const education = name === "education" && this.passage.interactive;
    if (this.appendix.update(education && !phone && !touch && active === appendix.id, dt / 1000, instant)) dirty = true;
    const movie = this.passage.leaving ? this.videoSource :
      education ? thesisAppendix.project.loop : atRest ? projectsData[this.project].loop : undefined;
    if (this.preview(instant || document.hidden ? undefined : movie)) dirty = true;
    const approach = (value: number, target: number, duration: number) => {
      if (value === target) return value;
      dirty = true;
      const diff = (value - target) * Math.exp(-dt / duration);
      return instant || Math.abs(diff) < .002 ? target : target + diff;
    };
    const current = tools ? DETAILS_SECTION_KEYS.length : DETAILS_SECTION_KEYS.indexOf(section);
    this.cursor = approach(this.cursor, current, 61);
    const key = active?.startsWith("key-") ? Number(active.slice(4)) : this.skill;
    this.key = key;
    for (let i = 0; i < this.depth.length; i++) this.depth[i] = approach(this.depth[i], Number(i === key), 45);
    if (active && this.highlight !== active) {
      this.highlight = active;
      this.emphasis = 0;
    }
    this.emphasis = approach(this.emphasis, active ? 1 : 0, 85);
    return dirty;
  }
}
