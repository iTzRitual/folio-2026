import { bioData, bioImage, heroContent, skillsData, thesisAppendix } from "@/data/content";
import { CONFIG, THEMES } from "@/config/constants";
import { keyStrip } from "../toolkitLayout";
import { paintPager } from "./projectPager";
import { pagerTop } from "./editionRail";
import { revealLine } from "./editionMotion";
import { article, inset, pad } from "./editionLayout";
import { menuRect, pageFrame, type SafariEdition } from "./edition";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { appearance } from "../crtAppearance";
import { paintProfile, profileMaps } from "../skillKeys";
import type { PreviewSource } from "./safariPreview";

type Context = CanvasRenderingContext2D;
const pads = new WeakMap<SafariEdition, HTMLCanvasElement>();
const film = CONFIG.qualifications.APPENDIX;

export function paintEdition(ctx: Context, view: PreviewSource & { phone?: boolean; tools?: boolean }, state: SafariEdition) {
  const { ink, muted, line, hover, paper, selected, buttonText } = appearance(ctx);
  const { phone, image } = view;
  const motion = state.passage;
  const section = motion.page === "tools" || motion.page === "index" ? view.section : motion.page;
  let content = false;
  const expose = (y: number, h: number, draw: () => void) => {
    const t = content ? motion.reveal(y + h / 2) : 1;
    if (t <= 0) return;
    if (t === 1) return draw();
    ctx.save();
    ctx.globalAlpha *= t;
    draw();
    ctx.restore();
  };
  const light = paper === "#efeeee";
  const palette = light ? THEMES.Light : THEMES.Dark;
  const hot = (id: string) => state.highlight === id ? state.emphasis : 0;
  const text = (value: string, x: number, y: number, size: number, weight = 400, color = ink, max = 740, align: CanvasTextAlign = "left") => {
    ctx.font = weight + " " + size + "px " + view.font;
    ctx.letterSpacing = (size > 35 ? -size * .045 : -size * .022) + "px";
    ctx.fillStyle = color;
    ctx.textAlign = align;
    const phase = !content ? 2 : motion.phase(y < 90 ? -1 : (y - 90) / 80);
    if (phase === 2) return ctx.fillText(value, x, y, max);
    const width = Math.min(ctx.measureText(value).width, max);
    revealLine(ctx, phase, align === "right" ? x - width : x, y, width, size, palette.textHint,
      () => ctx.fillText(value, x, y, max));
  };
  const rect = (x: number, y: number, w: number, h: number, radius: number, fill: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  const paragraph = (value: string, x: number, y: number, size: number, width: number, color = muted) => {
    let run = "";
    ctx.font = "400 " + size + "px " + view.font;
    ctx.letterSpacing = -size * .022 + "px";
    for (const word of value.split(" ")) {
      const next = run ? run + " " + word : word;
      if (run && ctx.measureText(next).width > width) {
        text(run, x, y, size, 400, color);
        y += size * 1.22;
        run = word;
      } else run = next;
    }
    text(run, x, y, size, 400, color);
    return y + size * 1.22;
  };
  const photo = (src: string, x: number, y: number, w: number, h: number, radius: number, zoom = 1, video?: HTMLVideoElement) => {
    const img = image(src);
    const movie = video && video.readyState >= 2 ? video : undefined;
    ctx.save();
    rect(x, y, w, h, radius, zoom < 1 ? "#fff" : line);
    ctx.clip();
    if (movie || img) {
      const ratio = movie ? movie.videoWidth / movie.videoHeight : img!.naturalWidth / img!.naturalHeight;
      const dw = Math.max(w, h * ratio) * zoom;
      const dh = dw / ratio;
      ctx.drawImage(movie ?? img!, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    }
    ctx.restore();
  };
  ctx.save();
  ctx.textBaseline = "middle";
  if (phone) {
    text(state.menu ? "×   Close" : "☰   Sections", 54, 65, 41, 500);
    if (state.menu) {
      [...DETAILS_SECTION_KEYS.map(k => DETAILS_SECTION_HEADINGS[k]), "My toolbox"].forEach((label, i) => {
        const r = menuRect(i);
        const on = view.section === DETAILS_SECTION_KEYS[i];
        rect(r.x, r.y, r.width, r.height, 26, on ? selected : hover);
        text(label, r.x + 26, r.y + r.height / 2, 44, 500, on ? buttonText : ink, r.width - 52);
      });
      return ctx.restore();
    }
  } else {
    ctx.fillStyle = light ? "#e4e3e3" : "#19191c";
    ctx.fillRect(0, 68, 304, 576);
    text(heroContent.title, 34, 104, 32, 800, ink, 252);
    heroContent.professions.forEach((role, i) => text(role, 35, 145 + i * 27, 22, 400, muted));
    const labels = [...DETAILS_SECTION_KEYS.map(k => DETAILS_SECTION_HEADINGS[k]), "My toolbox"];
    const labelAt = (i: number, color: string) => {
      const amount = hot(DETAILS_SECTION_KEYS[i] ? "section-" + DETAILS_SECTION_KEYS[i] : "tools");
      text(labels[i], 39 + 5 * amount, 237 + 52 * i, 25, 500, color, 226);
    };
    labels.forEach((_, i) => labelAt(i, ink));
    ctx.save();
    rect(24, 212 + state.cursor * 52, 261, 49, 13, selected);
    ctx.clip();
    for (let i = Math.floor(state.cursor); i <= Math.ceil(state.cursor); i++) labelAt(i, buttonText);
    ctx.restore();
  }
  const frame = pageFrame(!!phone);
  ctx.translate(frame.x, frame.y);
  ctx.scale(frame.scale, frame.scale);
  ctx.beginPath();
  ctx.rect(0, 0, 736, 576);
  ctx.clip();
  if (motion.page === "tools") return ctx.restore();
  content = true;
  const isWork = section === "projects";
  if (phone && isWork) {
    text(heroContent.title, 15, 52, 54, 800, ink, 432);
    heroContent.professions.forEach((role, i) => text(role, 720, 36 + i * 29, 26, 400, muted, 270, "right"));
  } else {
    text(DETAILS_SECTION_HEADINGS[section], 36, 54, 41, 300);
  }
  switch (section) {
    case "projects": {
      state.gallery.draw(ctx, view, palette.hover, palette.textBody, motion.reveal(234), state.video);
      expose(pagerTop, 85, () => paintPager(ctx, state.project, !!phone, state.gallery.pointing ? "" : state.active));
      break;
    }
    case "experience":
    case "achievements":
    case "education":
    case "courses": {
      const { body, top, targets } = article(section);
      const links = "links" in body ? body.links : [];
      for (const mark of body.marks) {
        const y = top + mark.y;
        expose(y, mark.size, () => photo(mark.logo, inset + mark.x, y, mark.size, mark.size, 0));
      }
      for (const run of body.runs) {
        const link = links.find(item => item.label === run);
        const employer = run.employer && "href" in run.employer;
        const id = targets.find(t => t.id !== "appendix" && t.box.y <= top + run.y + run.size / 2 &&
          t.box.y + t.box.height >= top + run.y + run.size / 2 && t.box.x <= inset + run.x && t.box.x + t.box.width > inset + run.x);
        const amount = (link || employer) && id ? hot(id.id) : 0;
        const size = run.size;
        const y = top + run.y + size * .5;
        const x = inset + run.x;
        const weight = "bold" in run && run.bold ? 800 : 300;
        ctx.font = weight + " " + size + "px " + view.font;
        ctx.letterSpacing = run.tracking * size + "px";
        ctx.textAlign = run.right ? "right" : "left";
        ctx.fillStyle = palette[run.role];
        const w = ctx.measureText(run.text).width;
        revealLine(ctx, motion.phase(run.order), run.right ? x - w : x, y, w + (link ? size : 0), size, palette.textHint, () => {
          ctx.fillText(run.text, x, y);
          if (link || employer) {
            if (link) ctx.fillText("↗", x + w + size * .13, y - amount * 2);
            if (amount) ctx.fillRect(x, y + size * .53, w * amount, 1.4);
          }
        });
      }
      for (const [i, link] of links.entries()) {
        const { thesis, cover, appendix } = link;
        if (!thesis || !cover) continue;
        const fan = hot("row-" + i);
        const y = top + cover.y;
        expose(y - 10, cover.height + 20, () => {
          for (const n of [2, 1, 0]) {
            ctx.save();
            ctx.translate(inset + cover.x + cover.width / 2, y + cover.height / 2);
            ctx.rotate((n - .6) * (.082 + fan * .094));
            photo("/theses/" + thesis.id + (n ? "-next" : "") + ".webp", -cover.width / 2, -cover.height / 2 - (n ? 0 : fan * 5), cover.width, cover.height, 3);
            ctx.restore();
          }
        });
        if (appendix) {
          const x = inset + appendix.x, y = top + appendix.y;
          const { width, expanded, size, labelWidth, note, noteSize } = appendix;
          const card = state.appendix.frame(appendix);
          expose(y, card.height, () => {
            ctx.save();
            ctx.fillStyle = ink;
            ctx.textAlign = "left";
            if (card.caption > 0) {
              const label = y + card.labelTop;
              ctx.globalAlpha *= card.caption;
              ctx.font = "300 " + size + "px " + view.font;
              ctx.letterSpacing = size * CONFIG.experience.NAME_TRACKING + "px";
              ctx.fillText(thesisAppendix.label, x, label + size / 2);
              ctx.fillText("↗", x + labelWidth + size * .2, label + size / 2);
              ctx.fillRect(x, label + size * 1.06, labelWidth, 1.2);
            }
            if (card.noteFade > 0) {
              const left = x + width - expanded;
              const top = y + card.noteTop + noteSize / 2;
              ctx.globalAlpha *= card.noteFade;
              ctx.font = "300 " + noteSize + "px " + view.font;
              ctx.letterSpacing = noteSize * CONFIG.experience.NAME_TRACKING + "px";
              note.forEach((value, i) => ctx.fillText(value, left, top + i * noteSize * film.NOTE_LINE));
              ctx.fillText("↗", x + width - noteSize, top + (note.length - 1) * noteSize * film.NOTE_LINE);
            }
            ctx.restore();
            photo(thesisAppendix.project.preview, x + width - card.width, y + card.offset,
              card.width, card.height, card.radius, 1 - 2 * film.INSET, state.video);
          });
        }
      }
      if ("sculptures" in body) for (const sculpture of body.sculptures) {
        const strip = image(sculpture.image);
        if (!strip) continue;
        const size = strip.naturalWidth;
        const y = sculpture.top + top;
        const amount = Math.max(0, ...targets.filter(t => t.box.y > y && t.box.y < y + sculpture.height).map(t => hot(t.id)));
        const frame = Math.floor((Math.floor(strip.naturalHeight / size) - 1) * (.26 + .47 * amount + .22 * (1 - motion.reveal(y))));
        expose(y, sculpture.size, () => ctx.drawImage(strip, 0, frame * size, size, size, inset, y, sculpture.size, sculpture.size));
      }
      break;
    }
    case "skills": {
      const art = (light ? profileMaps.light : profileMaps.dark).map(image);
      if (art.every(item => item !== null)) {
        let board = pads.get(state);
        if (!board) {
          board = document.createElement("canvas");
          board.width = pad.width * 2;
          board.height = pad.height * 2;
          pads.set(state, board);
        }
        const paint = board.getContext("2d");
        if (paint) paintProfile(paint, art, state.depth, state.skill, state.depth[state.skill], light, 1, keyStrip);
        expose(pad.y, pad.height, () => ctx.drawImage(board, pad.x, pad.y, pad.width, pad.height));
      }
      const skill = skillsData[state.skill];
      const dy = (1 - state.depth[state.skill]) * 12;
      text(skill.focus, 34, 304 + dy, 37, 400);
      paragraph(skill.line, 34, 366 + dy, 29, 668);
      break;
    }
    case "bio": {
      expose(106, 319, () => photo(bioImage.src, 36, 106, 223, 319, 16, 1.05 + .1 * (1 - motion.reveal(235))));
      let y = 118;
      for (const block of bioData.slice(0, -1)) y = paragraph(block, 284, y, 22, 422) + 18;
      bioData[bioData.length - 1].split("\n").forEach((value, i) => text(value, 36, 482 + i * 39, 27, i ? 700 : 400, ink, 666));
      break;
    }
  }
  ctx.restore();
}
