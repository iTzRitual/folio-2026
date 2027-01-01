import { pageId, pagerSize } from "./projectPager";
import { pageFrame } from "./edition";
import { article } from "./editionLayout";
import { galleryArea, pagerTop } from "./editionRail";
import { appearance, setAppearance } from "@/lib/crtAppearance";
import { CanvasTexture, LinearFilter, SRGBColorSpace } from "three";
import { CRT_APPS as C } from "@/config/crtApps";
import { focusFrame, focusWindowControl, type DesktopFocus } from "../desktopFocus";
import { getFontFamily } from "../textMetrics";
import { desktopMenuApps, drawDockAppIcon } from "../virtualDesktop";
import { drawFinder } from "./finder";
import { drawMail, mailIndexAt, mailScrollForCaret, type MailView } from "./mail";
import { drawMusic } from "./music";
import { drawPreview } from "./finder/preview";
import { stackPoint } from "./toolbox";
import { drawReader } from "./safari";
import { previewFrame, sectionButton } from "./safariPreview";
import { appControlHit, appLayout, contains, type AppItem, type AppSession, type CanvasApp, type Field } from "./state";

export class AppRenderer {
  readonly layout: ReturnType<typeof appLayout>;
  private ctx: CanvasRenderingContext2D | null = null;
  private map: CanvasTexture | null = null;
  private readonly images = new Map<string, HTMLImageElement>();
  private app: CanvasApp | null = null;
  private hover: string | null = null;
  private focus: string | null = null;
  private targets: readonly AppItem[] = [];
  private dirty = true;
  private version = -1;
  private edit = -1;
  private progress = 0;
  private lastFrame = 0;
  private blink = 0;
  private scrollLimit = 0;

  constructor(private screen: { width: number; height: number }, safeTop: number, private session: AppSession, readonly phone = false) {
    this.layout = phone
      ? { x: 0, y: 0, ...screen, scale: screen.width / C.width, chromeHeight: screen.height * .15, contentHeight: screen.height * .85 }
      : appLayout(screen.width, screen.height, safeTop);
    if (session.section === "projects") session.edition.gallery.preload(this.image);
  }

  private invalidate = () => { this.dirty = true; };

  private image = (src: string): HTMLImageElement | null => {
    let image = this.images.get(src);
    if (!image) {
      image = new Image();
      image.decoding = "async";
      image.onload = this.invalidate;
      this.images.set(src, image);
      image.src = src;
    }
    return image.complete && image.naturalWidth ? image : null;
  };

  private prepare(app: CanvasApp, touch: boolean) {
    if (!this.map) {
      const canvas = document.createElement("canvas");
      canvas.width = this.screen.width;
      canvas.height = this.screen.height;
      this.ctx = canvas.getContext("2d");
      if (!this.ctx) return;
      this.map = new CanvasTexture(canvas);
      this.map.colorSpace = SRGBColorSpace;
      this.map.magFilter = this.map.minFilter = LinearFilter;
      this.map.generateMipmaps = false;
    }
    if (this.app !== app || this.version !== this.session.version || this.session.edition.touch !== touch) {
      this.session.edition.touch = touch;
      this.version = this.session.version;
      this.app = app;
      this.targets = this.session.items(app, this.phone);
      this.dirty = true;
    }
  }

  private at(x: number, y: number) {
    const control = this.phone ? (x > 902 && y < 126 ? "minimize" : null) : appControlHit(x, y);
    if (control) return control;
    if (this.app === "reader" && !this.phone && !this.session.tools && this.progress > 0) {
      const card = previewFrame(this.session.section, this.progress);
      if (contains(card, x, y) || (y >= sectionButton.y && y <= card.y &&
          x >= sectionButton.x && x <= sectionButton.x + sectionButton.width)) return "read";
    }
    const edition = this.app === "reader" && this.session.edition;
    if (edition && !edition.menu) {
      const frame = pageFrame(this.phone);
      const px = (x - frame.x) / frame.scale, py = (y - frame.y) / frame.scale;
      if (px >= 0 && py >= 0) {
        if (!edition.passage.interactive) return null;
        if (edition.appendix.active && !this.session.tools && this.session.section === "education") {
          const box = article("education").expanded;
          if (box && contains(box, px, py)) return "appendix";
        }
        if (!this.session.tools && this.session.section === "projects" && py < pagerTop) {
          const index = edition.gallery.hit(px, py);
          if (index === null) return null;
          return index === edition.project ? "row-" + index : pageId(index);
        }
      }
    }
    for (const target of this.targets) {
      if (contains(target, x, y)) return target.id;
    }
    return this.app === "reader" ? this.session.tools?.hit(x, y, this.phone) ?? null : null;
  }

  tilePoint(x: number, y: number) {
    const r = this.layout;
    return stackPoint((x - r.x) / r.scale, (y - r.y) / r.scale, this.phone);
  }

  hit(x: number, y: number) {
    const r = this.layout;
    if (!contains(r, x, y)) return null;
    return this.at((x - r.x) / r.scale, (y - r.y) / r.scale);
  }

  indexAt(field: Field, x: number, y: number) {
    const r = this.layout;
    return this.ctx ? mailIndexAt(this.ctx, this.session.mail, field, (x - r.x) / r.scale, (y - r.y) / r.scale, this.phone) : 0;
  }

  wheel(app: CanvasApp, x: number, y: number, delta: number) {
    if (!contains(this.layout, x, y) || !delta) return false;
    if (app === "finder" && this.session.preview) {
      this.session.scrollPreview(delta);
      return true;
    }
    if (app === "reader") {
      this.session.scrollReader(delta, performance.now());
      return true;
    }
    if (app !== "mail" || this.hit(x, y) !== "body") return false;
    const mail = this.session.mail;
    const next = Math.max(0, Math.min(this.scrollLimit, mail.scroll + delta));
    if (mail.scroll !== next) {
      mail.scroll = next;
      this.dirty = true;
    }
    return true;
  }

  render(app: CanvasApp, x: number | null, y: number | null, keyboard: DesktopFocus | null, dark = false, touch = false) {
    this.prepare(app, touch);
    const ctx = this.ctx;
    if (!ctx || !this.map) return null;
    if (setAppearance(ctx, dark)) this.dirty = true;
    const focus = keyboard?.kind === "app" ? keyboard.id : null;
    if (app === "reader" && this.session.tools?.frame(performance.now(), this.image, this.invalidate)) this.dirty = true;
    if (app === "reader" && this.session.section === "projects") {
      const { edition, tools } = this.session;
      const r = this.layout;
      const frame = pageFrame(this.phone);
      if (tools || edition.menu || touch || focus || this.progress || x === null || y === null) edition.gallery.inspect(-1, -1);
      else edition.gallery.inspect(((x - r.x) / r.scale - frame.x) / frame.scale, ((y - r.y) / r.scale - frame.y) / frame.scale);
    }
    const hover = x === null || y === null ? null : this.hit(x, y);
    if (app === "reader") {
      const active = focus ?? (touch ? null : hover);
      this.session.inspectSkill(active);
      if (this.session.edition.update(this.session.section, this.phone, !!this.session.tools, active)) this.dirty = true;
    }
    const mail = this.session.mail;
    if (app === "mail") {
      const field = (value: string | null): MailView["focus"] =>
        value === "subject" || value === "body" || value === "send" ? value : null;
      mail.focus = field(focus);
      mail.hover = field(hover);
      const time = performance.now();
      if (this.edit !== this.session.edit || focus !== this.focus) {
        this.dirty = true;
        this.edit = this.session.edit;
        this.blink = time;
        mail.scroll = mailScrollForCaret(ctx, mail, this.phone);
      }
      const caret = (mail.focus === "subject" || mail.focus === "body") && mail.start === mail.end &&
        Math.floor((time - this.blink) / C.mail.blinkMs) % 2 === 0;
      if (mail.caret !== caret) this.dirty = true;
      mail.caret = caret;
    }
    const preview = !this.phone && app === "reader" && !this.session.tools && (focus ?? (touch ? null : hover)) === "read";
    if (this.progress !== Number(preview)) {
      const now = performance.now();
      const elapsed = Math.min(now - this.lastFrame, 48);
      const step = matchMedia("(prefers-reduced-motion: reduce)").matches || app !== "reader" ? 1 : elapsed / C.reader.previewMs;
      this.progress = Math.max(0, Math.min(1, this.progress + (preview ? step : -step)));
      this.lastFrame = now;
      this.dirty = true;
    }
    if (!this.dirty && this.hover === hover && this.focus === focus) return this.map;
    this.dirty = false;
    this.hover = hover;
    this.focus = focus;
    const { layout, session, image } = this;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.translate(layout.x, layout.y);
    ctx.scale(layout.scale, layout.scale);
    ctx.beginPath();
    ctx.roundRect(0, 0, C.width, this.phone ? 780 : C.height, this.phone ? 0 : C.radius);
    ctx.shadowColor = "#0006";
    ctx.shadowBlur = layout.scale * 20;
    ctx.shadowOffsetY = layout.scale * 7;
    ctx.fillStyle = appearance(ctx).sidebar;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = ctx.shadowOffsetY = 0;
    ctx.clip();
    ctx.save();
    switch (app) {
      case "finder":
        if (session.preview) {
          drawPreview(ctx, session.preview, image, hover, focus, this.phone);
          break;
        }
        drawFinder(ctx, {
          folder: session.folder, hover, focus, image, phone: this.phone,
          appIcon: (id, rect) => {
            const app = desktopMenuApps.find(a => a.id === id);
            if (app) drawDockAppIcon(ctx, app, rect);
          },
        });
        break;
      case "music": drawMusic(ctx, { image, hover, focus }, this.phone ? session.chart : undefined); break;
      case "reader":
        drawReader(ctx, {
          phone: this.phone, edition: session.edition, tools: !!session.tools, section: session.section,
          preview: this.progress, hover, focus, image, font: getFontFamily(),
        }, () => (session.tools ?? session.edition.outgoingTools)?.draw(
          ctx, this.phone, image, touch ? null : hover, focus, session.edition.passage,
        ));
        break;
      case "mail": {
        const { maxScroll, scroll } = drawMail(ctx, mail, this.phone);
        this.scrollLimit = maxScroll;
        mail.scroll = scroll;
        break;
      }
    }
    ctx.restore();
    if (this.phone) {
      ctx.fillStyle = focus === "minimize" ? "#007aff" : appearance(ctx).elevated;
      ctx.beginPath();
      ctx.arc(952, 66, 42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = focus === "minimize" ? "#fff" : appearance(ctx).ink;
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke(new Path2D("M933 60 L952 78 L971 60"));
    }
    const t = C.traffic;
    for (const [i, color] of (this.phone ? [] : ["#ff5f57", "#febc2e", "#d4d4d7"]).entries()) {
      const cx = t.x + i * t.pitch;
      ctx.fillStyle = color;
      ctx.strokeStyle = appearance(ctx).divider;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, t.y, t.radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      const id = i === 0 ? "close" : i === 1 ? "minimize" : null;
      if (id && (hover === id || focus === id)) {
        ctx.save();
        ctx.translate(cx, t.y);
        ctx.strokeStyle = "#231b18";
        ctx.lineWidth = 2;
        if (!i) ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(-5, 0);
        ctx.lineTo(5, 0);
        if (!i) {
          ctx.moveTo(0, -5);
          ctx.lineTo(0, 5);
        }
        ctx.stroke();
        ctx.restore();
        if (focus === id) focusWindowControl(ctx, cx, t.y, t.radius);
      }
    }
    if (focus && (this.phone || app === "reader")) {
      const item = this.targets.find(target => target.id === focus);
      const edition = app === "reader" && this.session.edition;
      if (edition && this.session.section === "projects" && item?.id.startsWith("row-")) {
        const box = edition.gallery.bounds(edition.project);
        const frame = pageFrame(this.phone);
        const left = Math.max(0, box.x);
        const right = Math.min(galleryArea.width, box.x + box.width);
        if (right > left) focusFrame(ctx, frame.x + left * frame.scale, item.y, (right - left) * frame.scale, item.height, 14, 3);
      } else if (edition && edition.appendix.active && focus === "appendix") {
        const r = article("education").expanded;
        const frame = pageFrame(this.phone);
        if (r) focusFrame(ctx, frame.x + r.x - 7, frame.y + r.y - 7, r.width + 14, r.height + 14, 11, 3);
      } else if (edition && item?.id.startsWith("project-")) {
        const size = pagerSize(this.phone, touch);
        const scale = pageFrame(this.phone).scale;
        const w = (size.width + 6) * scale, h = (size.height + 6) * scale;
        focusFrame(ctx, item.x + (item.width - w) / 2, item.y + (item.height - h) / 2, w, h, 4, 2);
      } else if (item) focusFrame(ctx, item.x, item.y, item.width, item.height, focus === "read" ? item.height / 2 : 14, 3);
    }
    ctx.restore();
    this.map.needsUpdate = true;
    return this.map;
  }

  dispose() {
    this.session.edition.stop();
    this.map?.dispose();
    this.map = null;
    this.ctx = null;
    for (const image of this.images.values()) image.onload = null;
    this.images.clear();
  }
}
