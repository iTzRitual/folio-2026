import { CRT_APPS as C } from "@/config/crtApps";
import { contactSheet } from "@/data/content";
import { DETAILS_SECTION_KEYS, type DetailsSectionKey } from "@/data/detailsContent";
import type { WindowAppId } from "../workstationDesktop";
import { finderHome, finderItems } from "./finder/index";
import { mailRects, type MailView } from "./mail/index";

export type CanvasApp = Exclude<WindowAppId, "safari" | "vscode">;
export type Field = "subject" | "body";
export type Box = { x: number; y: number; width: number; height: number };
export type AppItem = Box & { id: string; label: string; folder?: string; section?: DetailsSectionKey; href?: string };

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

  read(section: DetailsSectionKey) {
    if (section === this.section) return;
    this.section = section;
    this.version++;
  }

  turn(step: number) {
    const next = DETAILS_SECTION_KEYS[DETAILS_SECTION_KEYS.indexOf(this.section) + step];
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
