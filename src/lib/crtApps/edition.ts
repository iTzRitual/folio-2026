import { courseTopics, coursesData, projectsData, skillsData, thesisAppendix } from "@/data/content";
import { DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import { keyboard } from "../toolkitLayout";
import type { AppItem, Box } from "./items";

export const pageFrame = (phone: boolean) => phone
  ? { x: 78, y: 112, scale: 1.2 }
  : { x: 304, y: 68, scale: 1 };

export const menuButton = { id: "index", label: "Sections", x: 26, y: 12, width: 304, height: 96 };
export const menuRect = (index: number) => ({
  x: 42 + (index % 2) * 484, y: 147 + Math.floor(index / 2) * 149, width: 470, height: 135,
});
export const pad = { x: 135, y: 106, width: 466, height: 466 * keyboard.height / keyboard.width };
export const skillRects = keyboard.keys.map(key => {
  const scale = pad.width / keyboard.width;
  return { x: pad.x + scale * key.left, y: pad.y + scale * key.top, width: key.width * scale, height: key.height * scale };
});
export const courses = courseTopics.flatMap((topic, i) => topic.courses.map((course, j) => ({
  course, index: coursesData.indexOf(course), y: 89 + i * 138 + j * 62,
})));
export const experienceRects = [92, 238, 334, 430].map((y, i) =>
  ({ x: 24, y, width: 688, height: i === 0 ? 140 : i === 3 ? 124 : 90 }));
export const thesisRect = (index: number) => ({ x: 26, y: 102 + index * 237, width: 684, height: 207 });
export const appendix = { id: "appendix", label: thesisAppendix.project.title, href: thesisAppendix.href, x: 185, y: 256, width: 512, height: 67 };
export const projectPitch = 484;
export const projectRect = { x: 111, y: 103, width: 514, height: 431 };
export const projectIndex = (index: number) => (index % projectsData.length + projectsData.length) % projectsData.length;

export class SafariEdition {
  menu = false;
  video?: HTMLVideoElement;
  private videoProject = -1;
  private videoFrame = 0;
  private videoTime = 0;
  private stillSince = 0;

  stop() {
    if (!this.video) return;
    this.video.pause();
    this.video.removeAttribute("src");
    this.video.load();
    this.video = undefined;
    this.videoProject = -1;
  }

  private preview(now: number, index: number) {
    if (this.videoProject !== index) {
      this.stop();
      if (index < 0) return true;
      const video = document.createElement("video");
      this.video = video;
      this.videoProject = index;
      this.videoFrame = -1;
      this.videoTime = now;
      video.muted = video.playsInline = true;
      video.src = projectsData[index].loop;
      void video.play().catch(() => {});
    }
    const video = this.video;
    if (!video) return false;
    if (now - this.videoTime > 4800 && !video.paused) video.pause();
    if (video.readyState < 2) return false;
    const frame = Math.floor(video.currentTime * 24);
    if (frame === this.videoFrame) return false;
    this.videoFrame = frame;
    return true;
  }

  project = 0;
  drag: number | null = null;
  skill = 0;
  position = this.project;
  key = 0;
  depth = skillsData.map((_, i) => Number(!i));
  progress = 1;
  cursor = 1;
  highlight = "";
  emphasis = 0;
  private last = 0;
  private section = "";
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
        items.push({ id: "project-prev", label: "Previous project", ...place({ x: 0, y: 112, width: 105, height: 400 }) });
        add(projectIndex(this.project), projectRect);
        items.push({ id: "project-next", label: "Next project", ...place({ x: 631, y: 112, width: 105, height: 400 }) });
        break;
      case "skills":
        skillsData.forEach(({ focus }, i) => items.push({ id: "key-" + i, label: focus, ...place(skillRects[i]) }));
        break;
      case "experience":
        experienceRects.forEach((rect, i) => add(i, rect));
        break;
      case "education":
        add(0, { ...thesisRect(0), height: 150 });
        items.push({ ...appendix, ...place(appendix) });
        add(1, thesisRect(1));
        break;
      case "achievements":
        add(0, { x: 30, y: 102, width: 676, height: 450 });
        break;
      case "courses":
        for (const row of courses) add(row.index, { x: 157, y: row.y, width: 550, height: 62 });
    }
    return items;
  }

  update(section: DetailsSectionKey, phone: boolean, tools: boolean, active: string | null, touch: boolean) {
    this.reduced ??= matchMedia("(prefers-reduced-motion: reduce)");
    const now = performance.now();
    const dt = Math.min(now - this.last, 50);
    this.last = now;
    const instant = this.reduced.matches;
    const name = tools ? "tools" : phone && this.menu ? "index" : section;
    const atRest = name === "projects" && this.drag === null && Math.abs(this.position - this.project) < .02;
    if (!atRest || !this.stillSince) this.stillSince = now;
    const play = touch ? now - this.stillSince > 450 : active === "row-" + projectIndex(this.project);
    const movie = atRest && play && !instant && !document.hidden;
    let dirty = this.preview(now, movie ? projectIndex(this.project) : -1);
    if (name !== this.section) {
      this.progress = !this.section || instant ? 1 : 0;
      this.section = name;
      dirty = true;
    }
    const approach = (value: number, target: number, duration: number) => {
      if (value === target) return value;
      dirty = true;
      const diff = (value - target) * Math.exp(-dt / duration);
      return instant || Math.abs(diff) < .002 ? target : target + diff;
    };
    const current = tools ? DETAILS_SECTION_KEYS.length : DETAILS_SECTION_KEYS.indexOf(section);
    this.cursor = approach(this.cursor, current, 61);
    this.progress = approach(this.progress, 1, 70);
    if (this.drag !== null) {
      if (this.position !== this.project + this.drag) dirty = true;
      this.position = this.project + this.drag;
    } else this.position = approach(this.position, this.project, 81);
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
