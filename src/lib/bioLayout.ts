import { CONFIG } from "@/config/constants";
import { bioLineBreaks, bioOpening, bioVariants, type BioVariant } from "@/data/content";
import { measureTextWidth, wrapText } from "./textMetrics";

const B = CONFIG.detailsLayout.BIO;
const tracking = CONFIG.detailsLayout.LETTER_SPACING;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type BioRow = { text: string; x: number; y: number };

function compose(text: string, width: number, font: number, ready: boolean, short: boolean) {
    const size = (line: string) => measureTextWidth(line, font, tracking, ready);
    const breaks = short ? undefined : bioLineBreaks.get(text);
    for (const hints of breaks ?? []) {
        let start = 0;
        const rows: string[] = [];
        for (const hint of hints) {
            const next = text.indexOf(" " + hint, start);
            if (next < 0) break;
            rows.push(text.slice(start, next));
            start = next + 1;
        }
        rows.push(text.slice(start));
        if (rows.length === hints.length + 1 && rows.every(row => size(row) <= width)) return rows;
    }
    const rows = wrapText(text, width, font, tracking, ready);
    if (rows.length < 2) return rows;
    const words = rows.slice(-2).join(" ").split(" ");
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(" ");
        const left = size(a);
        if (left > width) break;
        if (left < width * B.WRAP.MIN_LEFT) continue;
        const b = words.slice(i).join(" ");
        const right = size(b);
        if (right > width) continue;
        const bonus = /[.!?]$/.test(a) ? width * B.WRAP.SENTENCE : 0;
        const score = Math.abs(left - right - width * B.WRAP.RAG) - bonus;
        if (score >= best) continue;
        best = score;
        rows.splice(-2, 2, a, b);
    }
    return rows;
}

interface BioInput {
    width: number;
    height: number;
    top: number;
    start: number;
    usableHeight: number;
    title: number;
    body: number;
    column: number;
    ready: boolean;
    variant: BioVariant;
}

export function measureBio({ width, height, top, start, usableHeight, title, body, column, ready, variant }: BioInput) {
    const { SHORT: S, TABLET: T, PHONE: P, DESKTOP: D } = B;
    const foot = Math.max(height * B.FOOT, height < B.SHORT_HEIGHT ? B.SHORT_FOOT : B.FOOT_MIN);
    const room = Math.min(usableHeight, Math.max(B.ROOM_MIN, height - top - foot));
    const short = width > S.MIN_WIDTH && room < Math.min(width * S.MAX_RATIO, S.MAX_HEIGHT);
    const phone = width < P.WIDTH && !short;
    const tall = room > width * T.TALL_RATIO;
    const desktop = width >= D.MIN_WIDTH;
    const font = phone ? clamp(body, P.MIN, room < P.SHORT ? P.SHORT_MAX : P.MAX)
        : short ? clamp(width * S.FONT, S.MIN, S.MAX)
        : desktop ? body * D.BODY
        : clamp(Math.min(body, width * T.FONT), T.MIN, tall ? T.TALL_MAX : T.MAX);
    const headingSize = Math.min(title, font * (phone ? P.TITLE : short ? S.TITLE : B.TITLE));
    const lines: BioRow[] = [];
    let y = headingSize;

    function paragraph(text: string, x: number, measure: number, gap: number, leading: number) {
        y += gap;
        for (const part of text.split("\n")) {
            for (const row of compose(part, measure, font, ready, short)) {
                lines.push({ text: row, x, y });
                y += font * leading;
            }
        }
        y -= font * (leading - 1);
    }

    const copy = bioVariants[variant];
    let headingX: number;
    let photoWidth: number;
    let photoTop: number;
    if (phone) {
        const gap = font * (room < P.SHORT ? 1 : P.GAP);
        photoWidth = Math.min(width * P.WIDTH_RATIO, font * P.MAX_EM);
        headingX = photoWidth + gap;
        const [intro, ...rest] = variant === "narrative" ? [...bioOpening, ...copy.slice(1)] : copy;
        paragraph(intro, headingX, width - headingX, font * P.INTRO_GAP, P.INTRO_LEADING);
        const photoHeight = photoWidth * B.ASPECT;
        photoTop = Math.max(0, (y - photoHeight) / 2);
        y = Math.max(y, photoTop + photoHeight);
        const leading = room > P.TALL ? P.LEADING : P.TIGHT_LEADING;
        for (const [i, text] of rest.entries()) {
            const last = i === rest.length - 1;
            paragraph(text, 0, width, last ? gap * P.END_GAP : gap, last ? P.END_LEADING : leading);
        }
    } else {
        const gap = font * (short ? S.GAP : tall ? T.TALL_GAP : desktop ? D.GAP : T.GAP);
        const gutter = clamp(width * (short ? S.GUTTER : B.GUTTER), font * B.MIN_GUTTER, font * B.MAX_GUTTER);
        const x = short ? width * S.COLUMN : desktop ? clamp(column, width * D.COLUMN_MIN, width * D.COLUMN_MAX)
            : width * (tall ? T.TALL_COLUMN : T.COLUMN);
        const measure = Math.min(font * (short ? S.MEASURE : B.MEASURE), width - x);
        const leading = short ? S.LEADING : tall ? T.LEADING : D.LEADING;
        for (const [i, text] of copy.entries()) {
            paragraph(text, x, measure, i === copy.length - 1 ? gap * B.END_GAP : gap, leading);
        }
        photoTop = headingSize * B.PHOTO_TOP;
        photoWidth = Math.min((y - photoTop - font * B.PHOTO_BOTTOM) / B.ASPECT, x - gutter);
        headingX = Math.min(x, photoWidth + gutter * B.TEXT_GAP);
        for (const line of lines) line.x = headingX;
    }

    const extra = clamp((room - y) * (width <= T.WIDTH ? T.INSET : D.INSET), 0, height * B.TOP_LIMIT);
    const headingY = start + extra;
    const bottomY = headingY + y;
    return {
        bio: { lines, headingX, headingInset: extra, headingSize, font },
        bioImageWidth: photoWidth,
        bioImageHeight: photoWidth * B.ASPECT,
        bioImageY: headingY + photoTop,
        bounds: { headingY: start, bodyY: headingY + lines[0].y, bottomY },
        contentHeight: bottomY,
        overflow: Math.max(start, bottomY - room),
    };
}
