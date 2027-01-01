import { appearance } from "@/lib/crtAppearance";
export type MailView = {
  to: string;
  subject: string;
  body: string;
  focus: "subject" | "body" | "send" | null;
  hover: "subject" | "body" | "send" | null;
  start: number;
  end: number;
  error: "subject" | "body" | null;
  scroll: number;
  caret: boolean;
};

export const mailRects = {
  subject: { x: 0, y: 130, width: 1040, height: 62 },
  body: { x: 0, y: 192, width: 1040, height: 396 },
  send: { x: 840, y: 11, width: 180, height: 46 },
} as const;

export const phoneMailRects = {
  subject: { x: 0, y: 174, width: 1040, height: 114 },
  body: { x: 0, y: 288, width: 1040, height: 396 },
  send: { x: 575, y: 16, width: 310, height: 100 },
} as const;

type Field = "subject" | "body";
type Line = { start: number; end: number };
type BodyLayout = { lineHeight: number; text: string; lines: Line[]; maxScroll: number };

const width = mailRects.body.width;
const inset = 32;
const lineHeight = 33;
const phoneOffset = phoneMailRects.body.y - mailRects.body.y;
const footerTop = mailRects.body.y + mailRects.body.height;
const subjectCenter = mailRects.subject.y + mailRects.subject.height / 2;
const font = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const inputFont = `400 24px ${font}`;
const layouts = new WeakMap<CanvasRenderingContext2D, BodyLayout>();

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function setType(ctx: CanvasRenderingContext2D, phone: boolean) {
  ctx.font = phone ? `400 40px ${font}` : inputFont;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.direction = "ltr";
  ctx.letterSpacing = "0px";
  ctx.wordSpacing = "0px";
  ctx.fontKerning = "normal";
}

function boundaries(text: string) {
  const segments = new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text);
  const offsets = Array.from(segments, ({ index }) => index);
  offsets.push(text.length);
  return offsets;
}

function bodyLayout(ctx: CanvasRenderingContext2D, text: string, phone: boolean): BodyLayout {
  const lineHeight = phone ? 54 : 33;
  const cached = layouts.get(ctx);
  if (cached?.text === text && cached.lineHeight === lineHeight) return cached;

  const lines: Line[] = [];
  const offsets = boundaries(text);
  const available = width - 2 * inset;
  let first = 0;
  const wrap = (last: number) => {
    while (first < last) {
      const start = offsets[first];
      let low = first + 1;
      let high = Math.min(first + 96, last);
      while (high < last && ctx.measureText(text.slice(start, offsets[high])).width <= available) {
        low = high;
        high = Math.min(first + 2 * (high - first), last);
      }
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (ctx.measureText(text.slice(start, offsets[mid])).width <= available) low = mid;
        else high = mid - 1;
      }
      if (low === last) break;
      let cut = low;
      while (cut > first && !/[ \t\u200b-]/.test(text[offsets[cut] - 1])) cut--;
      first = cut > first ? cut : low;
      lines.push({ start, end: offsets[first] });
    }
    lines.push({ start: offsets[first], end: offsets[last] });
  };
  for (let i = 0; i < offsets.length - 1; i++) {
    if (/[\r\n\u2028\u2029]/.test(text[offsets[i]])) {
      wrap(i);
      first = i + 1;
    }
  }
  wrap(offsets.length - 1);
  const maxScroll = Math.max(0, (lines.length + 1) * lineHeight - mailRects.body.height);
  const layout = { text, lines, maxScroll, lineHeight };
  layouts.set(ctx, layout);
  return layout;
}

function caretRow(lines: Line[], index: number) {
  return Math.max(0, lines.findLastIndex((line) => line.start <= index));
}

export function mailScrollForCaret(ctx: CanvasRenderingContext2D, view: MailView, phone = false): number {
  ctx.save();
  setType(ctx, phone);
  const { lines, maxScroll, lineHeight } = bodyLayout(ctx, view.body, phone);
  ctx.restore();
  const scroll = clamp(view.scroll, 0, maxScroll);
  if (view.focus !== "body") return scroll;
  const top = caretRow(lines, view.end) * lineHeight;
  return clamp(scroll, top + 2 * lineHeight - mailRects.body.height, top);
}

function subjectPosition(ctx: CanvasRenderingContext2D, view: MailView) {
  const left = inset + ctx.measureText("Subject:").width + 14;
  const available = width - left - inset;
  const overflow = ctx.measureText(view.subject).width - available;
  const cursor = view.focus === "subject" ? ctx.measureText(view.subject.slice(0, view.end)).width : 0;
  const offset = clamp(cursor - available + 32, 0, Math.max(0, overflow));
  return { left, x: left - offset, clippedRight: offset < overflow };
}

export function mailIndexAt(
  ctx: CanvasRenderingContext2D,
  view: MailView,
  field: Field,
  x: number,
  y: number,
  phone = false,
): number {
  if (phone) y -= phoneOffset;
  ctx.save();
  setType(ctx, phone);
  let line = { start: 0, end: view[field].length };
  if (field === "body") {
    const { lines, maxScroll, lineHeight } = bodyLayout(ctx, view.body, phone);
    const bodyTop = mailRects.body.y + lineHeight / 2;
    const row = Math.floor((y - bodyTop + clamp(view.scroll, 0, maxScroll)) / lineHeight);
    if (row >= lines.length) {
      ctx.restore();
      return view.body.length;
    }
    line = lines[Math.max(0, row)];
    x -= inset;
  } else {
    x -= subjectPosition(ctx, view).x;
  }
  const text = view[field].slice(line.start, line.end);
  const stops = boundaries(text);
  let low = 0;
  let high = stops.length - 1;
  const advance = (i: number) => ctx.measureText(text.slice(0, stops[i])).width;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (x < (advance(mid) + advance(mid + 1)) / 2) high = mid;
    else low = mid + 1;
  }
  ctx.restore();
  return line.start + stops[low];
}

function drawToolbar(ctx: CanvasRenderingContext2D, view: MailView) {
  const bar = ctx.createLinearGradient(0, 0, 0, 68);
  bar.addColorStop(0, appearance(ctx).chrome);
  bar.addColorStop(1, appearance(ctx).elevated);
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, width, 68);
  ctx.fillStyle = appearance(ctx).line;
  ctx.fillRect(0, 68, width, 1);
  ctx.fillStyle = appearance(ctx).ink;
  ctx.font = `600 26px ${font}`;
  ctx.textAlign = "center";
  ctx.fillText("New Message", width / 2, 43);
  ctx.textAlign = "left";

  const button = mailRects.send;
  const hovered = view.hover === "send";
  const fill = ctx.createLinearGradient(0, button.y, 0, button.y + button.height);
  fill.addColorStop(0, hovered ? "#007ef2" : "#0091ff");
  fill.addColorStop(1, hovered ? "#005edc" : "#0073ed");
  const shape = new Path2D();
  shape.roundRect(button.x, button.y, button.width, button.height, button.height / 2);
  if (view.focus === "send") {
    ctx.strokeStyle = "#99cbff";
    ctx.lineWidth = 12;
    ctx.stroke(shape);
    ctx.strokeStyle = "white";
    ctx.lineWidth = 5;
    ctx.stroke(shape);
  }
  ctx.fillStyle = fill;
  ctx.fill(shape);
  ctx.fillStyle = "#fff";
  ctx.font = `600 22px ${font}`;
  const label = "Open Draft";
  const labelWidth = ctx.measureText(label).width;
  const planeX = button.x + (button.width - labelWidth - 34) / 2;
  ctx.fillText(label, planeX + 34, 41.5);
  ctx.save();
  ctx.translate(planeX, 22);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.3;
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D("M1 10.5 L23 1 L14.5 23 L10.5 14 Z M10.5 14 L23 1"));
  ctx.restore();
}

function drawHeaders(ctx: CanvasRenderingContext2D, view: MailView) {
  ctx.font = inputFont;
  ctx.fillStyle = appearance(ctx).secondary;
  ctx.fillText("To:", inset, 107);
  const x = inset + ctx.measureText("To:").width + 14;
  const name = "Natan Mokrzycki";
  ctx.font = `500 23px ${font}`;
  const nameWidth = ctx.measureText(name).width;
  const tag = new Path2D();
  tag.roundRect(x, 81, nameWidth + 22, 36, 7);
  ctx.fillStyle = appearance(ctx).focus;
  ctx.fill(tag);
  ctx.fillStyle = appearance(ctx).accent;
  ctx.fillText(name, x + 11, 107);
  ctx.font = `400 23px ${font}`;
  ctx.fillStyle = appearance(ctx).secondary;
  ctx.fillText(view.to, x + nameWidth + 36, 107);
  ctx.font = inputFont;
  ctx.fillStyle = view.error === "subject" ? appearance(ctx).red : appearance(ctx).secondary;
  ctx.fillText("Subject:", inset, subjectCenter + 8);
  ctx.fillStyle = appearance(ctx).line;
  ctx.fillRect(inset, mailRects.subject.y, width - 2 * inset, 1.5);
  ctx.fillRect(inset, mailRects.body.y, width - 2 * inset, 1.5);
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  view: MailView,
  field: Field,
  line: Line,
  x: number,
  center: number,
  hasCaret: boolean,
) {
  const text = view[field].slice(line.start, line.end);
  const at = (index: number) => x + ctx.measureText(text.slice(0, clamp(index - line.start, 0, text.length))).width;
  if (view.focus === field && view.start !== view.end) {
    const from = Math.min(view.start, view.end);
    const to = Math.max(view.start, view.end);
    const includesBreak = from === line.end && /[\r\n\u2028\u2029]/.test(view[field][line.end]);
    if ((from < line.end || includesBreak) && to > line.start) {
      const left = at(from);
      const right = to > line.end ? width - inset : at(to);
      ctx.fillStyle = appearance(ctx).selection;
      ctx.fillRect(left, center - lineHeight / 2, right - left, lineHeight);
    }
  }
  if (view[field]) {
    ctx.fillStyle = appearance(ctx).ink;
    ctx.fillText(text, x, center + 8);
  } else {
    ctx.fillStyle = view.error === field ? appearance(ctx).red : view.hover === field ? appearance(ctx).secondary : appearance(ctx).muted;
    ctx.fillText(field === "subject" ? "Required" : "Write your message…", x + 2, center + 8);
  }
  if (hasCaret && view.focus === field && view.caret && view.start === view.end) {
    const caret = new Path2D();
    caret.roundRect(at(view.end) - 1.5, center - 15, 3, 30, 1.5);
    ctx.fillStyle = appearance(ctx).accent;
    ctx.fill(caret);
  }
}

function fadeEdge(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number) {
  const fade = ctx.createLinearGradient(x, y, x + dx, y + dy);
  fade.addColorStop(0, appearance(ctx).surface);
  fade.addColorStop(0.25, appearance(ctx).surface);
  fade.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(x, y, dx || width, dy || lineHeight);
}

function drawFields(ctx: CanvasRenderingContext2D, view: MailView, layout: BodyLayout, scroll: number) {
  const { lineHeight } = layout;
  const bodyTop = mailRects.body.y + lineHeight / 2;
  const { left, x, clippedRight } = subjectPosition(ctx, view);
  ctx.save();
  const clip = new Path2D();
  clip.rect(left - 2, mailRects.subject.y + 2, width - inset - left + 4, mailRects.subject.height - 2);
  ctx.clip(clip);
  drawLine(ctx, view, "subject", { start: 0, end: view.subject.length }, x, subjectCenter, true);
  const top = subjectCenter - lineHeight / 2;
  if (x < left) fadeEdge(ctx, left - 2, top, 24, 0);
  if (clippedRight) fadeEdge(ctx, width - inset + 2, top, -24, 0);
  ctx.restore();

  const { body } = mailRects;
  const { lines, maxScroll } = layout;
  const active = caretRow(lines, view.end);
  const first = Math.max(0, Math.floor((body.y - bodyTop + scroll) / lineHeight));
  const end = Math.min(lines.length, Math.ceil((footerTop - bodyTop + scroll) / lineHeight));
  ctx.save();
  const viewport = new Path2D();
  viewport.rect(body.x, body.y + 1.5, body.width, body.height - 1.5);
  ctx.clip(viewport);
  for (let i = first; i < end; i++) {
    const center = bodyTop + (i + 0.5) * lineHeight - scroll;
    drawLine(ctx, view, "body", lines[i], inset, center, i === active);
  }
  if (maxScroll > 0) {
    if (scroll > 0) fadeEdge(ctx, 0, body.y + 1.5, 0, 20);
    if (scroll < maxScroll) fadeEdge(ctx, 0, footerTop, 0, -20);
    const track = body.height - 16;
    const size = Math.max(36, track * body.height / (body.height + maxScroll));
    const thumb = new Path2D();
    thumb.roundRect(width - 13, body.y + 8 + (track - size) * scroll / maxScroll, 7, size, 4);
    ctx.fillStyle = "rgba(60,60,67,0.36)";
    ctx.fill(thumb);
  }
  ctx.restore();
}

function drawFooter(ctx: CanvasRenderingContext2D, view: MailView) {
  ctx.fillStyle = appearance(ctx).strip;
  ctx.fillRect(0, footerTop, width, 56);
  ctx.fillStyle = appearance(ctx).line;
  ctx.fillRect(0, footerTop, width, 1);
  const envelope = new Path2D();
  envelope.roundRect(inset, 608, 26, 18, 4);
  envelope.moveTo(inset + 1, 610);
  envelope.lineTo(inset + 13, 619);
  envelope.lineTo(inset + 25, 610);
  ctx.lineWidth = 2;
  ctx.strokeStyle = appearance(ctx).secondary;
  ctx.stroke(envelope);
  ctx.font = `400 21px ${font}`;
  ctx.fillStyle = appearance(ctx).secondary;
  ctx.fillText("Opens a draft in your mail app.", inset + 39, 624);
  ctx.textAlign = "right";
  if (view.error) {
    ctx.fillStyle = appearance(ctx).red;
    ctx.font = `500 21px ${font}`;
    ctx.fillText(view.error === "subject" ? "Enter a subject." : "Enter a message.", width - inset, 624);
  } else if (!view.subject.trim() || !view.body.trim()) {
    ctx.fillText("Subject and message required", width - inset, 624);
  }
}

export function drawMail(ctx: CanvasRenderingContext2D, view: MailView, phone = false): { scroll: number; maxScroll: number } {
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.shadowColor = "transparent";
  ctx.filter = "none";
  ctx.setLineDash([]);
  setType(ctx, phone);
  const layout = bodyLayout(ctx, view.body, phone);
  const scroll = clamp(view.scroll, 0, layout.maxScroll);
  ctx.fillStyle = appearance(ctx).surface;
  ctx.fillRect(0, 0, width, phone ? 780 : 644);
  if (phone) {
    ctx.font = `600 43px ${font}`;
    ctx.fillStyle = appearance(ctx).ink;
    ctx.fillText("New Message", 48, 80);
    ctx.fillStyle = "#0071df";
    const { x, y, width: w, height } = phoneMailRects.send;
    ctx.beginPath();
    ctx.roundRect(x, y, w, height, 50);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = `550 39px ${font}`;
    ctx.fillText("Open Draft ↗", x + 32, 80);
    ctx.font = `400 35px ${font}`;
    ctx.fillStyle = appearance(ctx).secondary;
    ctx.fillText("To:  " + view.to, 36, 153);
    ctx.fillStyle = appearance(ctx).line;
    ctx.fillRect(32, 178, 976, 2);
    ctx.fillRect(32, 286, 976, 2);
    setType(ctx, true);
    ctx.fillStyle = view.error === "subject" ? appearance(ctx).red : appearance(ctx).secondary;
    ctx.fillText("Subject:", inset, subjectCenter + phoneOffset + 8);
    ctx.translate(0, phoneOffset);
    drawFields(ctx, view, layout, scroll);
    ctx.fillStyle = view.error ? appearance(ctx).red : appearance(ctx).secondary;
    ctx.font = `400 34px ${font}`;
    ctx.fillText(view.error ? "Enter a " + (view.error === "subject" ? "subject." : "message.") : "Opens a draft in your mail app.", 36, 646);
    ctx.restore();
    return { scroll, maxScroll: layout.maxScroll };
  }
  drawToolbar(ctx, view);
  drawHeaders(ctx, view);
  drawFields(ctx, view, layout, scroll);
  drawFooter(ctx, view);
  ctx.restore();
  return { scroll, maxScroll: layout.maxScroll };
}
