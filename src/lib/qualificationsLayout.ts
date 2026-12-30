import { CONFIG } from "@/config/constants";
import { achievementsData, courseTopics, educationData, experienceData, type Thesis } from "@/data/content";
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
    const { measure, line, paragraph, links, finish, date } = block(em, ready);
    const inline = width >= Q.INLINE_WIDTH * em;
    const style = inline ? Q : Q.COMPACT;
    const thumb = style.THUMB * em;
    const x = thumb + style.THUMB_GAP * em;
    const room = width - x;
    const stack = room < Q.PROGRAM_WIDTH * em;
    const meta = Math.max(Q.MIN_META, em * (stack ? Q.COMPACT.META : Q.META));
    let y = 0;
    for (const [i, thesis] of educationData.entries()) {
        if (i) y += style.ROW_GAP * em;
        const top = y;
        const order = i * 5;
        const year = width - measure(thesis.year, date);
        const titleWidth = year - x - .5 * em;
        const size = Math.min(style.TITLE * em, em * titleWidth / measure(thesis.field, em, E.STORY.TRACKING));
        const field = line(thesis.field, x, y, size, order, "textPrimary", E.STORY.TRACKING);
        line(thesis.year, year, y + (size - date) * .8, date, order, "textSecondary");
        const degreeX = x + field.width + .7 * em;
        if (stack || degreeX + measure(thesis.degree, meta) > year - .5 * em) {
            y = paragraph(thesis.degree, x, y + size * 1.26, room, meta, order, "textSecondary") + .3 * em;
        } else {
            line(thesis.degree, degreeX, y + (size - meta) * .8, meta, order, "textSecondary");
            y += size * 1.42;
        }
        y = paragraph("Specialization in " + thesis.specialization, x, y, room, stack ? Math.max(15, .925 * em) : em, order + 1) + .12 * em;
        const school = thesis.institution;
        const score = thesis.grade + " / 5.00" + (thesis.honors ? " · With honors" : "");
        const schoolWithDot = school + "  ·";
        const scoreX = x + measure(schoolWithDot, meta) + .4 * em;
        if (stack || scoreX + measure(score, meta) > width) {
            y = paragraph(school, x, y, room, meta, order + 2, "textSecondary");
            y = paragraph(score, x, y, room, meta, order + 2, "textPrimary");
        } else {
            line(schoolWithDot, x, y, meta, order + 2, "textSecondary");
            line(score, scoreX, y, meta, order + 2);
            y += meta * Q.LINE;
        }
        const cover = { x: 0, y: top, width: thumb, height: thumb / Q.PAGE_RATIO };
        y = Math.max(y, top + cover.height);
        const heading = { x: 0, y: top, width, height: y - top };
        y += style.CAPTION_GAP * em;
        const caption = y;
        const left = inline ? width - Q.ACTION_WIDTH * em : 0;
        y = paragraph(thesis.title, inline ? x : 0, y, inline ? left - x - em : width, em, order + 3);
        const labelY = inline ? caption : y + .7 * em;
        const label = line("View thesis", left, labelY, meta, order + 3);
        const language = line("PDF · PL", inline ? left : left + label.width + meta * 1.9,
            labelY + (inline ? meta * 1.74 : meta * .18), meta * .77, order + 4, "textSecondary", .02);
        const action = { x: left, y: labelY - .45 * em,
            width: inline ? width - left : language.x + language.width,
            height: Math.max(Q.COMPACT.MIN_ACTION, (inline ? 3 : 2) * meta) };
        links.push({ action, heading, cover, label, thesis, href: "/theses/" + thesis.file + ".pdf" });
        y = Math.max(y, action.y + action.height);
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
