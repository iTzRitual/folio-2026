import { SafariEdition } from "./edition";
import { Toolbox } from "./toolbox";
import type { AppItem, Box } from "./items";
import { CRT_APPS as C } from "@/config/crtApps";
import { contactSheet, skillsData } from "@/data/content";
import { DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import type { WindowAppId } from "../workstationDesktop";
import { finderHome, type DocumentFile } from "./finder/files";
import { Preview } from "./finder/preview";
import { musicItems, phoneMusicItems } from "./music/index";
import { readerItems } from "./safari";
import { finderItems } from "./finder/index";
import { mailRects, phoneMailRects, type MailView } from "./mail/index";

export type CanvasApp = Exclude<WindowAppId, "safari" | "vscode">;
export type Field = "subject" | "body";
export type { AppItem, Box } from "./items";

export const appNames: Record<WindowAppId, string> = {
  safari: "Safari", reader: "Safari", finder: "Finder", mail: "Mail", music: "Apple Music", vscode: "Visual Studio Code",
};

export function isCanvasApp(app: WindowAppId | null): app is CanvasApp {
  return app === "finder" || app === "music" || app === "mail" || app === "reader";
}

export function appLayout(width: number, height: number, safeTop: number) {
  const margin = height * C.margin;
  const scale = Math.min((width - 2 * margin) / C.width, (safeTop - margin) / C.height);
  const chromeHeight = C.titleBar * scale;
  return {
    x: (width - C.width * scale) / 2, y: margin + (safeTop - margin - C.height * scale) / 2,
    width: C.width * scale, height: C.height * scale,
    chromeHeight, contentHeight: C.height * scale - chromeHeight, scale,
  };
}

export function contains(rect: Box, x: number, y: number) {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

export function appControlHit(x: number, y: number) {
  const { x: left, y: top, pitch, hitRadius } = C.traffic;
  const index = Math.max(0, Math.min(1, Math.round((x - left) / pitch)));
  if (Math.hypot(x - left - pitch * index, y - top) > hitRadius) return null;
  return index === 0 ? "close" : "minimize";
}

export function draftUrl(subject: string, body: string) {
  const title = subject.replace(/[\r\n]+/g, " ").trim();
  const message = body.trim().replace(/\r?\n/g, "\r\n");
  if (!title || !message) return null;
  const query = new URLSearchParams({ subject: title, body: message }).toString().replaceAll("+", "%20");
  return "mailto:" + contactSheet.email + "?" + query;
}

export class AppSession {
  folder = finderHome;
  files = finderItems(this.folder);
  preview: Preview | null = null;

  readonly edition: SafariEdition | null;

  constructor(search = typeof location === "undefined" ? "" : location.search) {
    const params = new URLSearchParams(search);
    this.edition = params.get("safari") === "folio" ? new SafariEdition() : null;
  }

  inspectSkill(id: string | null) {
    const study = this.edition;
    if (!study || study.menu || this.tools || this.section !== "skills" || !id?.startsWith("key-")) return false;
    const index = Number(id.slice(4));
    if (!skillsData[index]) return false;
    if (study.skill !== index) {
      study.skill = index;
      this.version++;
    }
    return true;
  }

  readerAction(id: string) {
    const study = this.edition;
    if (!study) return false;
    if (id === "index") study.menu = !study.menu;
    else if (id === "project-next" || id === "project-prev") study.gallery.step(id === "project-next" ? 1 : -1);
    else if (id.startsWith("project-page-")) study.gallery.select(Number(id.slice("project-page-".length)));
    else if (id.startsWith("key-")) return this.inspectSkill(id);
    else return false;
    this.version++;
    return true;
  }

  chart: "artists" | "songs" = "songs";

  items(app: CanvasApp, phone = false): readonly AppItem[] {
    if (app === "reader") {
      const items = readerItems(this.section, phone, !!this.tools);
      return this.edition && !this.tools ? this.edition.items(this.section, phone, items) : items;
    }
    if (phone) {
      switch (app) {
        case "finder": return this.preview?.buttons(true) ?? finderItems(this.folder, true);
        case "music": return phoneMusicItems(this.chart);
        case "mail": return mailItems.map(item => ({ ...item, ...phoneMailRects[item.id] }));
      }
    }
    switch (app) {
      case "finder": return this.preview?.controls ?? this.files;
      case "music": return musicItems;
      case "mail": return mailItems;
    }
  }

  view(file: DocumentFile, origin: string) {
    this.preview = new Preview(file, origin);
    this.version++;
  }

  changePreview(action: string) {
    const view = this.preview;
    if (!view) return;
    if (action === "back") this.preview = null;
    else if (action === "zoom") view.zoom = !view.zoom;
    else {
      const page = view.page + (action === "prev-page" ? -1 : 1);
      if (page < 1 || page > view.count) return;
      view.page = page;
      view.bitmap = null;
      view.failed = false;
    }
    view.offset = view.limit = 0;
    this.version++;
  }

  scrollPreview(delta: number) {
    if (this.preview?.move(delta)) this.version++;
  }
  tools: Toolbox | null = null;
  section: DetailsSectionKey = "projects";
  mail: MailView = {
    to: contactSheet.email, subject: "", body: "", focus: null, hover: null,
    start: 0, end: 0, error: null, scroll: 0, caret: true,
  };
  version = 0;
  edit = 0;
  private wheelDistance = 0;
  private lastWheel = 0;
  private stepped = false;

  openFolder(folder: string) {
    if (folder === this.folder) return;
    this.folder = folder;
    this.files = finderItems(folder);
    this.version++;
  }

  showTools() {
    if (this.tools) return;
    if (this.edition) this.edition.menu = false;
    this.tools = new Toolbox();
    this.version++;
  }

  read(section: DetailsSectionKey) {
    if (section === this.section && !this.tools && !this.edition?.menu) return;
    if (this.edition) this.edition.menu = false;
    if (this.tools && this.edition) this.edition.outgoingTools = this.tools;
    this.tools = null;
    this.section = section;
    this.version++;
  }

  turn(step: number) {
    const index = (this.tools ? DETAILS_SECTION_KEYS.length : DETAILS_SECTION_KEYS.indexOf(this.section)) + step;
    if (index === DETAILS_SECTION_KEYS.length) return this.showTools();
    const next = DETAILS_SECTION_KEYS[index];
    if (next) this.read(next);
  }

  scrollReader(delta: number, time: number) {
    if (time - this.lastWheel > C.reader.idleMs || delta * this.wheelDistance < 0) {
      this.wheelDistance = 0;
      this.stepped = false;
    }
    this.lastWheel = time;
    this.wheelDistance += delta;
    if (this.stepped || Math.abs(this.wheelDistance) < C.reader.step) return;
    this.turn(Math.sign(this.wheelDistance));
    this.stepped = true;
  }

  updateField(field: Field, value: string, start: number, end: number) {
    const mail = this.mail;
    mail[field] = value;
    mail.start = start;
    mail.end = end;
    if (mail.error === field && value.trim()) mail.error = null;
    this.edit++;
  }

  validate() {
    this.mail.error = !this.mail.subject.trim() ? "subject" : !this.mail.body.trim() ? "body" : null;
    this.edit++;
    return this.mail.error;
  }
}

export const mailItems = [
  { id: "subject", label: "Subject", ...mailRects.subject },
  { id: "body", label: "Message", ...mailRects.body },
  { id: "send", label: "Open draft in your mail app", ...mailRects.send },
] as const;
