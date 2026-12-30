import { mobileComposition, projectReel, type StudioDevice } from "./mobileComposition";
import { featuredRail, railModes } from "@/config/studyRail";
import { CONFIG } from "@/config/constants";
import {
    projectsData,
    projectCaptions,
    cvProjectNames,
    bioVariants,
    DEFAULT_BIO_VARIANT,
    type BioVariant,
} from "@/data/content";
import {
    DETAILS_SECTION_CONTENT,
    DETAILS_SECTION_HEADINGS,
    SHOW_SKILLS,
    WIDE_STACKED_SECTION_KEYS,
    type DetailsListSectionKey,
    type DetailsSectionKey,
} from "@/data/detailsContent";
import { calculateHeroSafeZone } from "./heroSafeZone";
import { measureQualifications } from "./qualificationsLayout";
import { measureExperience } from "./experienceLayout";
import { measureTextWidth, wrapParagraphs, wrapText } from "./textMetrics";
export type DetailsColumn = "left" | "right";

export interface DetailsSectionOffsets {
    headingY: number;
    bodyY: number;
    bottomY: number;
}

export interface DetailsLayout {
    headingFontSize: number;
    bodyFontSize: number;
    bodyLineHeight: number;
    projectLineHeight: number;
    projectStage: {
        compact: boolean;
        rail?: { inset: number; height: number; flow?: { focus: number; label: number; span: number } };
        rows: number;
        first: number;
        block: number;
        panelHeight: number;
        previewX: number;
        previewTop: number;
        topInset: number;
        step: number;
        travel: number;
        previewWidth: number;
        previewStart?: number;
        previewEnd?: number;
        rowWidth: number;
        fontSize: number;
        type: ReturnType<typeof projectTypography>;
    };
    bodyTopOffset: number;
    bodyColumnOffset: number;
    bodyMaxWidth: number;
    sideOutset: number;
    skillsInset: number;
    bioLines: string[];
    bioLineHeight?: number;
    portrait?: { sheetWidth: number; copyRight: number };
    preface?: PrefaceLayout;
    bioImageWidth: number;
    bioImageHeight: number;
    bioImageXOffset: number;
    bioImageY: number;
    bioTextOffset: number;
    bioTextMaxWidth: number;
    modelAnchorY: number;
    experience: ReturnType<typeof measureExperience>;
    sectionLines: Record<DetailsListSectionKey, string[]>;
    qualifications: ReturnType<typeof measureQualifications>;
    sections: Record<DetailsSectionKey, DetailsSectionOffsets>;
    contentHeight: number;
    usableHeight: number;
    overflow: number;
}

export interface PortraitLayoutOptions {
    gap: number;
    minGutterEm: number;
}

export interface PrefaceLayout {
    em: number;
    line: number;
    top: number;
    lines: string[];
    spacing: number;
    height: number;
}

export type PrefaceMeasure = (sheet: {
    width: number;
    height: number;
    room: number;
    ready: boolean;
}) => PrefaceLayout;

export type ProjectStops = number | "all";

interface DetailsLayoutInput {
    viewportWidth: number;
    viewportHeight: number;
    bioVariant?: BioVariant;
    fontsReady?: boolean;
    editedPacing?: boolean;
    cvProjects?: boolean;
    projectStops?: ProjectStops;
    device?: StudioDevice;
    portrait?: PortraitLayoutOptions;
    preface?: PrefaceMeasure;
}

export function headingLines(heading: string): string[] {
    return heading.split("\n");
}

export function headingBlockHeight(
    heading: string,
    headingFontSize: number,
): number {
    const lines = headingLines(heading).length;
    return (
        headingFontSize *
        (1 +
            (lines - 1) * CONFIG.detailsLayout.HEADING_LINE_HEIGHT_MULT)
    );
}

function projectTypography(width: number, pitch: number, fontSize: number, ready: boolean) {
    const cfg = CONFIG.detailsLayout;
    const prefix = fontSize * 1.94;
    const noteSize = Math.max(13, fontSize * .78);
    return projectsData.map(item => {
        const annotation = projectCaptions[item.slug];
        const titleSpan = measureTextWidth(item.title, 100, cfg.PROJECT_TYPE_TRACKING, ready, 800) / 100;
        const noteSpan = measureTextWidth(annotation, noteSize, cfg.LETTER_SPACING, ready);
        const extraWidth = annotation ? noteSpan + noteSize * ("litepaper" in item ? 2 : 1) : 0;
        const focusSize = Math.min(
            cfg.PROJECT_TITLE_MULT * fontSize,
            cfg.PROJECT_FOCUS_MULT * pitch,
            (width - prefix - extraWidth) / (titleSpan + 1),
        );
        return { annotation, titleSpan, prefix, noteSize, extraWidth, focusSize };
    });
}

function balancedLines(text: string, width: number, body: number, spacing: number, ready: boolean) {
    const wrap = (limit: number) => wrapText(text, limit, body, spacing, ready);
    const lines = wrap(width);
    if (lines.length < 2) return lines;
    let low = width / 2;
    let high = width;
    while (high - low > 1) {
        const test = (low + high) / 2;
        if (wrap(test).length > lines.length) low = test;
        else high = test;
    }
    return wrap(high);
}

function verticalRail(viewWidth: number, content: number, height: number, sheetTop: number, heading: number, body: number) {
    const V = CONFIG.mobile.STUDIO.VERTICAL_RAIL;
    const floor = height * (1 - CONFIG.detailsCurl.RADIUS_MULT);
    const span = floor - sheetTop;
    const width = viewWidth > height ? Math.min(viewWidth * V.WIDE_WIDTH, content) : content;
    const preview = width / railModes[featuredRail.mode].aspect;
    const label = Math.min(body, V.LABEL_MAX, Math.max(V.LABEL_MIN, preview * V.LABEL_SCALE));
    const head = heading * V.HEAD;
    const film = Math.min(preview, Math.max(label * V.GAP, span - head - label * V.FOOT));
    const first = head + film / 2;
    const step = Math.round(film + label * V.GAP);
    const block = first + film / 2 + label * V.FOOT;
    const focus = span / 2 - first;
    return {
        rail: { inset: 0, height: film, flow: { focus, label, span } },
        rows: projectsData.length, first, block, panelHeight: block, step, travel: step * (projectsData.length - 1),
    };
}

function mobileDetailsLayout(width: number, height: number, bio: BioVariant, ready: boolean, device?: StudioDevice): DetailsLayout {
    const reel = projectReel(width, height, device);
    const { content, sheetTop, studio, columns, offset } = reel;
    const S = CONFIG.mobile.STUDIO;
    const axis = studio?.variant === "a";
    const heading = columns ? Math.min(reel.heading, content * .041) : reel.heading;
    const body = studio ? reel.body : Math.max(16, Math.min(22, content * .05));
    const measure = content - offset;
    const usableHeight = studio ? height - sheetTop - Math.max(height * .109, reel.bottom) : height * .845 - sheetTop;
    const projectFont = Math.max(15, Math.min(22, reel.pitch * .37, reel.rowWidth * .052));
    const type = projectTypography(reel.rowWidth, reel.pitch, projectFont, ready);
    const rowWidth = reel.horizontal && type.some(row => row.focusSize <= projectFont)
        ? Math.max(reel.rowWidth, reel.previewX - reel.previewWidth / 2 - projectFont)
        : reel.rowWidth;
    const pitch = body * 1.4;
    const spacing = CONFIG.detailsLayout.LETTER_SPACING;
    const experience = measureExperience(measure, body, true, ready);
    const linesFor = (key: "courses") => {
        const source = DETAILS_SECTION_CONTENT[key].wideLines;
        const max = measure * .98;
        if (!studio) return wrapParagraphs(source, max, body, spacing, ready);
        const stacked = source.some(item => measureTextWidth(item, body, spacing, ready) > max);
        return source.flatMap((item, index) => {
            const date = item.indexOf(" / ");
            const company = item.lastIndexOf(" @ ");
            const split = date > 0 && (!axis || measureTextWidth(item.slice(0, company), body, spacing, ready) > max)
                ? date + 2 : company;
            const lines = stacked && split > 0
                ? [item.slice(0, split), item.slice(split)].flatMap(part => {
                    const employer = part.lastIndexOf(" @ ");
                    if (employer < 0 || measureTextWidth(part.trim(), body, spacing, ready) <= max) {
                        return balancedLines(part, max, body, spacing, ready);
                    }
                    return [part.slice(0, employer), part.slice(employer)].flatMap(piece =>
                        balancedLines(piece, max, body, spacing, ready));
                })
                : wrapText(item, max, body, spacing, ready);
            return index ? ["", ...lines] : lines;
        });
    };
    const qualifications = measureQualifications(measure, body, ready);
    const sectionLines = {
        experience: [...DETAILS_SECTION_CONTENT.experience.wideLines],
        skills: [...DETAILS_SECTION_CONTENT.skills.wideLines],
        projects: projectsData.map(item => item.title),
        achievements: qualifications.achievements.runs.map(run => run.text),
        education: qualifications.education.runs.map(run => run.text),
        courses: linesFor("courses"),
    };
    const sections = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;
    const gap = Math.min(height * .125, 125);
    const lead = columns ? heading * .3 : heading * 1.65;
    let y = 0;
    const place = (key: DetailsListSectionKey, count = sectionLines[key].length, line = pitch) => {
        const bodyY = y + lead + (!columns && DETAILS_SECTION_HEADINGS[key].includes("\n") ? heading * 1.15 : 0);
        const bottomY = bodyY + count * line;
        sections[key] = { headingY: y, bodyY, bottomY };
        y = bottomY + gap;
    };
    const { HEADING_LINE, HEADING_GAP } = CONFIG.experience.COMPACT;
    const experienceTop = columns ? lead : heading * HEADING_LINE + body * HEADING_GAP;
    sections.experience = { headingY: 0, bodyY: experienceTop, bottomY: experienceTop + experience.height };
    y = sections.experience.bottomY + gap;
    const modelAnchorY = y + Math.min(content, height * .6) * .22;
    if (!studio) y += Math.min(content, height * .6) * .44 + gap * .5;
    if (SHOW_SKILLS) place("skills", Math.ceil(sectionLines.skills.length / 2));
    else sections.skills = { headingY: y, bodyY: y, bottomY: y };
    const settings = S.RAIL;
    const plate = axis ? S.AXIS.plate : S.TYPE.plate;
    const head = heading * settings.head;
    const foot = body * settings.clearance;
    const film = Math.max(60, Math.min(width * plate / railModes[featuredRail.mode].aspect, usableHeight - head - foot));
    const inset = Math.max(0, (usableHeight - head - film - foot) * (axis ? .37 : .2));
    const vertical = studio && (width <= height || (studio.touch && height >= S.VERTICAL_RAIL.TABLET_MIN_HEIGHT));
    const flow = vertical ? verticalRail(width, content, height, sheetTop, heading, body) : undefined;
    const block = flow?.block ?? (studio ? inset + head + film + foot : reel.block);
    const step = flow?.step ?? (studio ? Math.round(Math.max(124, height * settings.step)) : reel.step);
    const first = flow?.first ?? reel.first;
    const travel = (projectsData.length - 1) * step;
    sections.projects = {
        headingY: y,
        bodyY: y + first,
        bottomY: y + travel + block,
    };
    y = sections.projects.bottomY + gap * (studio ? 1 : .4);
    for (const key of ["achievements", "education"] as const) {
        const bodyY = y + experienceTop;
        const bottomY = bodyY + qualifications[key].height;
        sections[key] = { headingY: y, bodyY, bottomY };
        y = bottomY + gap;
    }
    place("courses");
    const bioImageWidth = columns ? offset * .85 : Math.min(content * (axis ? .7 : .75), height * .46);
    const bioImageHeight = bioImageWidth * CONFIG.detailsLayout.BIO_IMAGE_ASPECT;
    const fitBio = studio && !columns && width < height;
    const available = fitBio ? height - sheetTop - Math.max(reel.bottom, height * CONFIG.detailsCurl.RADIUS_MULT) : usableHeight;
    const minPitch = fitBio ? body * S.BIO_MIN_LEADING : pitch;
    const wrapBio = (span: number) => wrapParagraphs(bioVariants[bio], span * .975, body, spacing, ready);
    const indented = wrapBio(measure);
    const expand = fitBio && offset > 0 && indented.length * minPitch > available;
    const bioLines = expand ? wrapBio(content) : indented;
    const bioLineHeight = Math.max(minPitch, Math.min(pitch, available / bioLines.length));
    const bioImageY = y + height * (studio ? .045 : .18);
    const bioY = columns ? bioImageY : bioImageY + bioImageHeight + Math.max(heading, height * (studio ? .14 : .128));
    const textY = bioY + heading * 1.6;
    const bioHeight = bioLines.length * bioLineHeight;
    const bioRoom = Math.max(usableHeight, Math.min(bioHeight, available));
    const contentHeight = textY + bioHeight;
    sections.bio = { headingY: bioY, bodyY: textY, bottomY: contentHeight };
    return {
        headingFontSize: heading, bodyFontSize: body, bodyLineHeight: pitch,
        projectLineHeight: reel.pitch, bodyTopOffset: lead, bodyColumnOffset: offset,
        bodyMaxWidth: measure, sideOutset: 0, skillsInset: 0, bioLines, bioLineHeight, bioImageWidth, bioImageHeight,
        bioImageXOffset: columns ? 0 : (content - bioImageWidth) * (axis ? .5 : 1), bioImageY,
        bioTextOffset: expand ? 0 : offset, bioTextMaxWidth: expand ? content : measure,
        projectStage: {
            compact: true, rows: flow?.rows ?? reel.rows, first, block, panelHeight: block,
            rail: flow?.rail ?? (studio ? { inset, height: film } : undefined),
            previewX: reel.previewX, previewTop: reel.previewTop, topInset: sheetTop,
            previewWidth: reel.previewWidth, rowWidth, step, travel,
            fontSize: projectFont,
            type: rowWidth === reel.rowWidth ? type : projectTypography(rowWidth, reel.pitch, projectFont, ready),
        },
        modelAnchorY, experience, sectionLines, qualifications, sections,
        contentHeight, usableHeight: bioRoom, overflow: Math.max(bioY, contentHeight - bioRoom),
    };
}

export function desktopSheetTop(viewportHeight: number, marginY: number, tablet = false) {
    const lift = tablet ? CONFIG.mobile.STUDIO.VERTICAL_RAIL.TABLET_LIFT : 0;
    return viewportHeight * (.5 + lift) - marginY * CONFIG.detailsLayout.SECTION_TOP_OFF_MULT;
}

export function detailsEntryOffset(viewportHeight: number, progress: number) {
    const { SECTION_TRAVEL_MULT, TARGET_BASE_Y_MULT } = CONFIG.detailsLayout;
    return viewportHeight * (SECTION_TRAVEL_MULT + TARGET_BASE_Y_MULT) * (1 - progress);
}

export function desktopTypeSizes(contentWidth: number) {
    const L = CONFIG.detailsLayout;
    const headingFontSize = Math.min(
        Math.max(contentWidth * L.HEADING_SIZE_MULT, L.HEADING_MIN_PX),
        L.HEADING_MAX_PX,
    );
    const bodyFontSize = Math.max(L.BODY_MIN_PX, headingFontSize * L.BODY_SIZE_MULT);
    return { headingFontSize, bodyFontSize };
}

export function calculateDetailsLayout({
    viewportWidth,
    viewportHeight,
    bioVariant = DEFAULT_BIO_VARIANT,
    fontsReady = false,
    editedPacing = false,
    cvProjects = false,
    projectStops,
    device,
    portrait: portraitOptions,
    preface: measurePreface,
}: DetailsLayoutInput): DetailsLayout {
    const { compact, tablet } = mobileComposition(viewportWidth, viewportHeight, device);
    if (compact) {
        return mobileDetailsLayout(viewportWidth, viewportHeight, bioVariant, fontsReady, device);
    }
    const { marginX, marginY, extraMarginX } = calculateHeroSafeZone({
        viewportWidth,
        viewportHeight,
    });

    const L = CONFIG.detailsLayout;
    const safeWidth = viewportWidth - marginX * 2;
    const contentWidth = Math.max(safeWidth, L.SHEET_MIN_WIDTH);
    const sideOutset = (contentWidth - safeWidth) / 2;
    const columnSpan = Math.min(viewportWidth, contentWidth * L.COLUMN_SPAN_LIMIT);
    const skillsInset = SHOW_SKILLS ? columnSpan * L.RIGHT_TITLE_OFFSET_MULT : 0;

    const { headingFontSize, bodyFontSize } = desktopTypeSizes(contentWidth);
    const bodyLineHeight = bodyFontSize * L.BODY_LINE_HEIGHT_MULT;
    const bodyTopOffset = headingFontSize * L.BODY_TOP_OFFSET_MULT;
    const sectionGap = headingFontSize * L.SECTION_GAP_MULT;

    const widestHeading = WIDE_STACKED_SECTION_KEYS.reduce(
        (max, key) =>
            headingLines(DETAILS_SECTION_HEADINGS[key]).reduce(
                (lineMax, line) =>
                    Math.max(
                        lineMax,
                        measureTextWidth(
                            line,
                            headingFontSize,
                            L.LETTER_SPACING,
                            fontsReady,
                        ),
                    ),
                max,
            ),
        0,
    );

    const bodyColumnOffset = widestHeading + columnSpan * L.GAP_MULT;
    const bodyMaxWidth = contentWidth - bodyColumnOffset;
    const experience = measureExperience(bodyMaxWidth, bodyFontSize, false, fontsReady);

    const bioImageWidth = contentWidth * L.BIO_IMAGE_WIDTH_MULT;
    const bioImageHeight = bioImageWidth * L.BIO_IMAGE_ASPECT;
    const bioTextOffset = bioImageWidth + columnSpan * L.BIO_COLUMN_GAP_MULT;
    const bioTextMaxWidth = contentWidth - bioTextOffset;

    const bioLines = wrapParagraphs(
        bioVariants[bioVariant],
        bioTextMaxWidth,
        bodyFontSize,
        L.LETTER_SPACING,
        fontsReady,
    );

    const topInset = viewportHeight * (.5 - L.TARGET_BASE_Y_MULT) - desktopSheetTop(viewportHeight, marginY, tablet);
    const bottomInset = marginY * L.SECTION_TOP_OFF_MULT;
    const usableHeight = Math.max(0, viewportHeight - topInset - bottomInset);
    const lead = headingFontSize * L.PROJECT_HEADROOM;
    const projectLineHeight = cvProjects ? bodyLineHeight * CONFIG.cvProjects.ROW_PITCH : Math.max(
        L.PROJECT_ROW_MIN_PX,
        Math.min(bodyLineHeight * L.PROJECT_ROW_PITCH_MULT, (usableHeight - lead) / projectsData.length),
    );
    const listHeight = lead + projectLineHeight * projectsData.length;
    const previewWidth = Math.min(
        contentWidth * L.PROJECT_FILM_WIDTH,
        (usableHeight - headingFontSize) * CONFIG.projectPreview.ASPECT,
        listHeight * CONFIG.projectPreview.ASPECT,
        viewportHeight * L.PROJECT_FILM_HEIGHT * CONFIG.projectPreview.ASPECT,
    );
    const filmHeight = previewWidth / CONFIG.projectPreview.ASPECT;
    const projectHeight = Math.max(listHeight, filmHeight * (1 + L.PROJECT_FILM_HEADROOM));
    const step = Math.round(viewportHeight * L.PROJECT_SCROLL_STEP);
    const stops = projectStops === "all" ? projectsData.length : projectStops ?? projectsData.length;
    const canPin = projectStops === "all" || projectHeight <= usableHeight + 1;
    const rowWidth = contentWidth * L.PROJECT_LIST_WIDTH;
    const fontSize = Math.min(bodyFontSize * 1.1, projectLineHeight * .42);
    const projectStage: DetailsLayout["projectStage"] = {
        compact: false,
        rows: projectsData.length,
        first: lead + projectLineHeight / 2,
        block: projectHeight,
        panelHeight: projectHeight + (projectStops === undefined ? 0 : sectionGap),
        previewX: contentWidth - previewWidth / 2,
        previewTop: (projectHeight + filmHeight * L.PROJECT_FILM_HEADROOM) / 2,
        topInset,
        step,
        travel: canPin ? step * (Math.max(1, Math.min(projectsData.length, stops)) - 1) : 0,
        previewWidth,
        rowWidth,
        fontSize,
        type: projectTypography(rowWidth, projectLineHeight, fontSize, fontsReady),
    };

    if (tablet && projectStops === "all" && !cvProjects) {
        Object.assign(projectStage, verticalRail(viewportWidth, safeWidth, viewportHeight, topInset, headingFontSize, bodyFontSize));
    }

    const qualifications = measureQualifications(bodyMaxWidth, bodyFontSize, fontsReady);
    const sectionLines: Record<DetailsListSectionKey, string[]> = {
        experience: [...DETAILS_SECTION_CONTENT.experience.wideLines],
        skills: [...DETAILS_SECTION_CONTENT.skills.wideLines],
        projects: cvProjects ? cvProjectNames : [...DETAILS_SECTION_CONTENT.projects.wideLines],
        achievements: qualifications.achievements.runs.map(run => run.text),
        education: qualifications.education.runs.map(run => run.text),
        courses: [...DETAILS_SECTION_CONTENT.courses.wideLines],
    };

    const lineHeights: Record<Exclude<DetailsListSectionKey, "experience" | "education" | "achievements">, number> = {
        projects: projectLineHeight,
        courses: bodyLineHeight,
        skills: bodyLineHeight,
    };

    const preface = measurePreface?.({
        width: contentWidth,
        height: viewportHeight,
        room: usableHeight,
        ready: fontsReady,
    });
    const start = preface?.height ?? 0;
    const cursors: Record<DetailsColumn, number> = { left: start, right: start };
    const offsets = {} as Record<DetailsSectionKey, DetailsSectionOffsets>;

    const place = (key: DetailsListSectionKey, column: DetailsColumn) => {
        const top = cursors[column];
        if (key === "experience" || key === "education" || key === "achievements") {
            const bottomY = top + (key === "experience" ? experience.height : qualifications[key].height);
            offsets[key] = { headingY: top, bodyY: top, bottomY };
            cursors[column] = bottomY + sectionGap;
            return;
        }
        const headingHeight = headingBlockHeight(
            DETAILS_SECTION_HEADINGS[key],
            headingFontSize,
        );
        const height = Math.max(
            headingHeight,
            bodyTopOffset + sectionLines[key].length * lineHeights[key],
        );
        const inkHeight = Math.max(
            headingHeight,
            bodyTopOffset +
                (sectionLines[key].length - 1) * lineHeights[key] +
                bodyLineHeight,
        );

        offsets[key] = {
            headingY: top,
            bodyY: top + bodyTopOffset,
            bottomY: top + inkHeight,
        };
        cursors[column] = top + height + sectionGap;
    };

    let portrait: DetailsLayout["portrait"];
    const placeCvProjects = () => {
        place("projects", "left");
        const { CENTER, SIDE_GAP, WIDTH } = CONFIG.cvProjects;
        const { BUTTON_PAD_X_EM, ARROW_GAP_MULT, ARROW_SIZE_MULT } = CONFIG.detailsLink;
        const measure = (text: string) => measureTextWidth(text, bodyFontSize, L.LETTER_SPACING, fontsReady);
        const rowWidth = Math.max(...cvProjectNames.map(measure))
            + bodyFontSize * (BUTTON_PAD_X_EM * 2 + ARROW_GAP_MULT + ARROW_SIZE_MULT);
        const left = bodyColumnOffset + rowWidth;
        const start = offsets.experience.bottomY;
        const right = contentWidth - sectionLines.skills.reduce((occupied, skill, index) => {
            const lower = offsets.skills.bodyY + (index + 1) * bodyLineHeight;
            if (lower < start - bodyFontSize * CONFIG.cvProjects.FOLD_GAP_EM) return occupied;
            return Math.max(occupied, measure(skill));
        }, 0);
        const first = bodyTopOffset + bodyFontSize / 2;
        const block = offsets.projects.bottomY - offsets.projects.headingY;
        const { RADIUS_MULT, MAX_ANGLE } = CONFIG.detailsCurl;
        const floor = viewportHeight * (1 - RADIUS_MULT * Math.sin(MAX_ANGLE)) - topInset;
        const clearance = bodyFontSize * (CONFIG.cvProjects.FOLD_GAP_EM + CONFIG.cvProjects.REENTRY_GAP_EM);
        const room = Math.floor(floor - start - clearance);
        const height = room > bodyLineHeight ? Math.min(block - bodyLineHeight, room) : block - bodyLineHeight;
        const width = Math.max(0, Math.min((viewportWidth - 2 * extraMarginX) * WIDTH, (right - left) / (1 + SIDE_GAP * 2),
            height * CONFIG.projectPreview.ASPECT));
        const space = width * (.5 + SIDE_GAP);
        projectStage.previewX = Math.min(right - space, Math.max(left + space, contentWidth / 2 + viewportWidth * CENTER));
        projectStage.previewTop = first + projectLineHeight * (projectsData.length - 1) / 2;
        projectStage.previewWidth = width;
        projectStage.previewStart = start - offsets.projects.headingY;
        const lastRow = first + projectLineHeight * (projectsData.length - 1);
        const lastFrame = lastRow - projectLineHeight / 2 + width / CONFIG.projectPreview.ASPECT
            + bodyFontSize * CONFIG.cvProjects.FOLD_GAP_EM;
        projectStage.previewEnd = Math.max(cursors.left - offsets.projects.headingY - bodyLineHeight, lastFrame);
        cursors.left = offsets.projects.headingY + projectStage.previewEnd + bodyLineHeight;
        projectStage.block = block;
        projectStage.panelHeight = block;
        projectStage.first = first;
        projectStage.rowWidth = rowWidth;
        projectStage.fontSize = bodyFontSize;
        projectStage.step = projectLineHeight;
        projectStage.travel = 0;

        if (portraitOptions && width > 0) {
            const button = bodyFontSize * (BUTTON_PAD_X_EM + ARROW_GAP_MULT + ARROW_SIZE_MULT);
            const copyRight = bodyColumnOffset + Math.max(
                ...sectionLines.achievements.map(line => measure(line) + button),
                ...sectionLines.education.map(measure),
                ...sectionLines.courses.map(measure),
            );
            if (contentWidth - copyRight > bodyFontSize * portraitOptions.minGutterEm) {
                portrait = { sheetWidth: contentWidth, copyRight };
            }
        }
    };

    if (SHOW_SKILLS) place("skills", "right");
    else offsets.skills = { headingY: start, bodyY: start, bottomY: start };
    for (const key of WIDE_STACKED_SECTION_KEYS) {
        if (key === "projects" && cvProjects) {
            placeCvProjects();
            continue;
        }
        if (key !== "projects") {
            place(key, "left");
            continue;
        }
        const top = Math.max(cursors.left, cursors.right);
        const bottomY = top + projectStage.panelHeight + projectStage.travel;
        offsets.projects = { headingY: top, bodyY: top + projectStage.first, bottomY };
        cursors.left = bottomY + sectionGap;
    }

    const detailsHeight = Math.max(
        0,
        Math.max(cursors.left, cursors.right) - sectionGap,
    );
    const detailsOverflow = Math.max(0, detailsHeight - usableHeight);

    const bioStep = editedPacing
        ? Math.min(viewportHeight, usableHeight + Math.max(sectionGap, viewportHeight * CONFIG.projectGallery.BIO_GAP))
        : viewportHeight;
    const bioTopY = detailsOverflow + bioStep + (portrait && portraitOptions ? viewportHeight * portraitOptions.gap : 0);
    const bioTextY = bioTopY + headingFontSize * L.BIO_CONTENT_TOP_MULT;

    const bioHeight = Math.max(
        bioImageHeight,
        bioTextY - bioTopY + bioLines.length * bodyLineHeight,
    );
    offsets.bio = {
        headingY: bioTopY,
        bodyY: bioTextY,
        bottomY: bioTopY + bioHeight,
    };
    const bioOverflow = Math.max(0, bioHeight - usableHeight);

    const contentHeight = bioTopY + bioHeight;
    const overflow = bioTopY + bioOverflow;

    return {
        preface,
        headingFontSize,
        bodyFontSize,
        bodyLineHeight,
        projectLineHeight,
        bodyTopOffset,
        bodyColumnOffset,
        bodyMaxWidth,
        sideOutset,
        skillsInset,
        bioLines,
        portrait,
        bioImageWidth,
        bioImageHeight,
        bioImageXOffset: 0,
        bioImageY: bioTopY,
        bioTextOffset,
        bioTextMaxWidth,
        projectStage,
        modelAnchorY: offsets.projects.headingY + projectHeight / 2,
        experience,
        sectionLines,
        qualifications,
        sections: offsets,
        contentHeight,
        usableHeight,
        overflow,
    };
}

export function calculateDetailsOverflowViewports(input: DetailsLayoutInput): number {
    const { viewportHeight } = input;
    if (viewportHeight <= 0) return 0;
    const { overflow } = calculateDetailsLayout(input);
    return overflow / viewportHeight;
}
