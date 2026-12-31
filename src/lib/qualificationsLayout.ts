import { CONFIG } from "@/config/constants";
import { achievementsData, courseTopics, educationData, experienceData, thesisAppendix, type Thesis } from "@/data/content";
import type { ExperienceRun } from "./experienceLayout";
import { measureTextWidth, wrapText } from "./textMetrics";

const Q = CONFIG.qualifications;
const E = CONFIG.experience;

type Run = ExperienceRun & { bold?: boolean; width: number };
type Rect = { x: number; y: number; width: number; height: number };
export type Publication = {
    heading: Rect;
    action: Rect;
    cover?: Rect;
    thesis?: Thesis;
    appendix?: Rect & { expanded: number; drop: number; size: number; labelWidth: number; noteSize: number; note: string[] };
    label: Run;
    href: string;
};

function block(em: number, ready: boolean) {
    const runs: Run[] = [];
    const marks: { x: number; y: number; size: number; logo: string; order: number }[] = [];
    const links: Publication[] = [];
    const measure = (text: string, size: number, tracking: number = E.NAME_TRACKING, bold = false) =>
        measureTextWidth(text, size, tracking, ready, bold ? 800 : 300);
    function line(text: string, x: number, y: number, size: number, order: number,
        role: Run["role"] = "textPrimary", tracking: number = E.NAME_TRACKING, bold = false) {
        const run = { text, x, y, size, role, tracking, order, width: measure(text, size, tracking, bold), bold };
        runs.push(run);
        return run;
    }
    function paragraph(text: string, x: number, y: number, width: number, size: number, order: number,
        role: Run["role"] = "textBody", tracking: number = E.NAME_TRACKING, leading: number = Q.LINE) {
        for (const part of wrapText(text, width, size, tracking, ready)) {
            const fit = Math.min(size, size * width / measure(part, size, tracking));
            line(part, x, y, fit, order++, role, tracking);
            y += size * leading;
        }
        return y;
    }
    const finish = (height: number) => ({ height, links, runs, marks });
    return { measure, line, paragraph, marks, links, finish, date: Math.max(E.COMPACT.DATE_MIN, em * Q.DATE) };
}

function recognition(width: number, em: number, ready: boolean) {
    const { measure, line, paragraph, marks, links, finish, date } = block(em, ready);
    const small = width < Q.PROGRAM_WIDTH * em;
    const style = small ? Q.COMPACT : Q;
    const size = E.MARK * em;
    const title = style.TITLE * em;
    const start = size + E.MARK_GAP * em;
    const [award] = achievementsData;
    const year = width - measure(award.year, date);
    const available = year - start - em * E.CLEARANCE;
    const lines = wrapText(award.name, available, title, E.NAME_TRACKING, ready);
    const h = Math.max(size, lines.length * title * 1.17);
    marks.push({ x: 0, y: (h - size) / 2, size, logo: experienceData[1].logo, order: 0 });
    paragraph(award.name, start, (h - (lines.length * 1.17 - .17) * title) / 2, available, title, 0,
        "textPrimary", E.NAME_TRACKING, 1.17);
    line(award.year, year, (h - date) / 2, date, 0, "textSecondary");
    const y = h + Q.CONTEST_GAP * em;
    const x = width * style.COLUMN;
    const rank = Math.min(style.RANK * em, em * (x - em * .3) / measure(award.rank, em, -.043, true));
    line(award.rank, 0, y, rank, 1, "textPrimary", -.043, true);
    const bottom = paragraph(award.recognition, 0, y + rank + .45 * em, x - .5 * em, date, 2, "textSecondary", E.DATE_TRACKING, 1.23);
    const label = line(award.project, x, y + .09 * em, Q.PROJECT * em, 1);
    const action = { x, y, width: label.width + label.size, height: Math.max(Q.COMPACT.MIN_ACTION, em * 1.8) };
    links.push({ action, heading: action, label, href: award.link });
    return finish(Math.max(bottom, paragraph(award.description, x, y + 1.95 * em,
        Math.min(width - x, Q.DESCRIPTION_WIDTH * em), em, 2)));
}

function education(width: number, em: number, ready: boolean) {
    const { measure, line, paragraph, links, finish } = block(em, ready);
    const inline = width >= Q.INLINE_WIDTH * em;
    const style = inline ? Q : Q.COMPACT;
    const thumb = style.THUMB * em;
    const x = thumb + style.THUMB_GAP * em;
    const narrow = width < Q.PROGRAM_WIDTH * em;
    const meta = Math.max(Q.MIN_META, em * (inline ? Q.META : Q.COMPACT.META));
    const film = Q.APPENDIX;
    const slot = inline ? em * Q.ACTION_WIDTH : Math.min(width * film.SIDE_SHARE, em * film.SIDE_MAX);
    const left = width - slot;
    const captionX = inline ? x : 0;
    const labelSize = Math.min(meta, meta * slot / (measure("View thesis", meta) + meta));
    let y = 0;
    for (const [i, thesis] of educationData.entries()) {
        if (i) y += style.ROW_GAP * em;
        const top = y;
        const order = i * 5;
        const master = thesis.id === "master";
        const expand = master && width >= film.PREVIEW_MIN;
        const limit = Math.min(width * (narrow ? film.NARROW_SHARE : film.SHARE), slot * film.MAX_SCALE);
        const beside = Math.floor(width - captionX - em - measure(thesis.title, em));
        const inset = !expand ? slot : beside >= slot * film.MIN_SCALE ? Math.min(limit, beside) : limit;
        const end = narrow ? width : width - (master ? inset : slot) - em;
        const room = end - x;
        const size = Math.min(style.TITLE * em, em * room / measure(thesis.field, em, E.STORY.TRACKING));
        const field = line(thesis.field, x, y, size, order, "textPrimary", E.STORY.TRACKING);
        const degree = thesis.degree + "  ·  " + thesis.year;
        const degreeX = x + field.width + .7 * em;
        if (narrow || degreeX + measure(degree, meta) > end) {
            y = paragraph(degree, x, y + size * 1.26, room, meta, order, "textSecondary") + .3 * em;
        } else {
            line(degree, degreeX, y + (size - meta) * .8, meta, order, "textSecondary");
            y += size * 1.42;
        }
        y = paragraph("Specialization in " + thesis.specialization, x, y, room, narrow ? Math.max(15, .925 * em) : em, order + 1) + .12 * em;
        const school = thesis.institution;
        const score = thesis.grade + " / 5.00" + (thesis.honors ? " · With honors" : "");
        const schoolWithDot = school + "  ·";
        const scoreX = x + measure(schoolWithDot, meta) + .4 * em;
        if (scoreX + measure(score, meta) > end) {
            y = paragraph(school, x, y, room, meta, order + 2, "textSecondary");
            y = paragraph(score, x, y, room, meta, order + 2, "textPrimary");
        } else {
            line(schoolWithDot, x, y, meta, order + 2, "textSecondary");
            line(score, scoreX, y, meta, order + 2);
            y += meta * Q.LINE;
        }
        const cover = { x: 0, y: top, width: thumb, height: thumb / Q.PAGE_RATIO };
        const previewHeight = slot / film.ASPECT + (1 + film.LABEL_GAP) * labelSize;
        y = Math.max(y, top + cover.height, master && !narrow ? top + previewHeight : 0);
        const heading = { x: 0, y: top, width: end, height: y - top };
        const caption = y + Q.CAPTION_GAP * em;
        const titleWidth = width - inset - captionX - em;
        const title = wrapText(thesis.title, titleWidth, em, E.NAME_TRACKING, ready);
        if (title.length > 1 && !title.at(-1)!.includes(" ")) {
            const previous = title[title.length - 2].split(" ");
            const count = previous.at(-1)!.length < 4 ? 2 : 1;
            const ending = [...previous.slice(-count), title.at(-1)!].join(" ");
            if (previous.length > count && measure(ending, em) <= titleWidth) {
                title.splice(-2, 2, previous.slice(0, -count).join(" "), ending);
            }
        }
        y = caption;
        for (const [j, part] of title.entries()) {
            line(part, captionX, y, em, order + 3 + j, "textBody");
            y += Q.LINE * em;
        }
        const labelY = caption + (master && narrow ? previewHeight + em : 0);
        const label = line("View thesis", left, labelY, labelSize, order + 3);
        const language = line("PDF · PL", left, labelY + labelSize * 1.74, labelSize * .77, order + 4, "textSecondary", .02);
        const action = { x: left, y: labelY - .45 * em, width: slot,
            height: Math.max(Q.COMPACT.MIN_ACTION, 3 * labelSize) };
        y = Math.max(y, action.y + action.height, language.y + language.size);
        const link: Publication = { action, heading, cover, label, thesis, href: "/theses/" + thesis.file + ".pdf" };
        if (master) {
            const start = narrow ? caption : top;
            const noteSize = Math.max(Q.MIN_META, em * film.NOTE_SIZE);
            const bottom = action.y + action.height - start;
            const expanded = Math.min(inset, bottom * film.ASPECT);
            const drop = expanded / film.ASPECT + em > action.y - start ? bottom - expanded / film.ASPECT : 0;
            const note = wrapText(thesisAppendix.description, expanded - noteSize * 1.5, noteSize, E.NAME_TRACKING, ready);
            const size = Math.min(labelSize, labelSize * slot / (measure(thesisAppendix.label, labelSize) + labelSize));
            link.appendix = {
                x: left, y: start, width: slot, height: previewHeight, expanded, drop, noteSize, note,
                size, labelWidth: measure(thesisAppendix.label, size),
            };
        }
        links.push(link);
    }
    return finish(y);
}

function courses(available: number, em: number, ready: boolean) {
    const { measure, line, links, finish, date } = block(em, ready);
    const C = CONFIG.courses;
    const width = Math.min(available, em * C.MAX_WIDTH);
    const stacked = width < em * C.STACK_AT;
    const flush = width < em * C.FLUSH_AT;
    const style = stacked ? C.COMPACT : C;
    const size = style.SIZE * em;
    const inset = style.INDENT * em;
    const x = flush ? 0 : inset;
    const sculptures = [];
    let y = 0;
    for (const [i, topic] of courseTopics.entries()) {
        if (i) y += C.GAP * em;
        const top = y;
        const order = i * 2;
        const title = Math.min(style.TITLE * em, em * (width - inset) / measure(topic.name, em));
        const byline = topic.teacher && "with " + topic.teacher;
        const byX = inset + measure(topic.name, title) + .66 * em;
        const below = byline && (stacked || byX + measure(byline, date) > width);
        const heading = title + (below ? date + .22 * em : 0);
        const ty = y + (flush ? Math.max(0, size - heading) / 2 : 0);
        line(topic.name, inset, ty, title, order);
        if (byline) line(byline, below ? inset : byX, below ? ty + title + .22 * em : ty + (title - date) * .8,
            date, order, "textSecondary");
        y += (flush ? Math.max(size, heading) : heading) + .72 * em;
        const rows = topic.courses.map(item => ({
            ...item,
            name: "short" in item ? item.short : item.title,
            right: width - measure(item.date, date),
        }));
        const issuerX = x + Math.max((width - x) * .51, ...rows.map(row => measure(row.name, em) + 1.65 * em));
        const wrapIssuer = stacked || rows.some(row => issuerX + measure(row.issuer, date) > row.right - em * .5);
        for (const item of rows) {
            const { name, right } = item;
            const room = right - x - .65 * em;
            const labelSize = Math.min(em, em * room / (measure(name, em) + (item.href ? em : 0)));
            const label = line(name, x, y, labelSize, order + 1, "textBody");
            line(item.date, right, y + Math.max(0, labelSize - date) * .8, date, order + 1, "textSecondary");
            const pitch = style.LINE * em;
            if (item.href) {
                const action = { x, y: y - (pitch - em) / 2, width: label.width + labelSize, height: pitch };
                links.push({ action, heading: action, label, href: item.href });
            }
            if (!topic.teacher) {
                if (wrapIssuer) {
                    y += em * 1.18;
                    line(item.issuer, x, y, date, order + 1, "textSecondary");
                } else {
                    line(item.issuer, issuerX, y + (em - date) * .8, date, order + 1, "textSecondary");
                }
            }
            y += pitch;
        }
        y -= (style.LINE - 1) * em;
        sculptures.push({ image: topic.image, top, size, width, height: y - top, order });
    }
    return { ...finish(y), sculptures };
}

export function measureQualifications(width: number, em: number, ready: boolean) {
    return { achievements: recognition(width, em, ready), education: education(width, em, ready), courses: courses(width, em, ready) };
}
