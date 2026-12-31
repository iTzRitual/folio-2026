import { CONFIG } from "@/config/constants";
import { experienceData } from "@/data/content";
import { measureTextWidth } from "./textMetrics";

const E = CONFIG.experience;
const S = E.STORY;
const [walter, micro1, medical, galactic] = experienceData;

export type ExperienceRun = {
    text: string;
    employer?: typeof experienceData[number];
    x: number;
    y: number;
    size: number;
    tracking: number;
    role: "textPrimary" | "textSecondary" | "textBody" | "textHint";
    year?: string;
    right?: boolean;
    order: number;
};

function measureStory(
    story: typeof walter.story | typeof galactic.story,
    width: number, em: number, compact: boolean, ready: boolean, firstOrder: number,
) {
    const size = em * (compact ? E.COMPACT.STORY : S.SIZE);
    const line = size * (compact ? E.COMPACT.LINE : S.LINE);
    const limit = Math.min(width, size * (compact ? E.COMPACT.MEASURE : S.MEASURE));
    const small = Math.max(S.YEAR_MIN, size * S.YEAR);
    const yearGap = small * S.YEAR_GAP;
    const measure = (text: string) => measureTextWidth(text, size, S.TRACKING, ready);
    const space = measure(" ") + 2 * size * S.TRACKING;
    const runs: ExperienceRun[] = [];
    let x = 0;
    let y = em * S.BEFORE;
    let order = firstOrder;

    for (const entry of story) {
        const { lead, focus } = entry;
        const year = "year" in entry ? entry.year : undefined;
        const suffixWidth = year ? yearGap + measureTextWidth(year, small, E.DATE_TRACKING, ready) : 0;
        if ("keepTogether" in entry && entry.keepTogether) {
            const width = measure(lead) + space + measure(focus) + suffixWidth;
            if (width <= limit && x + width > limit) {
                x = 0;
                y += line;
                order++;
            }
        }
        for (const part of [lead, focus]) {
            const active = part === focus;
            const together = active && measure(part) + suffixWidth <= limit;
            const words = together ? [part] : part.split(" ");
            let phrase = "";
            const flush = () => {
                if (!phrase) return;
                runs.push({
                    text: phrase, x, y: y + (line - size) / 2, size, tracking: S.TRACKING,
                    role: active ? "textPrimary" : "textBody", year: active ? year : undefined, order,
                });
                x += measure(phrase);
                phrase = "";
            };
            for (const [i, word] of words.entries()) {
                const next = phrase ? phrase + " " + word : word;
                const suffix = active && i === words.length - 1 ? suffixWidth : 0;
                if (x + measure(next) + suffix > limit && (x || phrase)) {
                    flush();
                    x = 0;
                    y += line;
                    order++;
                }
                phrase = phrase ? phrase + " " + word : word;
            }
            flush();
            if (active && year) {
                runs.push({
                    text: year, year, x: x + yearGap, y: y + (line - small) / 2 - S.RISE * size,
                    size: small, tracking: E.DATE_TRACKING, role: "textHint", order,
                });
                x += suffixWidth;
            }
            x += space;
        }
    }

    return { runs, bottom: y + line, order };
}

export function measureExperience(width: number, em: number, compact: boolean, ready: boolean) {
    const header = (item: typeof experienceData[number], style: typeof E | typeof E.COMPACT | typeof E.NARROW) => {
        const size = em * style.MARK;
        const start = size + em * style.MARK_GAP;
        const name = em * ("story" in item && !compact ? E.LEAD_NAME : style.NAME);
        const date = Math.max(style.DATE_MIN, em * (compact ? E.COMPACT.DATE : E.DATE));
        const nameWidth = measureTextWidth(item.company, name, E.NAME_TRACKING, ready);
        const dateWidth = measureTextWidth(item.duration, date, E.DATE_TRACKING, ready);
        return { size, start, name, date, nameWidth, required: start + nameWidth + em * E.CLEARANCE + dateWidth };
    };
    const standard = compact ? E.COMPACT : E;
    const style = header(walter, standard).required > width ? E.NARROW : standard;
    const marks: { x: number; y: number; size: number; logo: string; order: number }[] = [];
    const runs: ExperienceRun[] = [];
    const column = width * (1 - E.COLUMN_GAP) / 2;
    const beside = [micro1, medical].every(item => header(item, style).required <= column);
    const label = (item: typeof experienceData[number], x: number, y: number, span: number, order: number) => {
        const { size, start, name, date, nameWidth, required } = header(item, style);
        const font = name * Math.min(1, (span - required + nameWidth) / nameWidth);
        marks.push({ x, y, size, logo: item.logo, order });
        runs.push(
            { text: item.company, employer: item, x: x + start, y: y + (size - font) / 2, size: font, tracking: E.NAME_TRACKING, role: "textPrimary", order },
            { text: item.duration, x: x + span, y: y + (size - date) / 2, size: date, tracking: E.DATE_TRACKING, role: "textSecondary", right: true, order },
        );
        if ("story" in item) return y + size;
        const note = "note" in item ? item.note : "";
        const text = note ? item.position + " " + note : item.position;
        const available = span - start;
        const measure = (line: string) => measureTextWidth(line, em, E.TRACKING, ready);
        const lines = "positionLines" in item && measure(text) > available
            ? item.positionLines
            : [item.position];
        const widest = note ? measure(text) : Math.max(...lines.map(measure));
        const fontSize = em * Math.min(1, available / widest);
        const top = y + size + em * E.ROLE_GAP;
        const role = { y: top + fontSize * (E.LINE - 1) / 2, size: fontSize, tracking: E.TRACKING, order };
        lines.forEach((text, index) => {
            runs.push({ ...role, text, x: x + start, y: role.y + index * fontSize * E.LINE, role: "textBody" });
        });
        if (note) {
            const offset = measureTextWidth(item.position + " ", fontSize, E.TRACKING, ready);
            runs.push({ ...role, text: note, x: x + start + offset, role: "textSecondary" });
        }
        return top + lines.length * fontSize * E.LINE;
    };

    const feature = (item: typeof walter | typeof galactic, y: number, order: number) => {
        const top = label(item, 0, y, width, order);
        const story = measureStory(item.story, width, em, compact, ready, order + 1);
        for (const run of story.runs) runs.push({ ...run, y: run.y + top });
        return { order: story.order, bottom: top + story.bottom };
    };
    const gap = compact ? em * E.COMPACT.AFTER : Math.min(em * S.AFTER, S.MAX_GAP);
    const first = feature(walter, 0, 0);
    const lower = first.bottom + gap;
    const left = label(micro1, 0, lower, beside ? column : width, first.order + 1);
    const right = beside
        ? label(medical, width - column, lower, column, first.order + 2)
        : label(medical, 0, left + em * E.STACK_GAP, width, first.order + 2);
    const last = feature(galactic, Math.max(left, right) + gap, first.order + 3);
    return { marks, runs, height: last.bottom, lower };
}
