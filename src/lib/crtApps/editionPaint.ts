import { achievementsData, bioData, bioImage, courseTopics, educationData, experienceData, heroContent, projectsData, skillsData, thesisAppendix } from "@/data/content";
import { DETAILS_SECTION_HEADINGS, DETAILS_SECTION_KEYS } from "@/data/detailsContent";
import { appearance } from "../crtAppearance";
import { paintProfile, profileMaps } from "../skillKeys";
import { appendix, courses, experienceRects, menuRect, pad, pageFrame, projectIndex, projectPitch, projectRect, thesisRect, type SafariEdition } from "./edition";
import type { PreviewSource } from "./safariPreview";

type Context = CanvasRenderingContext2D;
const pads = new WeakMap<SafariEdition, HTMLCanvasElement>();
const number = (i: number) => String(i + 1).padStart(2, "0");

function orbit(ctx: Context, phase: number) {
  ctx.save();
  ctx.translate(508, 253);
  ctx.rotate(-.43 + phase * .22);
  const color = appearance(ctx);
  ctx.strokeStyle = color.ink;
  const opacity = ctx.globalAlpha;
  for (let i = 0; i < 53; i++) {
    const t = i / 52;
    const r = 111 + t * t * 141;
    ctx.globalAlpha = opacity * (.9 - t * .82);
    ctx.lineWidth = i % 4 === 0 ? 1.8 : .8;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * (.22 + phase * .08), 0, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = opacity;
  ctx.fillStyle = "#08080a";
  ctx.beginPath();
  ctx.arc(0, 0, 97, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = color.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (let i = 1; i < 24; i++) {
    ctx.globalAlpha = opacity * Math.pow(1 - i / 24, 3);
    ctx.beginPath();
    ctx.arc(0, 0, 97 + i * 2.4, Math.PI, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = color.paper === "#202023" ? color.ink : "#858589";
  for (let i = 0; i < 53; i++) {
    const t = i / 52;
    const r = 111 + t * t * 141;
    ctx.globalAlpha = opacity * (.95 - t * .82);
    ctx.lineWidth = i % 4 === 0 ? 1.8 : .8;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * (.22 + phase * .08), 0, 0, Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintEdition(ctx: Context, view: PreviewSource & { phone?: boolean; tools?: boolean }, state: SafariEdition) {
  const { ink, muted, secondary, line, hover, paper, selected, buttonText } = appearance(ctx);
  const { section, phone, image } = view;
  const light = paper === "#efeeee";
  const hot = (id: string) => state.highlight === id ? state.emphasis : 0;
  const text = (value: string, x: number, y: number, size: number, weight = 400, color = ink, max = 740, align: CanvasTextAlign = "left") => {
    ctx.font = weight + " " + size + "px " + view.font;
    ctx.letterSpacing = (size > 35 ? -size * .045 : -size * .022) + "px";
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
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
    rect(x, y, w, h, radius, line);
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
        const on = section === DETAILS_SECTION_KEYS[i];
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
  if (view.tools) return ctx.restore();
  const frame = pageFrame(!!phone);
  ctx.translate(frame.x, frame.y);
  ctx.scale(frame.scale, frame.scale);
  ctx.beginPath();
  ctx.rect(0, 0, 736, 576);
  ctx.clip();
  ctx.translate(0, (1 - state.progress) * 34);
  ctx.globalAlpha = state.progress;
  const isWork = section === "projects";
  const current = projectIndex(state.project);
  if (phone && isWork) {
    text(heroContent.title, 15, 52, 54, 800, ink, 432);
    heroContent.professions.forEach((role, i) => text(role, 720, 36 + i * 29, 26, 400, muted, 270, "right"));
  } else {
    text(DETAILS_SECTION_HEADINGS[section], 36, 54, 41, 300);
    if (isWork) text(number(current) + " / " + number(projectsData.length - 1), 698, 55, 24, 400, muted, 110, "right");
  }
  switch (section) {
    case "projects": {
      const center = Math.round(state.position);
      for (let i = center - 1; i <= center + 1; i++) {
        const offset = i - state.position;
        const amount = Math.abs(offset);
        const index = projectIndex(i);
        const project = projectsData[index];
        const peak = hot(offset < 0 ? "project-prev" : "project-next");
        const scale = 1 - amount * (.23 - .04 * peak);
        ctx.save();
        ctx.translate(368 + offset * projectPitch, 268 + amount * 12);
        ctx.rotate(offset * .065);
        ctx.scale(scale, scale);
        const w = projectRect.width;
        const h = w * .625;
        const poster = project.slug === "folio-2026" ? "/media/projects/folio-2026/story/skull.webp" : project.preview;
        photo(poster, -w / 2, -h / 2, w, h, 22, 1 + .03 * hot("row-" + index), i === state.project ? state.video : undefined);
        ctx.restore();
      }
      const project = projectsData[current];
      const lift = Math.min(1, Math.abs(state.project - state.position));
      ctx.save();
      ctx.globalAlpha *= 1 - lift;
      text(project.title + " ↗", 111, 470 + lift * 18, 35, 700, ink, 510);
      text(project.credit, 111, 508 + lift * 18, 26, 400, muted);
      ctx.restore();
      for (const dir of [-1, 1]) {
        const x = dir < 0 ? 54 : 682;
        const amount = hot(dir < 0 ? "project-prev" : "project-next");
        text(dir < 0 ? "[ ‹ ]" : "[ › ]", x + dir * amount * 4, 478, 32, 500, ink, 80, "center");
      }
      break;
    }
    case "experience":
      experienceData.forEach((company, i) => {
        const { y } = experienceRects[i];
        const amount = hot("row-" + i);
        const offset = 5 * amount;
        if (i) rect(36, y, 664, 1, 0, line);
        photo(company.logo, 36, y + 16 - offset, 60, 60, 12);
        text(company.company + ("href" in company ? " ↗" : ""), 116 + offset, y + 30, 27, 700);
        text(company.duration, 697, y + 30, 22, 400, secondary, 165, "right");
        const copy = "story" in company ? company.story.map(piece => piece.lead + " " + piece.focus).join(" ") : company.position;
        paragraph(copy, 116, y + 62, phone ? 24 : 22, 583);
      });
      break;
    case "achievements": {
      const award = achievementsData[0];
      orbit(ctx, (1 - state.progress) + hot("row-0"));
      text(award.rank, 33, 231, 95, 800, ink, 299);
      text(award.year, 40, 310, 29, 400, muted);
      text(award.name, 38, 394, 29, 400, ink, 670);
      text(award.project + " ↗", 38, 450, 41, 700);
      paragraph(award.description, 38, 499, 26, 620);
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
        if (paint) paintProfile(paint, art, state.depth, state.key, state.depth[state.key], light, 1);
        ctx.drawImage(board, pad.x, pad.y, pad.width, pad.height);
      }
      const skill = skillsData[state.key];
      const dy = (1 - state.depth[state.key]) * 12;
      text(skill.focus, 39, 397 + dy, 34, 700);
      paragraph(skill.line, 39, 449 + dy, 27, 656);
      break;
    }
    case "education":
      educationData.forEach((item, i) => {
        const { y } = thesisRect(i);
        const amount = hot("row-" + i);
        for (const n of [2, 1, 0]) {
          ctx.save();
          ctx.translate(101, y + 93);
          ctx.rotate((n - .6) * (.082 + amount * .094));
          photo("/theses/" + item.id + (n ? "-next" : "") + ".webp", -58, -82 - (n ? 0 : amount * 8), 116, 164, 6);
          ctx.restore();
        }
        text(item.field, 196, y + 24, 30, 700);
        text(item.year, 695, y + 24, 23, 400, secondary, 90, "right");
        text(item.specialization, 196, y + 66, 24, 400, muted, 505);
        text(item.institution, 196, y + 100, 23, 400, muted, 505);
        text("View thesis ↗", 196, y + 139, 23, 500);
        if (!i) {
          photo(thesisAppendix.project.preview, 196, appendix.y + 6, 86, 54, 8, 1 + .16 * hot("appendix"));
          text(thesisAppendix.project.title + " ↗", 300, appendix.y + 33, 23, 500);
        }
      });
      break;
    case "courses":
      courseTopics.forEach((topic, i) => {
        const strip = image(topic.image);
        if (!strip) return;
        const size = strip.naturalWidth;
        const count = Math.floor(strip.naturalHeight / size);
        const amount = Math.max(...courses.filter(entry => topic.courses.some(course => course === entry.course)).map(entry => hot("row-" + entry.index)));
        const frame = Math.floor((count - 1) * (.26 + .47 * amount + .22 * (1 - state.progress)));
        ctx.drawImage(strip, 0, frame * size, size, size, 34, 99 + i * 138, 104, 104);
      });
      courses.forEach(({ course, y, index }) => {
        const offset = hot("row-" + index) * 5;
        text(("short" in course ? course.short : course.title) + (course.href ? " ↗" : ""), 162 + offset, y + 17, 24, 600, ink, 399);
        text(course.issuer, 162 + offset, y + 44, 21, 400, muted);
        text(course.date, 698, y + 19, 21, 400, secondary, 124, "right");
      });
      break;
    case "bio": {
      photo(bioImage.src, 36, 106, 223, 319, 16, 1.05 + .1 * (1 - state.progress));
      let y = 118;
      for (const block of bioData.slice(0, -1)) y = paragraph(block, 284, y, 22, 422) + 18;
      bioData[bioData.length - 1].split("\n").forEach((value, i) => text(value, 36, 482 + i * 39, 27, i ? 700 : 400, ink, 666));
      break;
    }
  }
  ctx.restore();
}
